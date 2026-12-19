import { describe, it, expect, beforeEach } from "vitest";
import { setup, seedShop, seedProduct, type Ctx } from "./helpers";

let c: Ctx;
beforeEach(() => {
  c = setup();
  seedShop(c.raw, "J1", "sona", { name: "Sona Kundan", category: "jewellery" });
  seedShop(c.raw, "D1", "rang", { name: "Rang Boutique", category: "ladies_dress" });
  seedProduct(c.raw, "P1", "D1", "Bandhej Suit", 999);
  seedProduct(c.raw, "P2", "J1", "Kundan Jhumka", 299);
});

describe("multi-page shop site", () => {
  it("header has Home, Shop, About and Contact", async () => {
    const t = await (await c.req("/s/sona")).text();
    for (const p of ["/s/sona/about", "/s/sona/contact", "/s/sona#collection", "/s/sona/shipping"]) expect(t).toContain(p);
  });
  it("about page: jewellery shop shows care tips, dress shop does not", async () => {
    const j = await (await c.req("/s/sona/about")).text();
    expect(j).toContain("About Sona Kundan");
    expect(j).toContain("care for your jewellery");
    const d = await (await c.req("/s/rang/about")).text();
    expect(d).not.toContain("care for your jewellery");
  });
  it("contact and shipping pages render, in Hindi too", async () => {
    expect((await c.req("/s/sona/contact")).status).toBe(200);
    const s = await (await c.req("/s/sona/shipping?lang=hi")).text();
    expect(s).toContain("शिपिंग और रिटर्न");
  });
  it("collection page lists only this shop's products in that category", async () => {
    const t = await (await c.req("/s/rang/c/suits")).text();
    expect(t).toContain("Bandhej Suit");
    expect(t).not.toContain("Kundan Jhumka");
    const other = await (await c.req("/s/sona/c/suits")).text();
    expect(other).not.toContain("Bandhej Suit");
  });
});
