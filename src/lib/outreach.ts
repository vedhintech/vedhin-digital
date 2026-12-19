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

/** Follow-up after the first message, sent by hand: at most two, then the lead is left alone. */
export function followUpMessage(l: OutreachLead, link: string, n: 1 | 2, price = 499): string {
  const who = l.owner_name ? `${l.owner_name} ji` : `${l.business_name} team`;
  if (n === 1)
    return [`Namaste ${who}, Vedhin Technology se.`, `Kya aapne ${l.business_name} ki online dukaan ka demo dekha? Aapke grahak isme product dekh kar seedha WhatsApp/UPI se order kar sakte hain:`, link, `Pasand aaye to sirf Rs ${price} ek baar, pehla mahina support free. Koi badlav chahiye to bataiye.`, "Nahi chahiye to STOP likh dijiye."].join("\n");
  return [`Namaste ${who}, aakhri baar yaad dila raha hoon: ${l.business_name} ki online dukaan ka demo abhi bhi taiyaar hai.`, link, "Haan ho to reply kar dijiye, main aaj hi live kar dunga. Iske baad main message nahi karunga."].join("\n");
}

/** wa.me link that opens the founder's own WhatsApp with the message ready to send. */
export function personalWaLink(phone: string, text: string): string | null {
  const d = phone.replace(/\D/g, "");
  if (d.length !== 10 && !(d.length === 12 && d.startsWith("91"))) return null;
  return `https://wa.me/${d.length === 10 ? "91" + d : d}?text=${encodeURIComponent(text)}`;
}

/** Message a seller sends to a customer about their order (from the seller's own WhatsApp; nothing is auto-sent). */
export function buyerUpdateText(o: { shop: string; name: string; number: number; total: number; status: string; paymentStatus: string; method: string; courier: string | null; trackingId: string | null; link: string }): string {
  const first = o.name.split(/\s+/)[0] || o.name;
  const amt = "Rs " + o.total.toLocaleString("en-IN");
  if (o.status === "cancelled") return `Namaste ${first}, ${o.shop} se: aapka order #${o.number} cancel ho gaya hai. Koi sawal ho to yahin reply karein.`;
  if (o.status === "delivered") return `Namaste ${first}, ${o.shop} se: aapka order #${o.number} pahunch gaya. Shukriya! Kaisa laga, zaroor batayein.\n${o.link}`;
  if (o.status === "dispatched") return `Namaste ${first}, ${o.shop} se: aapka order #${o.number} bhej diya gaya hai.${o.courier ? ` Courier: ${o.courier}.` : ""}${o.trackingId ? ` Tracking ID: ${o.trackingId}.` : ""}\nOrder dekhein: ${o.link}`;
  if (o.status === "packed") return `Namaste ${first}, ${o.shop} se: aapka order #${o.number} pack ho gaya hai, jaldi bhej denge.\n${o.link}`;
  if (o.status === "confirmed") return `Namaste ${first}, ${o.shop} se: aapka order #${o.number} confirm ho gaya (${amt}).\nOrder aur tracking: ${o.link}`;
  if (o.method === "upi_manual" && o.paymentStatus !== "confirmed") return `Namaste ${first}, ${o.shop} se: aapka order #${o.number} mil gaya. Total ${amt}.\nIs link par UPI se payment karein aur order track karein: ${o.link}`;
  return `Namaste ${first}, ${o.shop} se: aapka order #${o.number} mil gaya. Total ${amt}, cash on delivery.\nOrder aur tracking: ${o.link}`;
}
