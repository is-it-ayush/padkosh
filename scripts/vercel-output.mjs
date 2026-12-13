// Writes .vercel/output (Vercel Build Output API v3): the built site as static files,
// and the API as one Node function with the SQLite database next to it.
// Run after `pnpm build` and `node scripts/build-db.mjs` (see `pnpm vercel:output`).
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";

const out = ".vercel/output";
const fn = `${out}/functions/api.func`;
const db = "data/padkosh.db";

for (const f of ["apps/web/dist/index.html", db]) {
  if (!existsSync(f)) throw new Error(`missing ${f}`);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(fn, { recursive: true });
cpSync("apps/web/dist", `${out}/static`, { recursive: true });
cpSync(db, `${fn}/padkosh.db`);

await build({
  entryPoints: ["server/src/vercel.ts"],
  outfile: `${fn}/index.mjs`,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  external: ["node:*"],
  logLevel: "warning",
});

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
    { src: "^/(.*)$", dest: "/index.html" },
  ],
});

console.log(`wrote ${out}`);
