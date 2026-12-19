export interface Env {
  DB: D1Database;
  MEDIA?: R2Bucket;
  APP_ENV: string;
  AI_PROVIDER: string;
  SESSION_SECRET?: string;
  ADMIN_PASSWORD?: string;
  ADMIN_TOTP_SECRET?: string;
  OUTREACH_CAP?: string;
  GEMINI_API_KEY?: string;
  /** Optional override of the Gemini model name (Google retires models; no code change needed). */
  GEMINI_MODEL?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  WHATSAPP_TOKEN?: string;
  WHATSAPP_PHONE_ID?: string;
  WHATSAPP_VERIFY_TOKEN?: string;
  WHATSAPP_APP_SECRET?: string;
  WHATSAPP_TEMPLATE_OPENING?: string;
  /** Bot's WhatsApp number, digits only with country code, e.g. 919876543210. Used for wa.me click-to-chat links. */
  WHATSAPP_BOT_NUMBER?: string;
  /** "on" = buyers chat with the shop assistant on the bot number (src/lib/buyer-bot.ts). Off by default. */
  BUYER_BOT?: string;
  RESEND_API_KEY?: string;
  MAIL_FROM?: string;
  /** Founder alerts by email when Telegram is not configured (needs RESEND_API_KEY and MAIL_FROM). */
  FOUNDER_EMAIL?: string;
  /** Vedhin Technology's own UPI ID, where sellers pay the setup and support fees (pricing page QR + UPI app link). */
  VEDHIN_UPI_ID?: string;
  /** Name shown in the buyer's UPI app for VEDHIN_UPI_ID. */
  VEDHIN_UPI_NAME?: string;
  /** Web Push to the founder's phone: public key (base64url, 65-byte P-256 point), private key as JWK JSON (secret). */
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_JWK?: string;
  /** Contact for the push services, e.g. mailto:vedhin.technology@gmail.com */
  VAPID_SUBJECT?: string;
}

export interface Shop {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  category: string | null;
  status: "preview" | "live" | "suspended" | "expired";
  expires_at: string | null;
  plan: string | null;
  template_id: string | null;
  theme_json: string | null;
  logo_url: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  maps_url: string | null;
  address: string | null;
  instagram: string | null;
  facebook: string | null;
  youtube: string | null;
  upi_id: string | null;
  upi_qr_url: string | null;
}

export type AppVars = { shop: Shop; sellerId: string; lang: import("./i18n").Lang };
export type AppBindings = { Bindings: Env; Variables: AppVars };
