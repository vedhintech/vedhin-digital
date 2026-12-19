import { describe, it, expect, beforeEach } from "vitest";
import { setup, type Ctx } from "./helpers";
import { personalMessage, personalWaLink } from "../src/lib/outreach";

let c: Ctx;
async function login(): Promise<string> {
  const r = await c.req("/admin/login", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "password=admin-pass" });
  return (r.headers.get("set-cookie") ?? "").split(";")[0]!;
}
const post = (path: string, ck: string, data: Record<string, string> = {}) => c.req(path, { method: "POST", headers: { cookie: ck, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(data).toString() });
const leadId = () => (c.raw.prepare("SELECT id FROM leads ORDER BY created_at DESC LIMIT 1").get() as { id: string }).id;

beforeEach(() => { c = setup({ OUTREACH_CAP: "2" }); });

describe("personal outreach message", () => {
  it("names the shop, area and link, and always has STOP", () => {
    const t = personalMessage({ business_name: "Sona Kundan", owner_name: "Ramesh", area: "Johari Bazaar", city: "Jaipur", category: "jewellery", phone: "9811111111" }, "https://x.dev/s/sona");
    expect(t).toContain("Ramesh ji");
    expect(t).toContain("Sona Kundan (Johari Bazaar, Jaipur)");
    expect(t).toContain("gehno");
    expect(t).toContain("https://x.dev/s/sona");
    expect(t).toContain("STOP");
  });
  it("only makes links for Indian mobile numbers", () => {
    expect(personalWaLink("9811111111", "hi")).toBe("https://wa.me/919811111111?text=hi");
    expect(personalWaLink("12345", "hi")).toBeNull();
  });
});

describe("open in my WhatsApp", () => {
  it("needs a demo, opens wa.me with the message, counts toward the daily cap, refuses lost leads", async () => {
    const ck = await login();
    await post("/admin/leads", ck, { business_name: "Sona Kundan", phone: "9811111111", category: "jewellery", area: "Johari Bazaar" });
    const id = leadId();
    let r = await post(`/admin/leads/${id}/send-personal`, ck);
    expect(decodeURIComponent(r.headers.get("location") ?? "")).toContain("demo website first");
    await post(`/admin/leads/${id}/build-demo`, ck);
    r = await post(`/admin/leads/${id}/send-personal`, ck);
    const loc = r.headers.get("location") ?? "";
    expect(loc.startsWith("https://wa.me/919811111111?text=")).toBe(true);
    expect(decodeURIComponent(loc)).toContain("Sona Kundan");
    expect((c.raw.prepare("SELECT stage FROM leads WHERE id = ?").get(id) as { stage: string }).stage).toBe("demo_sent");
    await post(`/admin/leads/${id}/send-personal`, ck);
    r = await post(`/admin/leads/${id}/send-personal`, ck);
    expect(decodeURIComponent(r.headers.get("location") ?? "")).toContain("limit");
    c.raw.prepare("UPDATE leads SET stage = 'lost' WHERE id = ?").run(id);
    r = await post(`/admin/leads/${id}/send-personal`, ck);
    expect(decodeURIComponent(r.headers.get("location") ?? "")).toMatch(/Do not message/);
  });
});

describe("follow-ups", () => {
  it("shows leads 2+ days after the demo, allows at most two follow-ups, then stops", async () => {
    c = setup({ OUTREACH_CAP: "10" });
    const ck2 = await login();
    await post("/admin/leads", ck2, { business_name: "Heera Panna", phone: "9822222222", category: "jewellery" });
    const id = leadId();
    await post(`/admin/leads/${id}/build-demo`, ck2);
    await post(`/admin/leads/${id}/send-personal`, ck2);
    let home = await (await c.req("/admin", { headers: { cookie: ck2 } })).text();
    expect(home).not.toContain(`/admin/leads/${id}/follow-up`);
    // three days later
    c.raw.prepare("UPDATE outreach_queue SET created_at = ? WHERE lead_id = ?").run(new Date(Date.now() - 3 * 86400_000).toISOString(), id);
    home = await (await c.req("/admin", { headers: { cookie: ck2 } })).text();
    expect(home).toContain(`/admin/leads/${id}/follow-up`);
    let r = await post(`/admin/leads/${id}/follow-up`, ck2);
    expect(decodeURIComponent(r.headers.get("location") ?? "")).toContain("Kya aapne Heera Panna");
    r = await post(`/admin/leads/${id}/follow-up`, ck2);
    expect(decodeURIComponent(r.headers.get("location") ?? "")).toContain("aakhri baar");
    r = await post(`/admin/leads/${id}/follow-up`, ck2);
    expect(decodeURIComponent(r.headers.get("location") ?? "")).toContain("Two follow-ups");
    expect((c.raw.prepare("SELECT stage FROM leads WHERE id = ?").get(id) as { stage: string }).stage).toBe("stalled");
  });
});
