import { html, esc, raw, rupees, safeUrl, Raw } from "../lib/html";
import { PALETTES, FONT_PAIRS, parseTheme, logoSvg, isJewelLabel, type Theme } from "../lib/theme";
import type { Shop } from "../types";
import { LANGS, isRtl, trFor, type Lang, type Tr, type UiKey } from "../i18n";
import { en } from "../i18n/ui-en";
import { qrSvg, upiUri } from "../lib/qr";
import { buyerGreeting } from "../lib/buyer-bot";

export interface ProductRow {
  id: string;
  name: string;
  description: string | null;
  category: string | null;
  price: number;
  mrp: number | null;
  stock: number;
  sold_out: number;
  attributes_json: string | null;
  image?: string | null;
}

const variantOf = (shop: Shop) => (shop.category === "jewellery" || shop.template_id?.startsWith("jewellery") ? "jewellery" : "dress");
const base = (shop: Shop) => `/s/${shop.slug}`;
export const waLink = (num: string | null, text: string) => {
  const d = (num ?? "").replace(/\D/g, "");
  if (!d) return "";
  const full = d.length === 10 ? "91" + d : d;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
};

/**
 * Design system for every shop (both templates). Tokens: one palette per shop (bg, surface, text, muted, primary,
 * accent, border), a display face + Hind body (Devanagari ready), an 4/8px spacing rhythm, two radii.
 * Jewellery: serif display, near-square corners, thin gold rules, arch frames. Dress: grotesk display, soft corners.
 * Mobile first, no framework, no external JS. Colour mixing uses color-mix (fallbacks are plain tokens).
 */
