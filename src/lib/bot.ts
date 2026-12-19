import { sniffImage } from "./seller";
import type { Env, Shop } from "../types";
import { newId } from "./id";
import { PRICING } from "../i18n/hinglish";
import { BOT_DEFAULT, LANG_NAMES, catalogFor, detectLang, devanagariToRules, hasCatalog, type BotCatalog, type BotLang } from "../i18n/bot";
import { telegram, whatsappText } from "./notify";
import { fetchMedia, type Incoming } from "./wa";
import { getAiProvider } from "../ai/provider";
import { parseTheme, sanitizeThemePatch, PALETTES } from "./theme";
import { createLoginToken, ensureSeller } from "./seller";
import { PRICE_RE } from "./scoring";
import { handleBuyer } from "./buyer-bot";

const SHOP_COLS = "id, slug, name, tagline, category, status, expires_at, plan, template_id, theme_json, logo_url, phone, whatsapp, email, maps_url, address, instagram, facebook, youtube, upi_id, upi_qr_url";
export const LIMITS = {
  previewMessagesPerDay: 80,
  paidMessagesPerDay: 100,
  previewAiPerDay: 20,
  paidAiPerDay: 30,
  freeChanges: 2,
  alertAtEdits: 7,
};

interface Ctx {
  kind: "seller" | "lead" | "unknown";
  phone: string;
  shop?: Shop;
  leadId?: string;
  sellerId?: string;
  name: string;
}
interface State { state: string; data: Record<string, unknown>; change_requests: number; edit_messages: number; lang: BotLang }

const nowIso = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);

async function resolve(env: Env, phone: string): Promise<Ctx> {
  const s = await env.DB.prepare("SELECT id, shop_id, name FROM sellers WHERE phone = ?").bind(phone).first<{ id: string; shop_id: string; name: string | null }>();
  if (s) {
    const shop = await env.DB.prepare(`SELECT ${SHOP_COLS} FROM shops WHERE id = ?`).bind(s.shop_id).first<Shop>();
    if (shop) return { kind: "seller", phone, shop, sellerId: s.id, name: s.name || "Seller" };
  }
  const l = await env.DB.prepare("SELECT id, shop_id, owner_name, business_name FROM leads WHERE phone = ? AND shop_id IS NOT NULL").bind(phone).first<{ id: string; shop_id: string; owner_name: string | null; business_name: string }>();
  if (l) {
    const shop = await env.DB.prepare(`SELECT ${SHOP_COLS} FROM shops WHERE id = ?`).bind(l.shop_id).first<Shop>();
    if (shop) return { kind: "lead", phone, shop, leadId: l.id, name: l.owner_name || "Seller" };
  }
  return { kind: "unknown", phone, name: "" };
}

async function loadState(env: Env, phone: string): Promise<State> {
  const r = await env.DB.prepare("SELECT state, data_json, change_requests, edit_messages, lang FROM bot_state WHERE phone = ?").bind(phone).first<{ state: string; data_json: string | null; change_requests: number; edit_messages: number; lang: string | null }>();
  if (!r) return { state: "menu", data: {}, change_requests: 0, edit_messages: 0, lang: BOT_DEFAULT };
  let data: Record<string, unknown> = {};
  try { data = r.data_json ? JSON.parse(r.data_json) : {}; } catch { /* reset */ }
  return { state: r.state, data, change_requests: r.change_requests ?? 0, edit_messages: r.edit_messages ?? 0, lang: (r.lang as BotLang) || BOT_DEFAULT };
}
async function saveState(env: Env, phone: string, shopId: string | undefined, st: State) {
  await env.DB.prepare("INSERT INTO bot_state (phone, shop_id, state, data_json, change_requests, edit_messages, lang, updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(phone) DO UPDATE SET shop_id=excluded.shop_id, state=excluded.state, data_json=excluded.data_json, change_requests=excluded.change_requests, edit_messages=excluded.edit_messages, lang=excluded.lang, updated_at=excluded.updated_at")
    .bind(phone, shopId ?? null, st.state, JSON.stringify(st.data), st.change_requests, st.edit_messages, st.lang, nowIso()).run();
}

