import { describe, it, expect, beforeEach } from "vitest";
import { setup, seedShop, seedProduct, type Ctx } from "./helpers";
import { createLoginToken, ensureSeller } from "../src/lib/seller";
import { buyerUpdateText } from "../src/lib/outreach";

let c: Ctx;
let ck = "";
const form = (path: string, data: Record<string, string>) => c.req(path, { method: "POST", headers: { cookie: ck, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(data).toString() });
const buyer = { name: "Neha Joshi", phone: "9812345678", address: "45 Shastri Nagar, near park", pincode: "342003", city: "Jodhpur" };

beforeEach(async () => {
  c = setup();
  seedShop(c.raw, "A", "shop-a", { status: "live", name: "Sona Kundan" });
  c.raw.prepare("UPDATE shops SET upi_id = 'sona@okaxis' WHERE id = 'A'").run();
  seedShop(c.raw, "B", "shop-b");
  seedProduct(c.raw, "p1", "A", "Kundan Jhumka", 499, 3);
  seedProduct(c.raw, "pB", "B", "Other shop item", 100, 3);
  const sid = await ensureSeller(c.env, "A", "9000000001", "Seller", null);
  const r = await c.req(`/seller/login?token=${await createLoginToken(c.env, sid)}`);
  ck = (r.headers.get("set-cookie") ?? "").split(";")[0]!;
});

describe("orders from Instagram DM / WhatsApp / phone", () => {
  it("seller adds an order with a shop product and a custom item; stock goes down", async () => {
    const r = await form("/seller/orders/new", { ...buyer, payment_method: "upi_manual", q_p1: "2", q_pB: "1", custom_name: "Name pendant", custom_price: "350", custom_qty: "1" });
    expect(r.status).toBe(302);
    const o = c.raw.prepare("SELECT id, number, total, payment_status, notes FROM orders WHERE shop_id='A'").get() as { id: string; number: number; total: number; payment_status: string; notes: string };
    expect(o).toMatchObject({ number: 1, total: 499 * 2 + 350, payment_status: "pending", notes: "added by seller" });
    // another shop's product id in the form is ignored
    expect(c.raw.prepare("SELECT COUNT(*) n FROM order_items WHERE order_id = ?").get(o.id)).toEqual({ n: 2 });
    expect((c.raw.prepare("SELECT stock FROM products WHERE id='p1'").get() as { stock: number }).stock).toBe(1);
    expect((c.raw.prepare("SELECT stock FROM products WHERE id='pB'").get() as { stock: number }).stock).toBe(3);
    // the order page offers a WhatsApp message with the customer's private order link
    const page = await (await c.req(`/seller/orders/${o.id}`, { headers: { cookie: ck } })).text();
    expect(page).toContain("https://wa.me/919812345678?text=");
    expect(decodeURIComponent(page.match(/wa\.me\/919812345678\?text=([^"]+)/)![1]!)).toMatch(/\/s\/shop-a\/order\/1\?k=/);
  });
  it("refuses more than the stock and leaves stock unchanged", async () => {
    const r = await form("/seller/orders/new", { ...buyer, payment_method: "cod", q_p1: "5" });
    expect(decodeURIComponent(r.headers.get("location") ?? "")).toContain("stock");
    expect((c.raw.prepare("SELECT stock FROM products WHERE id='p1'").get() as { stock: number }).stock).toBe(3);
    expect(c.raw.prepare("SELECT COUNT(*) n FROM orders").get()).toEqual({ n: 0 });
  });
  it("needs at least one item and a valid mobile", async () => {
    expect(decodeURIComponent((await form("/seller/orders/new", { ...buyer, payment_method: "cod" })).headers.get("location") ?? "")).toContain("at least one item");
    expect(decodeURIComponent((await form("/seller/orders/new", { ...buyer, phone: "12345", payment_method: "cod", q_p1: "1" })).headers.get("location") ?? "")).toContain("10-digit");
  });
  it("update messages follow the order status", () => {
    const base = { shop: "Sona Kundan", name: "Neha Joshi", number: 7, total: 1299, method: "upi_manual", courier: null, trackingId: null, link: "https://x/s/a/order/7?k=1" };
    expect(buyerUpdateText({ ...base, status: "placed", paymentStatus: "pending" })).toContain("UPI se payment");
    expect(buyerUpdateText({ ...base, status: "dispatched", paymentStatus: "confirmed", courier: "DTDC", trackingId: "D123" })).toContain("Tracking ID: D123");
    expect(buyerUpdateText({ ...base, status: "delivered", paymentStatus: "confirmed" })).toContain("pahunch gaya");
  });
});

describe("Instagram bio link page", () => {
  it("shows the shop, main buttons and newest pieces", async () => {
    const h = await (await c.req("/s/shop-a/links")).text();
    expect(h).toContain("Sona Kundan");
    expect(h).toContain("/s/shop-a/track");
    expect(h).toContain("Kundan Jhumka");
  });
});
