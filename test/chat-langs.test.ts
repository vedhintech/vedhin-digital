import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { setup, seedShop, seedProduct, type Ctx } from "./helpers";
import { asciiDigits, nativeToRules } from "../src/i18n/chat-langs";
import { WEB_AI_DAILY_CAP } from "../src/lib/web-chat";

let c: Ctx;
const chat = async (text: string) => (await (await c.json(`/s/sona/api/chat`, { text })).json()) as { replies: string[]; lang: string };

function seed() {
  seedShop(c.raw, "J1", "sona", { name: "Sona Kundan", category: "jewellery", whatsapp: "9822222222" });
  seedProduct(c.raw, "P1", "J1", "Meenakari Jhumka", 449);
  c.raw.prepare("INSERT INTO orders (id, shop_id, number, created_at, buyer_name, buyer_phone, address, pincode, city, subtotal, shipping, total, payment_method, payment_status, status) VALUES ('O1','J1',12,?, 'Priya','9811111111','a','342001','Jodhpur',449,0,449,'upi_manual','pending','placed')").run(new Date().toISOString());
}

describe("chat box in Indian languages, without AI", () => {
  beforeEach(() => { c = setup(); seed(); });
  it("answers Tamil, Telugu, Kannada, Malayalam, Bengali, Gujarati, Punjabi in the same language", async () => {
    const cases: [string, string, RegExp][] = [
      ["வணக்கம்", "ta", /வரவேற்கிறோம்/], ["ధర ఎంత", "te", /Meenakari|దొరకలేదు/], ["ಆರ್ಡರ್ ಎಲ್ಲಿದೆ", "kn", /ಆರ್ಡರ್ ಸಂಖ್ಯೆ/],
      ["പ്രോഡക്റ്റ് കാണിക്കൂ", "ml", /സാധനങ്ങൾ/], ["অর্ডার কোথায়", "bn", /অর্ডার নম্বর/], ["કિંમત શું છે", "gu", /Meenakari|મળ્યું/], ["ਸਤ ਸ੍ਰੀ ਅਕਾਲ", "pa", /ਜੀ ਆਇਆਂ/],
    ];
    for (const [q, lang, re] of cases) {
      const r = await chat(q);
      expect(r.lang).toBe(lang);
      expect(r.replies.join("\n")).toMatch(re);
    }
  });
  it("reads order number and phone written in Tamil digits and answers in Tamil", async () => {
    const r = await chat("ஆர்டர் ௧௨ ௯௮௧௧௧௧௧௧௧௧");
    expect(r.replies[0]).toContain("#12");
    expect(r.replies[0]).toContain("ஆர்டர் #12");
  });
  it("Marwari greetings and words work", async () => {
    expect((await chat("khamma ghani")).replies[0]).toContain("Sona Kundan");
    expect((await chat("jhumka kitro hai")).replies[0]).toContain("/s/sona/p/P1");
  });
  it("normalises digits and words", () => {
    expect(asciiDigits("௧௨ ೩೪ ൫")).toBe("12 34 5");
    expect(nativeToRules("விலை")).toContain("price");
  });
  it("makes no AI call when no AI is configured", async () => {
    await chat("do you make custom bridal sets with our own design please");
    expect(c.raw.prepare("SELECT COUNT(*) n FROM bot_usage").get()).toEqual({ n: 0 });
  });
});

describe("AI only as the last resort", () => {
  let calls = 0;
  beforeEach(() => {
    c = setup({ AI_PROVIDER: "gemini", GEMINI_API_KEY: "test-key" });
    seed();
    calls = 0;
    vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
      calls++;
      expect(String(url)).toContain("generativelanguage.googleapis.com");
      expect(init.body).not.toContain("9811111111"); // no buyer data
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"text":"Haan, dukaan custom sets banati hai. Seller se baat karein."}' }] } }], usageMetadata: { promptTokenCount: 300, candidatesTokenCount: 20 } }), { status: 200 });
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  it("rules first (no call), then one AI call for a new question, then the cached answer", async () => {
    await chat("hi"); await chat("products"); await chat("jhumka price"); await chat("12 9811111111");
    expect(calls).toBe(0);
    const q = "kya aap custom bridal set bana sakte ho";
    expect((await chat(q)).replies[0]).toContain("custom sets");
    expect((await chat(q)).replies[0]).toContain("custom sets");
    expect(calls).toBe(1);
    expect(c.raw.prepare("SELECT SUM(ai_calls) n FROM bot_usage").get()).toEqual({ n: 1 });
  });
  it("stops calling AI after the daily cap", async () => {
    c.raw.prepare("INSERT INTO bot_usage (id, shop_id, day, ai_calls, input_tokens, output_tokens, est_cost_paise) VALUES ('u','J1',?,?,0,0,0)").run(new Date().toISOString().slice(0, 10), WEB_AI_DAILY_CAP);
    const r = await chat("kya aap custom bridal set bana sakte ho");
    expect(calls).toBe(0);
    expect(r.replies[0]).toBeTruthy();
  });
});
