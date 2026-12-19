import { describe, it, expect, beforeEach } from "vitest";
import { setup, seedShop, type Ctx } from "./helpers";

let c: Ctx;
async function login(): Promise<string> {
  const r = await c.req("/admin/login", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "password=admin-pass" });
  return (r.headers.get("set-cookie") ?? "").split(";")[0]!;
}
const post = (path: string, ck: string, data: Record<string, string> = {}) => c.req(path, { method: "POST", headers: { cookie: ck, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(data).toString() });

beforeEach(() => { c = setup(); });

describe("sales: payments and dashboard", () => {
  it("Mark as paid records the amount and the dashboard shows money in", async () => {
    const ck = await login();
    seedShop(c.raw, "S1", "rang", { status: "preview", name: "Rang Boutique" });
    seedShop(c.raw, "S2", "sona", { status: "preview", name: "Sona Kundan" });
    await post("/admin/shops/S1/paid", ck, { amount: "499", method: "upi" });
    await post("/admin/shops/S2/paid", ck, { amount: "450", method: "cash" });
    const rows = c.raw.prepare("SELECT shop_id, amount, method FROM payments ORDER BY amount").all();
    expect(rows).toEqual([{ shop_id: "S2", amount: 450, method: "cash" }, { shop_id: "S1", amount: 499, method: "upi" }]);
    expect((c.raw.prepare("SELECT status FROM shops WHERE id = 'S1'").get() as { status: string }).status).toBe("live");
    const page = await (await c.req("/admin/stats", { headers: { cookie: ck } })).text();
    expect(page).toContain("Money in this month");
    expect(page).toContain("949");
    expect(page).toContain("Sona Kundan");
  });
  it("refuses a nonsense amount", async () => {
    const ck = await login();
    seedShop(c.raw, "S1", "rang", { status: "preview" });
    const r = await post("/admin/shops/S1/paid", ck, { amount: "-5" });
    expect(decodeURIComponent(r.headers.get("location") ?? "")).toContain("amount");
    expect((c.raw.prepare("SELECT COUNT(*) n FROM payments").get() as { n: number }).n).toBe(0);
  });
  it("pricing page shows the Rs 499 setup", async () => {
    expect(await (await c.req("/pricing")).text()).toContain("₹499");
  });
});

describe("founder alerts by email", () => {
  it("falls back to email when Telegram is not set", async () => {
    const { telegram } = await import("../src/lib/notify");
    const sent: string[] = [];
    const orig = globalThis.fetch;
    globalThis.fetch = (async (url: string, init?: RequestInit) => { sent.push(String(url) + " " + String(init?.body)); return new Response("{}", { status: 200 }); }) as typeof fetch;
    try {
      const env = { ...setup().env, FOUNDER_EMAIL: "founder@example.com", RESEND_API_KEY: "k", MAIL_FROM: "alerts@example.com" };
      expect(await telegram(env, "New hot lead")).toBe(true);
      expect(sent[0]).toContain("api.resend.com");
      expect(sent[0]).toContain("New hot lead");
    } finally { globalThis.fetch = orig; }
  });
});

import { alertSubject, ALERT_PREFIX } from "../src/lib/notify";
describe("founder alert mail subject", () => {
  it("always starts with the Vedhin Digital tag so one Gmail label catches it", () => {
    expect(ALERT_PREFIX).toBe("[Vedhin Digital]");
    expect(alertSubject("नई लीड: Shree Jewellers\nphone ...")).toBe("[Vedhin Digital] नई लीड: Shree Jewellers");
    expect(alertSubject("")).toBe("[Vedhin Digital] Alert");
  });
});

describe("pay Vedhin by UPI", () => {
  it("pricing page shows a QR and tap-to-pay UPI links when VEDHIN_UPI_ID is set", async () => {
    const v = setup({ VEDHIN_UPI_ID: "vedhin@ybl", VEDHIN_UPI_NAME: "Vedhin Technology" });
    const page = await (await v.req("/pricing")).text();
    expect(page).toContain("Pay by UPI");
    expect(page).toContain("<svg");
    expect(page).toContain("upi://pay?pa=vedhin%40ybl&amp;pn=Vedhin%20Technology&amp;am=499");
    expect(page).toContain("am=99&amp;");
  });
  it("hides the block when no UPI ID is configured", async () => {
    expect(await (await c.req("/pricing")).text()).not.toContain("Pay by UPI");
  });
});
