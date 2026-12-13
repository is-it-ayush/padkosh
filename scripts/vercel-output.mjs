// Writes .vercel/output (Vercel Build Output API v3): the built site as static files
// (fixed pages prerendered with their data), and one Node function with the SQLite
// database next to it that serves /api/* and the HTML for /term/:id.
// Run after `pnpm build` and `node scripts/build-db.mjs` (see `pnpm vercel:output`).
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

const out = ".vercel/output";
const fn = `${out}/functions/api.func`;
const db = "data/padkosh.db";
// Canonical origin for links, sitemap and Open Graph. Vercel sets the production domain at build.
const site =
  process.env.SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://www.padkosh.in");

for (const f of ["apps/web/dist/index.html", db]) {
  if (!existsSync(f)) throw new Error(`missing ${f}`);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(fn, { recursive: true });
cpSync("apps/web/dist", `${out}/static`, { recursive: true });
cpSync(db, `${fn}/padkosh.db`);
cpSync("apps/web/dist/index.html", `${fn}/template.html`);

const bundle = (entry, outfile) =>
  build({
    entryPoints: [entry],
    outfile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node24",
    external: ["node:*"],
    define: { __SITE__: JSON.stringify(site) },
    logLevel: "warning",
  });

await bundle("server/src/vercel.ts", `${fn}/index.mjs`);
await bundle("server/src/prerender.ts", ".vercel/prerender.mjs");
execFileSync(process.execPath, [".vercel/prerender.mjs", db, "apps/web/dist/index.html", `${out}/static`, site], {
  stdio: "inherit",
});
rmSync(".vercel/prerender.mjs");

const json = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + "\n");

json(`${fn}/.vc-config.json`, {
  runtime: "nodejs24.x",
  handler: "index.mjs",
  launcherType: "Nodejs",
  shouldAddHelpers: false,
  maxDuration: 10,
  regions: ["bom1"], // Mumbai, close to most users
});

json(`${out}/config.json`, {
  version: 3,
  routes: [
    {
      src: "^/assets/(.*)$",
      headers: { "cache-control": "public, max-age=31536000, immutable" },
      continue: true,
    },
    { handle: "filesystem" },
    { src: "^/api/(.*)$", dest: "/api" },
    { src: "^/term/[0-9]+$", dest: "/api" },
    { src: "^/domains/[a-z0-9-]+$", dest: "/api" },
    { src: "^/(domains|about|saved)/?$", dest: "/$1.html" },
    { src: "^/.*$", dest: "/404.html", status: 404 },
  ],
});

console.log(`wrote ${out} for ${site}`);
