import { describe, it, expect, beforeEach } from "vitest";
import { setup, seedShop, seedProduct, type Ctx } from "./helpers";

let c: Ctx;
const chat = async (text: string, slug = "sona") => (await (await c.json(`/s/${slug}/api/chat`, { text })).json()) as { replies: string[] };

beforeEach(() => {
  c = setup();
  seedShop(c.raw, "J1", "sona", { name: "Sona Kundan", category: "jewellery", whatsapp: "9822222222" });
  seedShop(c.raw, "J2", "other", { name: "Other Shop" });
  seedProduct(c.raw, "P1", "J1", "Meenakari Jhumka", 449);
  c.raw.prepare("INSERT INTO orders (id, shop_id, number, created_at, buyer_name, buyer_phone, address, pincode, city, subtotal, shipping, total, payment_method, payment_status, status) VALUES ('O1','J1',12,?, 'Priya','9811111111','a','342001','Jodhpur',449,0,449,'upi_manual','pending','placed')").run(new Date().toISOString());
});

describe("free chat box on the shop website", () => {
  it("greets, lists products and answers a price", async () => {
    expect((await chat("hi")).replies[0]).toContain("Sona Kundan");
    expect((await chat("products")).replies[0]).toContain("Meenakari Jhumka: ₹449");
    expect((await chat("jhumka kitne ka hai")).replies[0]).toContain("/s/sona/p/P1");
  });
  it("shows an order only with the right order number and phone", async () => {
    expect((await chat("order status")).replies[0]).toMatch(/order number/i);
    expect((await chat("12 9800000000")).replies[0]).not.toContain("#12");
    const ok = (await chat("12 9811111111")).replies[0]!;
    expect(ok).toContain("#12");
    expect(ok).toMatch(/\/s\/sona\/order\/12\?k=\w+/);
    // Another shop cannot see it.
    expect((await chat("12 9811111111", "other")).replies[0]).not.toContain("#12");
  });
  it("talk to the shop opens the owner's own WhatsApp", async () => {
    expect((await chat("seller se baat")).replies[0]).toContain("https://wa.me/919822222222");
  });
  it("does not store phone numbers", async () => {
    await chat("12 9811111111");
    const row = c.raw.prepare("SELECT body FROM chat_messages WHERE kind = 'web' ORDER BY at DESC LIMIT 1").get() as { body: string };
    expect(row.body).not.toContain("9811111111");
  });
  it("every shop page has the chat box", async () => {
    const t = await (await c.req("/s/sona")).text();
    expect(t).toContain('id="chatfab"');
  });
});
