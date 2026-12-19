import { botChatLink } from "../lib/wa";
import { Hono, type MiddlewareHandler } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { z } from "zod";
import type { AppBindings, Shop } from "../types";
import { sameOrigin } from "../middleware/security";
import { sha256Hex, signSession, verifySession } from "../lib/auth";
import { secretOf, isDeployed } from "../lib/secret";
import { rateLimit, clientIp } from "../lib/rate";
import { newId } from "../lib/id";
import { whatsappText } from "../lib/notify";
import { attrsFromForm, saveImage, PRODUCT_LIMIT } from "../lib/seller";
import { parseTheme, sanitizeThemePatch } from "../lib/theme";
import { getAiProvider } from "../ai/provider";
import { portal, loginPage, productForm, themeForm, chipFor, assistantPage, ORDER_FILTERS, html, raw, rupees, safeUrl } from "../views/portal";
import { assistantTurn, loadState, saveState, freshState } from "../lib/seller-assistant";
import { saveOrder } from "../lib/orders";
import { trackKey } from "../lib/order-key";
import { buyerUpdateText } from "../lib/outreach";

export const seller = new Hono<AppBindings>();
seller.use("/seller/*", sameOrigin);

const SHOP_SELECT = "SELECT id, slug, name, tagline, category, status, expires_at, plan, template_id, theme_json, logo_url, phone, whatsapp, email, maps_url, address, instagram, facebook, youtube, upi_id, upi_qr_url FROM shops WHERE id = ?";
const secure = (env: AppBindings["Bindings"]) => isDeployed(env);
const SELLER_COOKIE = "vd_seller";

seller.get("/seller/manifest.webmanifest", (c) =>
  c.body(JSON.stringify({ name: "Vedhin Seller", short_name: "Seller", start_url: "/seller", scope: "/seller", display: "standalone", background_color: "#F7F6F4", theme_color: "#3B2A8C", lang: "hi", icons: [] }), 200, { "content-type": "application/manifest+json" }),
);

seller.get("/seller/login", async (c) => {
  const token = c.req.query("token");
  if (!token) return c.html(loginPage());
  if (!rateLimit(`login:${clientIp(c.req.raw)}`, 20, 10 * 60_000)) return c.html(loginPage("Please try again shortly."), 429);
  const hash = await sha256Hex(token);
  const row = await c.env.DB.prepare("SELECT id, seller_id, expires_at, used_at FROM seller_login_tokens WHERE token_hash = ?").bind(hash).first<{ id: string; seller_id: string; expires_at: string; used_at: string | null }>();
  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) return c.html(loginPage("This login link has expired or was already used. Ask Vedhin for a new link."), 401);
  const upd = (await c.env.DB.prepare("UPDATE seller_login_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL").bind(new Date().toISOString(), row.id).run()) as { meta?: { changes?: number } };
  if ((upd.meta?.changes ?? 0) < 1) return c.html(loginPage("This login link was already used."), 401);
  await c.env.DB.prepare("UPDATE sellers SET last_login_at = ? WHERE id = ?").bind(new Date().toISOString(), row.seller_id).run();
  const session = await signSession({ role: "seller", id: row.seller_id, exp: Math.floor(Date.now() / 1000) + 30 * 86400 }, secretOf(c.env));
  setCookie(c, SELLER_COOKIE, session, { httpOnly: true, secure: secure(c.env), sameSite: "Lax", path: "/", maxAge: 30 * 86400 });
  return c.redirect("/seller");
});

seller.post("/seller/logout", (c) => {
  deleteCookie(c, SELLER_COOKIE, { path: "/" });
  return c.redirect("/seller/login");
});

// ---- auth guard for everything else under /seller ----
const PUBLIC_PATHS = new Set(["/seller/login", "/seller/logout", "/seller/manifest.webmanifest"]);
const guard: MiddlewareHandler<AppBindings> = async (c, next) => {
  if (PUBLIC_PATHS.has(c.req.path)) return next();
  const p = await verifySession(getCookie(c, SELLER_COOKIE), secretOf(c.env));
  if (!p || p.role !== "seller") return c.redirect("/seller/login");
  const s = await c.env.DB.prepare("SELECT shop_id FROM sellers WHERE id = ?").bind(p.id).first<{ shop_id: string }>();
  const shop = s ? await c.env.DB.prepare(SHOP_SELECT).bind(s.shop_id).first<Shop>() : null;
  if (!shop) return c.redirect("/seller/login");
  if (shop.status === "suspended") return c.html(loginPage("This shop is currently closed. Please contact Vedhin Technology."), 403);
  c.set("shop", shop);
  c.set("sellerId", p.id);
  await next();
};
seller.use("/seller", guard);
seller.use("/seller/*", guard);

const flash = (c: { req: { query: (k: string) => string | undefined } }) => ({ m: c.req.query("m"), e: c.req.query("e") });
const back = (path: string, m?: string, e?: string) => `${path}${m ? `?m=${encodeURIComponent(m)}` : e ? `?e=${encodeURIComponent(e)}` : ""}`;

