/**
 * Buyer assistant on the platform WhatsApp number.
 *
 * A buyer reaches it from the shop's "Ask on WhatsApp" button, which pre-fills "Hi #<shop-slug>". From then on the
 * buyer's number is tied to that shop (buyer_chats). Everything here is rules only: no AI call, so a busy shop costs
 * nothing extra. Buyer phone numbers and addresses never leave our database.
 *
 * What a buyer can do: see products and prices, ask the price of one item, check their order status, get the payment
 * link with UPI QR, send a 12-digit UTR or a payment screenshot, and ask for the seller to call back.
 */
import type { Env, Shop } from "../types";
import type { Incoming } from "./wa";
import { newId } from "./id";
import { fetchMedia } from "./wa";
import { sniffImage } from "./seller";
import { trackKey } from "./order-key";
import { email, whatsappText } from "./notify";
import { detectLang, devanagariToRules } from "../i18n/bot";

export type BLang = "en" | "hinglish" | "hi";
export const BUYER_LIMITS = { messagesPerShopPerDay: 400, messagesPerBuyerPerDay: 40, productsListed: 8, sessionDays: 30 };

const SHOP_COLS = "id, slug, name, tagline, category, status, expires_at, plan, template_id, theme_json, logo_url, phone, whatsapp, email, maps_url, address, instagram, facebook, youtube, upi_id, upi_qr_url";
const nowIso = () => new Date().toISOString();
const today = () => nowIso().slice(0, 10);
const rupees = (n: number) => "₹" + n.toLocaleString("en-IN");

interface Catalog {
  welcome: (shop: string) => string;
  menu: string;
  noProducts: string;
  productsHead: (shop: string) => string;
  notFound: (q: string) => string;
  soldOut: string;
  noOrders: string;
  orderLine: (n: number, status: string, pay: string, total: string) => string;
  trackLine: (courier: string, id: string) => string;
  orderLink: string;
  payHead: (n: number, total: string) => string;
  payNoUpi: string;
  noPending: string;
  utrSaved: (n: number) => string;
  utrDuplicate: string;
  shotSaved: (n: number) => string;
  shotFailed: string;
  sellerAsked: string;
  stopped: string;
  limit: string;
  shopClosed: string;
  status: Record<string, string>;
  pay: Record<string, string>;
}

const STATUS_EN = { placed: "Order received", confirmed: "Confirmed", packed: "Packed", dispatched: "Dispatched", delivered: "Delivered", cancelled: "Cancelled", returned: "Returned" };
const PAY_EN = { pending: "payment pending", proof_uploaded: "payment proof sent, seller checking", confirmed: "paid", rejected: "payment not found, please check", cod: "cash on delivery" };

