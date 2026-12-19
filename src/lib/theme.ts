// Slots only: palettes, fonts, generated SVG logo. No free-form code from seller or AI.
export interface Palette {
  id: string;
  label: string;
  bg: string;
  surface: string;
  text: string;
  muted: string;
  primary: string;
  onPrimary: string;
  accent: string;
  border: string;
}

export const PALETTES: Record<string, Palette> = {
  gulabi_jaipur: { id: "gulabi_jaipur", label: "Gulabi Jaipur", bg: "#FFF8F6", surface: "#FFFFFF", text: "#241B2F", muted: "#6E6378", primary: "#B8325F", onPrimary: "#FFFFFF", accent: "#E8A33D", border: "#EBDDE0" },
  indigo_bandhej: { id: "indigo_bandhej", label: "Indigo Bandhej", bg: "#F6F6FB", surface: "#FFFFFF", text: "#1B1D3A", muted: "#62648A", primary: "#2D3A8C", onPrimary: "#FFFFFF", accent: "#F28C38", border: "#DFE0EF" },
  royal_maroon_gold: { id: "royal_maroon_gold", label: "Royal Maroon & Gold", bg: "#FBF6F1", surface: "#FFFFFF", text: "#2A1216", muted: "#7A5F62", primary: "#6E1226", onPrimary: "#FFF7E6", accent: "#C9992E", border: "#E9DCCB" },
  emerald_pearl: { id: "emerald_pearl", label: "Emerald & Pearl", bg: "#F5F9F7", surface: "#FFFFFF", text: "#10261F", muted: "#5B7068", primary: "#0F6B52", onPrimary: "#FFFFFF", accent: "#C8A24D", border: "#D9E6E0" },
  mono: { id: "mono", label: "Minimal Black & White", bg: "#FFFFFF", surface: "#FFFFFF", text: "#141414", muted: "#6A6A6A", primary: "#141414", onPrimary: "#FFFFFF", accent: "#B8325F", border: "#E4E4E4" },
};
export const DEFAULT_PALETTE: Record<string, string> = { ladies_dress: "gulabi_jaipur", jewellery: "royal_maroon_gold", other: "mono" };

export const FONT_PAIRS: Record<string, { display: string; body: string; css: string; link: string }> = {
  dress: {
    display: "'Bricolage Grotesque', 'Hind', sans-serif",
    body: "'Hind', system-ui, sans-serif",
    css: "dress",
    link: "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700&family=Hind:wght@400;500;600&display=swap",
  },
  jewellery: {
    display: "'Cormorant Garamond', 'Hind', serif",
    body: "'Hind', system-ui, sans-serif",
    css: "jewellery",
    link: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Hind:wght@400;500;600&display=swap",
  },
};

export type SectionId = "announcement_bar" | "hero" | "categories" | "featured_products" | "story" | "location" | "footer";
export const ALL_SECTIONS: SectionId[] = ["announcement_bar", "hero", "categories", "featured_products", "story", "location", "footer"];

export interface Theme {
  palette: string;
  hero: { headline: string; sub: string; cta: string; use_3d: boolean };
  sections: SectionId[];
  announcement: string;
  story: string;
  logo: { mode: "generated" | "upload"; text: string; icon: string; layout: "stacked" | "inline" | "monogram"; url: string | null };
}

const ICONS = ["lotus", "mirror", "jhumka", "bangle", "bindi"] as const;

/** Shorten long shop names for the logo: drop filler words, keep the most distinctive word. */
export function shortName(name: string): string {
  const filler = new Set(["shree", "shri", "sri", "the", "and", "&", "collection", "collections", "fashion", "fashions", "boutique", "store", "stores", "shop", "emporium", "jewellers", "jewellery", "jewelers", "garments", "textiles", "creation", "creations", "designer", "enterprises", "traders", "ji", "mata", "baba"]);
  const words = name.replace(/\(.*?\)/g, "").split(/\s+/).filter(Boolean);
  const keep = words.filter((w) => !filler.has(w.toLowerCase().replace(/[^a-z&]/g, "")));
  const base = (keep.length ? keep : words).slice(0, 2).join(" ");
  return base.length > 16 ? base.split(" ")[0]!.slice(0, 16) : base;
}

export function defaultTheme(shopName: string, category: string | null): Theme {
  const jewel = category === "jewellery";
  const sn = shortName(shopName);
  return {
    palette: DEFAULT_PALETTE[category ?? "other"] ?? "mono",
    hero: {
      // Empty = use the translated default for the buyer's language (see i18n hero* keys).
      headline: "",
      sub: "",
      cta: "",
      use_3d: false,
    },
    sections: ["announcement_bar", "hero", "categories", "featured_products", "story", "location", "footer"],
    announcement: "",
    story: "",
    logo: { mode: "generated", text: sn, icon: ICONS[hashStr(shopName) % ICONS.length]!, layout: "stacked", url: null },
  };
}

