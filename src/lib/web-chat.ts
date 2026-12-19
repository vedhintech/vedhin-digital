/**
 * Free chat box on every shop's website. Same rules as the WhatsApp buyer assistant (src/lib/buyer-bot.ts), but it
 * needs no Meta account, no phone number and no AI: it runs inside our own app at no cost.
 *
 * The visitor is anonymous, so an order is only shown when they type the order number AND the phone number used
 * for it (the same check as the Track order page). "Talk to the seller" opens the shop owner's own WhatsApp.
 */
import type { Env, Shop } from "../types";
import { C, langOf, productList, priceOf, orderUrl, MENU_RE, PRODUCTS_RE, ORDER_RE, PAY_RE, SELLER_RE, PRICE_WORDS_RE, type BLang } from "./buyer-bot";
import { devanagariToRules, detectLang } from "../i18n/bot";
import { EXTRA, EXTRA_LANGS, LANG_NAME, nativeToRules, type ExtraLang } from "../i18n/chat-langs";
import { getAiProvider } from "../ai/provider";
import { newId } from "./id";
import { sha256Hex } from "./auth";

/** AI is a last resort: at most this many AI answers per shop per day from the chat box (cached answers are free). */
export const WEB_AI_DAILY_CAP = 40;

const rupees = (n: number) => "₹" + n.toLocaleString("en-IN");

const ASK: Record<BLang, { welcome: (shop: string) => string; order: string; notFound: string; seller: (link: string) => string; noSellerWa: string; menu: string }> = {
  en: {
    welcome: (s) => `Welcome to ${s}! I can tell you prices, show products and check your order.`,
    order: "Please type your order number and the phone number you used, for example: 12 9876543210",
    notFound: "I could not find that order with that phone number. Please check both and try again.",
    seller: (l) => `Chat with the shop owner on WhatsApp: ${l}`,
    noSellerWa: "The shop has not added a WhatsApp number yet. Please use the Contact page.",
    menu: "Tap a button below, or type a product name to see its price.",
  },
  hinglish: {
    welcome: (s) => `${s} me aapka swagat hai! Main price bata sakta hoon, products dikha sakta hoon aur order check kar sakta hoon.`,
    order: "Apna order number aur jis phone se order kiya wo number likhiye, jaise: 12 9876543210",
    notFound: "Is phone number ke saath ye order nahi mila. Dono number check karke dobara likhiye.",
    seller: (l) => `Dukaan wale se WhatsApp par baat kijiye: ${l}`,
    noSellerWa: "Dukaan ne abhi WhatsApp number nahi daala hai. Contact page dekhiye.",
    menu: "Neeche button dabaiye, ya product ka naam likhiye, price bata dunga.",
  },
  hi: {
    welcome: (s) => `${s} में आपका स्वागत है! मैं दाम बता सकता हूँ, प्रोडक्ट दिखा सकता हूँ और ऑर्डर देख सकता हूँ।`,
    order: "अपना ऑर्डर नंबर और जिस फ़ोन से ऑर्डर किया वो नंबर लिखिए, जैसे: 12 9876543210",
    notFound: "इस फ़ोन नंबर के साथ ये ऑर्डर नहीं मिला। दोनों नंबर जाँचकर दोबारा लिखिए।",
    seller: (l) => `दुकानदार से WhatsApp पर बात कीजिए: ${l}`,
    noSellerWa: "दुकान ने अभी WhatsApp नंबर नहीं डाला है। संपर्क पेज देखिए।",
    menu: "नीचे बटन दबाइए, या प्रोडक्ट का नाम लिखिए, दाम बता दूँगा।",
  },
};

function sellerWa(shop: Shop): string | null {
  const d = (shop.whatsapp || shop.phone || "").replace(/\D/g, "");
  if (d.length !== 10 && !(d.length === 12 && d.startsWith("91"))) return null;
  return `https://wa.me/${d.length === 10 ? "91" + d : d}?text=${encodeURIComponent(`Hi ${shop.name}, I saw your website.`)}`;
}