function css(variant: "dress" | "jewellery", themeId: string): string {
  const p = PALETTES[themeId]!;
  const f = FONT_PAIRS[variant]!;
  const sq = variant === "jewellery";
  return `
:root{--bg:${p.bg};--surface:${p.surface};--text:${p.text};--muted:${p.muted};--primary:${p.primary};--on-primary:${p.onPrimary};--accent:${p.accent};--border:${p.border};--display:${f.display};--body:${f.body};--r:${sq ? "2px" : "14px"};--r-lg:${sq ? "4px" : "22px"};--shadow:0 1px 2px rgba(20,10,10,.04),0 8px 24px color-mix(in srgb,var(--primary) 8%,transparent);--wash:color-mix(in srgb,var(--accent) 10%,var(--bg))}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%;scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--text);font:400 16px/1.65 var(--body);padding-bottom:84px;-webkit-font-smoothing:antialiased}
img,svg{max-width:100%;display:block}a{color:inherit}
h1,h2,h3{font-family:var(--display);line-height:1.08;margin:0;letter-spacing:${sq ? "-.01em" : "-.02em"};font-weight:${sq ? 600 : 700}}
.wrap{max-width:1180px;margin:0 auto;padding:0 20px}
:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.preview{background:var(--text);color:var(--bg);font-size:13px;text-align:center;padding:8px 12px}
.ann{background:var(--text);color:var(--bg);font-size:13px;letter-spacing:.04em;text-align:center;padding:9px 12px}
header.top{position:sticky;top:0;z-index:20;background:color-mix(in srgb,var(--bg) 88%,transparent);-webkit-backdrop-filter:saturate(1.4) blur(12px);backdrop-filter:saturate(1.4) blur(12px);border-bottom:1px solid var(--border)}
header.top .wrap{display:flex;align-items:center;justify-content:space-between;min-height:68px;gap:16px}
.logo{color:var(--primary);text-decoration:none;font-family:var(--display);flex:none}
.cartbtn{position:relative;display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 16px;border:1px solid var(--border);border-radius:999px;background:var(--surface);text-decoration:none;font-weight:600;font-size:15px}
.cartbtn b{min-width:22px;height:22px;border-radius:11px;background:var(--primary);color:var(--on-primary);font-size:12px;display:inline-grid;place-items:center}
.eyebrow{display:inline-block;font:600 12px/1.2 var(--body);letter-spacing:.2em;text-transform:uppercase;color:var(--accent);margin-bottom:14px}
.eyebrow::before{content:"";display:inline-block;width:28px;height:1px;background:currentColor;vertical-align:middle;margin-inline-end:10px}
/* Hero: words left, the shop's best piece in an arch on the right */
.hero{position:relative;overflow:hidden;background:radial-gradient(900px 420px at 85% -10%,color-mix(in srgb,var(--accent) 22%,transparent),transparent 70%),radial-gradient(700px 380px at -10% 110%,color-mix(in srgb,var(--primary) 12%,transparent),transparent 70%),var(--bg)}
.hero .wrap{display:grid;gap:36px;align-items:center;padding-top:44px;padding-bottom:52px}
@media(min-width:860px){.hero .wrap{grid-template-columns:1.15fr .85fr;gap:56px;padding-top:72px;padding-bottom:84px}}
.hero h1{font-size:clamp(40px,7.4vw,78px);max-width:13ch;color:var(--text)}
.hero h1 em{font-style:${sq ? "italic" : "normal"};color:var(--primary)}
.hero p{font-size:clamp(17px,2.2vw,19px);max-width:38ch;margin:18px 0 30px;color:var(--muted)}
.ctas{display:flex;gap:12px;flex-wrap:wrap}
.arch{position:relative;aspect-ratio:4/5;max-width:420px;width:100%;justify-self:center;border-radius:${sq ? "999px 999px 4px 4px" : "28px"};overflow:hidden;background:var(--wash);box-shadow:var(--shadow)}
.arch img{width:100%;height:100%;object-fit:cover}
.arch::after{content:"";position:absolute;inset:10px;border:1px solid color-mix(in srgb,var(--accent) 70%,transparent);border-radius:inherit;pointer-events:none}
.arch .badge{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);background:var(--surface);color:var(--text);border-radius:999px;padding:8px 16px;font-size:14px;font-weight:600;white-space:nowrap;box-shadow:var(--shadow)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:0 26px;border-radius:${sq ? "2px" : "999px"};border:1px solid transparent;font:600 15px var(--body);letter-spacing:${sq ? ".06em" : "0"};${sq ? "text-transform:uppercase;" : ""}text-decoration:none;cursor:pointer;background:var(--primary);color:var(--on-primary);transition:transform .15s ease-out,background-color .15s ease-out,box-shadow .15s ease-out}
.btn:hover{transform:translateY(-1px);box-shadow:var(--shadow)}
.btn.light{background:var(--on-primary);color:var(--primary)}
.btn.ghost{background:transparent;color:var(--text);border-color:color-mix(in srgb,var(--text) 22%,transparent)}
.btn.wa{background:#1f8f4d;color:#fff}
.btn:disabled{opacity:.5;cursor:not-allowed;transform:none}
.lehariya{height:6px;background:repeating-linear-gradient(135deg,var(--accent) 0 8px,var(--primary) 8px 16px,var(--surface) 16px 24px);opacity:.9}
/* Trust strip */
.trust{border-top:1px solid var(--border);border-bottom:1px solid var(--border);background:var(--surface)}
.trust ul{list-style:none;margin:0;padding:18px 0;display:grid;grid-template-columns:repeat(2,1fr);gap:18px 14px}
@media(min-width:860px){.trust ul{grid-template-columns:repeat(4,1fr);padding:22px 0}}
.trust li{display:flex;gap:12px;align-items:flex-start}
.trust svg{flex:none;width:28px;height:28px;color:var(--accent)}
.trust b{display:block;font-size:15px;line-height:1.3}.trust span{font-size:13px;color:var(--muted)}
section{padding:56px 0}@media(min-width:860px){section{padding:80px 0}}
.shead{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:28px}
.shead h2,section h2{font-size:clamp(28px,4.6vw,44px)}
.shead a{font-weight:600;font-size:15px;text-decoration:none;border-bottom:1px solid var(--accent);padding-bottom:2px;white-space:nowrap}
/* Category tiles */
.cats{display:grid;grid-template-columns:repeat(2,1fr);gap:14px}
@media(min-width:860px){.cats{grid-template-columns:repeat(4,1fr);gap:20px}}
.cat{position:relative;display:block;aspect-ratio:3/4;border-radius:var(--r-lg);overflow:hidden;text-decoration:none;background:var(--wash)}
.cat img{width:100%;height:100%;object-fit:cover;transition:transform .5s ease-out}
.cat:hover img{transform:scale(1.04)}
.cat span{position:absolute;inset:auto 0 0 0;padding:40px 16px 16px;background:linear-gradient(transparent,color-mix(in srgb,var(--text) 72%,transparent));color:#fff;font-family:var(--display);font-size:22px;text-transform:capitalize}
.chips{display:flex;gap:8px;overflow-x:auto;padding-bottom:8px;margin-bottom:22px;scrollbar-width:thin}
.chip{flex:none;min-height:42px;padding:0 18px;border-radius:999px;border:1px solid var(--border);background:var(--surface);font:500 14px var(--body);cursor:pointer;color:var(--text);text-transform:capitalize}
.chip[aria-pressed=true]{background:var(--text);color:var(--bg);border-color:var(--text)}
.tools{display:flex;gap:10px;margin-bottom:14px;flex-wrap:wrap}.tools input{flex:1 1 220px}.tools select{flex:0 0 auto;width:auto;min-width:170px}
.gal{display:flex;gap:8px;overflow-x:auto;scroll-snap-type:x mandatory;margin-top:10px}.gal button{flex:none;width:64px;height:80px;padding:0;border:1px solid var(--border);border-radius:8px;overflow:hidden;cursor:pointer;background:var(--wash);scroll-snap-align:start}.gal button[aria-current=true]{outline:2px solid var(--primary)}.gal img{width:100%;height:100%;object-fit:cover}
/* Product cards */
.grid{display:grid;grid-template-columns:repeat(2,1fr);gap:22px 14px}
@media(min-width:860px){.grid{grid-template-columns:repeat(4,1fr);gap:36px 22px}}
.card{position:relative;text-decoration:none;display:flex;flex-direction:column;gap:12px}
.card .im{position:relative;aspect-ratio:${sq ? "4/5" : "3/4"};background:var(--wash);border-radius:var(--r-lg);overflow:hidden}
.card .im img{width:100%;height:100%;object-fit:cover;transition:transform .5s ease-out}
.card:hover .im img{transform:scale(1.04)}
.card .off{position:absolute;top:10px;left:10px;background:var(--primary);color:var(--on-primary);font-size:12px;font-weight:600;padding:4px 9px;border-radius:999px}
.card .tx{padding:0 2px}
.card h3{font-size:${sq ? 21 : 17}px;margin-bottom:4px;font-weight:${sq ? 600 : 600}}
.price{font-weight:600}.mrp{color:var(--muted);text-decoration:line-through;margin-inline-start:8px;font-weight:400;font-size:14px}
.tag{display:inline-block;font-size:12px;padding:3px 10px;border-radius:999px;background:var(--wash);color:var(--text);border:1px solid var(--border)}
.tag.so{background:var(--text);color:var(--bg);border-color:var(--text)}
/* How to order */
.how{background:var(--surface);border-top:1px solid var(--border);border-bottom:1px solid var(--border)}
.steps{list-style:none;margin:0;padding:0;display:grid;gap:18px;counter-reset:s}
@media(min-width:860px){.steps{grid-template-columns:repeat(3,1fr);gap:28px}}
.steps li{counter-increment:s;padding:24px;border:1px solid var(--border);border-radius:var(--r-lg);background:var(--bg)}
.steps li::before{content:counter(s,decimal-leading-zero);display:block;font-family:var(--display);font-size:34px;color:var(--accent);margin-bottom:8px}
/* Story */
.story .wrap{display:grid;gap:28px;align-items:center}
@media(min-width:860px){.story .wrap{grid-template-columns:.8fr 1.2fr;gap:64px}}
.mono{aspect-ratio:1;max-width:320px;width:100%;justify-self:center;display:grid;place-items:center;border-radius:${sq ? "999px" : "32px"};background:var(--wash);border:1px solid var(--border);font-family:var(--display);font-size:clamp(80px,14vw,140px);color:var(--primary)}
.story p{max-width:58ch;font-size:clamp(17px,2vw,19px);color:var(--muted)}
.info{display:grid;gap:12px}
/* Footer */
.footer{background:var(--text);color:var(--bg);padding:56px 0 130px}
.footer .cols{display:grid;gap:28px}
@media(min-width:860px){.footer .cols{grid-template-columns:1.4fr 1fr 1fr 1fr;gap:40px}}
.footer h3{font-size:24px;margin-bottom:10px;color:var(--bg)}
.footer h4{font:600 12px var(--body);letter-spacing:.18em;text-transform:uppercase;opacity:.6;margin:0 0 12px}
.footer ul{list-style:none;margin:0;padding:0;display:grid;gap:8px}
.footer a{color:var(--bg);text-decoration:none;opacity:.88}.footer a:hover{opacity:1;text-decoration:underline}
.footer p{opacity:.75;margin:0;max-width:40ch}
.footer small{display:block;opacity:.55;margin-top:36px;padding-top:20px;border-top:1px solid color-mix(in srgb,var(--bg) 18%,transparent)}
/* Product page */
.crumbs{font-size:13px;color:var(--muted);padding-top:20px}.crumbs a{text-decoration:none}
.pd{display:grid;gap:28px;padding:16px 0 32px}
@media(min-width:860px){.pd{grid-template-columns:1.05fr .95fr;gap:56px;padding-top:24px}}
.pd .im{border-radius:var(--r-lg);overflow:hidden;aspect-ratio:${sq ? "4/5" : "3/4"};background:var(--wash)}
.pd .im img{width:100%;height:100%;object-fit:cover}
.pd h1{font-size:clamp(30px,4.6vw,48px)}
.pd .pr{font-size:24px;margin:14px 0 6px;display:flex;align-items:baseline;gap:10px;flex-wrap:wrap}
.pd .pr .off{font-size:13px;font-weight:600;color:var(--primary)}
.pd .fine{font-size:13px;color:var(--muted);margin:0 0 18px}
.pd .acts{display:flex;gap:12px;flex-wrap:wrap;margin:22px 0}
.pd .acts .btn{flex:1;min-width:180px}
.perks{list-style:none;margin:8px 0 0;padding:16px 0 0;border-top:1px solid var(--border);display:grid;gap:10px}
.perks li{display:flex;gap:10px;align-items:center;font-size:15px}.perks svg{width:20px;height:20px;color:var(--accent);flex:none}
.attrs{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}
.bar{position:fixed;left:0;right:0;bottom:0;z-index:30;background:color-mix(in srgb,var(--surface) 94%,transparent);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border-top:1px solid var(--border);padding:10px 16px;display:flex;gap:10px;justify-content:center}
.bar .btn{flex:1;max-width:280px}
@media(min-width:860px){.bar.pdbar{display:none}}
label{display:block;font-weight:600;margin:14px 0 6px}
input,select,textarea{width:100%;min-height:48px;padding:10px 14px;border:1px solid var(--border);border-radius:var(--r);background:var(--surface);font:400 16px var(--body);color:var(--text)}
textarea{min-height:96px}
.panel{background:var(--surface);border:1px solid var(--border);border-radius:var(--r-lg);padding:20px}
.qr{display:flex;flex-direction:column;align-items:center;gap:6px;margin:8px 0 14px}.qr svg{width:220px;height:220px;border-radius:8px;border:1px solid var(--border)}
.line{display:grid;grid-template-columns:64px 1fr auto;gap:12px;align-items:center;padding:12px 0;border-bottom:1px solid var(--border)}
.line img{width:64px;height:80px;object-fit:cover;border-radius:8px}
.qty{display:inline-flex;align-items:center;gap:6px}.qty button{width:40px;height:40px;border-radius:50%;border:1px solid var(--border);background:var(--surface);font-size:20px;cursor:pointer}
.total{display:flex;justify-content:space-between;font-size:20px;font-weight:700;padding-top:14px}
.timeline{display:grid;gap:0;margin:16px 0;padding:0;list-style:none}
.timeline li{position:relative;padding:0 0 18px 30px;color:var(--muted)}
.timeline li::before{content:"";position:absolute;left:6px;top:5px;width:12px;height:12px;border-radius:50%;background:var(--border)}
.timeline li::after{content:"";position:absolute;left:11px;top:19px;bottom:-5px;width:2px;background:var(--border)}
.timeline li:last-child::after{display:none}
.timeline li.done{color:var(--text);font-weight:600}.timeline li.done::before{background:var(--primary)}
.note{background:var(--wash);border-radius:var(--r);padding:12px 14px;font-size:15px}
.err{color:#b3261e;font-weight:600}.ok{color:#1b6b3a;font-weight:600}
.sr{position:absolute;left:-9999px}
@media(prefers-reduced-motion:no-preference){.hero h1,.hero p,.hero .ctas{animation:rise .7s cubic-bezier(.2,.7,.2,1) both}.hero p{animation-delay:.08s}.hero .ctas{animation-delay:.16s}.arch{animation:fade .9s ease-out both .1s}@keyframes rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}@keyframes fade{from{opacity:0;transform:scale(.98)}to{opacity:1;transform:none}}}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
@supports not (color:color-mix(in srgb,red,blue)){:root{--wash:var(--surface);--shadow:0 6px 20px rgba(0,0,0,.08)}header.top{background:var(--bg)}.hero{background:var(--bg)}.cat span{background:linear-gradient(transparent,rgba(0,0,0,.6))}.arch::after{border-color:var(--accent)}.btn.ghost{border-color:var(--border)}.bar{background:var(--surface)}.footer small{border-top-color:rgba(255,255,255,.18)}}
`;
}