export const C: Record<BLang, Catalog> = {
  en: {
    welcome: (s) => `Welcome to ${s}! I am the shop's WhatsApp assistant.`,
    menu: "Reply with a number:\n1 See products and prices\n2 My order status\n3 How to pay\n4 Talk to the seller\nOr just type a product name to see its price.",
    noProducts: "The seller is adding products right now. Please check again soon.",
    productsHead: (s) => `Products at ${s}:`,
    notFound: (q) => `I could not find "${q}". Here is what we have:`,
    soldOut: "sold out",
    noOrders: "I could not find an order from this number. If you used another number, please write the order number, for example: order 12",
    orderLine: (n, st, pay, t) => `Order #${n}: ${st}, ${pay}. Total ${t}.`,
    trackLine: (c, id) => `Courier: ${c}, tracking ID ${id}`,
    orderLink: "Full details:",
    payHead: (n, t) => `To pay for order #${n} (${t}), open this link and scan the QR with any UPI app:`,
    payNoUpi: "The seller will share payment details with you. I have told them.",
    noPending: "You have no order waiting for payment right now.",
    utrSaved: (n) => `Thank you! I saved this UTR for order #${n}. The seller will check the bank and confirm.`,
    utrDuplicate: "This UTR is already used for another order. Please check the number.",
    shotSaved: (n) => `Thank you, I got your payment screenshot for order #${n}. The seller will check and confirm. If you can, also type the 12-digit UTR from the screenshot.`,
    shotFailed: "I could not save that picture. Please type the 12-digit UTR from your payment screen instead.",
    sellerAsked: "I have told the seller. They will message you here soon.",
    stopped: "Okay, you will not get any more messages from this shop's assistant.",
    limit: "Too many messages today. The seller will reply to you directly.",
    shopClosed: "This shop is not taking orders right now.",
    status: STATUS_EN,
    pay: PAY_EN,
  },
  hinglish: {
    welcome: (s) => `${s} me aapka swagat hai! Main dukaan ka WhatsApp assistant hoon.`,
    menu: "Number likh kar bhejiye:\n1 Products aur price dekhein\n2 Mere order ka status\n3 Payment kaise karein\n4 Seller se baat karein\nYa kisi product ka naam likhiye, price bata dunga.",
    noProducts: "Seller abhi products daal rahe hain. Thodi der baad dekhiye.",
    productsHead: (s) => `${s} ke products:`,
    notFound: (q) => `"${q}" nahi mila. Ye products hain:`,
    soldOut: "sold out",
    noOrders: "Is number se koi order nahi mila. Kisi aur number se kiya ho to order number likhiye, jaise: order 12",
    orderLine: (n, st, pay, t) => `Order #${n}: ${st}, ${pay}. Total ${t}.`,
    trackLine: (c, id) => `Courier: ${c}, tracking ID ${id}`,
    orderLink: "Poori jaankari:",
    payHead: (n, t) => `Order #${n} (${t}) ka payment karne ke liye ye link kholiye aur kisi bhi UPI app se QR scan kijiye:`,
    payNoUpi: "Seller aapko payment ki jaankari bhejenge. Maine unhe bata diya hai.",
    noPending: "Abhi aapka koi order payment ke liye baaki nahi hai.",
    utrSaved: (n) => `Dhanyavaad! Order #${n} ke liye ye UTR save kar liya. Seller bank check karke confirm karenge.`,
    utrDuplicate: "Ye UTR pehle hi kisi aur order me laga hai. Number check kar lijiye.",
    shotSaved: (n) => `Dhanyavaad, order #${n} ka payment screenshot mil gaya. Seller check karke confirm karenge. Ho sake to screenshot wala 12 ank ka UTR bhi likh dijiye.`,
    shotFailed: "Photo save nahi ho payi. Payment screen ka 12 ank ka UTR likh kar bhejiye.",
    sellerAsked: "Seller ko bata diya hai. Wo jaldi yahin aapko message karenge.",
    stopped: "Theek hai, ab is dukaan ke assistant se aapko message nahi aayenge.",
    limit: "Aaj bahut message ho gaye. Seller aapko seedha jawab denge.",
    shopClosed: "Ye dukaan abhi order nahi le rahi hai.",
    status: { placed: "Order mil gaya", confirmed: "Confirm ho gaya", packed: "Pack ho gaya", dispatched: "Bhej diya gaya", delivered: "Pahunch gaya", cancelled: "Cancel", returned: "Wapas" },
    pay: { pending: "payment baaki", proof_uploaded: "payment proof mila, seller check kar rahe hain", confirmed: "payment ho gaya", rejected: "payment nahi mila, check kijiye", cod: "delivery par cash" },
  },
  hi: {
    welcome: (s) => `${s} में आपका स्वागत है! मैं दुकान का WhatsApp सहायक हूँ।`,
    menu: "नंबर लिखकर भेजिए:\n1 प्रोडक्ट और दाम देखें\n2 मेरे ऑर्डर का स्टेटस\n3 पेमेंट कैसे करें\n4 सेलर से बात करें\nया किसी प्रोडक्ट का नाम लिखिए, दाम बता दूँगा।",
    noProducts: "सेलर अभी प्रोडक्ट डाल रहे हैं। थोड़ी देर बाद देखिए।",
    productsHead: (s) => `${s} के प्रोडक्ट:`,
    notFound: (q) => `"${q}" नहीं मिला। ये प्रोडक्ट हैं:`,
    soldOut: "स्टॉक खत्म",
    noOrders: "इस नंबर से कोई ऑर्डर नहीं मिला। किसी और नंबर से किया हो तो ऑर्डर नंबर लिखिए, जैसे: order 12",
    orderLine: (n, st, pay, t) => `ऑर्डर #${n}: ${st}, ${pay}। कुल ${t}।`,
    trackLine: (c, id) => `कूरियर: ${c}, ट्रैकिंग ID ${id}`,
    orderLink: "पूरी जानकारी:",
    payHead: (n, t) => `ऑर्डर #${n} (${t}) का पेमेंट करने के लिए ये लिंक खोलिए और किसी भी UPI ऐप से QR स्कैन कीजिए:`,
    payNoUpi: "सेलर आपको पेमेंट की जानकारी भेजेंगे। मैंने उन्हें बता दिया है।",
    noPending: "अभी आपका कोई ऑर्डर पेमेंट के लिए बाकी नहीं है।",
    utrSaved: (n) => `धन्यवाद! ऑर्डर #${n} के लिए ये UTR सेव कर लिया। सेलर बैंक देखकर कन्फ़र्म करेंगे।`,
    utrDuplicate: "ये UTR पहले से किसी और ऑर्डर में लगा है। नंबर जाँच लीजिए।",
    shotSaved: (n) => `धन्यवाद, ऑर्डर #${n} का पेमेंट स्क्रीनशॉट मिल गया। सेलर देखकर कन्फ़र्म करेंगे। हो सके तो स्क्रीनशॉट वाला 12 अंकों का UTR भी लिख दीजिए।`,
    shotFailed: "फ़ोटो सेव नहीं हो पाई। पेमेंट स्क्रीन का 12 अंकों का UTR लिखकर भेजिए।",
    sellerAsked: "सेलर को बता दिया है। वो जल्दी यहीं आपको मैसेज करेंगे।",
    stopped: "ठीक है, अब इस दुकान के सहायक से आपको मैसेज नहीं आएँगे।",
    limit: "आज बहुत मैसेज हो गए। सेलर आपको सीधे जवाब देंगे।",
    shopClosed: "ये दुकान अभी ऑर्डर नहीं ले रही है।",
    status: { placed: "ऑर्डर मिल गया", confirmed: "कन्फ़र्म", packed: "पैक हो गया", dispatched: "भेज दिया", delivered: "पहुँच गया", cancelled: "कैंसल", returned: "वापस" },
    pay: { pending: "पेमेंट बाकी", proof_uploaded: "पेमेंट प्रूफ़ मिला, सेलर देख रहे हैं", confirmed: "पेमेंट हो गया", rejected: "पेमेंट नहीं मिला, जाँच लीजिए", cod: "डिलीवरी पर कैश" },
  },
};