export type ChatLang = BLang | ExtraLang;

export async function webChatReply(env: Env, shop: Shop, input: string, base: string, uiLang?: string): Promise<{ replies: string[]; lang: ChatLang; ai?: boolean }> {
  const original = input.slice(0, 300);
  const seen = detectLang(original);
  const extra = (EXTRA_LANGS as string[]).includes(seen ?? "") ? (seen as ExtraLang) : null;
  const lang: ChatLang = extra ?? langOf(original, uiLang === "hi" ? "hi" : uiLang === "en" ? "en" : null);
  const X = extra ? EXTRA[extra] : null;
  const B = X ? ({ ...C.en, productsHead: X.productsHead, notFound: X.notFound, soldOut: X.soldOut, noProducts: X.noProducts, orderLine: X.orderLine, trackLine: X.trackLine, orderLink: X.orderLink, shopClosed: X.shopClosed, status: X.status, pay: X.pay } as typeof C.en) : C[lang as BLang];
  const A = X ? { welcome: X.welcome, order: X.order, notFound: X.orderNotFound, seller: X.seller, noSellerWa: X.noSellerWa, menu: X.menu } : ASK[lang as BLang];
  const text = devanagariToRules(nativeToRules(original)).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  if (shop.status === "suspended" || shop.status === "expired") return { replies: [B.shopClosed], lang };
  if (!text || MENU_RE.test(text) && text.split(" ").length <= 2) return { replies: [A.welcome(shop.name), A.menu], lang };

  // "12 9876543210": order number + phone.
  const op = text.match(/\b(\d{1,7})\b.*?\b(\d{10})\b/) ?? text.match(/\b(\d{10})\b.*?\b(\d{1,7})\b/);
  if (op) {
    const [a, b2] = [op[1]!, op[2]!];
    const number = Number(a.length === 10 ? b2 : a), phone = a.length === 10 ? a : b2;
    const o = await env.DB.prepare("SELECT number, status, payment_status, payment_method, total, courier, tracking_id FROM orders WHERE shop_id = ? AND number = ? AND substr(buyer_phone, -10) = ?")
      .bind(shop.id, number, phone).first<{ number: number; status: string; payment_status: string; payment_method: string; total: number; courier: string | null; tracking_id: string | null }>();
    if (!o) return { replies: [A.notFound], lang };
    const pay = o.payment_method === "cod" ? B.pay.cod : B.pay[o.payment_status] ?? o.payment_status;
    let line = B.orderLine(o.number, B.status[o.status] ?? o.status, pay ?? "", rupees(o.total));
    if (o.tracking_id) line += `\n${B.trackLine(o.courier ?? "-", o.tracking_id)}`;
    line += `\n${B.orderLink} ${await orderUrl(env, base, shop, o.number)}`;
    return { replies: [line], lang };
  }
  if (ORDER_RE.test(text) || PAY_RE.test(text)) return { replies: [A.order], lang };
  if (SELLER_RE.test(text)) {
    const wa = sellerWa(shop);
    return { replies: [wa ? A.seller(wa) : A.noSellerWa], lang };
  }
  if (PRODUCTS_RE.test(text)) return { replies: [await productList(env, shop, base, B, B.productsHead(shop.name))], lang };
  const rest = text.replace(MENU_RE, "").replace(PRICE_WORDS_RE, " ").replace(/\s+/g, " ").trim();
  if (!rest) return { replies: [A.welcome(shop.name), A.menu], lang };
  // A product name (or part of one) answers with its price, free.
  if (await anyProductMatches(env, shop.id, rest)) return { replies: [await priceOf(env, shop, base, B, rest)], lang };
  // A real question that nothing above understood: cached AI answer, then the AI itself (capped per shop per day).
  if (rest.split(" ").length >= 3) {
    const ai = await aiAnswer(env, shop, original, lang);
    if (ai) return { replies: [ai], lang, ai: true };
  }
  return { replies: [await priceOf(env, shop, base, B, rest)], lang };
}

