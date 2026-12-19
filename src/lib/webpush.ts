/**
 * Web Push to the founder's phone (the admin panel installed on the home screen). Free: the browser's own push
 * service delivers it (Apple for iPhone, Google for Android). No third-party account.
 *
 * Standards: RFC 8291 (message encryption, aes128gcm) and RFC 8292 (VAPID). Only WebCrypto is used, so it runs on
 * Cloudflare Workers. Keys: VAPID_PUBLIC_KEY (var, base64url of the 65-byte P-256 point) and VAPID_PRIVATE_JWK
 * (secret, the JSON Web Key of the same key pair). Subscriptions live in push_subs (migration 0010).
 */
import type { Env } from "../types";

const te = new TextEncoder();

export const b64u = (buf: ArrayBuffer | Uint8Array): string => {
  const a = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const x of a) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
export const unb64u = (s: string): Uint8Array => {
  const t = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(t + "===".slice((t.length + 3) % 4));
  return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
};
const cat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
};

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, bytes * 8));
}

/** RFC 8291 body for one push message (single record). */
export async function encryptPayload(payload: Uint8Array, uaPublicB64: string, authB64: string, salt = crypto.getRandomValues(new Uint8Array(16))): Promise<Uint8Array> {
  const uaPublic = unb64u(uaPublicB64);
  const authSecret = unb64u(authB64);
  const eph = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const asPublic = new Uint8Array((await crypto.subtle.exportKey("raw", eph.publicKey)) as ArrayBuffer);
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey } as never, eph.privateKey, 256));
  const ikm = await hkdf(authSecret, ecdh, cat(te.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, cat(payload, new Uint8Array([2]))));
  const header = new Uint8Array(21);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  return cat(header, asPublic, cipher);
}

/** RFC 8292 Authorization header value for one push service origin. */
export async function vapidAuth(env: Env, endpoint: string): Promise<string> {
  const jwk = JSON.parse(env.VAPID_PRIVATE_JWK!) as JsonWebKey;
  const key = await crypto.subtle.importKey("jwk", { ...jwk, key_ops: ["sign"] }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64u(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(te.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || "mailto:vedhin.technology@gmail.com" })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${env.VAPID_PUBLIC_KEY}`;
}

export interface PushSub { endpoint: string; p256dh: string; auth: string }
export interface PushMsg { title: string; body: string; url?: string; tag?: string }

/** Only the real browser push services; a stored endpoint can never make the Worker call another host. */
export function allowedEndpoint(u: string): boolean {
  try {
    const h = new URL(u);
    if (h.protocol !== "https:") return false;
    return /(^|\.)push\.apple\.com$|^fcm\.googleapis\.com$|(^|\.)push\.services\.mozilla\.com$|(^|\.)notify\.windows\.com$/.test(h.hostname);
  } catch {
    return false;
  }
}

export const pushReady = (env: Env): boolean => !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_JWK);

/** Sends to every saved device of the founder. Gone devices (404/410) are removed. Never throws. */
export async function founderPush(env: Env, msg: PushMsg): Promise<number> {
  if (!pushReady(env)) return 0;
  try {
    const { results } = await env.DB.prepare("SELECT endpoint, p256dh, auth FROM push_subs ORDER BY created_at DESC LIMIT 10").all<PushSub>();
    const payload = te.encode(JSON.stringify({ title: msg.title.slice(0, 80), body: msg.body.slice(0, 240), url: msg.url && msg.url.startsWith("/admin") ? msg.url : "/admin", tag: msg.tag }));
    let sent = 0;
    for (const s of results ?? []) {
      if (!allowedEndpoint(s.endpoint)) continue;
      try {
        const r = await fetch(s.endpoint, {
          method: "POST",
          headers: { authorization: await vapidAuth(env, s.endpoint), "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "86400", urgency: "high" },
          body: await encryptPayload(payload, s.p256dh, s.auth),
        });
        if (r.status === 404 || r.status === 410) await env.DB.prepare("DELETE FROM push_subs WHERE endpoint = ?").bind(s.endpoint).run();
        else if (r.ok) { sent++; await env.DB.prepare("UPDATE push_subs SET last_ok_at = ? WHERE endpoint = ?").bind(new Date().toISOString(), s.endpoint).run(); }
        else console.log("[push] status", r.status);
      } catch (e) {
        console.log("[push] failed", String(e).slice(0, 80));
      }
    }
    return sent;
  } catch {
    return 0;
  }
}

/** Runs a push in the background when the request has an execution context (never delays the page). */
export function pushLater(c: { env: Env }, msg: PushMsg): void {
  const p = founderPush(c.env, msg);
  try { (c as unknown as { executionCtx: ExecutionContext }).executionCtx.waitUntil(p); } catch { /* tests: no context, let it run */ }
}
