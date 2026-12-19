/**
 * Personal first message for a lead, sent by the founder by hand from his own WhatsApp (wa.me link).
 * Every message carries the shop's own name, area and demo link, so no two are the same, and always a STOP line.
 * There is no bulk or automatic sending to people who have not written to us.
 */
export interface OutreachLead { business_name: string; owner_name: string | null; area: string | null; city: string | null; category: string | null; phone: string }

const WHAT: Record<string, string> = {
  jewellery: "aapke gehno ke designs",
  ladies_dress: "aapke suits, kurti aur saree",
};

const OPENERS = [
  (who: string) => `Namaste ${who},`,
  (who: string) => `Namaskar ${who},`,
  (who: string) => `${who}, namaste!`,
];

function pick<T>(list: T[], seed: string): T {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return list[h % list.length]!;
}

export function personalMessage(l: OutreachLead, link: string, from = "Vedhin Technology"): string {
  const who = l.owner_name ? `${l.owner_name} ji` : `${l.business_name} team`;
  const place = [l.area, l.city].filter(Boolean).join(", ");
  const what = WHAT[l.category ?? ""] ?? "aapke products";
  return [
    pick(OPENERS, l.business_name)(who),
    `Main ${from} se likh raha hoon. Maine ${l.business_name}${place ? ` (${place})` : ""} ke liye ek online dukaan ka free demo banaya hai, jisme ${what}, location aur WhatsApp order dikhte hain:`,
    link,
    "Dekh kar bataiye kaisa laga. Koi badlav chahiye (rang, logo, photo, price) to yahin likh dijiye, main kar dunga.",
    "Ye message nahi chahiye to STOP likh dijiye, dobara nahi bhejunga.",
  ].join("\n");
}

/** wa.me link that opens the founder's own WhatsApp with the message ready to send. */
export function personalWaLink(phone: string, text: string): string | null {
  const d = phone.replace(/\D/g, "");
  if (d.length !== 10 && !(d.length === 12 && d.startsWith("91"))) return null;
  return `https://wa.me/${d.length === 10 ? "91" + d : d}?text=${encodeURIComponent(text)}`;
}