async function logMsg(env: Env, ctx: Ctx, direction: "in" | "out", kind: string, body: string, waId?: string) {
  await env.DB.prepare("INSERT INTO chat_messages (id, shop_id, lead_id, at, direction, kind, body, wa_message_id) VALUES (?,?,?,?,?,?,?,?)")
    .bind(newId(), ctx.shop?.id ?? null, ctx.leadId ?? null, nowIso(), direction, kind, body.slice(0, 1000), waId ?? null).run();
}

async function event(env: Env, shopId: string, type: string, meta: object) {
  await env.DB.prepare("INSERT INTO preview_events (id, shop_id, at, type, meta_json) VALUES (?,?,?,?,?)").bind(newId(), shopId, nowIso(), type, JSON.stringify(meta)).run();
}

const siteLink = (env: Env, shop: Shop, base: string) => `${base}/s/${shop.slug}`;

function toBase64(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

function normalize(t: string): string {
  return t.toLowerCase().replace(/\s+/g, " ").trim();
}

// STOP in English, Hinglish and the main Indian scripts. "nahi chahiye" only counts when it is the whole message.
const STOP_RE = /^(stop|unsubscribe|band karo|band kar do|rok do|mat bhejo)\b|^nahi chahiye$|^(रोको|बंद करो|बंद कर दो|मत भेजो|नहीं चाहिए|थांबवा|थांबा|બંધ કરો|બંધ|বন্ধ করো|বন্ধ করুন|நிறுத்து|நிறுத்துங்கள்|ఆపండి|ఆపు|ನಿಲ್ಲಿಸಿ|നിർത്തൂ|നിർത്തുക|ਬੰਦ ਕਰੋ|روکیں|بند کریں)/;
const GREET_RE = /^(hi|hello|hey|namaste|namaskar|start|hii+|help me)\b|\bmenu\b/;
const FRUSTRATION_RE = /(bekar|bakwas|kaam nahi kar|nahi chal raha|bug|error|dhokha|fraud|paise wapas|refund)/;
const CHANGE_RE = /(badal|change|hatao|hata do|lagao|laga do|add kar|bada karo|chhota karo|naya design)/;

const PALETTE_WORDS: [RegExp, string][] = [
  [/(gulabi|pink)/, "gulabi_jaipur"], [/(indigo|neela|blue)/, "indigo_bandhej"], [/(maroon|laal|lal|red|gold)/, "royal_maroon_gold"],
  [/(emerald|hara|green)/, "emerald_pearl"], [/(black|white|mono|safed|kala)/, "mono"],
];

async function findProducts(env: Env, shopId: string, q: string) {
  const words = q.toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return [];
  const { results } = await env.DB.prepare("SELECT id, name FROM products WHERE shop_id = ? AND active = 1").bind(shopId).all<{ id: string; name: string }>();
  const exact = results.filter((p) => p.name.toLowerCase() === q.toLowerCase());
  if (exact.length === 1) return exact;
  return results.filter((p) => words.every((w) => p.name.toLowerCase().includes(w)));
}

async function aiBudget(env: Env, shop: Shop): Promise<boolean> {
  const used = (await env.DB.prepare("SELECT COALESCE(SUM(ai_calls),0) n FROM bot_usage WHERE shop_id = ? AND day = ?").bind(shop.id, today()).first<{ n: number }>())?.n ?? 0;
  return used < (shop.status === "preview" ? LIMITS.previewAiPerDay : LIMITS.paidAiPerDay);
}
async function recordAi(env: Env, shopId: string, u: { inputTokens: number; outputTokens: number }) {
  await env.DB.prepare("INSERT INTO bot_usage (id, shop_id, day, ai_calls, input_tokens, output_tokens, est_cost_paise) VALUES (?,?,?,1,?,?,0)").bind(newId(), shopId, today(), u.inputTokens, u.outputTokens).run();
}

async function savePhoto(env: Env, shopId: string, bytes: ArrayBuffer, mime: string): Promise<string | null> {
  if (!env.MEDIA || bytes.byteLength === 0 || bytes.byteLength > 5 * 1024 * 1024) return null;
  const ext = sniffImage(new Uint8Array(bytes)); // trust the bytes, not the declared mime
  if (!ext) return null;
  mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  const key = `shops/${shopId}/${newId()}.${ext}`;
  await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: mime } });
  return `/media/${key}`;
}

