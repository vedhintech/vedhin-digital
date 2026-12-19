# Launch plan (free first, paid later)

Founder's goal (19 Dec 2026): a ready website for small sellers across India for about Rs 499, built from big
ready-made templates per category (jewellery first), auto-filled from the shop's details, sent to the seller on
WhatsApp, with WhatsApp chat for changes and a WhatsApp assistant for the seller's buyers. Everything must run
free until paying clients come in.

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