/** Line icons for the trust strip and product perks (stroke = currentColor). */
const ICO: Record<string, string> = {
  pay: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h3"/></svg>',
  ship: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.6"/><circle cx="17" cy="17.5" r="1.6"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 12a8 8 0 01-11.6 7.1L4 20l1-4.2A8 8 0 1120 12z"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/></svg>',
};

const CLIENT_KEYS = ["addedToCart", "cartEmpty", "unavailable", "decrease", "increase", "networkError", "errInvalid", "errSomething", "utrInvalid", "utrThanks"] as const;

const CLIENT_JS = `
(function(){
var slug=document.body.dataset.slug,K='vd_cart_'+slug,T=window.T||{};
function get(){try{return JSON.parse(localStorage.getItem(K)||'[]')}catch(e){return[]}}
function set(c){try{localStorage.setItem(K,JSON.stringify(c))}catch(e){}badge()}
function badge(){var n=get().reduce(function(a,b){return a+b.qty},0);document.querySelectorAll('[data-count]').forEach(function(e){e.textContent=n})}
window.VD={get:get,set:set,add:function(id){var c=get(),f=c.find(function(x){return x.id===id});if(f)f.qty=Math.min(f.qty+1,10);else c.push({id:id,qty:1});set(c)}};
badge();
document.querySelectorAll('[data-add]').forEach(function(b){b.addEventListener('click',function(){VD.add(b.dataset.add);var o=b.textContent;b.textContent=T.addedToCart||'Added to cart';setTimeout(function(){b.textContent=o},1400)})});
var chips=document.querySelectorAll('.chip'),cat='',q=document.getElementById('q'),so=document.getElementById('sort'),grid=document.getElementById('grid');
function apply(){var t=q?q.value.trim().toLowerCase():'',n=0;document.querySelectorAll('.card[data-cat]').forEach(function(card){var ok=(!cat||card.dataset.cat===cat)&&(!t||(card.dataset.name||'').indexOf(t)>-1);card.style.display=ok?'':'none';if(ok)n++});var nm=document.getElementById('nomatch');if(nm)nm.hidden=n>0}
chips.forEach(function(ch){ch.addEventListener('click',function(){chips.forEach(function(x){x.setAttribute('aria-pressed','false')});ch.setAttribute('aria-pressed','true');cat=ch.dataset.cat;apply()})});
if(q)q.addEventListener('input',apply);
if(so&&grid){var orig=[].slice.call(grid.children);so.addEventListener('change',function(){var cs=orig.slice();if(so.value!=='new')cs.sort(function(a,b){return (so.value==='low'?1:-1)*((+a.dataset.price)-(+b.dataset.price))});cs.forEach(function(x){grid.appendChild(x)})})}
document.querySelectorAll('.gal button').forEach(function(b){b.addEventListener('click',function(){var m=document.getElementById('mainimg');if(m){m.src=b.dataset.src}document.querySelectorAll('.gal button').forEach(function(x){x.setAttribute('aria-current','false')});b.setAttribute('aria-current','true')})});
var ls=document.getElementById('langsel');
if(ls)ls.addEventListener('change',function(){var u=new URL(location.href);u.searchParams.set('lang',ls.value);location.href=u.toString()});
})();
`;

/** Free chat box (rules engine in src/lib/web-chat.ts). Replies are shown as text; only https links become links. */
const CHAT_JS = (L: string) => `(function(){var f=document.getElementById('chatfab'),b=document.getElementById('chatbox'),log=document.getElementById('chatlog'),fm=document.getElementById('chatform'),inp=document.getElementById('chatinput');if(!f||!b)return;var started=false;
function add(t,me){var d=document.createElement('div');d.className='msg '+(me?'me':'bot');String(t).split(/(https:\\/\\/[^\\s]+)/).forEach(function(p){if(/^https:\\/\\//.test(p)){var a=document.createElement('a');a.href=p;a.textContent=p;a.rel='noopener';a.target='_blank';d.appendChild(a)}else d.appendChild(document.createTextNode(p))});log.appendChild(d);log.scrollTop=log.scrollHeight}
function send(t){t=String(t||'').trim();if(!t)return;add(t,true);fetch('/s/'+document.body.dataset.slug+'/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text:t,lang:${JSON.stringify(L)}})}).then(function(r){return r.json()}).then(function(j){(j.replies||[j.error||'']).forEach(function(x){add(x,false)})}).catch(function(){add(window.T.networkError,false)})}
function open(o){b.hidden=!o;f.setAttribute('aria-expanded',String(o));if(o){if(!started){started=true;send('hi');log.firstChild&&log.removeChild(log.firstChild)}inp.focus()}}
f.onclick=function(){open(b.hidden)};document.getElementById('chatx').onclick=function(){open(false);f.focus()};
fm.onsubmit=function(e){e.preventDefault();send(inp.value);inp.value=''};
b.querySelectorAll('.chatq button').forEach(function(x){x.onclick=function(){send(x.dataset.q)}})})();`;

const EXTRA_CSS = `.chatfab{position:fixed;inset-inline-end:16px;bottom:88px;z-index:30;border:0;border-radius:999px;background:var(--primary);color:var(--on-primary);font:600 15px var(--body);padding:12px 18px;box-shadow:0 6px 20px rgba(0,0,0,.18);cursor:pointer}
.chatbox{position:fixed;inset-inline-end:12px;bottom:84px;z-index:31;width:min(360px,calc(100vw - 24px));max-height:70vh;display:flex;flex-direction:column;background:var(--surface);border:1px solid var(--border);border-radius:16px;box-shadow:0 12px 36px rgba(0,0,0,.2)}
.chatbox[hidden]{display:none}.chathd{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid var(--border);font-weight:700}.chathd button{border:0;background:none;font-size:22px;cursor:pointer;color:var(--text)}
.chatlog{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;min-height:160px}.msg{max-width:88%;padding:9px 12px;border-radius:12px;white-space:pre-wrap;word-break:break-word;font-size:15px;line-height:1.45}.msg.me{align-self:flex-end;background:var(--primary);color:var(--on-primary)}.msg.bot{align-self:flex-start;background:var(--bg);border:1px solid var(--border)}.msg a{color:inherit;text-decoration:underline}
.chatq{display:flex;gap:6px;flex-wrap:wrap;padding:0 12px 8px}.chatq button{border:1px solid var(--border);background:var(--bg);color:var(--text);border-radius:999px;padding:6px 10px;font:inherit;font-size:13px;cursor:pointer}
.chatin{display:flex;gap:6px;padding:10px;border-top:1px solid var(--border)}.chatin input{flex:1;min-height:42px;border:1px solid var(--border);border-radius:10px;padding:0 10px;font:inherit;background:var(--bg);color:var(--text)}.chatin button{min-height:42px;border:0;border-radius:10px;background:var(--primary);color:var(--on-primary);font:600 14px var(--body);padding:0 14px;cursor:pointer}
.nav{display:flex;gap:16px;flex-wrap:wrap;font-size:15px}.nav a{text-decoration:none;color:var(--text);padding:6px 0;border-bottom:2px solid transparent}.nav a:hover{border-color:var(--accent)}
@media(max-width:640px){header.top .wrap{flex-wrap:wrap}.nav{order:3;width:100%;justify-content:space-between;gap:8px;padding-bottom:8px;font-size:14px}}
.page{padding:28px 0 40px;max-width:760px}.page h1{font-size:34px;margin-bottom:14px}.page h2{font-size:24px;margin:26px 0 10px}.page ul{padding-inline-start:20px}.page li{margin:6px 0}.cbtns{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0}
.lang{min-height:40px;max-width:120px;border:1px solid var(--border);border-radius:10px;background:var(--surface);color:var(--text);font:inherit;font-size:14px;padding:0 8px;margin-inline-start:auto;margin-inline-end:8px}
[dir=rtl] .bar,[dir=rtl] .line{direction:rtl}`;