/** Text the storefront pre-fills so the bot knows which shop the buyer came from. */
export const buyerGreeting = (slug: string, product?: string) => (product ? `Hi #${slug} - ${product}` : `Hi #${slug}`);

export const SHOP_TAG_RE = /#([a-z0-9][a-z0-9-]{1,60})\b/i;
export const STOP_RE = /^(stop|unsubscribe|band karo|mat bhejo|nahi chahiye|रोको|बंद करो|मत भेजो)\b/;
export const MENU_RE = /^(hi|hello|hey|hii+|namaste|namaskar|menu|start|help)\b/;
export const PRODUCTS_RE = /\b(products?|catalog(ue)?|collection|kya kya|list|dikhao|items?)\b|^1$/;
export const ORDER_RE = /\b(order|status|tracking|track|parcel|kab aayega|kahan hai|courier)\b|^2$/;
export const PAY_RE = /\b(pay|payment|upi|qr|gpay|phonepe|paytm|paisa|paise kaise)\b|^3$/;
export const SELLER_RE = /\b(seller|owner|call|baat|talk|human|insaan|bhaiya|didi)\b|^4$/;
export const PRICE_WORDS_RE = /\b(price|rate|kitna|kitne|kitni|bhav|daam|dam|cost|ka|ki|ke|hai|kya|batao|bataiye|please|pls|plz|the|of|is|what|how|much)\b/g;
const UTR_RE = /\b(\d{12})\b/;

