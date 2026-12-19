/**
 * Seller assistant ("Vedhin assistant") in the seller portal: a guided chat that lets a shop owner add and change
 * products without filling forms. It never invents product details: every field comes from the owner's own answer,
 * and nothing goes on the site until the owner says yes to the final summary.
 *
 * Zero AI calls: steps, numbers and commands are matched with rules (Hindi, Hinglish and English words).
 * State (current step, draft, last messages) is kept per shop in seller_chat.
 */
import type { Env, Shop } from "../types";
import { newId } from "./id";
import { PRODUCT_LIMIT } from "./seller";

export type Step = "idle" | "photo" | "name" | "price" | "mrp" | "size" | "stock" | "category" | "desc" | "confirm" | "pick";
export interface Draft { name?: string; price?: number; mrp?: number | null; size?: string; stock?: number; category?: string; desc?: string; image?: string | null }
export interface Msg { me: boolean; text: string; image?: string | null }
export interface State { step: Step; draft: Draft; back?: boolean; lang: "hi" | "en"; log: Msg[]; pending?: { kind: "price" | "stock" | "soldout" | "remove"; value?: number; ids: string[] } }
export interface Turn { text?: string; image?: string | null }
export interface Out { state: State; quick: string[] }

const fresh = (lang: "hi" | "en" = "hi"): State => ({ step: "idle", draft: {}, lang, log: [] });

/** Owner's words, in both languages. Quick-reply buttons send exactly these labels. */
export const Q = {
  hi: { add: "नया प्रोडक्ट जोड़ें", list: "मेरे प्रोडक्ट", orders: "आज के ऑर्डर", help: "मदद", skip: "छोड़ें", yes: "हाँ, साइट पर डालें", no: "रद्द करें", editName: "नाम बदलें", editPrice: "दाम बदलें", editStock: "स्टॉक बदलें", editPhoto: "फ़ोटो बदलें", confirmYes: "हाँ", confirmNo: "नहीं" },
  en: { add: "Add a product", list: "My products", orders: "Today's orders", help: "Help", skip: "Skip", yes: "Yes, put it on the site", no: "Cancel", editName: "Change name", editPrice: "Change price", editStock: "Change stock", editPhoto: "Change photo", confirmYes: "Yes", confirmNo: "No" },
} as const;