// ---- Dashboard ----
seller.get("/seller", async (c) => {
  const shop = c.var.shop;
  const q = async (sql: string, ...b: unknown[]) => ((await c.env.DB.prepare(sql).bind(...b).first<{ n: number }>())?.n ?? 0);
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  const [todayOrders, payCheck, toPack, low, total] = await Promise.all([
    q("SELECT COUNT(*) n FROM orders WHERE shop_id = ? AND substr(created_at,1,10) = ?", shop.id, today),
    q("SELECT COUNT(*) n FROM orders WHERE shop_id = ? AND payment_status = 'proof_uploaded' AND status NOT IN ('cancelled','delivered')", shop.id),
    q("SELECT COUNT(*) n FROM orders WHERE shop_id = ? AND status IN ('confirmed','packed') ", shop.id),
    q("SELECT COUNT(*) n FROM products WHERE shop_id = ? AND active = 1 AND stock <= 2", shop.id),
    q("SELECT COALESCE(SUM(total),0) n FROM orders WHERE shop_id = ? AND payment_status IN ('confirmed','cod') AND status != 'cancelled'", shop.id),
  ]);
  const link = `${new URL(c.req.url).origin}/s/${shop.slug}`;
  const chatLink = botChatLink(c.env, "Hi");
  const body = html`<h1>Welcome</h1><p class="muted">${shop.status === "preview" ? "Your shop is in preview." : "Your shop is live."}</p>
<div class="stats"><div class="card"><strong>${todayOrders}</strong>Orders today</div><div class="card"><strong>${payCheck}</strong>Check payment</div><div class="card"><strong>${toPack}</strong>To pack or dispatch</div><div class="card"><strong>${low}</strong>Low stock</div></div>
<div class="card"><div class="muted">Confirmed sales so far</div><strong style="font-size:26px">${rupees(total)}</strong></div>
<div class="card"><strong>Your shop link</strong><p style="word-break:break-all"><a href="${link}">${link}</a></p>
<p><a class="btn s" href="https://wa.me/?text=${encodeURIComponent(`${shop.name}: ${link}`)}">Share on WhatsApp</a></p></div>
<div class="card"><strong>Instagram bio link</strong><p class="muted">Put this in your Instagram bio. Followers see your products, order, pay by UPI and track the parcel.</p><p style="word-break:break-all"><a href="${link}/links">${link}/links</a></p></div>
${chatLink ? html`<div class="card"><strong>Chat with your assistant</strong><p class="muted">Send photos, change prices, check orders. Just type like you talk.</p><a class="btn ok big" href="${chatLink}" target="_blank" rel="noopener">Open WhatsApp chat</a></div>` : ""}
<a class="btn big" href="/seller/products/new">Add a new product</a>`;
  return c.html(portal(shop, "home", "Home", body, flash(c)));
});

// ---- Products ----
seller.get("/seller/products", async (c) => {
  const shop = c.var.shop;
  const { results } = await c.env.DB.prepare("SELECT p.id, p.name, p.price, p.stock, p.sold_out, p.source, (SELECT url FROM product_images WHERE product_id = p.id ORDER BY sort LIMIT 1) AS image FROM products p WHERE p.shop_id = ? AND p.active = 1 ORDER BY p.created_at DESC").bind(shop.id).all<{ id: string; name: string; price: number; stock: number; sold_out: number; source: string; image: string | null }>();
  const body = html`<div class="row"><h1>Products</h1><a class="btn" href="/seller/products/new">New</a></div>
${results.length ? results.map((p) => html`<div class="card"><div class="row"><div style="display:flex;gap:12px;align-items:center">${safeUrl(p.image) ? raw(`<img class="thumb" src="${safeUrl(p.image)}" alt="">`) : html`<div class="thumb"></div>`}<div><strong>${p.name}</strong><div>${rupees(p.price)} <span class="muted">stock ${p.stock}</span></div>${p.source === "demo" ? html`<span class="chip">Demo product</span>` : ""}${p.sold_out ? html`<span class="chip r">Sold out</span>` : ""}</div></div>
<a class="btn s" href="/seller/products/${p.id}">Edit</a></div></div>`) : html`<div class="card">No products yet. Tap "New" to add your first product.</div>`}`;
  return c.html(portal(shop, "products", "Products", body, flash(c)));
});

seller.get("/seller/products/new", (c) => {
  const shop = c.var.shop;
  return c.html(portal(shop, "products", "New product", html`<h1>New product</h1><form class="card" method="post" action="/seller/products" enctype="multipart/form-data">${productForm(shop, null, {})}<p><button class="btn big">Product jodein</button></p></form>`, flash(c)));
});

const productSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(600).optional().default(""),
  category: z.string().trim().max(40).optional().default(""),
  price: z.coerce.number().int().min(1).max(500000),
  mrp: z.coerce.number().int().min(0).max(500000).optional().default(0),
  stock: z.coerce.number().int().min(0).max(9999),
});

async function imageFrom(c: { env: AppBindings["Bindings"] }, shopId: string, form: Record<string, unknown>): Promise<string | null> {
  const f = form.image;
  if (f instanceof File && f.size > 0) {
    const saved = await saveImage(c.env, shopId, f);
    if (saved) return saved;
  }
  const u = typeof form.image_url === "string" ? form.image_url.trim() : "";
  return /^https:\/\//i.test(u) ? u.slice(0, 500) : null;
}

