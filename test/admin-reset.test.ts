import { describe, it, expect } from "vitest";
import { setup } from "./helpers";
import { sha256Hex, randomToken } from "../src/lib/auth";
import { base32Decode } from "../src/lib/totp";

async function totpNow(secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", base32Decode(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const step = Math.floor(Date.now() / 30_000);
  const buf = new ArrayBuffer(8); const dv = new DataView(buf);
  dv.setUint32(0, Math.floor(step / 2 ** 32)); dv.setUint32(4, step >>> 0);
  const h = new Uint8Array(await crypto.subtle.sign("HMAC", key, buf));
  const o = h[19]! & 15;
  return String((((h[o]! & 127) << 24) | (h[o + 1]! << 16) | (h[o + 2]! << 8) | h[o + 3]!) % 1_000_000).padStart(6, "0");
}
const form = (d: Record<string, string>) => ({ method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(d).toString() });

describe("one-time reset of the founder login", () => {
  it("sets a new password and authenticator, ends old sessions, and the link works once", async () => {
    const c = setup();
    const old = await c.req("/admin/login", form({ password: "admin-pass" }));
    const oldCk = (old.headers.get("set-cookie") ?? "").split(";")[0]!;
    expect((await c.req("/admin", { headers: { cookie: oldCk } })).status).toBe(200);

    const tok = randomToken(32);
    c.raw.prepare("INSERT INTO admin_reset_tokens (hash, created_at, expires_at) VALUES (?,?,?)").run(await sha256Hex(tok), new Date().toISOString(), new Date(Date.now() + 15 * 60_000).toISOString());
    expect((await c.req("/admin/reset?t=wrong-token-wrong-token-wrong-token")).status).toBe(410);
    const page = await (await c.req(`/admin/reset?t=${tok}`)).text();
    const secret = page.match(/name="secret" value="([A-Z2-7]{32})"/)![1]!;
    expect(page).toContain("<svg");

    expect((await c.req("/admin/reset", form({ t: tok, secret, password: "short", password2: "short", code: await totpNow(secret) }))).status).toBe(400);
    expect((await c.req("/admin/reset", form({ t: tok, secret, password: "NewPass#2026x", password2: "NewPass#2026x", code: "000000" }))).status).toBe(400);
    const ok = await c.req("/admin/reset", form({ t: tok, secret, password: "NewPass#2026x", password2: "NewPass#2026x", code: await totpNow(secret) }));
    expect(ok.status).toBe(302);
    const newCk = (ok.headers.get("set-cookie") ?? "").split(";")[0]!;
    expect((await c.req("/admin", { headers: { cookie: newCk } })).status).toBe(200);
    // Old session and old password stop working; the link cannot be used again.
    expect((await c.req("/admin", { headers: { cookie: oldCk } })).status).toBe(302);
    expect((await c.req("/admin/login", form({ password: "admin-pass", code: await totpNow(secret) }))).status).toBe(401);
    expect((await c.req("/admin/login", form({ password: "NewPass#2026x", code: "123456" }))).status).toBe(401);
    expect((await c.req("/admin/login", form({ password: "NewPass#2026x", code: await totpNow(secret) }))).status).toBe(302);
    expect((await c.req(`/admin/reset?t=${tok}`)).status).toBe(410);
    const row = c.raw.prepare("SELECT pw_hash, totp_enc FROM admin_auth").get() as { pw_hash: string; totp_enc: string };
    expect(row.pw_hash).not.toContain("NewPass");
    expect(row.totp_enc).not.toContain(secret);
  });

  it("refuses an expired link", async () => {
    const c = setup();
    const tok = randomToken(32);
    c.raw.prepare("INSERT INTO admin_reset_tokens (hash, created_at, expires_at) VALUES (?,?,?)").run(await sha256Hex(tok), new Date().toISOString(), new Date(Date.now() - 1000).toISOString());
    expect((await c.req(`/admin/reset?t=${tok}`)).status).toBe(410);
  });
});