interface BuyerOrder { id: string; number: number; status: string; payment_status: string; payment_method: string; total: number; courier: string | null; tracking_id: string | null }

export function langOf(text: string, prev: string | null): BLang {
  const l = detectLang(text);
  if (l === "hi" || l === "hinglish" || l === "en") return l;
  if (l) return "en";
  return prev === "hi" || prev === "hinglish" || prev === "en" ? prev : "hinglish";
}

async function shopBySlug(env: Env, slug: string): Promise<Shop | null> {
  return env.DB.prepare(`SELECT ${SHOP_COLS} FROM shops WHERE slug = ?`).bind(slug.toLowerCase()).first<Shop>();
}

/** Which shop is this buyer talking to? A #slug in the message wins; then their saved chat; then their latest order. */
async function resolveBuyerShop(env: Env, phone: string, text: string): Promise<{ shop: Shop; lang: string | null } | null> {
  const tag = text.match(SHOP_TAG_RE)?.[1];
  if (tag) {
    const shop = await shopBySlug(env, tag);
    if (shop) {
      await env.DB.prepare("INSERT INTO buyer_chats (phone, shop_id, lang, created_at, updated_at) VALUES (?,?,?,?,?) ON CONFLICT(phone) DO UPDATE SET shop_id = excluded.shop_id, opted_out_at = NULL, updated_at = excluded.updated_at")
        .bind(phone, shop.id, null, nowIso(), nowIso()).run();
      const row = await env.DB.prepare("SELECT lang FROM buyer_chats WHERE phone = ?").bind(phone).first<{ lang: string | null }>();
      return { shop, lang: row?.lang ?? null };
    }
  }
  const since = new Date(Date.now() - BUYER_LIMITS.sessionDays * 86400_000).toISOString();
  const saved = await env.DB.prepare("SELECT shop_id, lang, opted_out_at FROM buyer_chats WHERE phone = ? AND updated_at >= ?").bind(phone, since).first<{ shop_id: string; lang: string | null; opted_out_at: string | null }>();
  if (saved) {
    if (saved.opted_out_at) return null;
    const shop = await env.DB.prepare(`SELECT ${SHOP_COLS} FROM shops WHERE id = ?`).bind(saved.shop_id).first<Shop>();
    if (shop) return { shop, lang: saved.lang };
  }
  const o = await env.DB.prepare("SELECT shop_id FROM orders WHERE substr(buyer_phone, -10) = ? ORDER BY created_at DESC LIMIT 1").bind(phone).first<{ shop_id: string }>();
  if (o) {
    const shop = await env.DB.prepare(`SELECT ${SHOP_COLS} FROM shops WHERE id = ?`).bind(o.shop_id).first<Shop>();
    if (shop) {
      await env.DB.prepare("INSERT INTO buyer_chats (phone, shop_id, created_at, updated_at) VALUES (?,?,?,?) ON CONFLICT(phone) DO UPDATE SET shop_id = excluded.shop_id, updated_at = excluded.updated_at").bind(phone, shop.id, nowIso(), nowIso()).run();
      return { shop, lang: null };
    }
  }
  return null;
}