const jsonForScript = (o: unknown) => JSON.stringify(o).replace(/</g, "\\u003c");

/** Canonical link, Open Graph tags (WhatsApp/Instagram link previews) and JSON-LD, when the site origin is known. */
function seoHead(shop: Shop, title: string, o: { desc?: string; origin?: string; path?: string; image?: string; ld?: object; ogType?: string }): string {
  if (!o.origin) return "";
  const url = `${o.origin}${base(shop)}${o.path ?? ""}`;
  const img = o.image ? (o.image.startsWith("http") ? o.image : o.origin + o.image) : `${o.origin}${base(shop)}/icon.svg`;
  const d = (o.desc ?? shop.tagline ?? shop.name).slice(0, 200);
  return `<link rel="canonical" href="${esc(url)}"><meta property="og:type" content="${o.ogType ?? "website"}"><meta property="og:site_name" content="${esc(shop.name)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(d)}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image">${o.ld ? `<script type="application/ld+json">${jsonForScript(o.ld)}</script>` : ""}`;
}

export function layout(shop: Shop, L: Lang, title: string, body: Raw | string, opts: { script?: string; desc?: string; origin?: string; path?: string; image?: string; ld?: object; ogType?: string } = {}): string {
  const T = trFor(L);
  const theme = parseTheme(shop.theme_json, shop.name, shop.category);
  const variant = variantOf(shop);
  const p = PALETTES[theme.palette]!;
  const logo = theme.logo.mode === "upload" && safeUrl(theme.logo.url) ? `<img src="${esc(safeUrl(theme.logo.url))}" alt="${esc(shop.name)}" height="44">` : logoSvg(theme.logo, p.primary, p.accent);
  const preview = shop.status === "preview";
  const meta = LANGS.find((l) => l.code === L)!;
  const fontFam = meta.font ? meta.font.replace(/\+/g, " ") : "";
  const scriptFont = meta.font ? `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${meta.font}:wght@400;600;700&display=swap"><style>body,button,input,select,textarea,h1,h2,h3,.btn{font-family:'${fontFam}',system-ui,sans-serif}h1,h2,h3{letter-spacing:0;font-style:normal}</style>` : "";
  const clientT: Record<string, string> = {};
  for (const k of CLIENT_KEYS) clientT[k] = T(k);
  const langSel = `<select id="langsel" class="lang" aria-label="${esc(T("language"))}">${LANGS.map((l) => `<option value="${l.code}"${l.code === L ? " selected" : ""} lang="${l.code}">${esc(l.name)}</option>`).join("")}</select>`;
  return `<!doctype html><html lang="${L}" dir="${isRtl(L) ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<meta name="description" content="${esc((opts.desc ?? shop.tagline ?? shop.name).slice(0, 160))}"><meta name="theme-color" content="${p.primary}">${seoHead(shop, title, opts)}
<link rel="manifest" href="${base(shop)}/manifest.webmanifest"><link rel="icon" href="${base(shop)}/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="${base(shop)}/icon.svg">${preview ? '<meta name="robots" content="noindex,nofollow">' : ""}
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="${FONT_PAIRS[variant]!.link}">${scriptFont}
<style>${css(variant, theme.palette)}${EXTRA_CSS}</style></head>
<body data-slug="${esc(shop.slug)}">
${preview ? `<div class="preview">${esc(T("previewBanner", { shop: shop.name }))}</div>` : ""}
<header class="top"><div class="wrap"><a class="logo" href="${base(shop)}" aria-label="${esc(shop.name)}">${logo}</a><nav class="nav" aria-label="${esc(shop.name)}"><a href="${base(shop)}">${esc(T("navHome"))}</a><a href="${base(shop)}#collection">${esc(T("navShop"))}</a><a href="${base(shop)}/about">${esc(T("navAbout"))}</a><a href="${base(shop)}/contact">${esc(T("navContact"))}</a></nav>${langSel}<a class="cartbtn" href="${base(shop)}/cart">${esc(T("cart"))} <b data-count>0</b></a></div></header>
${body}
<button type="button" class="chatfab" id="chatfab" aria-expanded="false" aria-controls="chatbox">${esc(T("chatOpen"))}</button>
<section class="chatbox" id="chatbox" hidden aria-label="${esc(T("chatTitle", { shop: shop.name }))}"><div class="chathd"><span>${esc(T("chatTitle", { shop: shop.name }))}</span><button type="button" id="chatx" aria-label="${esc(T("chatClose"))}">&times;</button></div>
<div class="chatlog" id="chatlog" role="log" aria-live="polite"></div>
<div class="chatq"><button type="button" data-q="products">${esc(T("chatProducts"))}</button><button type="button" data-q="order status">${esc(T("chatOrder"))}</button><button type="button" data-q="payment">${esc(T("chatPay"))}</button><button type="button" data-q="seller">${esc(T("chatSeller"))}</button></div>
<form class="chatin" id="chatform"><input id="chatinput" maxlength="300" autocomplete="off" placeholder="${esc(T("chatPlaceholder"))}" aria-label="${esc(T("chatPlaceholder"))}"><button type="submit">${esc(T("chatSend"))}</button></form></section>
<script>window.T=${jsonForScript(clientT)};</script>
<script>${CHAT_JS(L)}</script>
<script>${CLIENT_JS}${opts.script ?? ""}</script>
<script>if('serviceWorker' in navigator){navigator.serviceWorker.register('${base(shop)}/sw.js',{scope:'${base(shop)}/'}).catch(function(){})}</script>
</body></html>`;
}

/** Product photo, or a drawn placeholder in the shop's colours until the seller adds a real photo. */
function imgOf(shop: Shop, pr: Pick<ProductRow, "id" | "image" | "category" | "name">): string {
  const u = safeUrl(pr.image);
  if (u) return u;
  const theme = parseTheme(shop.theme_json, shop.name, shop.category);
  let l = ((pr.category || pr.name) ?? "").slice(0, 28);
  // A jewellery shop never gets a dress drawing: unknown pieces fall back to a necklace.
  if (variantOf(shop) === "jewellery" && !isJewelLabel(l) && !isJewelLabel(pr.name ?? "")) l = "necklace";
  else if (!isJewelLabel(l) && isJewelLabel(pr.name ?? "")) l = (pr.name ?? "").slice(0, 28);
  return `/ph/${encodeURIComponent(pr.id)}.svg?l=${encodeURIComponent(l)}&p=${encodeURIComponent(theme.palette)}`;
}
const pctOff = (pr: ProductRow) => (pr.mrp && pr.mrp > pr.price ? Math.round(((pr.mrp - pr.price) / pr.mrp) * 100) : 0);

function card(shop: Shop, T: Tr, pr: ProductRow): Raw {
  const sold = pr.sold_out === 1 || pr.stock <= 0;
  const off = pctOff(pr);
  return html`<a class="card" href="${base(shop)}/p/${pr.id}" data-cat="${pr.category ?? ""}" data-name="${pr.name.toLowerCase()}" data-price="${pr.price}">
<div class="im">${raw(`<img src="${esc(imgOf(shop, pr))}" alt="${esc(pr.name)}" loading="lazy" width="400" height="500">`)}${off >= 5 && !sold ? html`<span class="off">${T("offPct", { n: off })}</span>` : ""}</div>
<div class="tx"><h3>${pr.name}</h3><div><span class="price">${rupees(pr.price)}</span>${pr.mrp && pr.mrp > pr.price ? html`<span class="mrp">${rupees(pr.mrp)}</span>` : ""}</div>${sold ? html`<span class="tag so">${T("soldOut")}</span>` : ""}</div></a>`;
}

/** Headline "Name: rest" shows the part after the colon in the accent style. */
function heroTitle(h: string): Raw {
  const i = h.indexOf(":");
  return i > 0 && i < h.length - 2 ? html`${h.slice(0, i + 1)} <em>${h.slice(i + 1).trim()}</em>` : html`${h}`;
}

function trustStrip(T: Tr): Raw {
  const it = (ico: string, t: UiKey, sub: UiKey) => html`<li>${raw(ICO[ico]!)}<div><b>${T(t)}</b><span>${T(sub)}</span></div></li>`;
  return html`<div class="trust"><div class="wrap"><ul>${it("pay", "trustPayTitle", "trustPaySub")}${it("ship", "trustShipTitle", "trustShipSub")}${it("chat", "trustChatTitle", "trustChatSub")}${it("check", "trustCheckTitle", "trustCheckSub")}</ul></div></div>`;
}

