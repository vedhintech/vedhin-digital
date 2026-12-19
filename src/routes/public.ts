import { PRICING } from "../i18n/hinglish";
import { Hono } from "hono";
import { qrSvg, upiUri } from "../lib/qr";
import { esc } from "../lib/html";
import type { AppBindings } from "../types";

export const publicPages = new Hono<AppBindings>();

const CSS = `:root{--ink:#14171F;--mut:#5B6475;--line:#E3E6EC;--pri:#1E3A6E;--acc:#E8A33D;--bg:#F7F6F4}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:400 16px/1.6 Inter,system-ui,sans-serif}
.w{max-width:760px;margin:0 auto;padding:28px 16px 56px}h1{font-size:30px;line-height:1.2;margin:0 0 8px}h2{font-size:20px;margin:32px 0 10px}
.lead{color:var(--mut);margin:0 0 24px}.plans{display:grid;gap:14px;grid-template-columns:1fr}@media(min-width:640px){.plans{grid-template-columns:1fr 1fr}}
.plan{background:#fff;border:1px solid var(--line);border-radius:12px;padding:20px}.plan b{display:block;font-size:15px;color:var(--mut)}
.price{font-size:34px;font-weight:700;margin:4px 0 2px}.price small{font-size:15px;font-weight:500;color:var(--mut)}
ul{padding-left:20px;margin:10px 0}li{margin:4px 0}table{width:100%;border-collapse:collapse;background:#fff;border:1px solid var(--line);border-radius:12px;overflow:hidden}
td{padding:10px 14px;border-bottom:1px solid var(--line)}tr:last-child td{border:0}td:last-child{text-align:right;font-weight:600;white-space:nowrap}
.mut{color:var(--mut);font-size:14px}
.pay{background:#fff;border:1px solid var(--line);border-radius:12px;padding:20px;display:grid;gap:18px;align-items:center}@media(min-width:640px){.pay{grid-template-columns:200px 1fr}}
.pay svg{width:200px;height:200px;justify-self:center}.btns{display:flex;gap:10px;flex-wrap:wrap;margin-top:10px}
.btn{display:inline-flex;align-items:center;min-height:46px;padding:0 18px;border-radius:999px;background:var(--pri);color:#fff;text-decoration:none;font-weight:600}.btn.alt{background:#fff;color:var(--pri);border:1px solid var(--line)}
.upi{font-family:ui-monospace,monospace;background:var(--bg);padding:2px 8px;border-radius:6px}`;

/** "Pay Vedhin" block: QR + tap-to-open UPI links (PhonePe, Google Pay, Paytm all open upi:// links). */
function payBlock(upiId: string | undefined, name: string | undefined): string {
  if (!upiId) return "";
  const payee = name || "Vedhin Technology";
  const setup = upiUri(upiId, payee, PRICING.setup, "Vedhin shop setup");
  const support = upiUri(upiId, payee, PRICING.support, "Vedhin support month");
  return `<h2 id="pay">Pay by UPI</h2><section class="pay">${qrSvg(setup, { size: 200, label: "Scan to pay setup fee" })}<div>
<p style="margin:0">Scan with any UPI app, or tap a button on your phone. UPI ID: <span class="upi">${esc(upiId)}</span> (${esc(payee)})</p>
<div class="btns"><a class="btn" href="${esc(setup)}">Pay ₹${PRICING.setup} setup</a><a class="btn alt" href="${esc(support)}">Pay ₹${PRICING.support} support</a></div>
<p class="mut">After paying, send the payment screenshot to the Vedhin team on WhatsApp. Your shop goes live once we confirm it.</p></div></section>`;
}

publicPages.get("/pricing", (c) =>
  c.html(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Pricing | Vedhin Technology</title><meta name="description" content="A ready-made online shop for your dress or jewellery business. One-time setup, optional monthly support."><style>${CSS}</style></head><body><main class="w">
<h1>Your online shop, built for you</h1>
<p class="lead">We build your shop, add your products and keep it running. You sell. Payments go straight to your own UPI. We never hold your customers' money.</p>
<div class="plans">
<section class="plan"><b>Setup</b><div class="price">₹${PRICING.setup.toLocaleString("en-IN")} <small>one time</small></div><ul><li>Your own shop link, ready to share</li><li>Seller portal and WhatsApp assistant</li><li>Orders by UPI or cash on delivery</li><li>2 free change requests, then ₹99 each</li></ul></section>
<section class="plan"><b>Support (optional)</b><div class="price">₹${PRICING.support} <small>per month</small></div><ul><li>First month free</li><li>Fixes and help when you need it</li><li>Assistant usage included</li><li>Cancel any time</li></ul></section>
</div>
${payBlock(c.env.VEDHIN_UPI_ID, c.env.VEDHIN_UPI_NAME)}
<h2>Add-ons</h2>
<table><tbody><tr><td>Your own domain name</td><td>Quoted separately</td></tr><tr><td>Online payment gateway setup (your own account)</td><td>₹499</td></tr><tr><td>Extra shop design</td><td>₹499</td></tr><tr><td>Festival banner</td><td>₹299</td></tr><tr><td>Remove Vedhin footer branding</td><td>₹299</td></tr></tbody></table>
<h2>Good to know</h2>
<ul><li>"Lifetime" means as long as the Vedhin platform runs, on our shop link, within fair-use limits for storage, traffic and assistant messages.</li>
<li>You are responsible for your listings, prices, packing, shipping, returns, refunds and taxes. Vedhin is the technology provider, not the seller.</li>
<li>We may change the platform with 60 days' notice and will give you an export of your products and orders.</li>
<li>Setup fee refund: ask within 7 days if your shop is not live.</li></ul>
<p class="mut">Questions? Ask the Vedhin team who called you.</p>
</main></body></html>`));