seller.post("/seller/products", async (c) => {
  const shop = c.var.shop;
  const form = await c.req.parseBody();
  const parsed = productSchema.safeParse(form);
  if (!parsed.success) return c.redirect(back("/seller/products/new", undefined, "Enter a valid name, price and stock."));
  const d = parsed.data;
  const count = (await c.env.DB.prepare("SELECT COUNT(*) n FROM products WHERE shop_id = ? AND active = 1 AND source != 'demo'").bind(shop.id).first<{ n: number }>())?.n ?? 0;
  if (count >= PRODUCT_LIMIT(shop.plan)) return c.redirect(back("/seller/products", undefined, `Your plan allows up to ${PRODUCT_LIMIT(shop.plan)} products. Contact Vedhin for more.`));
  const id = newId();
  await c.env.DB.prepare("INSERT INTO products (id, shop_id, name, description, category, price, mrp, stock, active, attributes_json, created_at, source) VALUES (?,?,?,?,?,?,?,?,1,?,?,'portal')")
    .bind(id, shop.id, d.name, d.description, d.category, d.price, d.mrp || null, d.stock, attrsFromForm(shop.category, form), new Date().toISOString()).run();
  const img = await imageFrom(c, shop.id, form);
  if (img) await c.env.DB.prepare("INSERT INTO product_images (id, product_id, shop_id, url, sort, is_stock) VALUES (?,?,?,?,0,0)").bind(newId(), id, shop.id, img).run();
  // Real product replaces one stock demo product (demo items never stay beside real ones).
  await c.env.DB.prepare("UPDATE products SET active = 0 WHERE id = (SELECT id FROM products WHERE shop_id = ? AND source = 'demo' AND active = 1 ORDER BY created_at LIMIT 1) AND shop_id = ?").bind(shop.id, shop.id).run();
  await c.env.DB.prepare("INSERT INTO preview_events (id, shop_id, at, type, meta_json) VALUES (?,?,?,?,?)").bind(newId(), shop.id, new Date().toISOString(), "change", '{"what":"product_added"}').run();
  return c.redirect(back("/seller/products", "Product added."));
});

async function ownProduct(c: { env: AppBindings["Bindings"] }, shopId: string, id: string) {
  return c.env.DB.prepare("SELECT id, name, description, category, price, mrp, stock, sold_out, attributes_json FROM products WHERE id = ? AND shop_id = ? AND active = 1").bind(id, shopId).first<Record<string, unknown>>();
}

seller.get("/seller/products/:id", async (c) => {
  const shop = c.var.shop;
  const p = await ownProduct(c, shop.id, c.req.param("id"));
  if (!p) return c.redirect(back("/seller/products", undefined, "Product not found."));
  let attrs: Record<string, unknown> = {};
  try { attrs = JSON.parse((p.attributes_json as string) || "{}"); } catch { /* ignore */ }
  const body = html`<h1>Edit product</h1><form class="card" method="post" action="/seller/products/${p.id as string}" enctype="multipart/form-data">${productForm(shop, p, attrs)}<p><button class="btn big">Save</button></p></form>
<form method="post" action="/seller/products/${p.id as string}/soldout"><button class="btn s big">${p.sold_out ? "Mark as available" : "Mark as sold out"}</button></form>
<form method="post" action="/seller/products/${p.id as string}/delete" style="margin-top:12px"><button class="btn er big">Remove product</button></form>`;
  return c.html(portal(shop, "products", "Product", body, flash(c)));
});

seller.post("/seller/products/:id", async (c) => {
  const shop = c.var.shop;
  const id = c.req.param("id");
  if (!(await ownProduct(c, shop.id, id))) return c.redirect(back("/seller/products", undefined, "Product not found."));
  const form = await c.req.parseBody();
  const parsed = productSchema.safeParse(form);
  if (!parsed.success) return c.redirect(back(`/seller/products/${id}`, undefined, "Enter a valid name, price and stock."));
  const d = parsed.data;
  await c.env.DB.prepare("UPDATE products SET name=?, description=?, category=?, price=?, mrp=?, stock=?, attributes_json=?, sold_out = CASE WHEN ? > 0 THEN 0 ELSE sold_out END WHERE id = ? AND shop_id = ?")
    .bind(d.name, d.description, d.category, d.price, d.mrp || null, d.stock, attrsFromForm(shop.category, form), d.stock, id, shop.id).run();
  const img = await imageFrom(c, shop.id, form);
  if (img) {
    await c.env.DB.prepare("DELETE FROM product_images WHERE product_id = ? AND shop_id = ?").bind(id, shop.id).run();
    await c.env.DB.prepare("INSERT INTO product_images (id, product_id, shop_id, url, sort, is_stock) VALUES (?,?,?,?,0,0)").bind(newId(), id, shop.id, img).run();
  }
  return c.redirect(back("/seller/products", "Product saved."));
});

seller.post("/seller/products/:id/soldout", async (c) => {
  await c.env.DB.prepare("UPDATE products SET sold_out = 1 - sold_out WHERE id = ? AND shop_id = ?").bind(c.req.param("id"), c.var.shop.id).run();
  return c.redirect(back("/seller/products", "Updated."));
});
seller.post("/seller/products/:id/delete", async (c) => {
  await c.env.DB.prepare("UPDATE products SET active = 0 WHERE id = ? AND shop_id = ?").bind(c.req.param("id"), c.var.shop.id).run();
  return c.redirect(back("/seller/products", "Product removed."));
});

