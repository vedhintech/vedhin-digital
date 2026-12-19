import { Hono } from "hono";
import type { AppBindings } from "./types";
import { storefront, media } from "./routes/storefront";
import { seller } from "./routes/seller";
import { admin } from "./routes/admin";
import { adminApp } from "./routes/admin-app";
import { runScheduled } from "./cron";
import type { Env } from "./types";
import { webhooks } from "./routes/webhooks";
import { publicPages } from "./routes/public";
import { securityHeaders } from "./middleware/security";
import { t } from "./i18n/hinglish";
import { telegram } from "./lib/notify";
import { dbRateLimit } from "./lib/rate";

const app = new Hono<AppBindings>();

app.use("*", securityHeaders);

app.get("/health", async (c) => {
  const row = await c.env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
  return c.json({ status: "ok", db: row?.ok === 1, env: c.env.APP_ENV, time: new Date().toISOString() });
});

app.get("/", (c) => (c.req.header("accept") ?? "").includes("text/html") ? c.redirect("/pricing") : c.json({ name: "Vedhin Digital", message: "Platform is running." }));
app.get("/robots.txt", (c) => c.text(`User-agent: *\nDisallow: /admin\nDisallow: /seller\nDisallow: /s/*/order/\nDisallow: /s/*/cart\nDisallow: /s/*/checkout\nAllow: /\n`));

app.route("/", storefront);
app.route("/", media);
app.route("/", seller);
app.route("/", adminApp);
app.route("/", admin);
app.route("/", webhooks);
app.route("/", publicPages);

app.notFound((c) =>
  (c.req.header("accept") ?? "").includes("text/html")
    ? c.html(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found</title><meta name="robots" content="noindex"><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.6 system-ui,sans-serif;background:#F7F6F4;color:#14171F;text-align:center;padding:24px}h1{font-size:28px;margin:0 0 8px}a{display:inline-block;margin-top:14px;background:#1E3A6E;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none}</style></head><body><main><h1>Page not found</h1><p>This page does not exist or the shop link has changed.<br>यह पेज नहीं मिला। दुकान का लिंक दोबारा जाँचें।</p><a href="/pricing">Vedhin Digital</a></main></body></html>`, 404)
    : c.json({ error: t.shopNotFound }, 404),
);
app.onError((err, c) => {
  console.error("unhandled", err.message);
  // Tell the founder on Telegram, at most once per 10 minutes, with no personal data.
  const alert = (async () => {
    try {
      if (!(await dbRateLimit(c.env.DB, "err-alert", 1, 600_000))) return;
      await telegram(c.env, `Error on ${new URL(c.req.url).pathname.replace(/[0-9a-f]{8,}/gi, ":id")} (${c.req.method}): ${String(err.message).slice(0, 120)}`);
    } catch { /* never let alerting break the response */ }
  })();
  try { c.executionCtx.waitUntil(alert); } catch { /* no execution context in tests */ }
  return c.json({ error: t.somethingWrong }, 500);
});

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(runScheduled(env));
  },
};
export { app };