function siteFooter(shop: Shop, T: Tr, cats: string[]): Raw {
  const b = base(shop);
  const social = [["Instagram", shop.instagram], ["Facebook", shop.facebook], ["YouTube", shop.youtube]].filter(([, u]) => safeUrl(u as string | null)) as [string, string][];
  return html`<footer class="footer"><div class="wrap"><div class="cols">
<div><h3>${shop.name}</h3><p>${shop.tagline || ""}</p></div>
<div><h4>${T("footShop")}</h4><ul><li><a href="${b}#collection">${T("viewAll")}</a></li>${cats.slice(0, 5).map((c) => html`<li><a href="${b}/c/${encodeURIComponent(c)}" style="text-transform:capitalize">${c}</a></li>`)}</ul></div>
<div><h4>${T("footHelp")}</h4><ul><li><a href="${b}/track">${T("trackOrder")}</a></li><li><a href="${b}/shipping">${T("policies")}</a></li><li><a href="${b}/about">${T("navAbout")}</a></li><li><a href="${b}/privacy">${T("privacy")}</a></li></ul></div>
<div><h4>${T("footContact")}</h4><ul>${shop.phone ? html`<li><a href="tel:${shop.phone}">${shop.phone}</a></li>` : ""}${shop.email ? html`<li><a href="mailto:${shop.email}">${shop.email}</a></li>` : ""}${shop.address ? html`<li>${shop.address}</li>` : ""}${social.map(([n, u]) => html`<li><a href="${safeUrl(u)}" rel="noopener">${n}</a></li>`)}<li><a href="${b}/contact">${T("navContact")}</a></li></ul></div>
</div><small>© ${new Date().getFullYear()} ${shop.name}. ${T("poweredBy")}</small></div></footer>`;
}

/** schema.org data so Google shows the shop and product price properly. */
function storeLd(shop: Shop, origin: string, jewel: boolean): object {
  const o: Record<string, unknown> = { "@context": "https://schema.org", "@type": jewel ? "JewelryStore" : "ClothingStore", name: shop.name, url: `${origin}${base(shop)}`, image: `${origin}${base(shop)}/icon.svg` };
  if (shop.tagline) o.description = shop.tagline;
  if (shop.phone) o.telephone = shop.phone;
  if (shop.address) o.address = { "@type": "PostalAddress", streetAddress: shop.address, addressCountry: "IN" };
  const same = [shop.instagram, shop.facebook, shop.youtube].map((u) => safeUrl(u)).filter(Boolean);
  if (same.length) o.sameAs = same;
  return o;
}

export function homePage(shop: Shop, L: Lang, products: ProductRow[], botNumber?: string | null, origin = ""): string {
  const T = trFor(L);
  const theme = parseTheme(shop.theme_json, shop.name, shop.category);
  const jewel = variantOf(shop) === "jewellery";
  const sn = theme.logo.text || shop.name;
  // Seller-written text wins; empty means "use the translated default for the buyer's language".
  const headline = theme.hero.headline || T(jewel ? "heroHeadlineJewel" : "heroHeadlineDress", { name: sn });
  const sub = theme.hero.sub || T(jewel ? "heroSubJewel" : "heroSubDress");
  const cta = theme.hero.cta || T("shopNow");
  const announcement = theme.announcement || T("announcement");
  const story = theme.story || T("story", { shop: shop.name });
  const cats = [...new Set(products.map((x) => x.category).filter(Boolean))] as string[];
  const heroPr = products.find((x) => safeUrl(x.image) && x.sold_out !== 1) ?? products[0];
  const heroImg = heroPr ? imgOf(shop, heroPr) : `/ph/${encodeURIComponent(shop.slug)}.svg?l=${jewel ? "necklace" : "kurta"}&p=${encodeURIComponent(theme.palette)}`;
  const initials = sn.split(/\s+/).map((w) => w[0] ?? "").join("").slice(0, 2).toUpperCase();
  // With the buyer assistant on, the button opens the shop's WhatsApp assistant (pre-filled with the shop tag).
  const wa = botNumber ? waLink(botNumber, buyerGreeting(shop.slug)) : waLink(shop.whatsapp || shop.phone, `Hi, I found ${shop.name} on your website.`);
  const sec: Record<string, () => Raw | string> = {
    announcement_bar: () => html`<div class="ann">${announcement}</div>`,
    hero: () => html`<div class="hero"><div class="wrap"><div><span class="eyebrow">${T(jewel ? "eyebrowJewel" : "eyebrowDress")}</span><h1>${heroTitle(headline)}</h1><p>${sub}</p><div class="ctas"><a class="btn" href="#collection">${cta}</a>${wa ? html`<a class="btn ghost" href="${wa}" rel="noopener">${T("askOnWhatsapp")}</a>` : ""}</div></div>
<div class="arch">${raw(`<img src="${esc(heroImg)}" alt="${esc(heroPr?.name ?? shop.name)}" width="420" height="525" fetchpriority="high">`)}${heroPr ? html`<span class="badge">${heroPr.name} · ${rupees(heroPr.price)}</span>` : ""}</div></div></div>${trustStrip(T)}`,
    categories: () =>
      cats.length > 1
        ? html`<section><div class="wrap"><div class="shead"><h2>${T("shopByCategory")}</h2></div><div class="cats">${cats.slice(0, 8).map((c) => {
            const pr = products.find((x) => x.category === c && safeUrl(x.image)) ?? products.find((x) => x.category === c)!;
            return html`<a class="cat" href="${base(shop)}/c/${encodeURIComponent(c)}">${raw(`<img src="${esc(imgOf(shop, pr))}" alt="" loading="lazy" width="300" height="400">`)}<span>${c}</span></a>`;
          })}</div></div></section>`
        : "",
    featured_products: () => html`<section id="collection"><div class="wrap"><div class="shead"><h2>${T("featured")}</h2>${products.length > 8 ? html`<a href="#collection">${T("viewAll")}</a>` : ""}</div>
${products.length > 4 ? html`<div class="tools"><input type="search" id="q" placeholder="${T("searchPh")}" aria-label="${T("searchPh")}" autocomplete="off"><select id="sort" aria-label="${T("sortLabel")}"><option value="new">${T("sortNew")}</option><option value="low">${T("sortLow")}</option><option value="high">${T("sortHigh")}</option></select></div>` : ""}
${cats.length > 1 ? html`<div class="chips" role="group" aria-label="${T("collection")}"><button class="chip" aria-pressed="true" data-cat="">${T("all")}</button>${cats.map((c) => html`<button class="chip" aria-pressed="false" data-cat="${c}">${c}</button>`)}</div>` : ""}
${products.length ? html`<div class="grid" id="grid">${products.map((x) => card(shop, T, x))}</div><p class="panel" id="nomatch" hidden>${T("noMatch")}</p>` : html`<div class="panel">${T("noProducts")}</div>`}</div></section>
<section class="how"><div class="wrap"><div class="shead"><h2>${T("howTitle")}</h2></div><ol class="steps"><li>${T("how1")}</li><li>${T("how2")}</li><li>${T("how3")}</li></ol></div></section>`,
    story: () => html`<section class="story"><div class="wrap"><div class="mono" aria-hidden="true">${initials}</div><div><span class="eyebrow">${T("navAbout")}</span><h2>${shop.name}</h2><p>${story}</p><p><a class="btn ghost" href="${base(shop)}/about">${T("navAbout")}</a></p></div></div></section>`,
    location: () =>
      shop.address || shop.maps_url
        ? html`<section style="padding-top:0"><div class="wrap"><h2 style="margin-bottom:16px">${T("visitStore")}</h2><div class="panel info">${shop.address ? html`<div>${shop.address}</div>` : ""}${safeUrl(shop.maps_url) ? html`<div><a class="btn ghost" href="${safeUrl(shop.maps_url)}" rel="noopener">${T("openMaps")}</a></div>` : ""}</div></div></section>`
        : "",
    footer: () => siteFooter(shop, T, cats),
  };
  const body = theme.sections.map((s) => String(sec[s]?.() ?? "")).join("\n");
  const bar = wa ? `<div class="bar"><a class="btn wa" href="${esc(wa)}" rel="noopener">${esc(T("askOnWhatsapp"))}</a></div>` : "";
  const title = `${shop.name}${shop.tagline ? " | " + shop.tagline : ""}`;
  return layout(shop, L, title, raw(body + bar), { origin, path: "", image: heroImg, ld: origin ? storeLd(shop, origin, jewel) : undefined });
}