// ---- Vedhin assistant (guided chat, no AI calls) ----
const HOME_Q = ["नया प्रोडक्ट जोड़ें", "मेरे प्रोडक्ट", "आज के ऑर्डर", "मदद"];
seller.get("/seller/assistant", async (c) => {
  const shop = c.var.shop;
  let st = await loadState(c.env, shop.id);
  let quick: string[] = HOME_Q;
  if (!st.log.length) {
    const out = await assistantTurn(c.env, shop, freshState(), { text: "" });
    st = out.state; quick = out.quick;
    await saveState(c.env, shop.id, st);
  } else {
    // Buttons for this turn come from the last answer (labels only; each one just sends its own text back).
    try {
      const q = JSON.parse(c.req.query("q") ?? "null");
      quick = Array.isArray(q) ? q.filter((x): x is string => typeof x === "string").slice(0, 8).map((x) => x.slice(0, 40)) : st.step === "idle" ? HOME_Q : [];
    } catch { quick = st.step === "idle" ? HOME_Q : []; }
  }
  c.header("Cache-Control", "no-store");
  return c.html(assistantPage(shop, st.log, quick, flash(c)));
});
seller.post("/seller/assistant", async (c) => {
  const shop = c.var.shop;
  if (!rateLimit(`assist:${shop.id}`, 120, 10 * 60_000)) return c.redirect(back("/seller/assistant", undefined, "Too many messages. Wait a few minutes."));
  const form = await c.req.parseBody();
  const text = typeof form.text === "string" ? form.text : "";
  let image: string | null = null;
  if (form.image instanceof File && form.image.size > 0) {
    image = await saveImage(c.env, shop.id, form.image);
    if (!image) return c.redirect(back("/seller/assistant", undefined, "Send a JPG, PNG or WebP photo up to 5 MB."));
  }
  if (!text.trim() && !image) return c.redirect("/seller/assistant");
  const st = await loadState(c.env, shop.id);
  const out = await assistantTurn(c.env, shop, st, { text, image });
  await saveState(c.env, shop.id, out.state);
  // Quick replies for the next turn are rebuilt from the state on GET; keep them for this view via a short cookie-free hint.
  return c.redirect("/seller/assistant?q=" + encodeURIComponent(JSON.stringify(out.quick)).slice(0, 1500));
});

// AI draft from photo (limited, goes through AiProvider; stub unless configured)
seller.post("/seller/api/draft-from-photo", async (c) => {
  const shop = c.var.shop;
  const day = new Date().toISOString().slice(0, 10);
  const used = (await c.env.DB.prepare("SELECT COALESCE(SUM(ai_calls),0) n FROM bot_usage WHERE shop_id = ? AND day = ?").bind(shop.id, day).first<{ n: number }>())?.n ?? 0;
  const limit = shop.status === "preview" ? 10 : 30;
  if (used >= limit) return c.json({ error: "Today's AI limit is used up. Try again tomorrow or contact Vedhin." }, 429);
  const form = await c.req.parseBody();
  const f = form.image;
  if (!(f instanceof File) || f.size === 0 || f.size > 5 * 1024 * 1024 || !/^image\/(jpeg|png|webp)$/.test(f.type)) return c.json({ error: "Choose a JPG, PNG or WebP photo up to 5 MB." }, 400);
  const bytes = new Uint8Array(await f.arrayBuffer());
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  let result;
  try {
    result = await getAiProvider(c.env).draftProductFromPhoto({ mime: f.type, base64: btoa(bin) });
  } catch (e) {
    console.error("draft-from-photo failed", (e as Error).message);
    return c.json({ error: "The assistant could not read this photo right now. Please type the details." }, 502);
  }
  const { draft, usage } = result;
  await c.env.DB.prepare("INSERT INTO bot_usage (id, shop_id, day, ai_calls, input_tokens, output_tokens, est_cost_paise) VALUES (?,?,?,1,?,?,0)").bind(newId(), shop.id, day, usage.inputTokens, usage.outputTokens).run();
  return c.json({ draft });
});

// ---- Orders ----
const FILTER_SQL: Record<string, string> = {
  new: "status = 'placed'",
  payment: "payment_status = 'proof_uploaded' AND status NOT IN ('cancelled','delivered')",
  pack: "status IN ('confirmed','packed')",
  dispatched: "status = 'dispatched'",
  all: "1=1",
};

seller.get("/seller/orders", async (c) => {
  const shop = c.var.shop;
  const f = FILTER_SQL[c.req.query("f") ?? ""] ? (c.req.query("f") as string) : "all";
  const { results } = await c.env.DB.prepare(`SELECT id, number, created_at, buyer_name, city, total, status, payment_status, payment_method FROM orders WHERE shop_id = ? AND ${FILTER_SQL[f]} ORDER BY created_at DESC LIMIT 100`).bind(shop.id).all<{ id: string; number: number; buyer_name: string; city: string; total: number; status: string; payment_status: string }>();
  const body = html`<div class="row"><h1>Orders</h1><a class="btn" href="/seller/orders/new">New order</a></div><p class="muted">Got an order on Instagram, WhatsApp or by phone? Tap "New order" to add it here.</p><div class="sw" style="margin:10px 0">${Object.entries(ORDER_FILTERS).map(([k, label]) => html`<a class="btn ${k === f ? "" : "s"}" style="min-height:40px" href="/seller/orders?f=${k}">${label}</a>`)}</div>
${results.length ? results.map((o) => html`<a class="card" style="display:block;text-decoration:none;color:inherit" href="/seller/orders/${o.id}"><div class="row"><strong>#${o.number} ${o.buyer_name}</strong><span>${rupees(o.total)}</span></div><div class="row"><span class="muted">${o.city}</span>${chipFor(o)}</div></a>`) : html`<div class="card">No orders in this list yet.</div>`}`;
  return c.html(portal(shop, "orders", "Orders", body, flash(c)));
});

