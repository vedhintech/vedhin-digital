import { html, esc, raw, rupees, safeUrl, Raw } from "../lib/html";
import type { Shop } from "../types";
import { ATTR_FIELDS, CATEGORY_DEFAULTS } from "../lib/seller";
import { PALETTES, parseTheme, ALL_SECTIONS } from "../lib/theme";

export const CSS = `
:root{--bg:#F7F6F4;--s:#fff;--t:#1d1b20;--m:#6b6772;--p:#3B2A8C;--ac:#E8A33D;--b:#e5e2e8;--ok:#1b6b3a;--er:#b3261e}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--t);font:400 16px/1.55 'Hind',system-ui,sans-serif;padding-bottom:84px}
h1{font-size:26px;margin:0 0 4px}h2{font-size:19px;margin:22px 0 8px}a{color:var(--p)}
.w{max-width:720px;margin:0 auto;padding:16px}
.top{background:var(--s);border-bottom:1px solid var(--b);padding:12px 16px;display:flex;justify-content:space-between;align-items:center}
.top b{font-size:17px}
.tabs{position:fixed;left:0;right:0;bottom:0;background:var(--s);border-top:1px solid var(--b);display:grid;grid-template-columns:repeat(6,1fr);z-index:9}
.tabs a{display:grid;place-items:center;min-height:62px;font-size:13px;text-decoration:none;color:var(--m);padding:6px}
.tabs a[aria-current=page]{color:var(--p);font-weight:700;box-shadow:inset 0 3px var(--p)}
.card{background:var(--s);border:1px solid var(--b);border-radius:14px;padding:14px;margin:10px 0}
.row{display:flex;justify-content:space-between;gap:10px;align-items:center}
.stats{display:grid;grid-template-columns:1fr 1fr;gap:10px}.stats .card{margin:0}.stats strong{font-size:28px;display:block}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 20px;border-radius:12px;border:0;background:var(--p);color:#fff;font:600 16px 'Hind',sans-serif;text-decoration:none;cursor:pointer}
.btn.s{background:var(--s);color:var(--t);border:1px solid var(--b)}.btn.ok{background:var(--ok)}.btn.er{background:var(--er)}.btn.big{width:100%;min-height:56px;font-size:18px}
label{display:block;font-weight:600;margin:14px 0 6px}
input,select,textarea{width:100%;min-height:48px;padding:10px 12px;border:1px solid var(--b);border-radius:10px;font:400 16px 'Hind',sans-serif;background:#fff;color:var(--t)}
textarea{min-height:90px}input[type=checkbox]{width:24px;min-height:24px}.cb{display:flex;gap:10px;align-items:center;margin:12px 0}.cb label{margin:0}
.chip{display:inline-block;padding:2px 10px;border-radius:99px;font-size:13px;background:var(--b)}.chip.g{background:#d9f0e1;color:var(--ok)}.chip.y{background:#fdecc8;color:#7a5200}.chip.r{background:#f9dedc;color:var(--er)}
.msg{background:#e8f5ec;color:var(--ok);padding:10px 14px;border-radius:10px;margin:10px 0}.msg.e{background:#f9dedc;color:var(--er)}
.thumb{width:56px;height:70px;border-radius:8px;object-fit:cover;background:var(--b)}
.muted{color:var(--m);font-size:14px}.sw{display:flex;gap:8px;flex-wrap:wrap}.sw label{display:flex;align-items:center;gap:8px;margin:0;font-weight:500;border:1px solid var(--b);border-radius:10px;padding:8px 12px;background:#fff}.sw input{width:auto;min-height:auto}
:focus-visible{outline:3px solid var(--ac);outline-offset:2px}
.chat{display:flex;flex-direction:column;gap:8px;margin:12px 0 150px}.bub{max-width:86%;padding:10px 13px;border-radius:14px;white-space:pre-wrap;word-break:break-word;line-height:1.45}
.bub.me{align-self:flex-end;background:var(--p);color:#fff;border-bottom-right-radius:4px}.bub.bot{align-self:flex-start;background:var(--s);border:1px solid var(--b);border-bottom-left-radius:4px}
.bub img{display:block;max-width:180px;border-radius:10px;margin-bottom:6px}
.composer{position:fixed;left:0;right:0;bottom:62px;background:var(--bg);border-top:1px solid var(--b);padding:8px 10px;z-index:8}
.composer .in{display:flex;gap:6px;max-width:720px;margin:0 auto}.composer input[type=text]{flex:1;min-height:46px}
.composer .qk{display:flex;gap:6px;overflow-x:auto;max-width:720px;margin:0 auto 8px;padding-bottom:2px}.composer .qk button{flex:none;min-height:38px;border:1px solid var(--b);background:var(--s);border-radius:99px;padding:0 14px;font:500 14px 'Hind',sans-serif;cursor:pointer;color:var(--t)}
.cam{display:inline-grid;place-items:center;min-width:48px;min-height:46px;border:1px solid var(--b);border-radius:10px;background:var(--s);cursor:pointer;font-size:20px}.cam input{position:absolute;width:1px;height:1px;opacity:0}
@media(max-width:380px){.tabs a{font-size:11px;padding:4px}}
`;

