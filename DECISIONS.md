# Decisions log

- 2026-11-21: Hosting on Cloudflare Workers + D1 (APAC). Free `*.workers.dev` address for testing; no custom domain until the model is validated.
- 2026-11-21: Tenant routing is path-based (`/s/:slug`) for now; subdomain routing later by changing only the tenant middleware.
- 2026-11-21: R2 (photos) postponed until R2 is enabled in the Cloudflare dashboard; binding is commented in wrangler.toml.
- 2026-11-21: AI provider is `stub` until M6; real providers (Gemini, then Claude Haiku) plug into `AiProvider`.
- 2026-11-21: Tests run on better-sqlite3 with a small D1 shim, using the real migration file.

## 2026-11-22: Language model (founder decision)
- Website = English standard (storefront, seller portal, founder panel). Not Hinglish.
- Buyer storefront has a header language switcher: English, Hindi, Gujarati, Marathi, Bengali, Tamil, Telugu, Kannada, Malayalam, Punjabi, Urdu (RTL). Choice kept in `vd_lang` cookie; `?lang=` also works. Per-key English fallback. Per-script Noto font loaded only for the chosen language.
- Seller-entered text (product names, descriptions, banner/headline) is shown exactly as typed; not auto-translated. Empty headline/story/announcement use translated defaults.
- Seller chatbot replies in the language of the seller's last clear message. Hand-written catalogs: English, Hindi, Hinglish. Other Indian languages: the seller's text is translated to English by the AI provider for understanding and the English reply is translated back (budgeted via `bot_usage`, cached). Without AI configured it falls back to English.
- Translations are machine-quality drafts; a native speaker should review before launch.
- Updated CLAUDE.md rule 9 accordingly.

## 2026-11-22: Security review fixes
- Bot translation never sends lines containing links (seller login tokens) to the AI; only plain text lines are translated.
- STOP is handled first, by phone number, in English/Hinglish/Hindi and 9 other scripts; "nahi chahiye" counts only as a whole message.
- Order status change is a conditional update (no double restock on double-tap).
- Cron cancels unpaid UPI orders after 48h and restores stock.
- Stub logs mask phone numbers and emails. Preview view analytics throttled to 1 write per visitor/page/5 min.
- Open items: admin 2FA (recommend Cloudflare Access in front of /admin, free), atomic order creation via DB.batch, magic-byte check + WebP conversion for uploads (needs R2), CSP/HSTS headers.

## 2026-11-22: Remaining hardening
- Admin login = password + TOTP (WebCrypto, no paid service). In production the panel refuses to open without `ADMIN_TOTP_SECRET` and shows a one-time setup key instead. Login attempts are limited with a D1-backed counter (migration 0004), which holds across Worker instances.
- Order, items and event are saved in one `DB.batch` (atomic). Max 12 distinct items per cart. A UTR can back only one order per shop.
- CSP, HSTS, Permissions-Policy added. Upload type decided by magic bytes. `OUTREACH_CAP` is now a variable.
- WebP conversion skipped: needs paid Cloudflare Images.

## 2026-11-23: Worker Previews
- PR builds run `npx wrangler preview` (Workers Builds non-production command), which requires a `previews` block. Added `[previews.vars]` (APP_ENV=preview, AI_PROVIDER=stub) and `[[previews.d1_databases]]` bound to a separate `vedhin-db-preview`. No crons, routes or secrets in previews.
- `APP_ENV=preview` counts as deployed: secure cookies, mandatory 2-step admin login, HSTS, SESSION_SECRET required (`isDeployed` in `src/lib/secret.ts`).
- A test guards that the preview DB id differs from the production DB id.

## 2026-11-23: Chat orders, voice, morning summary
- Seller can manage orders from WhatsApp with plain commands: `orders`, `confirm 12`, `dispatch 12 dtdc TRACKINGID`. Rules only, no AI cost. Confirm and dispatch are refused when the text came from a voice note.
- Voice notes: new `AiProvider.transcribe` (Gemini free tier). Counted in the daily AI budget; only the seller's own voice is sent.
- Fixed: WhatsApp media URLs live on `lookaside.fbsbx.com`; the old host check would have rejected real photos.
- 09:30 IST morning summary email to live sellers (only when there is something to do).

## 23 Nov: launch kit (M8 remainder)
- Backup: admin-only JSON export (`/admin/backup.json`) of leads, consents, shops, products, orders, audit log. No tokens, secrets or bot state. Logged in the audit log.
- Error alert: unhandled errors send one Telegram message per 10 minutes (route path with ids masked, no personal data). Needs `TELEGRAM_BOT_TOKEN`; silent without it.
- Public `/pricing` page (Setup Rs 1999, support Rs 499/month, add-ons, plain-language terms from docs/08). The wording is a draft: have a CA or lawyer review before launch.
- WhatsApp click-to-chat link via `WHATSAPP_BOT_NUMBER`.

## 23 Nov: R2 enabled
- Bucket `vedhin-media` created (free tier, 10 GB). `MEDIA` binding enabled in wrangler.toml. Photos are saved as uploaded (no WebP conversion; that needs paid Cloudflare Images).

## 23 Nov: photo-to-product in the seller portal
- The product form now has "Fill name and details from photo". It shrinks the photo in the browser (max 1280 px), calls `/seller/api/draft-from-photo`, and fills empty name/description and the category. The seller still checks and sets the price. Daily AI limit applies.
- Gemini model `gemini-2.0-flash` was retired by Google (June 2026). Default is now `gemini-3.5-flash-lite`; override with the plain variable `GEMINI_MODEL` if Google retires it again.
- If Gemini fails, the seller sees a friendly message and types the details.
- Remaining Hinglish strings in the seller portal replaced with English (rule 9).

## 2026-12-19: Launch on free tiers
- Founder wants everything free until clients pay (target price about Rs 499 per site). Hosting stays on Cloudflare Workers: Vercel/GitHub Pages cannot run the order system and bots. Plan and paid-later list: `docs/11-LAUNCH-PLAN.md`.
- Buyer assistant on the platform number, rules only (no AI cost). Shop is chosen by the `#slug` tag the shop button pre-fills, then remembered per buyer (`buyer_chats`). Off unless `BUYER_BOT=on`.
- Buyer payment screenshots are stored as proof for the seller, not sent to AI (free AI tiers may keep data, rule 3).
- First outreach can be sent by the founder by hand from his own WhatsApp with a personal message per shop (same daily cap, STOP line). No bulk or automatic sending to strangers.