export function parseTheme(json: string | null, shopName: string, category: string | null): Theme {
  const base = defaultTheme(shopName, category);
  if (!json) return base;
  try {
    const t = JSON.parse(json) as Partial<Theme>;
    return {
      palette: t.palette && PALETTES[t.palette] ? t.palette : base.palette,
      hero: { ...base.hero, ...(t.hero ?? {}) },
      sections: Array.isArray(t.sections) ? (t.sections.filter((s) => ALL_SECTIONS.includes(s as SectionId)) as SectionId[]) : base.sections,
      announcement: typeof t.announcement === "string" ? t.announcement : base.announcement,
      story: typeof t.story === "string" ? t.story : base.story,
      logo: { ...base.logo, ...(t.logo ?? {}) },
    };
  } catch {
    return base;
  }
}

/** Validate seller-provided theme edits (slots only, length-capped). */
export function sanitizeThemePatch(input: Record<string, unknown>, current: Theme): Theme {
  const str = (v: unknown, max: number, fallback: string) => (typeof v === "string" ? v.trim().slice(0, max) : fallback);
  const next: Theme = JSON.parse(JSON.stringify(current));
  if (typeof input.palette === "string" && PALETTES[input.palette]) next.palette = input.palette;
  next.hero.headline = str(input.headline, 90, next.hero.headline);
  next.hero.sub = str(input.sub, 160, next.hero.sub);
  next.hero.cta = str(input.cta, 30, next.hero.cta);
  next.announcement = str(input.announcement, 120, next.announcement);
  next.story = str(input.story, 600, next.story);
  if (typeof input.logo_text === "string") next.logo.text = str(input.logo_text, 18, next.logo.text);
  if (typeof input.logo_icon === "string" && (ICONS as readonly string[]).includes(input.logo_icon)) next.logo.icon = input.logo_icon;
  if (input.logo_layout === "stacked" || input.logo_layout === "inline" || input.logo_layout === "monogram") next.logo.layout = input.logo_layout;
  if (Array.isArray(input.sections)) {
    const s = (input.sections as unknown[]).filter((x): x is SectionId => typeof x === "string" && ALL_SECTIONS.includes(x as SectionId));
    if (s.length) next.sections = s;
  }
  return next;
}

function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

const ICON_PATHS: Record<string, string> = {
  lotus: "M16 6c2 4 2 8 0 12-2-4-2-8 0-12zm-7 5c3 1 5 4 6 8-3-1-5-4-6-8zm14 0c-1 4-3 7-6 8 1-4 3-7 6-8zM8 21h16",
  mirror: "M16 5a7 7 0 100 14 7 7 0 000-14zm0 14v7m-4 0h8",
  jhumka: "M16 5v4m-5 4h10l-2 8h-6zm5 8v4",
  bangle: "M16 7a9 9 0 100 18 9 9 0 000-18zm0 4a5 5 0 100 10 5 5 0 000-10z",
  bindi: "M16 8c3 3 3 9 0 12-3-3-3-9 0-12zM16 23v1",
};