const S = {
  hi: {
    hello: "नमस्ते! मैं Vedhin असिस्टेंट हूँ। मैं आपकी दुकान में प्रोडक्ट जोड़ने, दाम या स्टॉक बदलने में मदद करता हूँ। नीचे से चुनें या लिखें, जैसे \"नया प्रोडक्ट\" या \"झुमका का दाम 499\"।",
    photo: "प्रोडक्ट की फ़ोटो भेजें (नीचे 📷 से चुनें)। फ़ोटो बाद में देनी हो तो \"छोड़ें\" दबाएँ।",
    photoOk: "फ़ोटो मिल गई।",
    name: "प्रोडक्ट का नाम क्या है? जैसे: कुंदन झुमका",
    nameBad: "नाम 2 से 80 अक्षरों का लिखें।",
    price: "बेचने का दाम कितना है? सिर्फ़ रुपये लिखें, जैसे 499",
    priceBad: "दाम सिर्फ़ अंकों में लिखें, जैसे 499 (1 से 5,00,000 तक)।",
    mrp: "MRP या पुराना दाम है? (जैसे 799) ग्राहक को छूट दिखेगी। न हो तो \"छोड़ें\"।",
    mrpBad: "MRP बेचने के दाम से ज़्यादा होना चाहिए, या \"छोड़ें\" दबाएँ।",
    size: "साइज़, रंग या वैरायटी? (जैसे: फ़्री साइज़, गोल्डन) न हो तो \"छोड़ें\"।",
    stock: "आपके पास कितने पीस हैं? अंक लिखें, जैसे 5",
    stockBad: "स्टॉक 0 से 9999 के बीच अंक में लिखें।",
    category: "किस कैटेगरी में डालें? नीचे से चुनें या नया नाम लिखें। न हो तो \"छोड़ें\"।",
    desc: "दो-तीन लाइन में प्रोडक्ट के बारे में लिखें (मटीरियल, खासियत)। न हो तो \"छोड़ें\"।",
    summary: "यह प्रोडक्ट ऐसा दिखेगा:",
    ask: "क्या इसे साइट पर डाल दूँ?",
    added: "हो गया! \"{name}\" अब आपकी साइट पर है। और जोड़ना है तो \"नया प्रोडक्ट\" दबाएँ।",
    cancelled: "ठीक है, यह प्रोडक्ट नहीं डाला। कुछ और करना हो तो बताइए।",
    limit: "आपके प्लान में {n} प्रोडक्ट तक जुड़ सकते हैं। ज़्यादा के लिए Vedhin से बात करें।",
    none: "आपकी दुकान में अभी कोई प्रोडक्ट नहीं है। \"नया प्रोडक्ट जोड़ें\" दबाएँ।",
    list: "आपके प्रोडक्ट:",
    notFound: "\"{q}\" नाम का प्रोडक्ट नहीं मिला। \"मेरे प्रोडक्ट\" दबाकर सही नाम देखें।",
    many: "कई प्रोडक्ट मिलते हैं, कौन-सा? पूरा नाम लिखें:",
    confirmPrice: "\"{name}\" का दाम {old} से {new} कर दूँ?",
    confirmStock: "\"{name}\" का स्टॉक {new} कर दूँ?",
    confirmSold: "\"{name}\" को \"बिक गया\" दिखा दूँ?",
    confirmRemove: "\"{name}\" को साइट से हटा दूँ? (बाद में फिर से जोड़ सकते हैं)",
    done: "हो गया, साइट पर बदल गया।",
    notDone: "ठीक है, कुछ नहीं बदला।",
    noOrders: "आज अभी कोई नया ऑर्डर नहीं आया।",
    orders: "आज के ऑर्डर:",
    unknown: "मैं यह नहीं समझ पाया। आप ये कर सकते हैं: \"नया प्रोडक्ट\", \"झुमका का दाम 499\", \"झुमका स्टॉक 5\", \"झुमका बिक गया\", \"मेरे प्रोडक्ट\", \"आज के ऑर्डर\"। या \"मदद\" लिखें।",
    help: "मैं इनमें मदद कर सकता हूँ:\n• नया प्रोडक्ट: फ़ोटो, नाम, दाम एक-एक करके पूछूँगा\n• दाम बदलना: \"झुमका का दाम 499\"\n• स्टॉक: \"झुमका स्टॉक 5\"\n• बिक गया: \"झुमका बिक गया\"\n• हटाना: \"झुमका हटाओ\"\n• लोगो, रंग, UPI, पता: \"Shop\" टैब में\n• पेमेंट आया है या नहीं: \"Orders\" टैब में ऑर्डर खोलें\nकुछ और चाहिए तो Vedhin टीम से WhatsApp पर बात करें।",
    faqUpi: "UPI ID बदलने के लिए नीचे \"Shop\" टैब खोलें, UPI ID भरें और Save दबाएँ। ग्राहक के ऑर्डर पेज पर उसी का QR बनेगा।",
    faqLogo: "लोगो, रंग और ऊपर की लाइन बदलने के लिए \"Shop\" टैब में \"Design\" देखें।",
    faqShip: "ऑर्डर भेजने पर \"Orders\" टैब में ऑर्डर खोलें, कूरियर चुनें और ट्रैकिंग नंबर डालें। ग्राहक को अपने ऑर्डर पेज पर दिख जाएगा।",
    faqPay: "ग्राहक UPI से सीधे आपके खाते में पेमेंट करता है। पैसे आने पर ऑर्डर खोलकर \"Money received\" दबाएँ।",
  },
  en: {
    hello: "Hello! I'm the Vedhin assistant. I can add products to your shop and change prices or stock. Pick below or type, e.g. \"new product\" or \"jhumka price 499\".",
    photo: "Send a photo of the product (use 📷 below). To add it later, tap \"Skip\".",
    photoOk: "Photo received.",
    name: "What is the product called? e.g. Kundan Jhumka",
    nameBad: "Write a name of 2 to 80 letters.",
    price: "What is the selling price? Just the rupees, e.g. 499",
    priceBad: "Write the price in digits, e.g. 499 (1 to 5,00,000).",
    mrp: "Is there an MRP or old price? (e.g. 799) Buyers will see the discount. If not, tap \"Skip\".",
    mrpBad: "The MRP must be more than the selling price, or tap \"Skip\".",
    size: "Size, colour or variant? (e.g. Free size, Golden) If not, tap \"Skip\".",
    stock: "How many pieces do you have? e.g. 5",
    stockBad: "Write the stock as a number from 0 to 9999.",
    category: "Which category? Pick below or type a new one. If not, tap \"Skip\".",
    desc: "Write two or three lines about it (material, what is special). If not, tap \"Skip\".",
    summary: "This is how the product will look:",
    ask: "Shall I put it on the site?",
    added: "Done! \"{name}\" is now on your site. Tap \"Add a product\" for the next one.",
    cancelled: "OK, this product was not added. Tell me if you need anything else.",
    limit: "Your plan allows up to {n} products. Talk to Vedhin for more.",
    none: "Your shop has no products yet. Tap \"Add a product\".",
    list: "Your products:",
    notFound: "No product called \"{q}\". Tap \"My products\" to see the names.",
    many: "More than one product matches. Which one? Type the full name:",
    confirmPrice: "Change the price of \"{name}\" from {old} to {new}?",
    confirmStock: "Set the stock of \"{name}\" to {new}?",
    confirmSold: "Show \"{name}\" as sold out?",
    confirmRemove: "Remove \"{name}\" from the site? (You can add it again later.)",
    done: "Done, the site is updated.",
    notDone: "OK, nothing changed.",
    noOrders: "No new orders today yet.",
    orders: "Today's orders:",
    unknown: "I didn't understand that. You can say: \"new product\", \"jhumka price 499\", \"jhumka stock 5\", \"jhumka sold out\", \"my products\", \"today's orders\". Or type \"help\".",
    help: "I can help with:\n• New product: I ask for the photo, name, price one by one\n• Price: \"jhumka price 499\"\n• Stock: \"jhumka stock 5\"\n• Sold out: \"jhumka sold out\"\n• Remove: \"remove jhumka\"\n• Logo, colours, UPI, address: the \"Shop\" tab\n• Payments: open the order in the \"Orders\" tab\nFor anything else, message the Vedhin team on WhatsApp.",
    faqUpi: "To change your UPI ID, open the \"Shop\" tab below, fill in the UPI ID and tap Save. Buyers get a QR for it on their order page.",
    faqLogo: "To change the logo, colours or the top line, see \"Design\" in the \"Shop\" tab.",
    faqShip: "When you send an order, open it in the \"Orders\" tab, pick the courier and type the tracking number. The buyer sees it on their order page.",
    faqPay: "Buyers pay by UPI straight into your account. When the money arrives, open the order and tap \"Money received\".",
  },
} as const;