async function ownOrder(c: { env: AppBindings["Bindings"] }, shopId: string, id: string) {
  return c.env.DB.prepare("SELECT * FROM orders WHERE id = ? AND shop_id = ?").bind(id, shopId).first<Record<string, string | number | null>>();
}

// ---- Orders that come in on Instagram DM, WhatsApp or phone ----
seller.get("/seller/orders/new", async (c) => {
  const shop = c.var.shop;
  const { results } = await c.env.DB.prepare("SELECT id, name, price, stock FROM products WHERE shop_id = ? AND active = 1 AND sold_out = 0 AND stock > 0 AND COALESCE(source,'') != 'demo' ORDER BY name LIMIT 200").bind(shop.id).all<{ id: string; name: string; price: number; stock: number }>();
  const qty = (max: number) => raw(Array.from({ length: Math.min(10, max) + 1 }, (_, i) => `<option value="${i}">${i}</option>`).join(""));
  const body = html`<h1>New order</h1><p class="muted">For orders from Instagram DM, WhatsApp or phone. The customer gets a link to pay and to track the parcel.</p>
<form method="post" action="/seller/orders/new">
<div class="card"><strong>What did they order?</strong>
${results.length ? results.map((p) => html`<div class="row" style="margin:8px 0"><span>${p.name} <span class="muted">${rupees(p.price)}, stock ${p.stock}</span></span><select name="q_${p.id}" style="width:84px" aria-label="Quantity of ${p.name}">${qty(p.stock)}</select></div>`) : html`<p class="muted">No products in stock. You can still add an item below.</p>`}
<label for="cn">Other item (not on the site)</label><input id="cn" name="custom_name" maxlength="80" placeholder="e.g. Custom name necklace">
<div class="row"><div style="flex:1"><label for="cp">Price (₹)</label><input id="cp" name="custom_price" inputmode="numeric" maxlength="6"></div><div style="width:110px"><label for="cq">Qty</label><input id="cq" name="custom_qty" inputmode="numeric" maxlength="2" value="1"></div></div></div>
<div class="card"><strong>Customer</strong>
<label for="bn">Name</label><input id="bn" name="name" required maxlength="80">
<label for="bp">Mobile (10 digits)</label><input id="bp" name="phone" inputmode="numeric" required maxlength="10" pattern="[6-9][0-9]{9}">
<label for="ba">Address</label><textarea id="ba" name="address" required maxlength="300"></textarea>
<div class="row"><div style="flex:1"><label for="bz">Pincode</label><input id="bz" name="pincode" inputmode="numeric" required maxlength="6" pattern="[1-9][0-9]{5}"></div><div style="flex:1"><label for="bc">City</label><input id="bc" name="city" required maxlength="60"></div></div>
<label for="pm">Payment</label><select id="pm" name="payment_method"><option value="upi_manual">UPI (customer pays from the link)</option><option value="cod">Cash on delivery</option></select></div>
<button class="btn big">Save order</button></form>`;
  return c.html(portal(shop, "orders", "New order", body, flash(c)));
});

const manualSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: z.string().regex(/^[6-9]\d{9}$/),
  address: z.string().trim().min(8).max(300),
  pincode: z.string().regex(/^[1-9]\d{5}$/),
  city: z.string().trim().min(2).max(60),
  payment_method: z.enum(["upi_manual", "cod"]),
});
seller.post("/seller/orders/new", async (c) => {
  const shop = c.var.shop;
  const form = await c.req.parseBody();
  const d = manualSchema.safeParse(form);
  if (!d.success) return c.redirect(back("/seller/orders/new", undefined, "Fill in the customer's name, 10-digit mobile, address, 6-digit pincode and city."));
  if (d.data.payment_method === "upi_manual" && !shop.upi_id) return c.redirect(back("/seller/orders/new", undefined, "Add your UPI ID in the Shop tab first, or choose cash on delivery."));
  const lines: { id: string | null; name: string; qty: number; price: number }[] = [];
  for (const [k, v] of Object.entries(form)) {
    if (!k.startsWith("q_")) continue;
    const q = Math.min(10, Math.max(0, parseInt(String(v), 10) || 0));
    if (!q) continue;
    const p = await c.env.DB.prepare("SELECT id, name, price FROM products WHERE id = ? AND shop_id = ? AND active = 1").bind(k.slice(2), shop.id).first<{ id: string; name: string; price: number }>();
    if (p) lines.push({ id: p.id, name: p.name, qty: q, price: p.price });
  }
  const cn = String(form.custom_name ?? "").trim().slice(0, 80);
  if (cn) {
    const cp = parseInt(String(form.custom_price ?? ""), 10), cq = Math.min(10, Math.max(1, parseInt(String(form.custom_qty ?? "1"), 10) || 1));
    if (!(cp >= 1 && cp <= 500000)) return c.redirect(back("/seller/orders/new", undefined, "Enter the price of the other item."));
    lines.push({ id: null, name: cn, qty: cq, price: cp });
  }
  if (!lines.length) return c.redirect(back("/seller/orders/new", undefined, "Choose at least one item."));
  const saved = await saveOrder(c.env, shop.id, d.data, lines, d.data.payment_method, "seller");
  if (!saved.ok) return c.redirect(back("/seller/orders/new", undefined, saved.error === "stock" ? "Not enough stock for one of the items." : "Could not save the order. Try again."));
  return c.redirect(back(`/seller/orders/${saved.id}`, `Order #${saved.number} saved. Send it to the customer on WhatsApp below.`));
});