async function anyProductMatches(env: Env, shopId: string, rest: string): Promise<boolean> {
  const words = rest.split(" ").filter((w) => w.length >= 3).slice(0, 6);
  if (!words.length) return false;
  const like = words.map(() => "LOWER(name) LIKE ?").join(" OR ");
  const r = await env.DB.prepare(`SELECT 1 x FROM products WHERE shop_id = ? AND active = 1 AND (${like}) LIMIT 1`).bind(shopId, ...words.map((w) => `%${w}%`)).first();
  return !!r;
}

/** Facts the AI may use: the shop's own public details and product names and prices. Never order or buyer data. */
async function shopFacts(env: Env, shop: Shop): Promise<string> {
  const { results } = await env.DB.prepare("SELECT name, price, mrp, category, stock, sold_out FROM products WHERE shop_id = ? AND active = 1 ORDER BY created_at DESC LIMIT 40").bind(shop.id).all<{ name: string; price: number; mrp: number | null; category: string | null; stock: number; sold_out: number }>();
  return [
    `Shop: ${shop.name}${shop.tagline ? ` (${shop.tagline})` : ""}`,
    shop.address ? `Address: ${shop.address}` : "",
    "Payment: UPI to the shop (QR on the order page) or cash on delivery. Delivery across India by courier with a tracking ID; the delivery charge is confirmed before dispatch.",
    "Orders: add to cart on the website and check out. Order status: Track order page or this chat with order number and phone.",
    "Products:",
    ...results.map((p) => `- ${p.name}: Rs ${p.price}${p.mrp && p.mrp > p.price ? ` (MRP ${p.mrp})` : ""}${p.category ? `, ${p.category}` : ""}${p.sold_out || p.stock <= 0 ? ", sold out" : ""}`),
  ].filter(Boolean).join("\n");
}

async function aiAnswer(env: Env, shop: Shop, question: string, lang: ChatLang): Promise<string | null> {
  const norm = question.toLowerCase().replace(/\d/g, "#").replace(/[^\p{L}#\s]/gu, " ").replace(/\s+/g, " ").trim();
  const key = (await sha256Hex(norm)).slice(0, 32);
  const cached = await env.DB.prepare("SELECT answer FROM ai_cache WHERE shop_id = ? AND key = ? AND lang = ? AND at > ?").bind(shop.id, key, lang, new Date(Date.now() - 7 * 86400_000).toISOString()).first<{ answer: string }>();
  if (cached) {
    await env.DB.prepare("UPDATE ai_cache SET hits = hits + 1 WHERE shop_id = ? AND key = ? AND lang = ?").bind(shop.id, key, lang).run();
    return cached.answer;
  }
  const ai = getAiProvider(env);
  if (ai.name === "stub") return null;
  const day = new Date().toISOString().slice(0, 10);
  const used = (await env.DB.prepare("SELECT COALESCE(SUM(ai_calls),0) n FROM bot_usage WHERE shop_id = ? AND day = ?").bind(shop.id, day).first<{ n: number }>())?.n ?? 0;
  if (used >= WEB_AI_DAILY_CAP) return null;
  try {
    const { text, usage } = await ai.answerShop(question, await shopFacts(env, shop), LANG_NAME[lang] ?? "the customer's language");
    await env.DB.prepare("INSERT INTO bot_usage (id, shop_id, day, ai_calls, input_tokens, output_tokens, est_cost_paise) VALUES (?,?,?,1,?,?,0)").bind(newId(), shop.id, day, usage.inputTokens, usage.outputTokens).run();
    if (!text) return null;
    await env.DB.prepare("INSERT INTO ai_cache (shop_id, key, lang, answer, at) VALUES (?,?,?,?,?) ON CONFLICT(shop_id, key, lang) DO UPDATE SET answer = excluded.answer, at = excluded.at").bind(shop.id, key, lang, text, new Date().toISOString()).run();
    return text;
  } catch (e) {
    console.error("web chat ai failed", (e as Error).message);
    return null;
  }
}
