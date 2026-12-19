/**
 * Founder app: the admin panel as an installable app (PWA) on the founder's phone.
 * Public files only (no data): manifest, service worker, icons, offline page. Everything with data stays behind
 * the admin login in routes/admin.ts.
 */
import { Hono } from "hono";
import type { AppBindings } from "../types";
import { i192, i512, apple, mask512 } from "../views/app-icons";

export const adminApp = new Hono<AppBindings>();

const png = (b64: string) => {
  const bin = atob(b64);
  return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
};
const ICONS: Record<string, string> = { "icon-192.png": i192, "icon-512.png": i512, "apple-touch-icon.png": apple, "maskable-512.png": mask512 };

adminApp.get("/admin-app/:file{[a-z0-9-]+\\.png}", (c) => {
  const b = ICONS[c.req.param("file")];
  if (!b) return c.notFound();
  return c.body(png(b), 200, { "content-type": "image/png", "cache-control": "public, max-age=604800" });
});

adminApp.get("/admin-app.webmanifest", (c) =>
  c.body(
    JSON.stringify({
      name: "Vedhin Admin",
      short_name: "Vedhin",
      description: "Leads, shops, orders and payments of Vedhin Digital.",
      id: "/admin",
      start_url: "/admin",
      scope: "/admin",
      display: "standalone",
      orientation: "portrait",
      background_color: "#141A2B",
      theme_color: "#141A2B",
      icons: [
        { src: "/admin-app/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/admin-app/icon-512.png", sizes: "512x512", type: "image/png" },
        { src: "/admin-app/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    }),
    200,
    { "content-type": "application/manifest+json", "cache-control": "public, max-age=3600" },
  ),
);

const OFFLINE = `<!doctype html><html lang="hi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Vedhin</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#141A2B;color:#fff;font:16px/1.6 system-ui,sans-serif;text-align:center;padding:24px}b{display:block;font-size:20px;margin-bottom:6px}button{margin-top:16px;background:#E8A33D;color:#141A2B;border:0;border-radius:999px;padding:12px 22px;font:700 15px system-ui,sans-serif}</style></head><body><main><b>इंटरनेट नहीं है</b>नेट चालू होते ही ऐप फिर से खुल जाएगा.<br>No internet right now.<br><button onclick="location.reload()">फिर से कोशिश करें</button></main></body></html>`;
adminApp.get("/admin-app/offline", (c) => c.html(OFFLINE, 200, { "cache-control": "no-cache" }));

/** Served from the site root so its scope can be /admin. Caches only the offline page, never admin data. */
const SW = `const C='vedhin-admin-v1';const OFF='/admin-app/offline';
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll([OFF,'/admin-app/icon-192.png'])));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{if(e.request.mode==='navigate'){e.respondWith(fetch(e.request).catch(()=>caches.match(OFF)))}});
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(x){d={body:e.data?e.data.text():''}}
e.waitUntil(self.registration.showNotification(d.title||'Vedhin',{body:d.body||'',tag:d.tag||undefined,icon:'/admin-app/icon-192.png',badge:'/admin-app/icon-192.png',data:{url:(d.url&&d.url.indexOf('/admin')===0)?d.url:'/admin'}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const u=(e.notification.data&&e.notification.data.url)||'/admin';
e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(ws=>{for(const w of ws){if('focus' in w){if('navigate' in w)w.navigate(u);return w.focus()}}return self.clients.openWindow(u)}))});`;
adminApp.get("/admin-sw.js", (c) => c.body(SW, 200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache", "service-worker-allowed": "/admin" }));
