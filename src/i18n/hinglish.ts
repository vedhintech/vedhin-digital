// Legacy generic API/system messages and shared pricing constants. Buyer UI text lives in i18n/ui-*.ts, bot copy in i18n/bot.ts.
export const t = {
  shopNotFound: "Ye dukaan nahi mili. Link dobara check karein.",
  previewExpired: "Ye preview band ho gayi hai. Vedhin Technology se baat karein.",
  shopSuspended: "Ye dukaan abhi band hai.",
  productNotFound: "Ye product nahi mila.",
  somethingWrong: "Kuch gadbad ho gayi, thodi der baad dobara try karein.",
  invalidInput: "Details sahi nahi hain, dobara check karein.",
} as const;

/** Founder decision 19 Dec 2026: website ₹499 one time, support ₹99 a month. */
export const PRICING = { setup: 499, support: 99, extraChange: 99 } as const;
