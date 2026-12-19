# Launch plan (free first, paid later)

Founder's goal (19 Dec 2026): a ready website for small sellers across India for about Rs 499, built from big
ready-made templates per category (jewellery first), auto-filled from the shop's details, sent to the seller on
WhatsApp, with WhatsApp chat for changes and a WhatsApp assistant for the seller's buyers. Everything must run
free until paying clients come in.

## Hosting decision: Cloudflare for everything, Hostinger only for DNS (founder, 19 Dec)
- Hostinger is shared hosting with other sites (vedhin.com, aasrahproperties.com, rochevents.in): no client site,
  bot or API runs there. Only one DNS record is added in Hostinger's vedhin.in zone: `app` CNAME to a Cloudflare
  Pages project. The existing records (@, www, crm, MX, SPF, autodiscover/autoconfig) are not touched.
- Cloudflare Workers custom domains need the zone on Cloudflare, Pages accepts a subdomain CNAME from outside, so
  the app will also be deployed as a Pages project for `app.vedhin.in`; the hourly jobs stay on the Worker.

## Hosting decision: stay on Cloudflare Workers (free)
- One app serves every shop. The free plan gives 100,000 requests a day, D1 database and R2 photo storage free tiers.
- Vercel or GitHub Pages can host only the pages, not the order system, bots and database, so they would need a
  second paid service. Cloudflare already runs all of it in one place.
- Address now: `https://<worker>.workers.dev/s/<shop>` (free). Later, with one domain (about Rs 600-900 a year),
  every shop becomes `<shop>.yourdomain.in` by changing only `src/middleware/tenant.ts`.

## Built on branch claude/launch-ready
1. Buyer WhatsApp assistant (`src/lib/buyer-bot.ts`), rules only, no AI cost. Switch on with `BUYER_BOT=on`.
2. UPI QR on the order page (`src/lib/qr.ts`).
3. Personal first message for each lead, opened in the founder's own WhatsApp ("Open in my WhatsApp" on a lead).
   Same daily cap, STOP line, lost leads refused. No bulk sending.

## Founder steps to go live (all free)
1. Merge the pull request into `main` on GitHub.
2. Cloudflare: Workers & Pages, import this repo (see README "Deploy"). Set secrets SESSION_SECRET, ADMIN_PASSWORD,
   then ADMIN_TOTP_SECRET.
3. Run `npm run db:migrate:remote` once (adds migration 0005).
4. Meta: a WhatsApp Business number on the Cloud API (free test number first), then WHATSAPP_TOKEN,
   WHATSAPP_PHONE_ID, WHATSAPP_VERIFY_TOKEN, WHATSAPP_APP_SECRET, WHATSAPP_BOT_NUMBER. Replies inside 24 hours of a
   customer's message are free; first messages you start yourself are charged by Meta, so send those from your
   own phone with "Open in my WhatsApp".
5. Variable `BUYER_BOT=on` when you want buyers to chat with the shop assistant.
6. Telegram bot for your alerts (free): TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID.
7. Gemini free key (photo to product, voice notes): AI_PROVIDER=gemini, GEMINI_API_KEY.

## Already in the code (founder asked for these on 19 Dec)
- Client self-service: seller portal to change products, prices, stock, orders, shop details, colours and logo.
- Client support chat: the seller WhatsApp bot takes changes by chat (design, add product by photo, price, stock,
  sold out) and alerts the founder on Telegram when a person is needed.
- One shared WhatsApp number for all shops: buyers are routed to the right shop by the #slug tag. This is the
  cheapest design: one Meta setup, replies inside 24 hours free. Trade-off: buyers see the Vedhin number, not the
  shop's own. A shop's own number needs its own Meta setup each (paid-later option).

## Free chat without Meta (founder, 19 Dec: no budget for Meta's API)
- Every shop page has a chat box (src/lib/web-chat.ts): products, prices, order status (order number + phone),
  how to pay, and "talk to the shop" which opens the owner's own WhatsApp. Rules only, no AI, no Meta, free.
- The WhatsApp buyer assistant stays in the code but off (BUYER_BOT) until there is income for a separate number.
- Pricing: website Rs 499 one time, support Rs 99 a month. Market: Jodhpur and Jaipur first, then every other
  town in Rajasthan.

## Phases
1. Done on this branch: buyer assistant, UPI QR, personal outreach message.
2. Templates and look: 10 complete multi-page templates per category. Order: artificial jewellery, ladies dress,
   mobile shop and accessories, then more categories. Category SVG logo maker, licensed demo photo set.
