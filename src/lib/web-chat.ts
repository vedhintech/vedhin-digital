/**
 * Free chat box on every shop's website. Same rules as the WhatsApp buyer assistant (src/lib/buyer-bot.ts), but it
 * needs no Meta account, no phone number and no AI: it runs inside our own app at no cost.
 *
 * The visitor is anonymous, so an order is only shown when they type the order number AND the phone number used
 * for it (the same check as the Track order page). "Talk to the seller" opens the shop owner's own WhatsApp.
 */
import type { Env, Shop } from "../types";
import { C, langOf, productList, priceOf, orderUrl, MENU_RE, PRODUCTS_RE, ORDER_RE, PAY_RE, SELLER_RE, PRICE_WORDS_RE, type BLang } from "./buyer-bot";
import { devanagariToRules } from "../i18n/bot";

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

export async function webChatReply(env: Env, shop: Shop, input: string, base: string, uiLang?: string): Promise<{ replies: string[]; lang: BLang }> {
  const original = input.slice(0, 300);
  const lang: BLang = langOf(original, uiLang === "hi" ? "hi" : uiLang === "en" ? "en" : null);
  const B = C[lang];
  const A = ASK[lang];
  const text = devanagariToRules(original).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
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
  return { replies: [await priceOf(env, shop, base, B, rest)], lang };
}
