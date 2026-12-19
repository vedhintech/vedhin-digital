/**
 * Entry for Cloudflare Pages (advanced mode, dist/_worker.js), used for app.vedhin.in.
 *
 * Why: a Worker can take a custom domain only when the domain's DNS is on Cloudflare. vedhin.in's DNS stays at
 * Hostinger, and a Pages project accepts a subdomain CNAME from outside. So the same app is also served by Pages.
 * Pages has no cron, so the hourly jobs keep running on the Worker (src/index.ts). Both use the same D1 and R2.
 */
import { app } from "./index";

export default { fetch: app.fetch };