type Tab = "home" | "orders" | "products" | "shop" | "help" | "chat";

export function portal(shop: Shop, active: Tab, title: string, body: Raw | string, flash?: { m?: string; e?: string }): string {
  const tab = (id: Tab, href: string, label: string) => `<a href="${href}" ${active === id ? 'aria-current="page"' : ""}>${label}</a>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | Vedhin</title><meta name="robots" content="noindex"><meta name="theme-color" content="#3B2A8C">
<link rel="manifest" href="/seller/manifest.webmanifest"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hind:wght@400;500;600&display=swap"><style>${CSS}</style></head><body>
<div class="top"><b>${esc(shop.name)}</b><form method="post" action="/seller/logout"><button class="btn s" style="min-height:40px">Logout</button></form></div>
<div class="w">${flash?.m ? `<div class="msg" role="status">${esc(flash.m)}</div>` : ""}${flash?.e ? `<div class="msg e" role="alert">${esc(flash.e)}</div>` : ""}${body}</div>
<nav class="tabs" aria-label="Menu">${tab("home", "/seller", "Home")}${tab("orders", "/seller/orders", "Orders")}${tab("products", "/seller/products", "Products")}${tab("chat", "/seller/assistant", "Assistant")}${tab("shop", "/seller/shop", "Shop")}${tab("help", "/seller/help", "Help")}</nav></body></html>`;
}