3. Builder: enter business name, Google Maps link, phone, social links in the founder panel (or a builder chat)
   and the site is ready with logo and template. Lead CSV import already exists.
4. Founder money view: DONE in part on this branch: setup price Rs 499, "Mark as paid" records the amount
   (payments table, migration 0006), Performance page shows money in this month and all time. Still to come:
   renewals due, and Vedhin Technology's own gateway (Razorpay/Cashfree in Vedhin's name) writing to payments.
   Monthly support is Rs 99 (founder, 19 Dec).
5. Smarter buyer assistant: Instagram links on every product, "order on WhatsApp" from a product, order
   summary in chat, cheap AI only for questions the rules cannot answer (budget capped per shop).
6. Later: client's own domain or hosting (export or point the domain), monthly maintenance plan, Instagram DM
   assistant after Meta app review.

## Next to build (free)
- 10 complete multi-page templates per category, jewellery first (home, collections, product, about, contact,
  policies, track order). Today there is one dress and one jewellery design with 5 colour palettes.
- Category logo maker: unique SVG logo per shop from its name (jewellery motifs: diamond, kundan, jhumka).
- Demo photos: a licensed photo set per category in R2 instead of the dot-pattern placeholders.
- Lead import from a CSV of shops you collect by hand from Google/Instagram (CSV import exists). Do not scrape
  Google Maps pages: it breaks Google's terms.
- Pricing page at Rs 499.

## Paid upgrades later
- Own domain for every shop (subdomains) and custom domains for clients.
- Google Places API importer (needs a Google billing account, has a monthly free credit).
- AI image logos and AI-written shop text with a paid model.
- Reading payment screenshots with AI (needs a paid AI tier, because the free tier may keep the data).
- Instagram DM assistant (Meta app review needed).
- Razorpay/Cashfree auto-payment, live courier tracking, Hindi AI calling agent.

## Go-live steps (exact), app.vedhin.in
Nothing here is done yet. Each step waits for the founder's yes. Hostinger keeps all existing vedhin.in records.

1. GitHub: merge PR #5 into `main`.
2. Cloudflare, Worker `vedhin-digital` (already exists, deploys from `main`): apply the new migrations once:
   `npx wrangler d1 migrations apply vedhin-db --remote` (adds 0005 buyer_chats and 0006 payments).
   Same for the preview DB: `npx wrangler d1 migrations apply vedhin-db-preview --remote`.
   The Worker keeps running the hourly jobs (cron). Check its secrets: SESSION_SECRET, ADMIN_PASSWORD, ADMIN_TOTP_SECRET.
3. Cloudflare, new Pages project (name `vedhin-app`): Workers & Pages, Create, Pages, Connect to Git,
   repo `vedhintech/vedhin-digital`, production branch `main`, build command `npm run build:pages`,
   build output directory `dist`.
4. Pages project, Settings, Bindings and variables:
   - Production: D1 `DB` = vedhin-db, R2 `MEDIA` = vedhin-media, variables APP_ENV=production, AI_PROVIDER as on
     the Worker, and the same secrets as the Worker. SESSION_SECRET must be exactly the same value as the Worker's,
     or order links and logins made by one will not open on the other.
   - Preview: D1 `DB` = vedhin-db-preview, APP_ENV=preview, AI_PROVIDER=stub, its own secrets.
   - Compatibility date 2025-01-01 (same as wrangler.toml).
5. Pages project, Custom domains, Set up a domain: `app.vedhin.in`. Cloudflare then shows the CNAME target
   (`vedhin-app.pages.dev` if the project name is vedhin-app).
6. Hostinger, DNS of vedhin.in, add ONE record: Type CNAME, Name `app`, Target `vedhin-app.pages.dev`,
   TTL default. Do not change @, www, crm, MX, TXT (SPF), autodiscover or autoconfig.
7. Wait until Pages shows app.vedhin.in as Active (SSL issued), then open https://app.vedhin.in/health:
   it must say status ok and db true. Shops then open at https://app.vedhin.in/s/<shop>.
8. Later, when WhatsApp is ready: webhook URL https://app.vedhin.in/webhooks/whatsapp and the WHATSAPP_* secrets on
   the Pages project (the Worker needs them too for cron alerts). BUYER_BOT=on when ready.
9. Alerts by email instead of Telegram (optional): FOUNDER_EMAIL is already set to vedhin.technology@gmail.com in wrangler.toml; still needs RESEND_API_KEY and MAIL_FROM. Every alert subject starts with "[Vedhin Digital]" so the Gmail label "Vedhin Digital" can catch them. Resend's free plan
   asks for a few DNS records for the sending domain: these are extra Hostinger records and need their own yes.