type L = "hi" | "en";
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));
const rs = (n: number) => "₹" + n.toLocaleString("en-IN");
/** Devanagari digits and "1,299" / "₹1299" / "1299 rs" all read as 1299. */
export function numberIn(text: string): number | null {
  const t = text.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d))).replace(/(\d),(?=\d)/g, "$1");
  const m = t.match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
}
export const isSkip = (t: string) => /^\s*(skip|छोड़ें|छोड़ो|chhodo|chodo|nahi hai|नहीं है|no|na|-)\s*$/i.test(t);
const isYes = (t: string) => /^\s*(ha+n?|haa?n ji|yes|y|ok|okay|हाँ|हां|जी|haan,? .*|yes,? .*|हाँ,? .*)\s*$/i.test(t);
const isNo = (t: string) => /^\s*(no|nahi|nahin|नहीं|na|cancel|रद्द.*|cancel.*|mat)\s*$/i.test(t);
export const detectLang = (t: string, prev: L): L => (/[\u0900-\u097F]/.test(t) ? "hi" : /\b(hai|ka|ki|ko|naya|jodo|daam|dam|kitna|kya|karo|kar do|bik gaya|hatao)\b/i.test(t) ? "hi" : /^[\x00-\x7F₹]+$/.test(t) && /[a-z]{3,}/i.test(t) ? "en" : prev);

const ADD_RE = /(नया|नए|जोड़|naya|naye|jodo|jodna|add|new product|new item|upload)/i;
const LIST_RE = /(मेरे प्रोडक्ट|प्रोडक्ट लिस्ट|my products|product list|list|saare product|sare product)/i;
const ORDERS_RE = /(ऑर्डर|order)/i;
const HELP_RE = /^(help|मदद|madad|\?|menu|मेन्यू|hi|hello|नमस्ते|namaste)\b/i;
const PRICE_CMD = /(दाम|कीमत|daam|dam|price|rate|keemat)/i;
const STOCK_CMD = /(स्टॉक|stock|piece|पीस)/i;
const SOLD_CMD = /(बिक गया|बिक गए|खत्म|ख़त्म|sold ?out|bik gaya|khatam|out of stock)/i;
const REMOVE_CMD = /(हटा|हटाओ|हटा दो|delete|remove|hatao|hata do)/i;

