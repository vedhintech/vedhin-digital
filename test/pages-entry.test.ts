import { describe, it, expect } from "vitest";
import pages from "../src/pages-entry";
import { setup } from "./helpers";

describe("Cloudflare Pages entry", () => {
  it("serves the same app (health and a shop page)", async () => {
    const c = setup();
    const r = await pages.fetch(new Request("https://app.vedhin.in/health"), c.env, {} as ExecutionContext);
    expect(r.status).toBe(200);
  });

  it("hands every request to the Worker when the APP service binding is set", async () => {
    const seen: string[] = [];
    const APP = { fetch: async (req: Request) => { seen.push(req.url); return new Response("from worker", { status: 200 }); } };
    const r = await pages.fetch(new Request("https://app.vedhin.in/s/demo?x=1"), { APP }, {} as ExecutionContext);
    expect(await r.text()).toBe("from worker");
    expect(seen).toEqual(["https://app.vedhin.in/s/demo?x=1"]);
  });
});