export function loginPage(error?: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Seller login | Vedhin</title><meta name="robots" content="noindex"><style>${CSS}</style></head><body><div class="w" style="padding-top:48px"><h1>Seller login</h1>
${error ? `<div class="msg e" role="alert">${esc(error)}</div>` : ""}
<div class="card"><p>Open the <strong>login link</strong> you received from Vedhin Technology. It arrives on WhatsApp.</p><p class="muted">If the link has expired, ask Vedhin for a new one.</p></div></div></body></html>`;
}

export const ORDER_FILTERS: Record<string, string> = { new: "New", payment: "Check payment", pack: "To pack", dispatched: "Dispatched", all: "All" };

export function chipFor(o: { status: string; payment_status: string }): Raw {
  if (o.status === "cancelled") return html`<span class="chip r">Cancelled</span>`;
  if (o.status === "delivered") return html`<span class="chip g">Delivered</span>`;
  if (o.status === "dispatched") return html`<span class="chip g">Dispatched</span>`;
  if (o.payment_status === "proof_uploaded") return html`<span class="chip y">Check payment</span>`;
  if (o.payment_status === "pending") return html`<span class="chip y">Payment pending</span>`;
  if (o.status === "packed") return html`<span class="chip">Packed</span>`;
  return html`<span class="chip g">To pack</span>`;
}

export function productForm(shop: Shop, p: Record<string, unknown> | null, attrs: Record<string, unknown>): Raw {
  const cat = shop.category ?? "other";
  const cats = CATEGORY_DEFAULTS[cat] ?? CATEGORY_DEFAULTS.other!;
  const fields = ATTR_FIELDS[cat] ?? ATTR_FIELDS.other!;
  const v = (k: string) => (p ? (p[k] as string | number | null) ?? "" : "");
  return html`<label for="name">Product name</label><input id="name" name="name" required maxlength="80" value="${v("name")}">
<label for="description">Description</label><textarea id="description" name="description" maxlength="600">${v("description")}</textarea>
<label for="category">Category</label><select id="category" name="category">${cats.map((c) => html`<option ${String(v("category")).toLowerCase() === c.toLowerCase() ? "selected" : ""}>${c}</option>`)}</select>
<div class="row"><div style="flex:1"><label for="price">Price (₹)</label><input id="price" name="price" type="number" inputmode="numeric" min="1" max="500000" required value="${v("price")}"></div>
<div style="flex:1"><label for="mrp">MRP (₹, optional)</label><input id="mrp" name="mrp" type="number" inputmode="numeric" min="0" max="500000" value="${v("mrp")}"></div></div>
<label for="stock">Stock quantity</label><input id="stock" name="stock" type="number" inputmode="numeric" min="0" max="9999" required value="${p ? v("stock") : 1}">
<label for="image">Photo (camera or gallery)</label><input id="image" name="image" type="file" accept="image/*" capture="environment">
<div class="card" style="margin:10px 0"><button type="button" id="ai-fill" class="btn s" style="width:100%">Fill name and details from photo</button><p class="muted" id="ai-msg" role="status" style="margin:8px 0 0">Take or choose a photo, then tap the button. Check the details before you save.</p></div>
<script>(function(){var f=document.getElementById('image'),b=document.getElementById('ai-fill'),m=document.getElementById('ai-msg');if(!f||!b)return;
function small(file){return new Promise(function(ok,no){var u=URL.createObjectURL(file),i=new Image();i.onload=function(){var s=Math.min(1,1280/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.round(i.width*s);c.height=Math.round(i.height*s);c.getContext('2d').drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(u);c.toBlob(function(x){x?ok(x):no()},'image/jpeg',0.85)};i.onerror=no;i.src=u})}
b.addEventListener('click',function(){var file=f.files&&f.files[0];if(!file){m.textContent='Choose a photo first.';return}
b.disabled=true;m.textContent='Reading your photo...';
small(file).then(function(blob){var fd=new FormData();fd.append('image',blob,'photo.jpg');return fetch('/seller/api/draft-from-photo',{method:'POST',body:fd,credentials:'same-origin'})})
.then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j}})})
.then(function(x){if(!x.ok){m.textContent=x.j.error||'Could not read the photo. Please type the details.';return}
var d=x.j.draft||{},n=document.getElementById('name'),t=document.getElementById('description'),c=document.getElementById('category');
if(n&&!n.value)n.value=d.name||'';if(t&&!t.value)t.value=d.description||'';
if(c&&d.category){for(var k=0;k<c.options.length;k++){if(c.options[k].text.toLowerCase()===String(d.category).toLowerCase()){c.selectedIndex=k;break}}}
m.textContent='Done. Please check the name and details, then set the price.'})
.catch(function(){m.textContent='Could not read the photo. Please type the details.'})
.then(function(){b.disabled=false})})})();</script>
<label for="image_url">Or a photo link (optional)</label><input id="image_url" name="image_url" type="url" placeholder="https://...">
<h2>Details</h2>
${fields.map((f) => (f.type === "bool" ? html`<div class="cb"><input type="checkbox" id="a_${f.key}" name="a_${f.key}" ${attrs[f.key] === true ? "checked" : ""}><label for="a_${f.key}">${f.label}</label></div>` : html`<label for="a_${f.key}">${f.label}</label><input id="a_${f.key}" name="a_${f.key}" maxlength="80" value="${(attrs[f.key] as string) ?? ""}">`))}`;
}

export function themeForm(shop: Shop): Raw {
  const th = parseTheme(shop.theme_json, shop.name, shop.category);
  return html`<label for="headline">Main headline</label><input id="headline" name="headline" maxlength="90" value="${th.hero.headline}">
