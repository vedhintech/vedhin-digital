import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { setup, seedShop } from "./helpers";
import { encryptPayload, vapidAuth, founderPush, b64u, unb64u, allowedEndpoint } from "../src/lib/webpush";

const te = new TextEncoder();
let vapid: { pub: string; jwk: string };
let ua: { pair: CryptoKeyPair; pub: string; auth: string };

beforeAll(async () => {
  const v = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
  vapid = { pub: b64u((await crypto.subtle.exportKey("raw", v.publicKey)) as ArrayBuffer), jwk: JSON.stringify(await crypto.subtle.exportKey("jwk", v.privateKey)) };
  const u = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  ua = { pair: u, pub: b64u((await crypto.subtle.exportKey("raw", u.publicKey)) as ArrayBuffer), auth: b64u(crypto.getRandomValues(new Uint8Array(16))) };
});
afterEach(() => vi.unstubAllGlobals());

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, n: number) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, k, n * 8));
}
/** What the phone's browser does (RFC 8291), to prove the message can be read with the phone's keys. */
async function decrypt(body: Uint8Array): Promise<string> {
  const salt = body.slice(0, 16), idlen = body[20]!, asPub = body.slice(21, 21 + idlen), ct = body.slice(21 + idlen);
  const asKey = await crypto.subtle.importKey("raw", asPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: asKey } as never, ua.pair.privateKey, 256));
  const uaPub = unb64u(ua.pub);
  const info = new Uint8Array([...te.encode("WebPush: info\0"), ...uaPub, ...asPub]);
  const ikm = await hkdf(unb64u(ua.auth), ecdh, info, 32);
  const cek = await hkdf(salt, ikm, te.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, te.encode("Content-Encoding: nonce\0"), 12);
  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const pt = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, ct));
  expect(pt[pt.length - 1]).toBe(2);
  return new TextDecoder().decode(pt.slice(0, -1));
}

async function login(c: ReturnType<typeof setup>) {
  const r = await c.req("/admin/login", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "password=admin-pass" });
  return (r.headers.get("set-cookie") ?? "").split(";")[0]!;
}

describe("founder phone app (PWA)", () => {
  it("serves an installable manifest, service worker and PNG icons without login", async () => {
    const c = setup();
    const m = await c.req("/admin-app.webmanifest");
    expect(m.status).toBe(200);
    const j = (await m.json()) as { display: string; start_url: string; scope: string; icons: { src: string }[] };
    expect(j).toMatchObject({ display: "standalone", start_url: "/admin", scope: "/admin" });
    for (const i of j.icons) {
      const r = await c.req(i.src);
      expect(r.headers.get("content-type")).toBe("image/png");
      expect([...new Uint8Array(await r.arrayBuffer()).slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    }
    expect((await c.req("/admin-app/apple-touch-icon.png")).status).toBe(200);
    const sw = await c.req("/admin-sw.js");
    expect(sw.headers.get("service-worker-allowed")).toBe("/admin");
    expect(await sw.text()).toContain("showNotification");
    expect((await c.req("/admin-app/offline")).status).toBe(200);
  });

  it("admin pages carry the home-screen tags; orders and phone app pages need login", async () => {
    const c = setup({ VAPID_PUBLIC_KEY: "x".repeat(87) });
    expect((await c.req("/admin/orders")).status).toBe(302);
    expect((await c.req("/admin/app")).status).toBe(302);
    const ck = await login(c);
    const home = await (await c.req("/admin", { headers: { cookie: ck } })).text();
    expect(home).toContain('rel="manifest" href="/admin-app.webmanifest"');
    expect(home).toContain("apple-mobile-web-app-capable");
    expect(home).toContain("/admin-sw.js");
    seedShop(c.raw, "s1", "sona");
    c.raw.prepare("INSERT INTO orders (id, shop_id, number, created_at, buyer_name, buyer_phone, address, pincode, city, subtotal, shipping, total, payment_method, payment_status, status) VALUES ('o1','s1',1,?,'Asha Devi','9876543210','x','342001','Jodhpur',500,0,500,'upi_manual','proof_uploaded','placed')").run(new Date().toISOString());
    const o = await (await c.req("/admin/orders?f=action", { headers: { cookie: ck } })).text();
    expect(o).toContain("#1 · Shop sona");
    expect(o).not.toContain("9876543210");
    const app = await (await c.req("/admin/app", { headers: { cookie: ck } })).text();
    expect(app).toContain("Add to Home Screen");
  });

  it("encrypts a push the phone can read (RFC 8291) and signs VAPID (RFC 8292)", async () => {
    const body = await encryptPayload(te.encode('{"title":"नया ऑर्डर"}'), ua.pub, ua.auth);
    expect(await decrypt(body)).toBe('{"title":"नया ऑर्डर"}');
    const env = { VAPID_PUBLIC_KEY: vapid.pub, VAPID_PRIVATE_JWK: vapid.jwk } as never;
    const h = await vapidAuth(env, "https://web.push.apple.com/abc");
    const [, t, k] = h.match(/^vapid t=([^,]+), k=(.+)$/)!;
    expect(k).toBe(vapid.pub);
    const [hd, cl, sig] = t!.split(".");
    expect(JSON.parse(new TextDecoder().decode(unb64u(cl!))).aud).toBe("https://web.push.apple.com");
    const pk = await crypto.subtle.importKey("raw", unb64u(vapid.pub), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pk, unb64u(sig!), te.encode(`${hd}.${cl}`))).toBe(true);
  });

  it("only accepts real push services and sends to saved devices, dropping gone ones", async () => {
    expect(allowedEndpoint("https://web.push.apple.com/x")).toBe(true);
    expect(allowedEndpoint("https://fcm.googleapis.com/fcm/send/x")).toBe(true);
    expect(allowedEndpoint("https://evil.example/x")).toBe(false);
    expect(allowedEndpoint("http://web.push.apple.com/x")).toBe(false);
    const c = setup({ VAPID_PUBLIC_KEY: vapid.pub, VAPID_PRIVATE_JWK: vapid.jwk });
    const ck = await login(c);
    const sub = (endpoint: string) => c.req("/admin/push/subscribe", { method: "POST", headers: { cookie: ck, "content-type": "application/json" }, body: JSON.stringify({ endpoint, keys: { p256dh: ua.pub, auth: ua.auth } }) });
    expect((await sub("https://evil.example/x")).status).toBe(400);
    expect((await sub("https://web.push.apple.com/live")).status).toBe(200);
    expect((await sub("https://fcm.googleapis.com/fcm/send/gone")).status).toBe(200);
    const calls: { url: string; body: Uint8Array; headers: Record<string, string> }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      calls.push({ url, body: init.body as Uint8Array, headers: init.headers as Record<string, string> });
      return new Response(null, { status: url.includes("gone") ? 410 : 201 });
    });
    const n = await founderPush(c.env, { title: "डेमो खुला", body: "Baisa Jewellers", url: "/admin" });
    expect(n).toBe(1);
    expect(calls).toHaveLength(2);
    expect(calls[0]!.headers["content-encoding"]).toBe("aes128gcm");
    expect(JSON.parse(await decrypt(calls.find((x) => x.url.includes("live"))!.body))).toMatchObject({ title: "डेमो खुला", url: "/admin" });
    expect(c.raw.prepare("SELECT endpoint FROM push_subs").all()).toEqual([{ endpoint: "https://web.push.apple.com/live" }]);
  });

  it("does nothing when notifications are not set up", async () => {
    const c = setup();
    expect(await founderPush(c.env, { title: "x", body: "y" })).toBe(0);
  });
});