/** Rule-based SVG logo (no AI cost). Returns an inline <svg> string; text is XML-escaped. */
export function logoSvg(logo: Theme["logo"], color: string, accent: string, height = 44): string {
  const text = (logo.text || "Shop").replace(/[<>&"']/g, "");
  const icon = ICON_PATHS[logo.icon] ?? ICON_PATHS.lotus!;
  const initials = text.split(/\s+/).map((w) => w[0] ?? "").join("").slice(0, 2).toUpperCase();
  if (logo.layout === "monogram") {
    return `<svg role="img" aria-label="${text}" height="${height}" viewBox="0 0 44 44" xmlns="http://www.w3.org/2000/svg"><circle cx="22" cy="22" r="20" fill="none" stroke="${accent}" stroke-width="2"/><text x="22" y="28" text-anchor="middle" font-family="inherit" font-size="18" font-weight="700" fill="${color}">${initials}</text></svg>`;
  }
  const w = Math.max(90, text.length * 11 + 46);
  if (logo.layout === "inline") {
    return `<svg role="img" aria-label="${text}" height="${height}" viewBox="0 0 ${w} 32" xmlns="http://www.w3.org/2000/svg"><g transform="scale(.9)" fill="none" stroke="${accent}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${icon}"/></g><text x="34" y="22" font-family="inherit" font-size="19" font-weight="700" fill="${color}">${text}</text></svg>`;
  }
  return `<svg role="img" aria-label="${text}" height="${height}" viewBox="0 0 ${w} 48" xmlns="http://www.w3.org/2000/svg"><g transform="translate(${w / 2 - 16} 0) scale(.8)" fill="none" stroke="${accent}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${icon}"/></g><text x="${w / 2}" y="42" text-anchor="middle" font-family="inherit" font-size="17" font-weight="700" fill="${color}">${text}</text></svg>`;
}

/**
 * Deterministic placeholder art for demo products, drawn in the shop's own palette (stands in for real photos until
 * the seller sends theirs). Jewellery gets a fine gold line drawing of the piece on a soft velvet backdrop; clothes get
 * a garment silhouette on a fabric-toned backdrop. The motif is chosen from the product name.
 */
const JEWEL_ART: [RegExp, string][] = [
  [/jhumk|earring|bali|drop|stud|chandbali/i, "M200 120v40M168 170h64l-12 70h-40zM200 240v24M176 270c0 22 48 22 48 0M170 300l-10 40m50-40 10 40m-30-40v48"],
  [/necklace|haar|choker|set|mala|rani/i, "M110 150c10 110 170 110 180 0M128 196c24 52 120 52 144 0M200 262v26m-22-18 22 30 22-30M150 236l-8 14m108-14 8 14"],
  [/bangle|kangan|kada|bracelet|chudi/i, "M200 150a80 80 0 100 160 80 80 0 000-160zm0 22a58 58 0 100 116 58 58 0 000-116zM200 150v-14m0 188v-14"],
  [/ring|angoothi/i, "M200 200a56 56 0 100 112 56 56 0 000-112zm0 18a38 38 0 100 76 38 38 0 000-76zM176 200l24-40 24 40"],
  [/tikka|tika|passa|matha/i, "M200 110v90M200 200l-30 36 30 44 30-44zM200 280v20m-14 6 14 22 14-22"],
];
const DRESS_ART: [RegExp, string][] = [
  [/saree|sari/i, "M150 120h100l20 220H130zM150 120l90 220M175 170c40 10 70 40 85 80"],
  [/lehenga|ghagra|skirt/i, "M165 120h70l-8 60h-54zM173 180l-63 160h180l-63-160M140 260h120"],
  [/dupatta|stole|odhni/i, "M120 130c60 40 100 40 160 0v200c-60 40-100 40-160 0zM120 150h160M120 310h160"],
];
const DRESS_DEFAULT = "M170 110l-50 30 20 50 20-10v170h80V170l20 10 20-50-50-30c-6 18-54 18-60 0z";

/** True when a product label names a jewellery piece the placeholder can draw. */
export const isJewelLabel = (label: string) => JEWEL_ART.some(([re]) => re.test(label));

export function placeholderSvg(seed: string, label: string, p: Palette): string {
  const h = hashStr(seed);
  const jewel = JEWEL_ART.some(([re]) => re.test(label));
  const art = jewel ? JEWEL_ART.find(([re]) => re.test(label))![1] : (DRESS_ART.find(([re]) => re.test(label))?.[1] ?? DRESS_DEFAULT);
  const tint = (hex: string, a: number) => {
    const n = parseInt(hex.slice(1), 16);
    const mix = (c: number) => Math.round(c * a + 255 * (1 - a));
    return `rgb(${mix((n >> 16) & 255)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
  };
  const base = jewel ? p.primary : h % 2 ? p.primary : p.accent;
  const a = 0.1 + (h % 5) * 0.025;
  const id = `g${h % 997}`;
  const stroke = jewel ? p.accent : p.primary;
  // Soft vignette, a glow behind the piece, a dotted halo (jewellery) or fine weave lines (clothes), a thin inset frame
  // and the line drawing at 1.45x. No text: the product name is shown on the card.
  const deco = jewel
    ? `<circle cx="200" cy="232" r="150" fill="${stroke}" fill-opacity=".07"/><circle cx="200" cy="232" r="172" fill="none" stroke="${stroke}" stroke-opacity=".45" stroke-width="2" stroke-linecap="round" stroke-dasharray="0 11"/>`
    : `<g stroke="${stroke}" stroke-opacity=".06" stroke-width="2">${Array.from({ length: 12 }, (_, i) => `<path d="M${-100 + i * 50} 500l300-500"/>`).join("")}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${label.replace(/[<>&"']/g, "")}"><defs><radialGradient id="${id}" cx="50%" cy="42%" r="70%"><stop offset="0" stop-color="${tint(base, a * 0.45)}"/><stop offset="1" stop-color="${tint(base, a * 1.9)}"/></radialGradient></defs><rect width="400" height="500" fill="url(#${id})"/>${deco}<rect x="18" y="18" width="364" height="464" fill="none" stroke="${stroke}" stroke-opacity=".28"/><g transform="translate(200 236) scale(1.45) translate(-200 -225)" fill="none" stroke="${stroke}" stroke-width="${jewel ? 2.2 : 2.6}" stroke-linecap="round" stroke-linejoin="round" opacity=".9"><path d="${art}"/></g></svg>`;
}