interface ProdRow { id: string; name: string; price: number; stock: number; sold_out: number }

async function products(env: Env, shopId: string): Promise<ProdRow[]> {
  const { results } = await env.DB.prepare("SELECT id, name, price, stock, sold_out FROM products WHERE shop_id = ? AND active = 1 AND COALESCE(source,'') != 'demo' ORDER BY created_at DESC LIMIT 200").bind(shopId).all<ProdRow>();
  return results;
}
/** The product names the owner mentioned: words of the message after removing command words and numbers. */
export function matchProducts(text: string, list: ProdRow[]): ProdRow[] {
  const q = text.toLowerCase().replace(/[०-९\d₹,]+/g, " ").replace(/(का|की|के|को|दाम|कीमत|स्टॉक|पीस|बिक गया|बिक गए|खत्म|हटाओ|हटा दो|हटा|कर दो|करो|daam|dam|price|rate|stock|piece|sold ?out|bik gaya|khatam|remove|delete|hatao|hata do|ka|ki|ke|to|set|change|kar do|karo|rs|inr)/gi, " ").replace(/\s+/g, " ").trim();
  if (q.length < 2) return [];
  const exact = list.filter((p) => p.name.toLowerCase() === q);
  if (exact.length) return exact;
  const words = q.split(" ").filter((w) => w.length >= 2);
  return list.filter((p) => { const n = p.name.toLowerCase(); return n.includes(q) || (words.length > 0 && words.every((w) => n.includes(w))); });
}

function summary(l: L, d: Draft): string {
  const lab = l === "hi" ? { n: "नाम", p: "दाम", m: "MRP", s: "साइज़/वैरायटी", k: "स्टॉक", c: "कैटेगरी", d: "विवरण", f: "फ़ोटो", y: "है", none: "नहीं" } : { n: "Name", p: "Price", m: "MRP", s: "Size/variant", k: "Stock", c: "Category", d: "About", f: "Photo", y: "added", none: "none" };
  const lines = [S[l].summary, `${lab.n}: ${d.name}`, `${lab.p}: ${rs(d.price ?? 0)}${d.mrp ? ` (${lab.m} ${rs(d.mrp)})` : ""}`, d.size ? `${lab.s}: ${d.size}` : "", `${lab.k}: ${d.stock}`, d.category ? `${lab.c}: ${d.category}` : "", d.desc ? `${lab.d}: ${d.desc}` : "", `${lab.f}: ${d.image ? lab.y : lab.none}`].filter(Boolean);
  return lines.join("\n") + "\n\n" + S[l].ask;
}
const confirmQuick = (l: L) => [Q[l].yes, Q[l].editName, Q[l].editPrice, Q[l].editStock, Q[l].editPhoto, Q[l].no];
const homeQuick = (l: L) => [Q[l].add, Q[l].list, Q[l].orders, Q[l].help];

export async function loadState(env: Env, shopId: string): Promise<State> {
  const r = await env.DB.prepare("SELECT state_json FROM seller_chat WHERE shop_id = ?").bind(shopId).first<{ state_json: string }>();
  try { return r ? (JSON.parse(r.state_json) as State) : fresh(); } catch { return fresh(); }
}
export async function saveState(env: Env, shopId: string, s: State): Promise<void> {
  s.log = s.log.slice(-40);
  await env.DB.prepare("INSERT INTO seller_chat (shop_id, state_json, updated_at) VALUES (?,?,?) ON CONFLICT(shop_id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at").bind(shopId, JSON.stringify(s), new Date().toISOString()).run();
}