export function productPage(shop: Shop, L: Lang, pr: ProductRow, images: { url: string }[], botNumber?: string | null, origin = "", related: ProductRow[] = []): string {
  const T = trFor(L);
  let attrs: Record<string, unknown> = {};
  try {
    attrs = pr.attributes_json ? JSON.parse(pr.attributes_json) : {};
  } catch {
    attrs = {};
  }
  const label = (k: string) => {
    const key = `attr_${k}` as UiKey;
    return en[key] ? T(key) : k.replace(/_/g, " ");
  };
  const jewel = variantOf(shop) === "jewellery";
  const sold = pr.sold_out === 1 || pr.stock <= 0;
  const img = safeUrl(images[0]?.url) || imgOf(shop, pr);
  const off = pctOff(pr);
  const wa = botNumber ? waLink(botNumber, buyerGreeting(shop.slug, pr.name)) : waLink(shop.whatsapp || shop.phone, `Hi, I would like to ask about "${pr.name}".`);
  const addBtn = html`<button class="btn" data-add="${pr.id}" ${sold ? "disabled" : ""}>${sold ? T("soldOut") : T("addToCart")}</button>`;
  const waBtn = wa ? html`<a class="btn wa" href="${wa}" rel="noopener">${T("whatsapp")}</a>` : "";
  const perk = (ico: string, t: UiKey) => html`<li>${raw(ICO[ico]!)}${T(t)}</li>`;
  const body = html`<div class="wrap"><nav class="crumbs" aria-label="breadcrumb"><a href="${base(shop)}">${T("home")}</a> / ${pr.category ? html`<a href="${base(shop)}/c/${encodeURIComponent(pr.category)}" style="text-transform:capitalize">${pr.category}</a> / ` : ""}<span>${pr.name}</span></nav><div class="pd">
<div><div class="im">${raw(`<img id="mainimg" src="${esc(img)}" alt="${esc(pr.name)}" width="800" height="1000">`)}</div>
${images.length > 1 ? html`<div class="gal">${images.map((im, i) => safeUrl(im.url) ? html`<button type="button" data-src="${safeUrl(im.url)}" aria-current="${i === 0 ? "true" : "false"}" aria-label="${pr.name} ${i + 1}">${raw(`<img src="${esc(safeUrl(im.url))}" alt="" loading="lazy">`)}</button>` : "")}</div>` : ""}</div>
<div><h1>${pr.name}</h1>
<p class="pr"><span class="price">${rupees(pr.price)}</span>${pr.mrp && pr.mrp > pr.price ? html`<span class="mrp">${rupees(pr.mrp)}</span>` : ""}${off >= 5 ? html`<span class="off">${T("offPct", { n: off })}</span>` : ""}</p>
<p class="fine">${T("inclTaxes")}</p>
${sold ? html`<span class="tag so">${T("soldOut")}</span>` : pr.stock <= 3 ? html`<span class="tag">${T("onlyLeft", { n: pr.stock })}</span>` : ""}
<div class="attrs">${Object.entries(attrs).filter(([, v]) => v !== "" && v !== null && v !== undefined).map(([k, v]) => html`<span class="tag">${label(k)}: ${Array.isArray(v) ? v.join(", ") : v === true ? T("yes") : v === false ? T("no") : String(v)}</span>`)}</div>
<p>${pr.description ?? ""}</p>
<div class="acts">${addBtn}${waBtn}</div>
<ul class="perks">${perk("pay", "trustPayTitle")}${perk("ship", "trustShipTitle")}${perk("check", "trustCheckTitle")}</ul>
${jewel ? html`<h2 style="font-size:22px;margin:26px 0 8px">${T("careTitle")}</h2><ul style="padding-inline-start:20px;color:var(--muted)"><li>${T("care1")}</li><li>${T("care2")}</li><li>${T("care3")}</li></ul>` : ""}
<p style="margin-top:22px;display:flex;gap:16px;flex-wrap:wrap"><a href="${base(shop)}#collection">${T("moreProducts")}</a>${origin ? html`<a href="https://wa.me/?text=${encodeURIComponent(`${pr.name} ${rupees(pr.price)}\n${origin}${base(shop)}/p/${pr.id}`)}" rel="noopener">${T("shareWa")}</a>` : ""}</p></div></div>
${related.length ? html`<section style="padding-top:24px"><div class="shead"><h2>${T("related")}</h2></div><div class="grid">${related.map((x) => card(shop, T, x))}</div></section>` : ""}</div>
<div class="bar pdbar">${addBtn}${waBtn}</div>`;
  const ld = origin
    ? { "@context": "https://schema.org", "@type": "Product", name: pr.name, description: pr.description ?? pr.name, image: img.startsWith("http") ? img : origin + img, category: pr.category ?? undefined, brand: { "@type": "Brand", name: shop.name }, offers: { "@type": "Offer", priceCurrency: "INR", price: pr.price, availability: sold ? "https://schema.org/OutOfStock" : "https://schema.org/InStock", url: `${origin}${base(shop)}/p/${pr.id}`, seller: { "@type": "Organization", name: shop.name } } }
    : undefined;
  return layout(shop, L, `${pr.name} | ${shop.name}`, body, { desc: pr.description ?? pr.name, origin, path: `/p/${pr.id}`, image: img, ld, ogType: "product" });
}

/** /s/:slug/sitemap.xml: home, info pages, categories and every product. */
export function sitemapXml(shop: Shop, origin: string, products: { id: string; category: string | null }[]): string {
  const b = `${origin}${base(shop)}`;
  const cats = [...new Set(products.map((p) => p.category).filter(Boolean))] as string[];
  const urls = [b, `${b}/about`, `${b}/contact`, `${b}/shipping`, ...cats.map((c) => `${b}/c/${encodeURIComponent(c)}`), ...products.map((p) => `${b}/p/${p.id}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${esc(u)}</loc></url>`).join("")}</urlset>`;
}

export function cartPage(shop: Shop, L: Lang): string {
  const T = trFor(L);
  const body = html`<div class="wrap" style="padding-top:24px"><h1 style="font-size:32px;margin-bottom:12px">${T("yourCart")}</h1><div id="lines" class="panel">${T("cartLoading")}</div>
<div id="sum" style="display:none"><div class="total"><span>${T("total")}</span><span id="tot"></span></div><p class="note">${T("deliveryNote")}</p><p><a class="btn" href="${base(shop)}/checkout">${T("checkout")}</a></p></div>
<p><a href="${base(shop)}">${T("continueShopping")}</a></p></div>`;
  const script = `
(function(){var slug=document.body.dataset.slug,T=window.T;
function R(){var c=VD.get();var L=document.getElementById('lines');
if(!c.length){L.textContent=T.cartEmpty;document.getElementById('sum').style.display='none';return}
fetch('/s/'+slug+'/api/cart/price',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({items:c})}).then(function(r){return r.json()}).then(function(d){
L.innerHTML='';d.lines.forEach(function(l){var el=document.createElement('div');el.className='line';
var im=document.createElement('img');im.alt='';if(l.image)im.src=l.image;el.appendChild(im);
var m=document.createElement('div');var n=document.createElement('strong');n.textContent=l.name;m.appendChild(n);var q=document.createElement('div');q.className='qty';
var mi=document.createElement('button');mi.textContent='-';mi.setAttribute('aria-label',T.decrease);var qq=document.createElement('span');qq.textContent=l.qty;var pl=document.createElement('button');pl.textContent='+';pl.setAttribute('aria-label',T.increase);
q.appendChild(mi);q.appendChild(qq);q.appendChild(pl);m.appendChild(q);
if(!l.available){var w=document.createElement('div');w.className='err';w.textContent=T.unavailable;m.appendChild(w)}
el.appendChild(m);var pr=document.createElement('div');pr.textContent='₹'+(l.price*l.qty).toLocaleString('en-IN');el.appendChild(pr);
mi.onclick=function(){ch(l.id,-1)};pl.onclick=function(){ch(l.id,1)};L.appendChild(el)});
document.getElementById('tot').textContent='₹'+d.subtotal.toLocaleString('en-IN');document.getElementById('sum').style.display=''})}
function ch(id,dq){var c=VD.get();var f=c.find(function(x){return x.id===id});if(!f)return;f.qty+=dq;c=c.filter(function(x){return x.qty>0});VD.set(c);R()}
R()})();`;
  return layout(shop, L, `${T("cart")} | ${shop.name}`, body, { script });
}

export function checkoutPage(shop: Shop, L: Lang): string {
  const T = trFor(L);
  const body = html`<div class="wrap" style="padding-top:24px;max-width:560px"><h1 style="font-size:32px;margin-bottom:8px">${T("orderDetails")}</h1>