seller.get("/seller/orders/:id", async (c) => {
  const shop = c.var.shop;
  const o = await ownOrder(c, shop.id, c.req.param("id"));
  if (!o) return c.redirect(back("/seller/orders", undefined, "Order not found."));
  const { results: items } = await c.env.DB.prepare("SELECT name, qty, price FROM order_items WHERE order_id = ? AND shop_id = ?").bind(o.id, shop.id).all<{ name: string; qty: number; price: number }>();
  const { results: couriers } = await c.env.DB.prepare("SELECT id, name FROM couriers ORDER BY name").all<{ id: string; name: string }>();
  const st = o.status as string, ps = o.payment_status as string;
  const canPay = o.payment_method === "upi_manual" && (ps === "proof_uploaded" || ps === "pending") && st !== "cancelled";
  const canConfirmCod = o.payment_method === "cod" && st === "placed";
  const canPack = st === "confirmed";
  const canDispatch = (st === "confirmed" || st === "packed") && (ps === "confirmed" || ps === "cod");
  // Free customer updates: a tap opens the seller's own WhatsApp with the message and the customer's private order link.
  const orderLink = `${new URL(c.req.url).origin}/s/${shop.slug}/order/${o.number}?k=${await trackKey(c.env, shop.id, o.number as number)}`;
  const waText = buyerUpdateText({ shop: shop.name, name: o.buyer_name as string, number: o.number as number, total: o.total as number, status: st, paymentStatus: ps, method: o.payment_method as string, courier: o.courier as string | null, trackingId: o.tracking_id as string | null, link: orderLink });
  const waHref = `https://wa.me/91${o.buyer_phone as string}?text=${encodeURIComponent(waText)}`;
  const body = html`<h1>Order #${o.number as number}</h1><p>${chipFor({ status: st, payment_status: ps })}</p>
<div class="card"><strong>${o.buyer_name as string}</strong><br><a href="tel:${o.buyer_phone as string}">${o.buyer_phone as string}</a><br>${o.address as string}<br>${o.city as string} - ${o.pincode as string}</div>
<div class="card">${items.map((i) => html`<div class="row"><span>${i.name} x ${i.qty}</span><span>${rupees(i.price * i.qty)}</span></div>`)}<div class="row"><strong>Total</strong><strong>${rupees(o.total as number)}</strong></div>
<div class="muted">${o.payment_method === "cod" ? "Cash on delivery" : "UPI"}${o.utr ? " | UTR: " + o.utr : ""}</div></div>
<div class="card"><strong>Update the customer</strong><p class="muted">Opens your WhatsApp with this message and their order link. You press send.</p><p style="white-space:pre-wrap;font-size:14px;background:var(--bg);padding:10px;border-radius:10px">${waText}</p><a class="btn ok big" href="${waHref}" target="_blank" rel="noopener">Send on WhatsApp</a></div>
${canPay ? html`<div class="card"><strong>Payment</strong><p class="muted">Check your bank / UPI app and confirm only after the money has arrived.</p>
<form method="post" action="/seller/orders/${o.id as string}/payment" class="row"><button name="action" value="confirm" class="btn ok" style="flex:1">Money received, confirm</button><button name="action" value="reject" class="btn er">Nahi aaya</button></form></div>` : ""}
${canConfirmCod ? html`<form method="post" action="/seller/orders/${o.id as string}/payment"><button name="action" value="confirm" class="btn ok big">Confirm COD order</button></form>` : ""}
${canPack ? html`<form method="post" action="/seller/orders/${o.id as string}/status"><button name="status" value="packed" class="btn big">Mark as packed</button></form>` : ""}
${canDispatch ? html`<form class="card" method="post" action="/seller/orders/${o.id as string}/tracking"><strong>Handed to courier</strong>
<label for="courier">Courier</label><select id="courier" name="courier">${couriers.map((x) => html`<option value="${x.id}">${x.name}</option>`)}</select>
<label for="tid">Tracking ID</label><input id="tid" name="tracking_id" required maxlength="40"><p><button class="btn big">Dispatch</button></p></form>` : ""}
${st === "dispatched" ? html`<form method="post" action="/seller/orders/${o.id as string}/status"><button name="status" value="delivered" class="btn ok big">Mark as delivered</button></form>` : ""}
${!["cancelled", "delivered", "dispatched"].includes(st) ? html`<form method="post" action="/seller/orders/${o.id as string}/status" style="margin-top:12px"><button name="status" value="cancelled" class="btn er big">Cancel order</button></form>` : ""}`;
  return c.html(portal(shop, "orders", "Order", body, flash(c)));
});