## What is built on this branch (Dec 19)

- Shop website (jewellery and dress templates): premium design, search and sort, categories, product photo gallery,
  related products, share, cart, checkout (UPI or cash on delivery), order page with UPI QR and UTR, order tracking,
  About/Contact/Shipping/Privacy pages, friendly 404s, SEO (canonical, Open Graph, JSON-LD, sitemap), robots.txt,
  English/Hindi and 9 more languages for the interface.
- Chat box on every shop: no AI for prices, products, order status, payment and "talk to the seller"; answers in
  English, Hinglish, Hindi, Marathi, Gujarati, Punjabi, Bengali, Tamil, Telugu, Kannada, Malayalam (+ Marwari words).
  AI (Gemini free tier) only for new questions, cached 7 days, 40 per shop per day.
- Seller portal: products, orders (payment check, pack, dispatch with courier + tracking), "New order" for orders
  from Instagram DM/WhatsApp/phone, "Send on WhatsApp" status updates to the buyer from the seller's own WhatsApp,
  Instagram bio link page (/s/:slug/links), and the Vedhin assistant (/seller/assistant): add products by guided
  chat (only the seller's own answers, nothing added without yes), change price/stock/sold out by chat.
- Founder dashboard: today's actions (who opened their demo, how often, chats; pending payments with one-tap Paid;
  Rs 99 support renewals with a WhatsApp reminder), money this month, leads with demo opens, follow-ups due
  (max two, tap to open WhatsApp), Vedhin UPI QR on /pricing.
- Migrations to apply at go-live: 0005 to 0009 (with `wrangler d1 migrations apply`, step 2 above).

## First outreach (his decision, Dec 19)

Start with 5-10 real Jodhpur jewellery shops instead of waiting for all templates. A starter list from a public
directory (names only) is in the project files as `vedhin-digital/jodhpur-jewellery-leads.csv`: import it in
Admin > Leads > Import CSV, add each shop's phone after checking it, Build demo, then "Open in my WhatsApp".
Each shop gets its own demo link, and the dashboard shows when it is opened. Nothing is sent automatically.

## How it went live (Dec 19)
- D1 migrations 0005-0009 applied to vedhin-db and vedhin-db-preview; a `d1_migrations` table now lists 0001-0009,
  so `wrangler d1 migrations apply` only runs new files from now on.
- PR #5 merged to `main`; Workers Builds deploys the Worker `vedhin-digital` from `main` as before.
- Pages project `vedhin-app` (direct upload of `dist/`) answers app.vedhin.in. It has a service binding `APP` to the
  Worker, so it forwards every request there: secrets, D1, R2 and cron live only on the Worker (src/pages-entry.ts).
  Redeploy Pages only when src/pages-entry.ts changes; app changes need only the Worker deploy.
- Hostinger vedhin.in: one new record, CNAME `app` -> `vedhin-app.pages.dev`. No other record changed.

## Founder phone app (Dec 19)
- The admin panel is an installable app (PWA): /admin-app.webmanifest, /admin-sw.js (scope /admin), icons under
  /admin-app/. iPhone: Safari > app.vedhin.in/admin > Share > Add to Home Screen; then Phone app > turn on notifications
  (iOS 16.4+). Android: Chrome menu > Install app.
- Web Push (free, no service account): new order, UTR received, a seller opening their demo (once per shop per 30
  minutes, not the founder's own visits) and every founder alert. Keys: var VAPID_PUBLIC_KEY, secret VAPID_PRIVATE_JWK.
  Devices are in push_subs (migration 0010, applied on vedhin-db and vedhin-db-preview).
- New pages: /admin/orders (all shops; "Needs the shop" filter) and /admin/app (install steps, notifications, log out).

## Founder login reset (Dec 19)
- /admin/reset?t=<token>: one-time link (only the token's SHA-256 is stored in admin_reset_tokens, single use, short
  expiry). The founder sets a new password and scans a new authenticator QR, confirms with a code; then the login lives
  in admin_auth (PBKDF2 password hash, authenticator key encrypted with a key derived from SESSION_SECRET) and every older
  session ends (session version). Until the first reset, ADMIN_PASSWORD / ADMIN_TOTP_SECRET secrets are used.
- To make a new link: insert sha256(token) with expires_at into admin_reset_tokens (migration 0011).