/** One turn of the conversation. The caller saves the photo first and passes its URL. */
export async function assistantTurn(env: Env, shop: Shop, s: State, turn: Turn): Promise<Out> {
  const text = (turn.text ?? "").trim().slice(0, 600);
  if (text) s.lang = detectLang(text, s.lang);
  const l = s.lang;
  if (text || turn.image) s.log.push({ me: true, text, image: turn.image ?? null });
  const say = (t: string) => s.log.push({ me: false, text: t });
  const go = (step: Step, prompt: string) => { s.step = step; say(prompt); };
  const afterField = (next: Step, prompt: string) => (s.back ? (s.back = false, s.step = "confirm", say(summary(l, s.draft))) : go(next, prompt));

  // Cancel from anywhere in the add flow.
  if (text && s.step !== "idle" && s.step !== "confirm" && s.step !== "pick" && (text === Q.hi.no || text === Q.en.no || /^(cancel|रद्द|band karo|बंद करो)$/i.test(text))) {
    s.step = "idle"; s.draft = {}; s.back = false; say(S[l].cancelled); return { state: s, quick: homeQuick(l) };
  }

  switch (s.step) {
    case "photo":
      if (turn.image) { s.draft.image = turn.image; say(S[l].photoOk); afterField("name", S[l].name); }
      else if (isSkip(text)) afterField("name", S[l].name);
      else say(S[l].photo);
      return { state: s, quick: (s.step as Step) === "photo" ? [Q[l].skip, Q[l].no] : (s.step as Step) === "confirm" ? confirmQuick(l) : [Q[l].no] };
    case "name":
      if (text.length < 2 || text.length > 80) say(S[l].nameBad);
      else { s.draft.name = text; afterField("price", S[l].price); }
      return { state: s, quick: (s.step as Step) === "confirm" ? confirmQuick(l) : [Q[l].no] };
    case "price": {
      const n = numberIn(text);
      if (!n || n < 1 || n > 500000) say(S[l].priceBad);
      else { s.draft.price = n; if (s.draft.mrp && s.draft.mrp <= n) s.draft.mrp = null; afterField("mrp", S[l].mrp); }
      return { state: s, quick: (s.step as Step) === "mrp" ? [Q[l].skip, Q[l].no] : (s.step as Step) === "confirm" ? confirmQuick(l) : [Q[l].no] };
    }
    case "mrp": {
      if (isSkip(text)) { s.draft.mrp = null; go("size", S[l].size); }
      else { const n = numberIn(text); if (!n || n <= (s.draft.price ?? 0) || n > 500000) say(S[l].mrpBad); else { s.draft.mrp = n; go("size", S[l].size); } }
      return { state: s, quick: [Q[l].skip, Q[l].no] };
    }
    case "size":
      s.draft.size = isSkip(text) ? "" : text.slice(0, 60);
      go("stock", S[l].stock);
      return { state: s, quick: [Q[l].no] };
    case "stock": {
      const n = numberIn(text);
      if (n === null || n < 0 || n > 9999) say(S[l].stockBad);
      else { s.draft.stock = n; afterField("category", S[l].category); }
      if ((s.step as Step) === "category") return { state: s, quick: [...(await categories(env, shop.id)).slice(0, 6), Q[l].skip] };
      return { state: s, quick: (s.step as Step) === "confirm" ? confirmQuick(l) : [Q[l].no] };
    }
    case "category":
      s.draft.category = isSkip(text) ? "" : text.slice(0, 40);
      go("desc", S[l].desc);
      return { state: s, quick: [Q[l].skip, Q[l].no] };
    case "desc":
      s.draft.desc = isSkip(text) ? "" : text.slice(0, 600);
      s.step = "confirm"; say(summary(l, s.draft));
      return { state: s, quick: confirmQuick(l) };
    case "confirm": {
      if (text === Q[l].editName || text === Q.hi.editName || text === Q.en.editName) { s.back = true; go("name", S[l].name); return { state: s, quick: [] }; }
      if (text === Q.hi.editPrice || text === Q.en.editPrice) { s.back = true; go("price", S[l].price); return { state: s, quick: [] }; }
      if (text === Q.hi.editStock || text === Q.en.editStock) { s.back = true; go("stock", S[l].stock); return { state: s, quick: [] }; }
      if (text === Q.hi.editPhoto || text === Q.en.editPhoto || turn.image) {
        if (turn.image) { s.draft.image = turn.image; say(S[l].photoOk); say(summary(l, s.draft)); return { state: s, quick: confirmQuick(l) }; }
        s.back = true; go("photo", S[l].photo); return { state: s, quick: [Q[l].skip] };
      }
      if (text === Q.hi.yes || text === Q.en.yes || isYes(text)) {
        const count = (await env.DB.prepare("SELECT COUNT(*) n FROM products WHERE shop_id = ? AND active = 1 AND COALESCE(source,'') != 'demo'").bind(shop.id).first<{ n: number }>())?.n ?? 0;
        if (count >= PRODUCT_LIMIT(shop.plan)) { s.step = "idle"; s.draft = {}; say(fill(S[l].limit, { n: PRODUCT_LIMIT(shop.plan) })); return { state: s, quick: homeQuick(l) }; }
        await createProduct(env, shop, s.draft);
        say(fill(S[l].added, { name: s.draft.name ?? "" }));
        s.step = "idle"; s.draft = {};
        return { state: s, quick: homeQuick(l) };
      }
      if (text === Q.hi.no || text === Q.en.no || isNo(text)) { s.step = "idle"; s.draft = {}; say(S[l].cancelled); return { state: s, quick: homeQuick(l) }; }
      say(S[l].ask);
      return { state: s, quick: confirmQuick(l) };
    }
    case "pick": {
      const p = s.pending;
      if (p && (text === Q.hi.confirmYes || text === Q.en.confirmYes || isYes(text))) {
        for (const id of p.ids.slice(0, 1)) {
          if (p.kind === "price") await env.DB.prepare("UPDATE products SET price = ?, mrp = CASE WHEN mrp IS NOT NULL AND mrp <= ? THEN NULL ELSE mrp END WHERE id = ? AND shop_id = ?").bind(p.value, p.value, id, shop.id).run();
          if (p.kind === "stock") await env.DB.prepare("UPDATE products SET stock = ?, sold_out = CASE WHEN ? > 0 THEN 0 ELSE sold_out END WHERE id = ? AND shop_id = ?").bind(p.value, p.value, id, shop.id).run();
          if (p.kind === "soldout") await env.DB.prepare("UPDATE products SET sold_out = 1 WHERE id = ? AND shop_id = ?").bind(id, shop.id).run();
          if (p.kind === "remove") await env.DB.prepare("UPDATE products SET active = 0 WHERE id = ? AND shop_id = ?").bind(id, shop.id).run();
        }
        say(S[l].done);
      } else say(S[l].notDone);
      s.step = "idle"; s.pending = undefined;
      return { state: s, quick: homeQuick(l) };
    }
  }

  // ---- idle: commands ----
  if (turn.image && !text) { s.draft = { image: turn.image }; say(S[l].photoOk); go("name", S[l].name); return { state: s, quick: [Q[l].no] }; }
  if (text === Q.hi.add || text === Q.en.add || (ADD_RE.test(text) && !PRICE_CMD.test(text) && !STOCK_CMD.test(text))) {
    s.draft = {}; s.back = false;
    if (turn.image) { s.draft.image = turn.image; say(S[l].photoOk); go("name", S[l].name); return { state: s, quick: [Q[l].no] }; }
    go("photo", S[l].photo); return { state: s, quick: [Q[l].skip, Q[l].no] };
  }
  if (text === Q.hi.list || text === Q.en.list || LIST_RE.test(text)) {
    const ps = await products(env, shop.id);
    say(ps.length ? [S[l].list, ...ps.slice(0, 30).map((p) => `• ${p.name}: ${rs(p.price)}, ${l === "hi" ? "स्टॉक" : "stock"} ${p.stock}${p.sold_out ? (l === "hi" ? " (बिक गया)" : " (sold out)") : ""}`)].join("\n") : S[l].none);
    return { state: s, quick: homeQuick(l) };
  }
  if (text === Q.hi.orders || text === Q.en.orders || (ORDERS_RE.test(text) && !PRICE_CMD.test(text))) {
    const since = new Date(Date.now() - 24 * 3600_000).toISOString();
    const { results } = await env.DB.prepare("SELECT number, buyer_name, total, status, payment_status FROM orders WHERE shop_id = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 20").bind(shop.id, since).all<{ number: number; buyer_name: string; total: number; status: string; payment_status: string }>();
    say(results.length ? [S[l].orders, ...results.map((o) => `• #${o.number} ${o.buyer_name}: ${rs(o.total)} (${o.status})`)].join("\n") : S[l].noOrders);
    return { state: s, quick: homeQuick(l) };
  }
  if (/\bupi\b/i.test(text)) { say(S[l].faqUpi); return { state: s, quick: homeQuick(l) }; }
  if (/(logo|लोगो|rang|रंग|colou?r|design|डिज़ाइन)/i.test(text)) { say(S[l].faqLogo); return { state: s, quick: homeQuick(l) }; }
  if (/(courier|कूरियर|tracking|ट्रैकिंग|bhej|भेज|ship|dispatch)/i.test(text)) { say(S[l].faqShip); return { state: s, quick: homeQuick(l) }; }
  if (/(payment|पेमेंट|paisa|पैसे|paise)/i.test(text)) { say(S[l].faqPay); return { state: s, quick: homeQuick(l) }; }

  const kind = SOLD_CMD.test(text) ? "soldout" : REMOVE_CMD.test(text) ? "remove" : PRICE_CMD.test(text) ? "price" : STOCK_CMD.test(text) ? "stock" : null;
  if (kind) {
    const value = numberIn(text);
    if ((kind === "price" && (!value || value > 500000)) ) { say(S[l].priceBad); return { state: s, quick: homeQuick(l) }; }
    if (kind === "stock" && (value === null || value > 9999)) { say(S[l].stockBad); return { state: s, quick: homeQuick(l) }; }
    const ps = matchProducts(text, await products(env, shop.id));
    if (!ps.length) { say(fill(S[l].notFound, { q: text.slice(0, 40) })); return { state: s, quick: homeQuick(l) }; }
    if (ps.length > 1) { say([S[l].many, ...ps.slice(0, 8).map((p) => "• " + p.name)].join("\n")); return { state: s, quick: homeQuick(l) }; }
    const p = ps[0]!;
    s.pending = { kind, value: value ?? undefined, ids: [p.id] }; s.step = "pick";
    say(kind === "price" ? fill(S[l].confirmPrice, { name: p.name, old: rs(p.price), new: rs(value!) }) : kind === "stock" ? fill(S[l].confirmStock, { name: p.name, new: value! }) : kind === "soldout" ? fill(S[l].confirmSold, { name: p.name }) : fill(S[l].confirmRemove, { name: p.name }));
    return { state: s, quick: [Q[l].confirmYes, Q[l].confirmNo] };
  }
  if (!text || HELP_RE.test(text) || text === Q.hi.help || text === Q.en.help) { say(text && !/^(hi|hello|नमस्ते|namaste)/i.test(text) ? S[l].help : S[l].hello); return { state: s, quick: homeQuick(l) }; }
  say(S[l].unknown);
  return { state: s, quick: homeQuick(l) };
}

