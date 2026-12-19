import { describe, it, expect, beforeEach } from "vitest";
import { setup, seedShop, seedProduct, type Ctx } from "./helpers";
import { createLoginToken, ensureSeller } from "../src/lib/seller";
import { numberIn, matchProducts, detectLang } from "../src/lib/seller-assistant";

let c: Ctx;
let ck = "";
async function loginAs(shopId: string, phone: string): Promise<string> {
  const sid = await ensureSeller(c.env, shopId, phone, "Seller", null);
  const token = await createLoginToken(c.env, sid);
  const r = await c.req(`/seller/login?token=${token}`);
  return (r.headers.get("set-cookie") ?? "").split(";")[0]!;
}
const say = (text: string) => c.req("/seller/assistant", { method: "POST", headers: { cookie: ck, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ text }).toString() });
const lastBot = async () => {
  const st = JSON.parse((c.raw.prepare("SELECT state_json FROM seller_chat WHERE shop_id = 'A'").get() as { state_json: string }).state_json);
  return { state: st, text: [...st.log].reverse().find((m: { me: boolean }) => !m.me).text as string };
};

beforeEach(async () => {
  c = setup();
  seedShop(c.raw, "A", "shop-a");
  seedShop(c.raw, "B", "shop-b");
  seedProduct(c.raw, "pB", "B", "Kundan Jhumka", 700, 5);
  ck = await loginAs("A", "9000000001");
});

describe("seller assistant: add a product by chat", () => {
  it("asks for each detail, never invents one, and adds only after yes", async () => {
    const page = await (await c.req("/seller/assistant", { headers: { cookie: ck } })).text();
    expect(page).toContain("Vedhin असिस्टेंट");
    await say("नया प्रोडक्ट जोड़ें");
    expect((await lastBot()).text).toContain("फ़ोटो");
    await say("छोड़ें");
    expect((await lastBot()).text).toContain("नाम");
    await say("Kundan Jhumka Set");
    await say("₹1,299");
    expect((await lastBot()).state.draft.price).toBe(1299);
    await say("999"); // MRP lower than price is refused
    expect((await lastBot()).text).toContain("MRP");
    await say("1799");
    await say("Golden");
    await say("abc"); // stock must be a number
    expect((await lastBot()).state.step).toBe("stock");
    await say("५"); // Devanagari digit
    await say("Earrings");
    await say("छोड़ें");
    const sum = await lastBot();
    expect(sum.state.step).toBe("confirm");
    expect(sum.text).toContain("Kundan Jhumka Set");
    expect(sum.text).toContain("₹1,299");
    expect(sum.text).not.toContain("विवरण"); // no description was given, none is made up
    expect(c.raw.prepare("SELECT COUNT(*) n FROM products WHERE shop_id='A' AND name='Kundan Jhumka Set'").get()).toEqual({ n: 0 });
    // change the price from the summary, then confirm
    await say("दाम बदलें");
    await say("1199");
    expect((await lastBot()).state.step).toBe("confirm");
    await say("हाँ, साइट पर डालें");
    const row = c.raw.prepare("SELECT price, mrp, stock, category, attributes_json, source FROM products WHERE shop_id='A' AND name='Kundan Jhumka Set'").get();
    expect(row).toEqual({ price: 1199, mrp: 1799, stock: 5, category: "Earrings", attributes_json: '{"size":"Golden"}', source: "assistant" });
    expect((await lastBot()).text).toContain("हो गया");
  });
  it("cancel leaves the shop unchanged", async () => {
    await say("add product"); await say("skip"); await say("Ring"); await say("299"); await say("skip"); await say("skip"); await say("3"); await say("skip"); await say("skip");
    await say("Cancel");
    expect(c.raw.prepare("SELECT COUNT(*) n FROM products WHERE shop_id='A'").get()).toEqual({ n: 0 });
  });
});

describe("seller assistant: change products", () => {
  it("changes price and stock only after yes, and only in the seller's own shop", async () => {
    seedProduct(c.raw, "p1", "A", "Kundan Jhumka", 500, 2);
    await say("Kundan Jhumka ka daam 649");
    expect((await lastBot()).text).toContain("649");
    expect((c.raw.prepare("SELECT price FROM products WHERE id='p1'").get() as { price: number }).price).toBe(500);
    await say("हाँ");
    expect((c.raw.prepare("SELECT price FROM products WHERE id='p1'").get() as { price: number }).price).toBe(649);
    expect((c.raw.prepare("SELECT price FROM products WHERE id='pB'").get() as { price: number }).price).toBe(700);
    await say("jhumka stock 9"); await say("no");
    expect((c.raw.prepare("SELECT stock FROM products WHERE id='p1'").get() as { stock: number }).stock).toBe(2);
    await say("jhumka bik gaya"); await say("haan");
    expect((c.raw.prepare("SELECT sold_out FROM products WHERE id='p1'").get() as { sold_out: number }).sold_out).toBe(1);
  });
  it("answers help questions without AI", async () => {
    await say("UPI kaise badle");
    expect((await lastBot()).text).toContain("Shop");
    expect(c.raw.prepare("SELECT COUNT(*) n FROM bot_usage").get()).toEqual({ n: 0 });
  });
  it("reads numbers and names", () => {
    expect(numberIn("Rs. 1,299/-")).toBe(1299);
    expect(numberIn("दाम ४९९")).toBe(499);
    expect(matchProducts("kundan jhumka ka daam 499", [{ id: "1", name: "Kundan Jhumka", price: 1, stock: 1, sold_out: 0 }, { id: "2", name: "Pearl Ring", price: 1, stock: 1, sold_out: 0 }]).map((p) => p.id)).toEqual(["1"]);
    expect(detectLang("price 499", "hi")).toBe("en");
    expect(detectLang("naya product jodo", "en")).toBe("hi");
  });
});