async function event(c: { env: AppBindings["Bindings"] }, orderId: string, shopId: string, type: string, detail: string) {
  await c.env.DB.prepare("INSERT INTO order_events (id, order_id, shop_id, at, type, detail) VALUES (?,?,?,?,?,?)").bind(newId(), orderId, shopId, new Date().toISOString(), type, detail).run();
}

seller.post("/seller/orders/:id/payment", async (c) => {
  const shop = c.var.shop;
  const o = await ownOrder(c, shop.id, c.req.param("id"));
  if (!o) return c.redirect(back("/seller/orders", undefined, "Order not found."));
  const action = (await c.req.parseBody()).action;
  if (o.status === "cancelled") return c.redirect(back(`/seller/orders/${o.id}`, undefined, "This cannot be done on a cancelled order."));
  if (action === "confirm") {
    await c.env.DB.prepare("UPDATE orders SET payment_status = CASE WHEN payment_method = 'cod' THEN 'cod' ELSE 'confirmed' END, status = CASE WHEN status = 'placed' THEN 'confirmed' ELSE status END WHERE id = ? AND shop_id = ?").bind(o.id, shop.id).run();
    await event(c, o.id as string, shop.id, "payment_confirmed", "seller");
    await whatsappText(c.env, "91" + (o.buyer_phone as string), `${shop.name}: your order #${o.number} is confirmed.`);
    return c.redirect(back(`/seller/orders/${o.id}`, "Order confirmed."));
  }
  if (action === "reject" && o.payment_method === "upi_manual") {
    await c.env.DB.prepare("UPDATE orders SET payment_status = 'rejected' WHERE id = ? AND shop_id = ?").bind(o.id, shop.id).run();
    await event(c, o.id as string, shop.id, "payment_rejected", "seller");
    return c.redirect(back(`/seller/orders/${o.id}`, "Payment marked as rejected. The customer can send the UTR again."));
  }
  return c.redirect(back(`/seller/orders/${o.id}`, undefined, "This action is not valid."));
});

const TRANSITIONS: Record<string, string[]> = { confirmed: ["packed", "cancelled"], placed: ["cancelled"], packed: ["cancelled"], dispatched: ["delivered"] };

seller.post("/seller/orders/:id/status", async (c) => {
  const shop = c.var.shop;
  const o = await ownOrder(c, shop.id, c.req.param("id"));
  if (!o) return c.redirect(back("/seller/orders", undefined, "Order not found."));
  const next = String((await c.req.parseBody()).status ?? "");
  if (!(TRANSITIONS[o.status as string] ?? []).includes(next)) return c.redirect(back(`/seller/orders/${o.id}`, undefined, "This change is not possible right now."));
  // Conditional update: a double-tap or second tab changes nothing and must not restock twice.
  const upd = await c.env.DB.prepare("UPDATE orders SET status = ? WHERE id = ? AND shop_id = ? AND status = ?").bind(next, o.id, shop.id, o.status).run();
  if ((upd.meta?.changes ?? 0) === 0) return c.redirect(back(`/seller/orders/${o.id}`, undefined, "This order was already updated."));
  if (next === "cancelled") {
    const { results } = await c.env.DB.prepare("SELECT product_id, qty FROM order_items WHERE order_id = ? AND shop_id = ?").bind(o.id, shop.id).all<{ product_id: string; qty: number }>();
    for (const it of results) await c.env.DB.prepare("UPDATE products SET stock = stock + ? WHERE id = ? AND shop_id = ?").bind(it.qty, it.product_id, shop.id).run();
  }
  await event(c, o.id as string, shop.id, next, "seller");
  return c.redirect(back(`/seller/orders/${o.id}`, "Status updated."));
});

seller.post("/seller/orders/:id/tracking", async (c) => {
  const shop = c.var.shop;
  const o = await ownOrder(c, shop.id, c.req.param("id"));
  if (!o) return c.redirect(back("/seller/orders", undefined, "Order not found."));
  if (!["confirmed", "packed"].includes(o.status as string) || !["confirmed", "cod"].includes(o.payment_status as string)) return c.redirect(back(`/seller/orders/${o.id}`, undefined, "Confirm the payment first."));
  const form = await c.req.parseBody();
  const tid = String(form.tracking_id ?? "").trim().slice(0, 40);
  if (!/^[A-Za-z0-9\-\/ ]{4,40}$/.test(tid)) return c.redirect(back(`/seller/orders/${o.id}`, undefined, "Enter a valid tracking ID."));
  const courier = await c.env.DB.prepare("SELECT name, tracking_url_template FROM couriers WHERE id = ?").bind(String(form.courier ?? "other")).first<{ name: string; tracking_url_template: string }>();
  if (!courier) return c.redirect(back(`/seller/orders/${o.id}`, undefined, "Choose a courier."));
  await c.env.DB.prepare("UPDATE orders SET status='dispatched', courier=?, tracking_id=?, tracking_url=?, dispatched_at=? WHERE id=? AND shop_id=?").bind(courier.name, tid, courier.tracking_url_template || null, new Date().toISOString(), o.id, shop.id).run();
  await event(c, o.id as string, shop.id, "dispatched", `${courier.name} ${tid}`);
  await whatsappText(c.env, "91" + (o.buyer_phone as string), `${shop.name}: your order #${o.number} has been dispatched. Courier: ${courier.name}, ID: ${tid}.`);
  return c.redirect(back(`/seller/orders/${o.id}`, "Dispatched. The customer can now see the tracking details."));
});

