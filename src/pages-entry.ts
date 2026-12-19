/**
 * Entry for Cloudflare Pages (advanced mode, dist/_worker.js), used for app.vedhin.in.
 *
 * Why: a Worker can take a custom domain only when the domain's DNS is on Cloudflare. vedhin.in's DNS stays at
 * Hostinger, and a Pages project accepts a subdomain CNAME from outside. So Pages answers app.vedhin.in.
 *
 * How: when the Pages project has a service binding named APP to the Worker `vedhin-digital`, every request is
 * handed to that Worker unchanged. The Worker keeps the only copy of the secrets (login, session, AI keys), the
 * D1/R2 bindings and the hourly jobs, so nothing has to be set twice and both addresses always run the same code.
 * Without the binding, Pages runs the app itself (needs its own DB/MEDIA bindings and secrets).
 */
import { app } from "./index";

type PagesEnv = object & { APP?: { fetch: (request: Request) => Promise<Response> } };

export default {
  fetch(request: Request, env: PagesEnv, ctx: ExecutionContext) {
    if (env.APP) return env.APP.fetch(request);
    return app.fetch(request, env as never, ctx);
  },
};
