import { describe, it, expect, beforeEach } from "vitest";
import { setup, seedShop, seedProduct, type Ctx } from "./helpers";

let c: Ctx;
beforeEach(() => { c = setup(); });

describe("premium shop template", () => {
  it("home page has hero, trust strip, how-to-order, footer and SEO tags", async () => {
    seedShop(c.raw, "S1", "sona", { status: "live", name: "Sona Kundan", category: "jewellery" });
    seedProduct(c.raw, "P1", "S1", "Kundan Necklace Set", 1499);
    const h = await (await c.req("/s/sona")).text();
    for (const s of ['class="hero"', 'class="trust"', 'class="how"', 'class="footer"', 'rel="canonical"', 'property="og:image"', '"@type":"JewelryStore"']) expect(h).toContain(s);
    // products without a photo get a jewellery drawing, never a dress one
    expect(h).toMatch(/\/ph\/P1\.svg\?l=[^"&]*(necklace|Necklace)/);
  });
  it("product page has breadcrumb, Product schema with INR price and care tips", async () => {
    seedShop(c.raw, "S1", "sona", { status: "live", name: "Sona Kundan", category: "jewellery" });
    seedProduct(c.raw, "P1", "S1", "Pearl Drop Earrings", 349);
    const h = await (await c.req("/s/sona/p/P1")).text();
    expect(h).toContain('class="crumbs"');
    expect(h).toContain('"@type":"Product"');
    expect(h).toContain('"priceCurrency":"INR"');
    expect(h).toContain('"price":349');
  });
  it("sitemap lists products for live shops and is hidden for preview shops", async () => {
    seedShop(c.raw, "S1", "sona", { status: "live" });
    seedProduct(c.raw, "P1", "S1", "Ring", 199);
    const r = await c.req("/s/sona/sitemap.xml");
    expect(r.status).toBe(200);
    expect(await r.text()).toContain("/s/sona/p/P1</loc>");
    seedShop(c.raw, "S2", "demo", { status: "preview" });
    expect((await c.req("/s/demo/sitemap.xml")).status).toBe(404);
  });
});

describe("e-commerce basics", () => {
  it("search box, sort, related products, share link and friendly 404s", async () => {
    seedShop(c.raw, "S1", "sona", { status: "live", name: "Sona Kundan", category: "jewellery" });
    for (let i = 1; i <= 6; i++) seedProduct(c.raw, "P" + i, "S1", "Jhumka " + i, 100 * i);
    const home = await (await c.req("/s/sona")).text();
    expect(home).toContain('id="q"');
    expect(home).toContain('id="sort"');
    expect(home).toContain('data-price="300"');
    const pd = await (await c.req("/s/sona/p/P1")).text();
    expect(pd).toContain("You may also like");
    expect(pd).toContain("https://wa.me/?text=");
    const nf = await c.req("/s/sona/p/NOPE");
    expect(nf.status).toBe(404);
    expect(await nf.text()).toContain("Go to the shop");
    const page404 = await c.req("/nothing-here", { headers: { accept: "text/html" } });
    expect(page404.status).toBe(404);
    expect(await page404.text()).toContain("Page not found");
    expect(await (await c.req("/robots.txt")).text()).toContain("Disallow: /admin");
  });
});