async function log(env: Env, shopId: string, direction: "in" | "out", body: string, waId?: string) {
  await env.DB.prepare("INSERT INTO chat_messages (id, shop_id, lead_id, at, direction, kind, body, wa_message_id) VALUES (?,?,?,?,?,?,?,?)")
    .bind(newId(), shopId, null, nowIso(), direction, direction === "in" ? "buyer" : "buyer_reply", body.slice(0, 1000), waId ?? null).run();
}

async function tellSeller(env: Env, shop: Shop, subject: string, text: string) {
  await email(env, shop.email, subject, text);
  const wa = (shop.whatsapp || shop.phone || "").replace(/\D/g, "");
  if (wa) await whatsappText(env, wa.length === 10 ? "91" + wa : wa, `${subject}\n${text}`);
}

async function buyerOrders(env: Env, shopId: string, phone: string, limit = 3): Promise<BuyerOrder[]> {
  const { results } = await env.DB.prepare("SELECT id, number, status, payment_status, payment_method, total, courier, tracking_id FROM orders WHERE shop_id = ? AND substr(buyer_phone, -10) = ? ORDER BY created_at DESC LIMIT ?")
    .bind(shopId, phone, limit).all<BuyerOrder>();
  return results;
}
async function pendingUpiOrder(env: Env, shopId: string, phone: string): Promise<BuyerOrder | null> {
  return env.DB.prepare("SELECT id, number, status, payment_status, payment_method, total, courier, tracking_id FROM orders WHERE shop_id = ? AND substr(buyer_phone, -10) = ? AND payment_method = 'upi_manual' AND payment_status IN ('pending','rejected','proof_uploaded') AND status NOT IN ('cancelled','returned') ORDER BY created_at DESC LIMIT 1")
    .bind(shopId, phone).first<BuyerOrder>();
}
export async function orderUrl(env: Env, base: string, shop: Shop, n: number) {
  return `${base}/s/${shop.slug}/order/${n}?k=${await trackKey(env, shop.id, n)}`;
}

export async function productList(env: Env, shop: Shop, base: string, B: Catalog, head: string): Promise<string> {
  const { results } = await env.DB.prepare("SELECT id, name, price, sold_out, stock FROM products WHERE shop_id = ? AND active = 1 ORDER BY sold_out ASC, created_at DESC LIMIT ?")
    .bind(shop.id, BUYER_LIMITS.productsListed).all<{ id: string; name: string; price: number; sold_out: number; stock: number }>();
  if (!results.length) return B.noProducts;
  const lines = results.map((p) => `- ${p.name}: ${rupees(p.price)}${p.sold_out || p.stock <= 0 ? ` (${B.soldOut})` : ""}`);
  return `${head}\n${lines.join("\n")}\n${base}/s/${shop.slug}`;
}

export async function priceOf(env: Env, shop: Shop, base: string, B: Catalog, q: string): Promise<string> {
  const words = q.split(/\s+/).filter((w) => w.length > 1);
  const { results } = await env.DB.prepare("SELECT id, name, price, mrp, sold_out, stock FROM products WHERE shop_id = ? AND active = 1").bind(shop.id).all<{ id: string; name: string; price: number; mrp: number | null; sold_out: number; stock: number }>();
  const hits = results.filter((p) => words.every((w) => p.name.toLowerCase().includes(w))).slice(0, 5);
  if (!hits.length) return productList(env, shop, base, B, B.notFound(q));
  return hits.map((p) => `${p.name}: ${rupees(p.price)}${p.mrp && p.mrp > p.price ? ` (MRP ${rupees(p.mrp)})` : ""}${p.sold_out || p.stock <= 0 ? ` (${B.soldOut})` : ""}\n${base}/s/${shop.slug}/p/${p.id}`).join("\n\n");
}

