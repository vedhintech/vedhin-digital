import { describe, it, expect, beforeEach, vi } from "vitest";
import { setup, seedShop, seedProduct, type Ctx } from "./helpers";
import { handleIncoming } from "../src/lib/bot";
import { ensureSeller } from "../src/lib/seller";
import { qrSvg, upiUri } from "../src/lib/qr";

let c: Ctx;
const BASE = "https://vedhin.example";
let n = 0;
const BUYER = "9822222222";
const say = (from: string, text: string, type: "text" | "image" = "text") => handleIncoming(c.env, { id: `b${++n}`, from: "91" + from, type, text }, BASE);

function seedOrder(shopId: string, number: number, phone: string, o: Record<string, unknown> = {}) {
  const r: Record<string, any> = { status: "placed", payment_method: "upi_manual", payment_status: "pending", total: 1299, ...o };
  c.raw.prepare("INSERT INTO orders (id, shop_id, number, created_at, buyer_name, buyer_phone, address, pincode, city, subtotal, shipping, total, payment_method, payment_status, status, courier, tracking_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run(`O${shopId}${number}`, shopId, number, new Date(Date.now() + number).toISOString(), "Priya", phone, "addr", "342001", "Jodhpur", r.total, 0, r.total, r.payment_method, r.payment_status, r.status, r.courier ?? null, r.tracking_id ?? null);
}

beforeEach(() => {
  c = setup({ BUYER_BOT: "on", WHATSAPP_BOT_NUMBER: "919000000000" });
  vi.spyOn(console, "log").mockImplementation(() => {});
  seedShop(c.raw, "S1", "rang", { name: "Rang Boutique" });
  seedProduct(c.raw, "P1", "S1", "Bandhej Cotton Kurti", 799);
  seedProduct(c.raw, "P2", "S1", "Lehariya Dupatta", 449);
});

describe("buyer assistant", () => {
  it("is off unless BUYER_BOT=on", async () => {
    c = setup({});
    vi.spyOn(console, "log").mockImplementation(() => {});
    seedShop(c.raw, "S1", "rang");
    const r = await say(BUYER, "Hi #rang");
    expect(r.join(" ")).toMatch(/Vedhin Technology/);
  });

  it("greets a buyer who came from the shop button and remembers the shop", async () => {
    const r = await say(BUYER, "Hi #rang");
    expect(r[0]).toContain("Rang Boutique");
    expect(r[1]).toMatch(/1 /);
    const row = c.raw.prepare("SELECT shop_id FROM buyer_chats WHERE phone = ?").get(BUYER) as { shop_id: string };
    expect(row.shop_id).toBe("S1");
    const list = await say(BUYER, "1");
    expect(list[0]).toContain("Bandhej Cotton Kurti: ₹799");
    expect(list[0]).toContain(`${BASE}/s/rang`);
  });

  it("answers the price of a product in Hinglish", async () => {
    await say(BUYER, "Hi #rang");
    const r = await say(BUYER, "kurti kitne ki hai");
    expect(r[0]).toContain("Bandhej Cotton Kurti: ₹799");
    expect(r[0]).toContain(`${BASE}/s/rang/p/P1`);
    expect(r[0]).not.toContain("Dupatta");
  });

  it("the product button opens with the product name and gets its price", async () => {
    const r = await say(BUYER, "Hi #rang - Lehariya Dupatta");
    expect(r[0]).toContain("Lehariya Dupatta: ₹449");
  });

  it("shows only this buyer's orders, with a working private link", async () => {
    seedOrder("S1", 1, BUYER, { status: "dispatched", payment_status: "confirmed", courier: "DTDC", tracking_id: "D123" });
    seedOrder("S1", 2, "9833333333");
    await say(BUYER, "Hi #rang");
    const r = (await say(BUYER, "mera order kahan hai")).join("\n");
    expect(r).toContain("#1");
    expect(r).toContain("D123");
    expect(r).not.toContain("#2");
    const link = r.match(/https:\/\/vedhin\.example(\/s\/rang\/order\/1\?k=\w+)/)![1];
    expect((await c.req(link)).status).toBe(200);
    // Someone else's order number is never shown.
    expect((await say(BUYER, "order 2")).join(" ")).not.toContain("Order #2");
  });

  it("finds the shop from an earlier order even without the tag", async () => {
    seedOrder("S1", 1, BUYER);
    const r = await say(BUYER, "status");
    expect(r.join(" ")).toContain("#1");
  });

  it("payment help gives the order link and UPI ID", async () => {
    seedOrder("S1", 3, BUYER);
    await say(BUYER, "Hi #rang");
    const r = await say(BUYER, "payment kaise karu");
    expect(r[0]).toContain("/s/rang/order/3?k=");
    expect(r[0]).toContain("shop@upi");
  });

  it("saves a typed UTR on the pending order and refuses a reused one", async () => {
    seedOrder("S1", 4, BUYER);
    seedOrder("S1", 5, "9833333333", { payment_status: "proof_uploaded" });
    c.raw.prepare("UPDATE orders SET utr = '111122223333' WHERE number = 5").run();
    await say(BUYER, "Hi #rang");
    expect((await say(BUYER, "UTR 111122223333")).join(" ")).toMatch(/already used|pehle hi/);
    const ok = await say(BUYER, "UTR 412345678901");
    expect(ok.join(" ")).toContain("#4");
    const o = c.raw.prepare("SELECT utr, payment_status FROM orders WHERE number = 4").get() as { utr: string; payment_status: string };
    expect(o).toEqual({ utr: "412345678901", payment_status: "proof_uploaded" });
  });

  it("a payment screenshot without storage still tells the seller and asks for the UTR", async () => {
    seedOrder("S1", 6, BUYER);
    await say(BUYER, "Hi #rang");
    const r = await say(BUYER, "", "image");
    expect(r[0]).toMatch(/UTR/);
  });

  it("STOP ends the chat; the shop tag starts it again", async () => {
    await say(BUYER, "Hi #rang");
    await say(BUYER, "stop");
    expect((await say(BUYER, "hello")).join(" ")).toMatch(/Vedhin Technology/);
    expect((await say(BUYER, "Hi #rang"))[0]).toContain("Rang Boutique");
  });

  it("asking for the seller notifies the seller", async () => {
    await say(BUYER, "Hi #rang");
    const r = await say(BUYER, "seller se baat karni hai");
    expect(r[0]).toMatch(/Seller ko bata diya/);
  });

  it("a seller still reaches the seller bot, not the buyer assistant", async () => {
    await ensureSeller(c.env, "S1", "9811111111", "Asha", null);
    const r = await handleIncoming(c.env, { id: "s1", from: "919811111111", type: "text", text: "menu" }, BASE);
    expect(r.join(" ")).not.toContain("WhatsApp assistant");
  });

  it("caps messages per buyer per day", async () => {
    await say(BUYER, "Hi #rang");
    let last: string[] = [];
    for (let i = 0; i < 45; i++) last = await say(BUYER, "1");
    expect(last[0]).toMatch(/Too many|bahut message/);
  });
});

describe("storefront with the buyer assistant", () => {
  it("WhatsApp buttons open the assistant with the shop tag", async () => {
    const home = await (await c.req("/s/rang")).text();
    expect(home).toContain("https://wa.me/919000000000?text=" + encodeURIComponent("Hi #rang"));
    const pd = await (await c.req("/s/rang/p/P1")).text();
    expect(pd).toContain(encodeURIComponent("Hi #rang - Bandhej Cotton Kurti"));
  });
  it("without BUYER_BOT the buttons go to the seller", async () => {
    c = setup({ WHATSAPP_BOT_NUMBER: "919000000000" });
    seedShop(c.raw, "S1", "rang");
    const home = await (await c.req("/s/rang")).text();
    expect(home).toContain("https://wa.me/919876543210");
  });
});

describe("UPI QR", () => {
  it("builds a QR svg for the UPI link", () => {
    const svg = qrSvg(upiUri("shop@upi", "Rang", 799, "Order 1"), { label: "Scan to pay" });
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain('aria-label="Scan to pay"');
    expect(svg).toContain("<path d=\"M");
  });
  it("order page shows the QR while payment is pending", async () => {
    seedOrder("S1", 7, BUYER);
    await say(BUYER, "Hi #rang");
    const r = await say(BUYER, "payment");
    const link = r[0]!.match(/(\/s\/rang\/order\/7\?k=\w+)/)![1]!;
    const page = await (await c.req(link)).text();
    expect(page).toContain('class="qr"');
    expect(page).toContain("<path d=\"M");
  });
});