${shop.status === "preview" ? html`<p class="note">${T("previewNoOrders")}</p>` : ""}
<form id="f" class="panel" novalidate>
<label for="n">${T("fullName")}</label><input id="n" name="name" autocomplete="name" required maxlength="80">
<label for="p">${T("mobile")}</label><input id="p" name="phone" inputmode="numeric" autocomplete="tel" required maxlength="10" pattern="[6-9][0-9]{9}" placeholder="${T("mobileHint")}">
<label for="a">${T("address")}</label><textarea id="a" name="address" autocomplete="street-address" required maxlength="300"></textarea>
<label for="z">${T("pincode")}</label><input id="z" name="pincode" inputmode="numeric" autocomplete="postal-code" required maxlength="6" pattern="[1-9][0-9]{5}">
<label for="c">${T("city")}</label><input id="c" name="city" autocomplete="address-level2" required maxlength="60">
<label for="m">${T("payHow")}</label><select id="m" name="payment_method"><option value="upi_manual">${T("payUpi")}</option><option value="cod">${T("payCod")}</option></select>
<p id="msg" class="err" role="alert"></p>
<button class="btn" type="submit" style="width:100%">${T("placeOrder")}</button></form></div>`;
  const script = `
(function(){var slug=document.body.dataset.slug,T=window.T;var f=document.getElementById('f'),msg=document.getElementById('msg');
f.addEventListener('submit',function(e){e.preventDefault();msg.textContent='';var c=VD.get();if(!c.length){msg.textContent=T.cartEmpty;return}
var d=Object.fromEntries(new FormData(f).entries());d.items=c;
var b=f.querySelector('button');b.disabled=true;
fetch('/s/'+slug+'/api/orders',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)}).then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j}})}).then(function(x){
if(!x.ok){msg.textContent=x.j.error||T.errSomething;b.disabled=false;return}
VD.set([]);location.href=x.j.url}).catch(function(){msg.textContent=T.networkError;b.disabled=false})})})();`;
  return layout(shop, L, `${T("checkout")} | ${shop.name}`, body, { script });
}

const STEPS = ["placed", "confirmed", "packed", "dispatched", "delivered"] as const;
const STEP_KEY = { placed: "stepPlaced", confirmed: "stepConfirmed", packed: "stepPacked", dispatched: "stepDispatched", delivered: "stepDelivered" } as const;

export interface OrderView {
  number: number;
  status: string;
  payment_status: string;
  payment_method: string;
  total: number;
  courier: string | null;
  tracking_id: string | null;
  tracking_url: string | null;
  buyer_name: string;
  items: { name: string; qty: number; price: number }[];
}

export function orderPage(shop: Shop, L: Lang, o: OrderView, key: string): string {
  const T = trFor(L);
  const idx = Math.max(0, STEPS.indexOf(o.status as (typeof STEPS)[number]));
  const cancelled = o.status === "cancelled" || o.status === "returned";
  const upi = shop.upi_id && o.payment_method === "upi_manual" && (o.payment_status === "pending" || o.payment_status === "proof_uploaded" || o.payment_status === "rejected");
  const upiLink = upi ? upiUri(shop.upi_id!, shop.name, o.total, "Order " + o.number) : "";
  const body = html`<div class="wrap" style="padding-top:24px;max-width:600px"><h1 style="font-size:32px">${T("orderNo", { n: o.number })}</h1><p>${T("orderGreeting", { name: o.buyer_name, shop: shop.name })}</p>
<div class="panel">${o.items.map((i) => html`<div style="display:flex;justify-content:space-between;padding:4px 0"><span>${i.name} x ${i.qty}</span><span>${rupees(i.price * i.qty)}</span></div>`)}<div class="total"><span>${T("total")}</span><span>${rupees(o.total)}</span></div></div>
${upi ? html`<div class="panel" style="margin-top:16px"><h3 style="font-size:22px">${T("payNow")}</h3>
${o.payment_status === "rejected" ? html`<p class="err">${T("payRejected")}</p>` : ""}
<div class="qr">${raw(qrSvg(upiLink, { label: T("scanToPay") }))}<p class="note">${T("scanToPay")}</p></div>
<p>${T("upiId")}: <strong>${shop.upi_id}</strong></p>
<p><a class="btn" href="${upiLink}">${T("payViaUpi", { amount: rupees(o.total) })}</a></p>
<p class="note">${T("payNote")}</p>
<label for="utr">${T("utrLabel")}</label><input id="utr" maxlength="30" placeholder="${T("utrPlaceholder")}">
<p id="pm" role="status"></p><button class="btn" id="sub" type="button">${T("submitUtr")}</button></div>` : ""}
${o.payment_method === "cod" ? html`<p class="note">${T("codNote")}</p>` : ""}
${cancelled ? html`<p class="err">${T(o.status === "cancelled" ? "orderCancelled" : "orderReturned")}</p>` : html`<ol class="timeline">${STEPS.map((s, i) => html`<li class="${i <= idx ? "done" : ""}">${T(STEP_KEY[s])}</li>`)}</ol>`}
${o.courier || o.tracking_id ? html`<div class="panel"><strong>${T("courier")}:</strong> ${o.courier ?? "-"}<br><strong>${T("trackingId")}:</strong> ${o.tracking_id ?? "-"}${safeUrl(o.tracking_url) ? html`<p><a class="btn ghost" href="${safeUrl(o.tracking_url)}" rel="noopener">${T("trackOnCourier")}</a></p>` : ""}</div>` : ""}
<p><a href="${base(shop)}">${T("backToShop")}</a></p></div>`;
  const script = upi
    ? `(function(){var T=window.T;var b=document.getElementById('sub');if(!b)return;b.onclick=function(){var u=document.getElementById('utr').value.trim();var m=document.getElementById('pm');if(u.length<6){m.className='err';m.textContent=T.utrInvalid;return}
b.disabled=true;fetch('/s/'+document.body.dataset.slug+'/api/orders/${o.number}/proof',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({k:${JSON.stringify(key)},utr:u})}).then(function(r){return r.json()}).then(function(j){m.className=j.error?'err':'ok';m.textContent=j.error||T.utrThanks;b.disabled=false}).catch(function(){m.className='err';m.textContent=T.networkError;b.disabled=false})}})();`
    : "";
  return layout(shop, L, `${T("orderNo", { n: o.number })} | ${shop.name}`, body, { script });
}

export function trackPage(shop: Shop, L: Lang, error?: string): string {
  const T = trFor(L);
  const body = html`<div class="wrap" style="padding-top:24px;max-width:520px"><h1 style="font-size:32px;margin-bottom:12px">${T("trackOrder")}</h1>
<form class="panel" method="get" action="${base(shop)}/track/go"><label for="no">${T("orderNumber")}</label><input id="no" name="number" inputmode="numeric" required maxlength="8">
<label for="ph">${T("phoneUsed")}</label><input id="ph" name="phone" inputmode="numeric" required maxlength="10">
${error ? html`<p class="err" role="alert">${error}</p>` : ""}<p><button class="btn" type="submit">${T("viewStatus")}</button></p></form></div>`;
  return layout(shop, L, `${T("trackOrder")} | ${shop.name}`, body);
}

export function privacyPage(shop: Shop, L: Lang): string {
  const T = trFor(L);
  const body = html`<div class="wrap" style="padding-top:24px;max-width:640px"><h1 style="font-size:32px;margin-bottom:12px">${T("privacy")}</h1>
