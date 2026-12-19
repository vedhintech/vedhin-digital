// Bundles the app into dist/_worker.js for Cloudflare Pages (advanced mode). Run: npm run build:pages
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";

mkdirSync("dist", { recursive: true });
await build({
  entryPoints: ["src/pages-entry.ts"],
  outfile: "dist/_worker.js",
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  conditions: ["workerd", "worker", "browser"],
  minify: true,
  legalComments: "none",
});
// Pages serves static files first; everything here goes to _worker.js.
writeFileSync("dist/_routes.json", JSON.stringify({ version: 1, include: ["/*"], exclude: [] }));
console.log("built dist/_worker.js");