async function categories(env: Env, shopId: string): Promise<string[]> {
  const { results } = await env.DB.prepare("SELECT DISTINCT category FROM products WHERE shop_id = ? AND active = 1 AND category IS NOT NULL AND category != '' LIMIT 12").bind(shopId).all<{ category: string }>();
  return results.map((r) => r.category);
}

/** Same rules as the product form: a real product replaces one stock demo product. */
export async function createProduct(env: Env, shop: Shop, d: Draft): Promise<string> {
  const id = newId();
  const attrs = d.size ? JSON.stringify({ size: d.size }) : "{}";
  await env.DB.prepare("INSERT INTO products (id, shop_id, name, description, category, price, mrp, stock, active, attributes_json, created_at, source) VALUES (?,?,?,?,?,?,?,?,1,?,?,'assistant')")
    .bind(id, shop.id, d.name, d.desc ?? "", d.category ?? "", d.price, d.mrp || null, d.stock ?? 0, attrs, new Date().toISOString()).run();
  if (d.image) await env.DB.prepare("INSERT INTO product_images (id, product_id, shop_id, url, sort, is_stock) VALUES (?,?,?,?,0,0)").bind(newId(), id, shop.id, d.image).run();
  await env.DB.prepare("UPDATE products SET active = 0 WHERE id = (SELECT id FROM products WHERE shop_id = ? AND source = 'demo' AND active = 1 ORDER BY created_at LIMIT 1) AND shop_id = ?").bind(shop.id, shop.id).run();
  await env.DB.prepare("INSERT INTO preview_events (id, shop_id, at, type, meta_json) VALUES (?,?,?,?,?)").bind(newId(), shop.id, new Date().toISOString(), "change", '{"what":"product_added","via":"assistant"}').run();
  return id;
}

export { fresh as freshState };
