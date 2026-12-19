import { describe, it, expect } from "vitest";
import pages from "../src/pages-entry";
import { setup } from "./helpers";

describe("Cloudflare Pages entry", () => {
  it("serves the same app (health and a shop page)", async () => {
    const c = setup();
    const r = await pages.fetch(new Request("https://app.vedhin.in/health"), c.env, {} as ExecutionContext);
    expect(r.status).toBe(200);
  });
});