<label for="sub">Line under the headline</label><input id="sub" name="sub" maxlength="160" value="${th.hero.sub}">
<label for="cta">Button text</label><input id="cta" name="cta" maxlength="30" value="${th.hero.cta}">
<label for="announcement">Top bar (offer / delivery)</label><input id="announcement" name="announcement" maxlength="120" value="${th.announcement}">
<label for="story">About the shop</label><textarea id="story" name="story" maxlength="600">${th.story}</textarea>
<label>Colour</label><div class="sw">${Object.values(PALETTES).map((p) => html`<label><input type="radio" name="palette" value="${p.id}" ${th.palette === p.id ? "checked" : ""}><span style="width:18px;height:18px;border-radius:50%;background:${raw(esc(p.primary))};display:inline-block"></span>${p.label}</label>`)}</div>
<label for="logo_text">Logo text</label><input id="logo_text" name="logo_text" maxlength="18" value="${th.logo.text}">
<label for="logo_icon">Logo symbol</label><select id="logo_icon" name="logo_icon">${["lotus", "mirror", "jhumka", "bangle", "bindi"].map((i) => html`<option ${th.logo.icon === i ? "selected" : ""}>${i}</option>`)}</select>
<label for="logo_layout">Logo style</label><select id="logo_layout" name="logo_layout">${["stacked", "inline", "monogram"].map((i) => html`<option ${th.logo.layout === i ? "selected" : ""}>${i}</option>`)}</select>
<label>Sections to show</label><div class="sw">${ALL_SECTIONS.filter((s) => s !== "footer").map((s) => html`<label><input type="checkbox" name="sections" value="${s}" ${th.sections.includes(s) ? "checked" : ""}>${s.replace(/_/g, " ")}</label>`)}</div>`;
}

export { rupees, safeUrl, html, raw, esc };

/** Seller assistant chat: server-rendered, works without JavaScript (the photo picker sends itself when JS is on). */
export function assistantPage(shop: Shop, log: { me: boolean; text: string; image?: string | null }[], quick: string[], fl?: { m?: string; e?: string }): string {
  const bubbles = log.map((m) => html`<div class="bub ${m.me ? "me" : "bot"}">${safeUrl(m.image) ? raw(`<img src="${esc(safeUrl(m.image))}" alt="">`) : ""}${m.text}</div>`);
  const body = html`<h1>Vedhin assistant</h1><p class="muted">Add products and change prices by chat. Nothing goes on your site until you say yes.</p>
<div class="chat" id="chat" role="log" aria-live="polite">${bubbles}</div>
<form class="composer" method="post" action="/seller/assistant" enctype="multipart/form-data" id="af">
${quick.length ? html`<div class="qk">${quick.map((q) => html`<button type="submit" name="text" value="${q}">${q}</button>`)}</div>` : ""}
<div class="in"><label class="cam" title="Photo">📷<input type="file" name="image" accept="image/jpeg,image/png,image/webp" id="pic" aria-label="Photo"></label>
<input type="text" name="text" id="txt" maxlength="600" autocomplete="off" placeholder="Type here / यहाँ लिखें" aria-label="Message"><button class="btn" type="submit" name="send" value="1">Send</button></div></form>
<script>(function(){var c=document.getElementById('chat');if(c)window.scrollTo(0,document.body.scrollHeight);var p=document.getElementById('pic');if(p)p.addEventListener('change',function(){if(p.files&&p.files.length){var t=document.getElementById('txt');if(t)t.removeAttribute('name');document.getElementById('af').submit()}});var f=document.getElementById('af');f&&f.addEventListener('submit',function(e){var s=e.submitter;if(s&&s.name==='text'){var t=document.getElementById('txt');if(t)t.removeAttribute('name')}})})();</script>`;
  return portal(shop, "chat", "Assistant", body, fl);
}