async function saveScreenshot(env: Env, shop: Shop, order: BuyerOrder, mediaId: string | undefined): Promise<boolean> {
  if (!env.MEDIA || !mediaId) return false;
  const media = await fetchMedia(env, mediaId, "image");
  if (!media) return false;
  const ext = sniffImage(new Uint8Array(media.bytes));
  if (!ext) return false;
  const key = `shops/${shop.id}/payments/${order.number}-${newId()}.${ext}`;
  await env.MEDIA.put(key, media.bytes, { httpMetadata: { contentType: ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg" } });
  await env.DB.prepare("UPDATE orders SET payment_proof_url = ?, payment_status = 'proof_uploaded' WHERE id = ? AND shop_id = ? AND payment_status IN ('pending','rejected','proof_uploaded')").bind(`/media/${key}`, order.id, shop.id).run();
  await env.DB.prepare("INSERT INTO order_events (id, order_id, shop_id, at, type, detail) VALUES (?,?,?,?,?,?)").bind(newId(), order.id, shop.id, nowIso(), "proof", "screenshot via WhatsApp").run();
  return true;
}

/**
 * Handle a message from a number that is not a seller or lead. Returns null when the number is not a buyer of any
 * shop, so the caller can fall back to its default answer.
 */
export async function handleBuyer(env: Env, msg: Incoming, baseUrl: string): Promise<string[] | null> {
  const phone = msg.from.replace(/\D/g, "").slice(-10);
  const original = msg.text ?? "";
  const found = await resolveBuyerShop(env, phone, original);
  if (!found) return null;
  const { shop } = found;
  const lang = msg.type === "text" ? langOf(original, found.lang) : (found.lang as BLang) || "hinglish";
  const B = C[lang];
  await env.DB.prepare("UPDATE buyer_chats SET lang = ?, updated_at = ? WHERE phone = ?").bind(lang, nowIso(), phone).run();

  // Cost and abuse caps (per shop and per buyer, per day). Checked before logging this message.
  const shopCount = (await env.DB.prepare("SELECT COUNT(*) n FROM chat_messages WHERE shop_id = ? AND kind = 'buyer' AND substr(at,1,10) = ?").bind(shop.id, today()).first<{ n: number }>())?.n ?? 0;
  await log(env, shop.id, "in", `…${phone.slice(-4)}: ${original}`, msg.id);
  const mine = (await env.DB.prepare("SELECT COUNT(*) n FROM chat_messages WHERE shop_id = ? AND kind = 'buyer' AND substr(at,1,10) = ? AND body LIKE ?").bind(shop.id, today(), `…${phone.slice(-4)}:%`).first<{ n: number }>())?.n ?? 0;
  if (shopCount >= BUYER_LIMITS.messagesPerShopPerDay || mine > BUYER_LIMITS.messagesPerBuyerPerDay) return [B.limit];

  const replies = await route(env, shop, phone, msg, original, baseUrl, B);
  for (const r of replies) await log(env, shop.id, "out", r);
  return replies;
}

async function route(env: Env, shop: Shop, phone: string, msg: Incoming, original: string, base: string, B: Catalog): Promise<string[]> {
  const text = devanagariToRules(original).toLowerCase().replace(SHOP_TAG_RE, " ").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

  if (msg.type === "text" && STOP_RE.test(text)) {
    await env.DB.prepare("UPDATE buyer_chats SET opted_out_at = ? WHERE phone = ?").bind(nowIso(), phone).run();
    return [B.stopped];
  }
  if (shop.status === "suspended" || shop.status === "expired") return [B.shopClosed];

  // Payment screenshot.
  if (msg.type === "image") {
    const order = await pendingUpiOrder(env, shop.id, phone);
    if (!order) return [B.noPending, B.menu];
    const ok = await saveScreenshot(env, shop, order, msg.mediaId);
    await tellSeller(env, shop, `Order #${order.number}: payment screenshot`, `The buyer sent a payment screenshot on WhatsApp for ₹${order.total}. Check your bank, then confirm the payment in the portal.`);
    return [ok ? B.shotSaved(order.number) : B.shotFailed];
  }
  if (msg.type !== "text") return [B.welcome(shop.name), B.menu];

  // A 12-digit UTR typed in.
  const utr = original.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x0966)).match(UTR_RE)?.[1];
  if (utr) {
    const order = await pendingUpiOrder(env, shop.id, phone);
    if (!order) return [B.noPending];
    const dup = await env.DB.prepare("SELECT 1 x FROM orders WHERE shop_id = ? AND utr = ? AND id != ?").bind(shop.id, utr, order.id).first();
    if (dup) return [B.utrDuplicate];
    await env.DB.prepare("UPDATE orders SET utr = ?, payment_status = 'proof_uploaded' WHERE id = ? AND shop_id = ? AND payment_status IN ('pending','rejected','proof_uploaded')").bind(utr, order.id, shop.id).run();
    await env.DB.prepare("INSERT INTO order_events (id, order_id, shop_id, at, type, detail) VALUES (?,?,?,?,?,?)").bind(newId(), order.id, shop.id, nowIso(), "proof", utr).run();
    await tellSeller(env, shop, `Order #${order.number}: UTR received`, `UTR ${utr}, ₹${order.total} (sent on WhatsApp). Check your bank, then confirm the payment in the portal.`);
    return [B.utrSaved(order.number)];
  }

  // "order 12" or order status.
  const numbered = text.match(/\border\s*(?:no|number)?\s*(\d{1,7})\b/)?.[1];
  if (numbered || ORDER_RE.test(text)) {
    let orders = await buyerOrders(env, shop.id, phone);
    // A typed order number is only shown when it was placed from this phone (nobody can read someone else's order).
    if (numbered) orders = orders.filter((o) => o.number === Number(numbered));
    if (!orders.length) return [B.noOrders];
    const out: string[] = [];
    for (const o of orders) {
      const pay = o.payment_method === "cod" ? B.pay.cod : B.pay[o.payment_status] ?? o.payment_status;
      let line = B.orderLine(o.number, B.status[o.status] ?? o.status, pay ?? "", rupees(o.total));
      if (o.tracking_id) line += `\n${B.trackLine(o.courier ?? "-", o.tracking_id)}`;
      line += `\n${B.orderLink} ${await orderUrl(env, base, shop, o.number)}`;
      out.push(line);
    }
    return [out.join("\n\n")];
  }

  if (PAY_RE.test(text)) {
    const order = await pendingUpiOrder(env, shop.id, phone);
    if (!order) return [B.noPending, await productList(env, shop, base, B, B.productsHead(shop.name))];
    if (!shop.upi_id) {
      await tellSeller(env, shop, `Order #${order.number}: buyer asks how to pay`, `Your shop has no UPI ID saved. Please add it in the portal and send payment details to the buyer.`);
      return [B.payNoUpi];
    }
    return [`${B.payHead(order.number, rupees(order.total))}\n${await orderUrl(env, base, shop, order.number)}\nUPI ID: ${shop.upi_id}`];
  }

  if (SELLER_RE.test(text)) {
    await tellSeller(env, shop, "A buyer wants to talk to you", `WhatsApp: +91${phone}. Message: "${original.slice(0, 200)}"`);
    return [B.sellerAsked];
  }

  if (PRODUCTS_RE.test(text)) return [await productList(env, shop, base, B, B.productsHead(shop.name))];

  // Greeting or the first message from the shop's button ("Hi #slug" or "Hi #slug - <product>").
  const rest = text.replace(MENU_RE, "").replace(PRICE_WORDS_RE, " ").replace(/\s+/g, " ").trim();
  if (!rest) return [B.welcome(shop.name), B.menu];
  // Anything else is read as a product name: "kurti kitne ki hai", "price of jhumka".
  return [await priceOf(env, shop, base, B, rest)];
}