// ---- Shop settings and theme ----
const shopSchema = z.object({
  phone: z.string().regex(/^[6-9]\d{9}$/).or(z.literal("")),
  whatsapp: z.string().regex(/^[6-9]\d{9}$/).or(z.literal("")),
  email: z.string().email().max(120).or(z.literal("")),
  upi_id: z.string().regex(/^[\w.\-]{2,}@[A-Za-z]{2,}$/).or(z.literal("")),
  address: z.string().max(300),
  maps_url: z.string().url().max(500).or(z.literal("")),
  instagram: z.string().max(100),
  facebook: z.string().max(100),
  youtube: z.string().max(100),
});

seller.get("/seller/shop", (c) => {
  const shop = c.var.shop;
  const v = (x: string | null) => x ?? "";
  const body = html`<h1>My shop</h1><p><a href="/s/${shop.slug}">View shop</a></p>
<form class="card" method="post" action="/seller/shop"><h2 style="margin-top:0">Contact and payment</h2>
<label for="phone">Phone</label><input id="phone" name="phone" inputmode="numeric" maxlength="10" value="${v(shop.phone)}">
<label for="whatsapp">WhatsApp number</label><input id="whatsapp" name="whatsapp" inputmode="numeric" maxlength="10" value="${v(shop.whatsapp)}">
<label for="email">Email (for new-order alerts)</label><input id="email" name="email" type="email" value="${v(shop.email)}">
<label for="upi_id">UPI ID (like name@upi)</label><input id="upi_id" name="upi_id" value="${v(shop.upi_id)}">
<label for="address">Shop address</label><textarea id="address" name="address">${v(shop.address)}</textarea>
<label for="maps_url">Google Maps link</label><input id="maps_url" name="maps_url" type="url" value="${v(shop.maps_url)}">
<label for="instagram">Instagram</label><input id="instagram" name="instagram" value="${v(shop.instagram)}">
<label for="facebook">Facebook</label><input id="facebook" name="facebook" value="${v(shop.facebook)}">
<label for="youtube">YouTube</label><input id="youtube" name="youtube" value="${v(shop.youtube)}">
<p><button class="btn big">Save</button></p></form>
<form class="card" method="post" action="/seller/theme"><h2 style="margin-top:0">Website design</h2>${themeForm(shop)}<p><button class="btn big">Save design</button></p></form>`;
  return c.html(portal(shop, "shop", "My shop", body, flash(c)));
});

seller.post("/seller/shop", async (c) => {
  const shop = c.var.shop;
  const form = await c.req.parseBody();
  const clean = Object.fromEntries(Object.keys(shopSchema.shape).map((k) => [k, typeof form[k] === "string" ? (form[k] as string).trim() : ""]));
  const parsed = shopSchema.safeParse(clean);
  if (!parsed.success) return c.redirect(back("/seller/shop", undefined, "Some details are not valid (10-digit phone, UPI ID like name@bank)."));
  const d = parsed.data;
  await c.env.DB.prepare("UPDATE shops SET phone=?, whatsapp=?, email=?, upi_id=?, address=?, maps_url=?, instagram=?, facebook=?, youtube=? WHERE id=?")
    .bind(d.phone || null, d.whatsapp || null, d.email || null, d.upi_id || null, d.address || null, d.maps_url || null, d.instagram || null, d.facebook || null, d.youtube || null, shop.id).run();
  await c.env.DB.prepare("INSERT INTO preview_events (id, shop_id, at, type, meta_json) VALUES (?,?,?,?,?)").bind(newId(), shop.id, new Date().toISOString(), "change", '{"what":"settings"}').run();
  return c.redirect(back("/seller/shop", "Saved."));
});

seller.post("/seller/theme", async (c) => {
  const shop = c.var.shop;
  const raw0 = await c.req.parseBody({ all: true });
  const input: Record<string, unknown> = { ...raw0, sections: ([] as unknown[]).concat(raw0.sections ?? []) };
  const next = sanitizeThemePatch(input, parseTheme(shop.theme_json, shop.name, shop.category));
  await c.env.DB.prepare("UPDATE shops SET theme_json = ? WHERE id = ?").bind(JSON.stringify(next), shop.id).run();
  await c.env.DB.prepare("INSERT INTO preview_events (id, shop_id, at, type, meta_json) VALUES (?,?,?,?,?)").bind(newId(), shop.id, new Date().toISOString(), "change", '{"what":"theme"}').run();
  return c.redirect(back("/seller/shop", "Design updated. Open the shop to see it."));
});

seller.get("/seller/help", (c) => {
  const shop = c.var.shop;
  const body = html`<h1>Help</h1>
<div class="card"><strong>30-second videos (coming soon)</strong><ul><li>How to add a product</li><li>What to do when an order arrives</li><li>How to confirm a payment</li><li>How to add courier and tracking ID</li><li>Dukaan ka link share kaise karein</li></ul></div>
<div class="card"><strong>Need help?</strong><p>Message Vedhin Technology on WhatsApp. For a bug, send a screenshot.</p></div>`;
  return c.html(portal(shop, "help", "Help", body));
});