const translationCache = new Map<string, string>();

/** Languages without a hand-written catalog: translate the English reply with the AI provider (budgeted, cached). Falls back to English. */
async function localize(env: Env, shop: Shop | undefined, lang: BotLang, replies: string[]): Promise<string[]> {
  if (hasCatalog(lang) || !shop) return replies;
  const ai = getAiProvider(env);
  const out: string[] = [];
  for (const r of replies) {
    // Links (login tokens!) never go to the AI: translate the text lines only and keep link lines as they are.
    const lines = r.split("\n");
    const toTranslate = lines.filter((l) => !/https?:\/\//i.test(l) && l.trim());
    if (!toTranslate.length) { out.push(r); continue; }
    const plain = toTranslate.join("\n");
    const key = `${lang}|${plain}`;
    let translated = translationCache.get(key);
    if (!translated && (await aiBudget(env, shop))) {
      try {
        const { text, usage } = await ai.translate(plain, LANG_NAMES[lang]);
        await recordAi(env, shop.id, usage);
        if (text) {
          if (translationCache.size > 500) translationCache.clear();
          translationCache.set(key, text);
          translated = text;
        }
      } catch { /* keep English */ }
    }
    if (!translated) { out.push(r); continue; }
    const links = lines.filter((l) => /https?:\/\//i.test(l));
    out.push([translated, ...links].join("\n"));
  }
  return out;
}

/** Main entry. Returns replies to send; all side effects (DB, alerts) happen here. The bot answers in the seller's own language. */
export async function handleIncoming(env: Env, msg0: Incoming, baseUrl: string): Promise<string[]> {
  let msg = msg0;
  const phone = msg.from.replace(/\D/g, "").slice(-10);
  const kind = msg.type === "text" ? "text" : msg.type;

  // STOP is honoured by phone number, before anything else, even for numbers that have no shop yet.
  if (msg.type === "text" && STOP_RE.test(normalize(msg.text))) {
    await env.DB.prepare("UPDATE consents SET revoked_at = ? WHERE phone = ? AND revoked_at IS NULL").bind(nowIso(), phone).run();
    await env.DB.prepare("UPDATE leads SET stage = 'lost' WHERE substr(phone, -10) = ? AND stage != 'paid'").bind(phone).run();
  }
  const ctx = await resolve(env, phone);

  if (ctx.kind === "unknown") {
    // Buyers of a shop (came from the shop's WhatsApp button, or have an order) get the shop assistant.
    if (env.BUYER_BOT === "on") {
      const buyer = await handleBuyer(env, msg, baseUrl);
      if (buyer) return buyer;
    }
    await telegram(env, `Unknown number messaged on WhatsApp (…${phone.slice(-4)}): "${msg.text.slice(0, 80)}"`);
    return [catalogFor(detectLang(msg.text) ?? BOT_DEFAULT).unknownNumber];
  }
  const shop = ctx.shop!;
  const st = await loadState(env, phone);
  if (msg.type === "text") st.lang = detectLang(msg.text) ?? st.lang;
  let B = catalogFor(st.lang);
  // Hindi (Devanagari) keywords are mapped to the rule commands; other scripts are translated to English by AI below.
  let text = normalize(devanagariToRules(msg.text));

  // STOP works everywhere and first: revoke consent, mark lost, never message again.
  if (msg.type === "text" && (STOP_RE.test(text) || STOP_RE.test(normalize(msg.text)))) {
    await logMsg(env, ctx, "in", "text", msg.text, msg.id);
    await env.DB.prepare("UPDATE consents SET revoked_at = ? WHERE phone = ? AND revoked_at IS NULL").bind(nowIso(), phone).run();
    if (ctx.leadId) await env.DB.prepare("UPDATE leads SET stage = 'lost' WHERE id = ? AND stage != 'paid'").bind(ctx.leadId).run();
    await telegram(env, `STOP: ${shop.name} (…${phone.slice(-4)}) asked us to stop messaging.`);
    await saveState(env, phone, shop.id, st);
    return localize(env, shop, st.lang, [B.stopped]);
  }

  // Daily message cap (cost protection). Never silently fail.
  const cap = shop.status === "preview" ? LIMITS.previewMessagesPerDay : LIMITS.paidMessagesPerDay;
  const todays = (await env.DB.prepare("SELECT COUNT(*) n FROM chat_messages WHERE shop_id = ? AND direction = 'in' AND substr(at,1,10) = ?").bind(shop.id, today()).first<{ n: number }>())?.n ?? 0;
  await logMsg(env, ctx, "in", kind, msg.text, msg.id);
  if (todays >= cap) {
    if (todays === cap) await telegram(env, `LIMIT: ${shop.name} reached today's bot limit (${cap}).`);
    return [B.limitHit];
  }

  // Re-opt-in record when a lead writes first (user-initiated contact).
  if (ctx.leadId) {
    const has = await env.DB.prepare("SELECT 1 x FROM consents WHERE lead_id = ? AND revoked_at IS NULL").bind(ctx.leadId).first();
    if (!has) await env.DB.prepare("INSERT INTO consents (id, lead_id, phone, channel, granted_at, granted_by, note) VALUES (?,?,?,?,?,?,?)").bind(newId(), ctx.leadId, phone, "whatsapp_optin", nowIso(), "seller", "user-initiated message").run();
  }

  // Voice notes: turn speech into text (AI, budgeted, seller's own voice only), then handle it like a typed message.
  if (msg.type === "audio") {
    const t = await transcribeVoice(env, shop, msg.mediaId);
    if (t) {
      msg = { ...msg, type: "text", text: t, fromVoice: true };
      st.lang = detectLang(t) ?? st.lang;
      B = catalogFor(st.lang);
      text = normalize(devanagariToRules(t));
    }
  }

  // Other Indian scripts: understand by translating the seller's own text to English (AI, budgeted). Only seller text is sent.
  if (msg.type === "text" && !hasCatalog(st.lang)) {
    if (await aiBudget(env, shop)) {
      try {
        const { text: en, usage } = await getAiProvider(env).translate(msg.text, "English");
        await recordAi(env, shop.id, usage);
        if (en) text = normalize(en);
      } catch { /* keep original text; rules will fall through to "not understood" */ }
    }
  }

  const reply = await route(env, ctx, st, msg, text, baseUrl, B);
  await saveState(env, phone, shop.id, st);
  const final = await localize(env, shop, st.lang, reply);
  for (const r of final) await logMsg(env, ctx, "out", "text", r);
  return final;
}

async function route(env: Env, ctx: Ctx, st: State, msg: Incoming, text: string, baseUrl: string, bot: BotCatalog): Promise<string[]> {
  const shop = ctx.shop!;
  const link = siteLink(env, shop, baseUrl);

  if (msg.type === "audio") return [bot.voiceNo];

  // --- photo handling (add-product flow) ---
  if (msg.type === "image") {
    if (!(await aiBudget(env, shop))) return [bot.aiLimit];
    const media = await fetchMedia(env, msg.mediaId ?? "");
    const base64 = media ? toBase64(media.bytes) : "";
    if (!media && env.WHATSAPP_TOKEN) return [bot.noMedia];
    const { draft, usage } = await getAiProvider(env).draftProductFromPhoto({ mime: media?.mime ?? "image/jpeg", base64 });
    await recordAi(env, shop.id, usage);
    const url = media ? await savePhoto(env, shop.id, media.bytes, media.mime) : null;
    st.state = "await_price";
    st.data = { name: draft.name, description: draft.description, category: draft.category, image: url };
    return [bot.gotDraft(draft.name, draft.description)];
  }
  if (msg.type === "other") return [bot.unknown];

  // --- stateful product flow ---
  if (st.state === "await_photo") {
    if (GREET_RE.test(text)) { st.state = "menu"; return [bot.menu(ctx.name)]; }
    return [bot.needPhoto];
  }
  if (st.state === "await_price" || st.state === "await_stock") {
    if (GREET_RE.test(text)) { st.state = "menu"; st.data = {}; return [bot.menu(ctx.name)]; }
    const n = Number(text.replace(/[^\d]/g, ""));
    if (!Number.isInteger(n) || n <= 0) return [st.state === "await_price" ? bot.askPrice : bot.askStock];
    if (st.state === "await_price") {
      if (n > 500000) return [bot.askPrice];
      st.data.price = n; st.state = "await_stock";
      return [bot.askStock];
    }
    if (n > 9999) return [bot.askStock];
    const d = st.data as { name: string; description: string; category: string; price: number; image: string | null };
    const id = newId();
    await env.DB.prepare("INSERT INTO products (id, shop_id, name, description, category, price, stock, active, attributes_json, created_at, source) VALUES (?,?,?,?,?,?,?,1,'{}',?,'whatsapp')").bind(id, shop.id, d.name, d.description, d.category, d.price, n, nowIso()).run();
    if (d.image) await env.DB.prepare("INSERT INTO product_images (id, product_id, shop_id, url, sort, is_stock) VALUES (?,?,?,?,0,0)").bind(newId(), id, shop.id, d.image).run();
    await env.DB.prepare("UPDATE products SET active = 0 WHERE id = (SELECT id FROM products WHERE shop_id = ? AND source = 'demo' AND active = 1 ORDER BY created_at LIMIT 1) AND shop_id = ?").bind(shop.id, shop.id).run();
    await event(env, shop.id, "change", { what: "product_added_via_whatsapp" });
    st.state = "menu"; st.data = {}; st.edit_messages++;
    await maybeAlertEdits(env, ctx, st);
    return [bot.productAdded(d.name, link)];
  }

  // --- greetings and numbered menu ---
  if (GREET_RE.test(text)) { st.state = "menu"; return [bot.menu(ctx.name)]; }
  if (/^[1-8]$/.test(text)) return menuChoice(env, ctx, st, Number(text), baseUrl, bot);
  if (text === "design") return [bot.design];
  if (/\blink\b/.test(text) && !/login|portal/.test(text)) return [bot.shopLink(link)];

  // --- design commands (rule based, zero AI cost) ---
  const dm = text.match(/^(rang|color|colour|logo|headline|heading|banner|offer|patti)\s+(.+)$/);
  // "logo ko bada karo" is a custom request, not a new logo text: let it fall through to change handling.
  if (dm && !CHANGE_RE.test(dm[2]!)) {
    const key = dm[1]!;
    const val = msg.text.trim().replace(/^\S+\s+/, "").slice(0, 120);
    const patch: Record<string, unknown> = {};
    if (/^(rang|color|colour)$/.test(key)) {
      const pal = PALETTE_WORDS.find(([re]) => re.test(text))?.[1];
      if (!pal || !PALETTES[pal]) return [bot.designBad];
      patch.palette = pal;
    } else if (key === "logo") patch.logo_text = val;
    else if (/^head/.test(key)) patch.headline = val;
    else patch.announcement = val;
    const theme = sanitizeThemePatch(patch, parseTheme(shop.theme_json, shop.name, shop.category));
    await env.DB.prepare("UPDATE shops SET theme_json = ? WHERE id = ?").bind(JSON.stringify(theme), shop.id).run();
    shop.theme_json = JSON.stringify(theme);
    await event(env, shop.id, "change", { what: "theme_via_whatsapp", key });
    st.edit_messages++;
    await maybeAlertEdits(env, ctx, st);
    return [bot.designDone(link)];
  }

  // --- orders by chat (list, confirm payment, dispatch) ---
  const oc = await orderCommands(env, ctx, msg, text, bot, baseUrl);
  if (oc) return oc;

  // --- price / stock / sold out ---
  const so = text.match(/^(?:sold ?out|khatam)\s+(.+)$/) ?? text.match(/^(.+?)\s+(?:sold ?out|khatam)$/);
  if (so) return stockOp(env, shop, so[1]!, { soldOut: true }, bot);
  const stk = text.match(/^stock\s+(.+?)\s+(\d{1,4})$/);
  if (stk) return stockOp(env, shop, stk[1]!, { stock: Number(stk[2]) }, bot);
  const pr = text.match(/^(.+?)\s+(?:price\s+|rate\s+|₹\s?|rs\.?\s?)?(\d{2,6})\s*(?:rs|rupaye|rupay|₹)?$/);
  if (pr && !/^(plan|rate|price|stock|dispatch|paid)$/.test(pr[1]!)) return stockOp(env, shop, pr[1]!, { price: Number(pr[2]) }, bot);

  // --- affirmation after "extra change" prompt ---
  if (/^(haan|ha|yes|ok|theek hai)$/.test(text) && st.data.pendingExtra) {
    st.data = {};
    await telegram(env, `EXTRA CHANGE: ${shop.name} agreed to the ₹${PRICING.extraChange} extra change.`);
    return [bot.callNoted];
  }

  // --- escalation keywords ---
  if (FRUSTRATION_RE.test(text)) {
    await telegram(env, `HELP: ${shop.name} (…${ctx.phone.slice(-4)}) seems frustrated: "${msg.text.slice(0, 100)}"`);
    return [bot.callNoted];
  }
  if (PRICE_RE.test(text)) {
    await telegram(env, `PRICE QUESTION: ${shop.name} (…${ctx.phone.slice(-4)}): "${msg.text.slice(0, 100)}"`);
    return [bot.plan];
  }

  // --- custom change request (counts toward free changes) ---
  if (CHANGE_RE.test(text)) {
    st.change_requests++;
    await telegram(env, `CHANGE REQUEST #${st.change_requests}: ${shop.name}: "${msg.text.slice(0, 120)}"`);
    if (shop.status === "live" && st.change_requests > LIMITS.freeChanges) { st.data = { pendingExtra: true }; return [bot.changePaid]; }
    return [bot.changeNoted];
  }

  // --- limited AI intent fallback ---
  st.data.unknownStreak = ((st.data.unknownStreak as number) ?? 0) + 1;
  if (await aiBudget(env, shop)) {
    const { usage } = await getAiProvider(env).classifyIntent(msg.text);
    await recordAi(env, shop.id, usage);
  }
  if ((st.data.unknownStreak as number) >= 2) {
    st.data.unknownStreak = 0;
    await telegram(env, `STUCK: ${shop.name} (…${ctx.phone.slice(-4)}) the bot did not understand: "${msg.text.slice(0, 100)}"`);
  }
  return [bot.unknown];
}

async function maybeAlertEdits(env: Env, ctx: Ctx, st: State) {
  if (st.edit_messages === LIMITS.alertAtEdits) await telegram(env, `INTERESTED: ${ctx.shop!.name} made ${st.edit_messages} changes. Time to call.`);
}

async function stockOp(env: Env, shop: Shop, q: string, op: { price?: number; stock?: number; soldOut?: boolean }, bot: BotCatalog): Promise<string[]> {
  const found = await findProducts(env, shop.id, q.trim());
  if (!found.length) return [bot.noProduct];
  if (found.length > 1) return [bot.pickProduct(found.slice(0, 4).map((p) => p.name))];
  const p = found[0]!;
  if (op.price !== undefined) {
    if (op.price > 500000) return [bot.askPrice];
    await env.DB.prepare("UPDATE products SET price = ? WHERE id = ? AND shop_id = ?").bind(op.price, p.id, shop.id).run();
    return [bot.priceSet(p.name, op.price)];
  }
  if (op.stock !== undefined) {
    await env.DB.prepare("UPDATE products SET stock = ?, sold_out = CASE WHEN ? > 0 THEN 0 ELSE sold_out END WHERE id = ? AND shop_id = ?").bind(op.stock, op.stock, p.id, shop.id).run();
    return [bot.stockSet(p.name, op.stock)];
  }
  await env.DB.prepare("UPDATE products SET sold_out = 1 WHERE id = ? AND shop_id = ?").bind(p.id, shop.id).run();
  return [bot.soldOut(p.name)];
}

async function transcribeVoice(env: Env, shop: Shop, mediaId?: string): Promise<string | null> {
  if (!mediaId || !(await aiBudget(env, shop))) return null;
  const media = await fetchMedia(env, mediaId, "audio");
  if (!media) return null;
  try {
    const { text, usage } = await getAiProvider(env).transcribe({ mime: media.mime, base64: toBase64(media.bytes) });
    await recordAi(env, shop.id, usage);
    return text ? text.slice(0, 500) : null;
  } catch {
    return null;
  }
}

const COURIER_ALIASES: [RegExp, string][] = [[/^dtdc$/, "dtdc"], [/^maruti/, "maruti"], [/^(india ?post|post|speed ?post)$/, "indiapost"], [/^delhivery$/, "delhivery"], [/^(other|any|local)$/, "other"]];

/** Order commands by chat: "orders", "confirm 12", "dispatch 12 dtdc ABC123". Rules only, zero AI cost. Returns null when the text is not an order command. */
async function orderCommands(env: Env, ctx: Ctx, msg: Incoming, text: string, bot: BotCatalog, baseUrl: string): Promise<string[] | null> {
  const isList = /^(orders?|order list|mere orders?|my orders?)$/.test(text);
  const cf = text.match(/^(?:confirm|paid|received|payment ok)\s+#?(\d{1,6})$/);
  const dp = text.match(/^dispatch\s+#?(\d{1,6})(?:\s+(\S+)\s+([a-z0-9\-/]{4,40}))?$/i);
  if (!isList && !cf && !dp) return null;
  const shop = ctx.shop!;
  if (shop.status === "preview" || ctx.kind !== "seller") return [bot.ordersPreview];
  if (isList) {
    const { results } = await env.DB.prepare("SELECT number, buyer_name, total, status, payment_status FROM orders WHERE shop_id = ? AND status NOT IN ('cancelled','delivered') ORDER BY number DESC LIMIT 8").bind(shop.id).all<{ number: number; buyer_name: string; total: number; status: string; payment_status: string }>();
    if (!results.length) return [bot.orderNone];
    const lines = results.map((o) => `#${o.number} ${o.buyer_name.slice(0, 20)} ₹${o.total} (${o.payment_status === "proof_uploaded" ? bot.orderState.pay : o.status === "dispatched" ? bot.orderState.ship : bot.orderState.pack})`);
    const token = await createLoginToken(env, ctx.sellerId!);
    return [bot.orderList(lines, `${baseUrl}/seller/login?token=${token}`)];
  }
  // Changing an order from a voice note is risky (misheard numbers): ask the seller to type it.
  if (msg.fromVoice) return [bot.typeIt];
  const num = Number((cf ?? dp)![1]);
  const o = await env.DB.prepare("SELECT id, number, status, payment_status, payment_method, buyer_phone FROM orders WHERE shop_id = ? AND number = ?").bind(shop.id, num).first<{ id: string; number: number; status: string; payment_status: string; payment_method: string; buyer_phone: string }>();
  if (!o) return [bot.orderNotFound(num)];
  const ev = (type: string, detail: string) => env.DB.prepare("INSERT INTO order_events (id, order_id, shop_id, at, type, detail) VALUES (?,?,?,?,?,?)").bind(newId(), o.id, shop.id, nowIso(), type, detail).run();
  if (cf) {
    if (o.status === "cancelled" || o.status === "delivered") return [bot.orderNotFound(num)];
    await env.DB.prepare("UPDATE orders SET payment_status = CASE WHEN payment_method = 'cod' THEN 'cod' ELSE 'confirmed' END, status = CASE WHEN status = 'placed' THEN 'confirmed' ELSE status END WHERE id = ? AND shop_id = ?").bind(o.id, shop.id).run();
    await ev("payment_confirmed", "seller (chat)");
    await whatsappText(env, "91" + o.buyer_phone, `${shop.name}: your order #${o.number} is confirmed.`);
    return [bot.orderConfirmed(num)];
  }
  if (!dp![2] || !dp![3]) return [bot.dispatchHelp];
  const cid = COURIER_ALIASES.find(([re]) => re.test(dp![2]!.toLowerCase()))?.[1];
  if (!cid) return [bot.dispatchHelp];
  if (!["confirmed", "packed"].includes(o.status) || !["confirmed", "cod"].includes(o.payment_status)) return [bot.orderNeedPay(num)];
  const courier = await env.DB.prepare("SELECT name, tracking_url_template FROM couriers WHERE id = ?").bind(cid).first<{ name: string; tracking_url_template: string }>();
  if (!courier) return [bot.dispatchHelp];
  const tid = dp![3]!.toUpperCase();
  await env.DB.prepare("UPDATE orders SET status='dispatched', courier=?, tracking_id=?, tracking_url=?, dispatched_at=? WHERE id=? AND shop_id=? AND status IN ('confirmed','packed')").bind(courier.name, tid, courier.tracking_url_template || null, nowIso(), o.id, shop.id).run();
  await ev("dispatched", `${courier.name} ${tid} (chat)`);
  await whatsappText(env, "91" + o.buyer_phone, `${shop.name}: your order #${o.number} has been dispatched. Courier: ${courier.name}, ID: ${tid}.`);
  return [bot.orderDispatched(num, courier.name, tid)];
}

async function menuChoice(env: Env, ctx: Ctx, st: State, n: number, baseUrl: string, bot: BotCatalog): Promise<string[]> {
  const shop = ctx.shop!;
  const link = siteLink(env, shop, baseUrl);
  switch (n) {
    case 1: return [bot.design];
    case 2: st.state = "await_photo"; return [bot.askPhoto];
    case 3: return [bot.priceHelp];
    case 4: {
      if (shop.status === "preview" || ctx.kind !== "seller") return [bot.ordersPreview];
      const q = async (sql: string) => ((await env.DB.prepare(sql).bind(shop.id).first<{ n: number }>())?.n ?? 0);
      const pay = await q("SELECT COUNT(*) n FROM orders WHERE shop_id = ? AND payment_status = 'proof_uploaded' AND status NOT IN ('cancelled','delivered')");
      const pack = await q("SELECT COUNT(*) n FROM orders WHERE shop_id = ? AND status IN ('confirmed','packed')");
      const token = await createLoginToken(env, ctx.sellerId!);
      return [bot.ordersSummary(pay, pack, `${baseUrl}/seller/login?token=${token}`)];
    }
    case 5: return [bot.shopLink(link)];
    case 6: return [bot.plan];
    case 7:
      await env.DB.prepare("INSERT INTO chat_messages (id, shop_id, lead_id, at, direction, kind, body) VALUES (?,?,?,?,'in','call_request','call requested')").bind(newId(), shop.id, ctx.leadId ?? null, nowIso()).run();
      await telegram(env, `CALL REQUESTED: ${shop.name} (${ctx.phone}). Please call soon.`);
      return [bot.callNoted];
    default: {
      if (ctx.kind === "seller") {
        const token = await createLoginToken(env, ctx.sellerId!);
        return [bot.help(`${baseUrl}/seller/login?token=${token}`)];
      }
      return [bot.help(link)];
    }
  }
}

export { ensureSeller };