<p>${T("privacyP1", { shop: shop.name })}</p>
<p>${T("privacyP2", { shop: shop.name })}</p>
<p>${T("privacyP3")}${shop.phone ? ": " + shop.phone : ""}</p></div>`;
  return layout(shop, L, `${T("privacy")} | ${shop.name}`, body);
}

export function manifestFor(shop: Shop): object {
  const theme = parseTheme(shop.theme_json, shop.name, shop.category);
  const p = PALETTES[theme.palette]!;
  return { name: shop.name, short_name: theme.logo.text || shop.name, start_url: `${base(shop)}/`, scope: `${base(shop)}/`, display: "standalone", background_color: p.bg, theme_color: p.primary, lang: "en", icons: [{ src: `${base(shop)}/icon.svg`, sizes: "any", type: "image/svg+xml", purpose: "any" }] };
}

export function iconSvg(shop: Shop): string {
  const theme = parseTheme(shop.theme_json, shop.name, shop.category);
  const p = PALETTES[theme.palette]!;
  const ini = (theme.logo.text || shop.name).split(/\s+/).map((w) => w[0] ?? "").join("").slice(0, 2).toUpperCase().replace(/[<>&]/g, "");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><rect width="192" height="192" rx="40" fill="${p.primary}"/><circle cx="96" cy="96" r="70" fill="none" stroke="${p.accent}" stroke-width="5"/><text x="96" y="116" text-anchor="middle" font-family="sans-serif" font-size="64" font-weight="700" fill="${p.onPrimary}">${ini}</text></svg>`;
}

export const SW_JS = `const C='vd-v1';self.addEventListener('install',e=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET')return;const u=new URL(r.url);if(u.pathname.includes('/api/'))return;
e.respondWith(fetch(r).then(res=>{if(res.ok&&(r.mode==='navigate'||/\\.(svg|webp|png|jpg)$/.test(u.pathname))){const cp=res.clone();caches.open(C).then(c=>c.put(r,cp))}return res}).catch(()=>caches.match(r).then(m=>m||new Response('You are offline. Please try again shortly.',{status:503}))))});`;

export type { Theme };


// ---------- extra pages (full multi-page site) ----------
const footerLine = (shop: Shop, T: Tr) => html`<p class="note" style="margin-top:28px"><a href="${base(shop)}">${T("backToShop")}</a>  |  <a href="${base(shop)}/shipping">${T("policies")}</a>  |  <a href="${base(shop)}/privacy">${T("privacy")}</a></p>`;

export function aboutPage(shop: Shop, L: Lang): string {
  const T = trFor(L);
  const theme = parseTheme(shop.theme_json, shop.name, shop.category);
  const jewel = variantOf(shop) === "jewellery";
  const story = theme.story || T(jewel ? "aboutJewel" : "aboutDress", { shop: shop.name });
  const body = html`<div class="wrap page"><h1>${T("aboutTitle", { shop: shop.name })}</h1><p>${story}</p>
<h2>${T("whyUs")}</h2><ul><li>${T("why1")}</li><li>${T("why2")}</li><li>${T("why3")}</li></ul>
${jewel ? html`<h2>${T("careTitle")}</h2><ul><li>${T("care1")}</li><li>${T("care2")}</li><li>${T("care3")}</li></ul>` : ""}
${shop.address ? html`<h2>${T("visitStore")}</h2><p>${shop.address}</p>${safeUrl(shop.maps_url) ? html`<p><a class="btn ghost" href="${safeUrl(shop.maps_url)}" rel="noopener">${T("openMaps")}</a></p>` : ""}` : ""}
${footerLine(shop, T)}</div>`;
  return layout(shop, L, `${T("navAbout")} | ${shop.name}`, body);
}

export function contactPage(shop: Shop, L: Lang, botNumber?: string | null): string {
  const T = trFor(L);
  const wa = botNumber ? waLink(botNumber, buyerGreeting(shop.slug)) : waLink(shop.whatsapp || shop.phone, `Hi ${shop.name}`);
  const social = [["Instagram", shop.instagram], ["Facebook", shop.facebook], ["YouTube", shop.youtube]].filter(([, u]) => safeUrl(u as string | null)) as [string, string][];
  const body = html`<div class="wrap page"><h1>${T("contactTitle", { shop: shop.name })}</h1><p>${T("contactLead")}</p>
<div class="cbtns">${wa ? html`<a class="btn wa" href="${wa}" rel="noopener">${T("askOnWhatsapp")}</a>` : ""}${shop.phone ? html`<a class="btn ghost" href="tel:${shop.phone}">${T("callUs")} ${shop.phone}</a>` : ""}${shop.email ? html`<a class="btn ghost" href="mailto:${shop.email}">${T("emailUs")}</a>` : ""}</div>
${shop.address ? html`<h2>${T("visitStore")}</h2><p>${shop.address}</p>${safeUrl(shop.maps_url) ? html`<p><a class="btn ghost" href="${safeUrl(shop.maps_url)}" rel="noopener">${T("openMaps")}</a></p>` : ""}` : ""}
${social.length ? html`<h2>${T("followUs")}</h2><div class="cbtns">${social.map(([n, u]) => html`<a class="btn ghost" href="${safeUrl(u)}" rel="noopener">${n}</a>`)}</div>` : ""}
${footerLine(shop, T)}</div>`;
  return layout(shop, L, `${T("navContact")} | ${shop.name}`, body);
}

export function shippingPage(shop: Shop, L: Lang): string {
  const T = trFor(L);
  const body = html`<div class="wrap page"><h1>${T("shippingTitle")}</h1><ul><li>${T("ship1")}</li><li>${T("ship2")}</li><li>${T("ship3")}</li><li>${T("ship4")}</li></ul>${footerLine(shop, T)}</div>`;
  return layout(shop, L, `${T("shippingTitle")} | ${shop.name}`, body);
}

export function categoryPage(shop: Shop, L: Lang, cat: string, products: ProductRow[]): string {
  const T = trFor(L);
  const body = html`<div class="wrap page" style="max-width:1080px"><h1>${T("categoryTitle", { cat, shop: shop.name })}</h1>
${products.length ? html`<div class="grid">${products.map((x) => card(shop, T, x))}</div>` : html`<div class="panel">${T("noProducts")}</div>`}
<p style="margin-top:20px"><a class="btn ghost" href="${base(shop)}#collection">${T("viewAll")}</a></p></div>`;
  return layout(shop, L, `${cat} | ${shop.name}`, body);
}

/** Link-in-bio page for Instagram: shop name, main buttons and the newest pieces, sized for a phone. */
export function linksPage(shop: Shop, L: Lang, products: ProductRow[], botNumber?: string | null): string {
  const T = trFor(L);
  const b = base(shop);
  const theme = parseTheme(shop.theme_json, shop.name, shop.category);
  const p = PALETTES[theme.palette]!;
  const logo = theme.logo.mode === "upload" && safeUrl(theme.logo.url) ? raw(`<img src="${esc(safeUrl(theme.logo.url))}" alt="${esc(shop.name)}" height="56">`) : raw(logoSvg(theme.logo, p.primary, p.accent, 56));
  const wa = botNumber ? waLink(botNumber, buyerGreeting(shop.slug)) : waLink(shop.whatsapp || shop.phone, `Hi ${shop.name}, I saw your Instagram.`);
  const cats = ([...new Set(products.map((x) => x.category).filter(Boolean))] as string[]).slice(0, 4);
  const body = html`<div class="wrap" style="max-width:520px;padding-top:28px;padding-bottom:40px;text-align:center">
<div style="display:flex;justify-content:center;margin-bottom:10px">${logo}</div><h1 style="font-size:30px">${shop.name}</h1>${shop.tagline ? html`<p style="color:var(--muted);margin:6px 0 0">${shop.tagline}</p>` : ""}
<div style="display:grid;gap:12px;margin:24px 0">
<a class="btn" href="${b}#collection">${T("shopNow")}</a>
${cats.map((c) => html`<a class="btn ghost" href="${b}/c/${encodeURIComponent(c)}" style="text-transform:capitalize">${c}</a>`)}
${wa ? html`<a class="btn wa" href="${wa}" rel="noopener">${T("askOnWhatsapp")}</a>` : ""}
<a class="btn ghost" href="${b}/track">${T("trackOrder")}</a></div>
${products.length ? html`<h2 style="font-size:22px;text-align:start;margin:8px 0 14px">${T("featured")}</h2><div class="grid">${products.slice(0, 6).map((x) => card(shop, T, x))}</div>` : ""}</div>`;
  return layout(shop, L, `${shop.name} | ${T("shopNow")}`, body, { desc: shop.tagline ?? shop.name });
}

/** Friendly 404 inside a shop (unknown product, category or page). */
export function notFoundPage(shop: Shop, L: Lang): string {
  const T = trFor(L);
  return layout(shop, L, `${T("notFoundTitle")} | ${shop.name}`, html`<div class="wrap page" style="text-align:center;padding:64px 20px"><h1>${T("notFoundTitle")}</h1><p>${T("notFoundText")}</p><p><a class="btn" href="${base(shop)}">${T("goHome")}</a></p></div>`);
}
