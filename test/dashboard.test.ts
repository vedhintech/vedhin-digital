import { describe, it, expect, beforeEach } from "vitest";
import { setup, seedShop, type Ctx } from "./helpers";

let c: Ctx;
let ck = "";
const post = (path: string, data: Record<string, string> = {}) => c.req(path, { method: "POST", headers: { cookie: ck, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(data).toString() });
const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

beforeEach(async () => {
  c = setup();
  const r = await c.req("/admin/login", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "password=admin-pass" });
  ck = (r.headers.get("set-cookie") ?? "").split(";")[0]!;
  // a demo that was opened 3 times and chatted with
  seedShop(c.raw, "S1", "rang", { status: "preview", name: "Rang Boutique" });
  c.raw.prepare("INSERT INTO leads (id, created_at, business_name, phone, stage, score, shop_id) VALUES ('L1',?, 'Rang Boutique','9811111111','demo_sent',3,'S1')").run(ago(100));
  for (const h of [50, 5, 2]) c.raw.prepare("INSERT INTO preview_events (id, shop_id, at, type, meta_json) VALUES (?,?,?,?,?)").run("e" + h, "S1", ago(h), "view", "{}");
  c.raw.prepare("INSERT INTO chat_messages (id, shop_id, at, direction, kind, body) VALUES ('c1','S1',?,'in','web','price?')").run(ago(2));
  // a live shop that has not paid, and a support shop whose month ends tomorrow
  seedShop(c.raw, "S2", "sona", { status: "live", name: "Sona Kundan" });
  seedShop(c.raw, "S3", "heera", { status: "live", name: "Heera Panna" });
  c.raw.prepare("UPDATE shops SET paid_at = ?, plan = 'support', support_until = ?, phone = '9833333333' WHERE id = 'S3'").run(ago(700), new Date(Date.now() + 24 * 3600_000).toISOString());
});

describe("founder dashboard", () => {
  it("lists who opened the demo, pending payments and support renewals with actions", async () => {
    const h = await (await c.req("/admin", { headers: { cookie: ck } })).text();
    expect(h).toContain("Today's actions");
    expect(h).toContain("Opened the demo 3 times");
    expect(h).toContain("1 chat message");
    expect(h).toContain("Payment pending");
    expect(h).toContain("Sona Kundan");
    expect(h).toContain("Support ends");
    expect(h).toMatch(/wa\.me\/919876543210\?text=[^"]*pricing/);
    expect(h).toContain("Money this month");
  });
  it("support payment adds 30 days from the current end date and counts as money in", async () => {
    const before = Date.parse((c.raw.prepare("SELECT support_until u FROM shops WHERE id='S3'").get() as { u: string }).u);
    const r = await post("/admin/shops/S3/paid", { kind: "support", amount: "99", method: "upi", back: "home" });
    expect(r.headers.get("location")).toMatch(/^\/admin\?m=/);
    const after = Date.parse((c.raw.prepare("SELECT support_until u FROM shops WHERE id='S3'").get() as { u: string }).u);
    expect(Math.round((after - before) / 86400_000)).toBe(30);
    expect(c.raw.prepare("SELECT kind, amount FROM payments").all()).toEqual([{ kind: "support", amount: 99 }]);
    const h = await (await c.req("/admin", { headers: { cookie: ck } })).text();
    expect(h).toContain("₹99");
    expect(h).not.toContain("Support ends");
  });
  it("leads list shows demo opens and chats", async () => {
    const h = await (await c.req("/admin/leads", { headers: { cookie: ck } })).text();
    expect(h).toContain("Demo opens");
    expect(h).toMatch(/<b>3<\/b>/);
  });
});
