/**
 * Founder login kept in D1 after a reset (password hash + encrypted authenticator key), so the founder can change
 * them from a one-time link without touching Cloudflare settings. Until the first reset, the Worker secrets
 * ADMIN_PASSWORD / ADMIN_TOTP_SECRET are used as before.
 *
 * - Password: PBKDF2-SHA256, 100,000 rounds (the Workers maximum), 16-byte salt.
 * - Authenticator key: AES-GCM, key derived from SESSION_SECRET (a database copy alone does not reveal it).
 * - version: part of every admin session; a reset raises it, so every older session stops working.
 * - Reset links: random 32-byte token, only its SHA-256 is stored, single use, short expiry.
 */
import type { Env } from "../types";
import { secretOf } from "./secret";
import { sha256Hex, timingSafeEqual } from "./auth";

const te = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16));

export interface AdminAuthRow { pw_hash: string; pw_salt: string; totp_enc: string; version: number }

export async function getAdminAuth(env: Env): Promise<AdminAuthRow | null> {
  try {
    return await env.DB.prepare("SELECT pw_hash, pw_salt, totp_enc, version FROM admin_auth WHERE id = 1").first<AdminAuthRow>();
  } catch {
    return null; // table not there yet (before migration 0011): fall back to the Worker secrets
  }
}

export async function hashPassword(pw: string, saltHex: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", te.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unhex(saltHex), iterations: 100_000 }, key, 256));
}

async function aesKey(env: Env): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", te.encode(secretOf(env)), "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: te.encode("vedhin-admin-totp"), info: te.encode("v1") }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
export async function sealTotp(env: Env, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(env), te.encode(secret));
  return `${hex(iv)}.${hex(ct)}`;
}
export async function openTotp(env: Env, sealed: string): Promise<string | null> {
  try {
    const [iv, ct] = sealed.split(".");
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unhex(iv!) }, await aesKey(env), unhex(ct!));
    return new TextDecoder().decode(pt);
  } catch {
    return null;
  }
}

/** Password check and the authenticator key to check the code against. */
export async function adminCredentials(env: Env): Promise<{ check: (pw: string) => Promise<boolean>; totp: string | null; version: number; set: boolean }> {
  const row = await getAdminAuth(env);
  if (row) {
    return { check: async (pw) => timingSafeEqual(await hashPassword(pw, row.pw_salt), row.pw_hash), totp: await openTotp(env, row.totp_enc), version: row.version, set: true };
  }
  return { check: async (pw) => !!env.ADMIN_PASSWORD && timingSafeEqual(pw, env.ADMIN_PASSWORD), totp: env.ADMIN_TOTP_SECRET ?? null, version: 0, set: !!env.ADMIN_PASSWORD };
}

/** Current session version: 0 while the Worker secrets are in use. */
export async function adminVersion(env: Env): Promise<number> {
  return (await getAdminAuth(env))?.version ?? 0;
}

/** Valid, unused, unexpired reset token? Compares only hashes. */
export async function resetTokenOk(env: Env, token: string): Promise<boolean> {
  if (!/^[A-Za-z0-9_-]{30,80}$/.test(token)) return false;
  try {
    const r = await env.DB.prepare("SELECT expires_at FROM admin_reset_tokens WHERE hash = ? AND used_at IS NULL").bind(await sha256Hex(token)).first<{ expires_at: string }>();
    return !!r && new Date(r.expires_at).getTime() > Date.now();
  } catch {
    return false;
  }
}

/** Saves the new login, uses up the token (only if it is still unused) and ends every older session. */
export async function completeReset(env: Env, token: string, password: string, totpSecret: string): Promise<number | null> {
  const now = new Date().toISOString();
  const used = await env.DB.prepare("UPDATE admin_reset_tokens SET used_at = ? WHERE hash = ? AND used_at IS NULL AND expires_at > ?").bind(now, await sha256Hex(token), now).run();
  if ((used.meta?.changes ?? 0) < 1) return null;
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  const pwHash = await hashPassword(password, salt);
  const sealed = await sealTotp(env, totpSecret);
  const prev = await adminVersion(env);
  const version = prev + 1;
  await env.DB.prepare("INSERT INTO admin_auth (id, pw_hash, pw_salt, totp_enc, version, updated_at) VALUES (1,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET pw_hash = excluded.pw_hash, pw_salt = excluded.pw_salt, totp_enc = excluded.totp_enc, version = excluded.version, updated_at = excluded.updated_at")
    .bind(pwHash, salt, sealed, version, now).run();
  // Every other reset link stops working too.
  await env.DB.prepare("UPDATE admin_reset_tokens SET used_at = ? WHERE used_at IS NULL").bind(now).run();
  return version;
}
