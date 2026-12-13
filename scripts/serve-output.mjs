// Serves .vercel/output locally the way Vercel's router does, closely enough for testing and
// Lighthouse: static files (gzipped), /api/*, /term/:id and /domains/:slug through the function, the 404 page.
// Usage: node scripts/serve-output.mjs [port]   (after `pnpm vercel:output`)
import http from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const root = resolve(".vercel/output");
const port = Number(process.argv[2] ?? 8800);
const fn = (await import(join(root, "functions/api.func/index.mjs"))).default;
// headers from config.json routes that apply to everything (the security headers)
const always = Object.assign(
  {},
  ...JSON.parse(readFileSync(join(root, "config.json"), "utf8")).routes
    .filter((r) => r.src === "^/(.*)$" && r.headers)
    .map((r) => r.headers),
);

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml",
};

function send(req, res, file, status = 200) {
  const type = types[extname(file)] ?? "application/octet-stream";
  let body = readFileSync(file);
  const headers = {
    "content-type": type,
    "cache-control": file.includes("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
  };
  if (/text|javascript|json|xml|svg/.test(type) && /gzip/.test(req.headers["accept-encoding"] ?? "")) {
    body = gzipSync(body);
    headers["content-encoding"] = "gzip";
  }
  res.writeHead(status, headers);
  res.end(body);
}

http
  .createServer((req, res) => {
    for (const [k, v] of Object.entries(always)) res.setHeader(k, v);
    const path = decodeURIComponent(new URL(`http://x${req.url}`).pathname);
    const file = join(root, "static", path === "/" ? "index.html" : path);
    if (file.startsWith(join(root, "static")) && existsSync(file) && statSync(file).isFile()) return send(req, res, file);
    if (/^\/api\//.test(path) || /^\/(term\/[0-9]+|domains\/[a-z0-9-]+)$/.test(path)) return fn(req, res);
    const page = path.match(/^\/(domains|about|saved|check)\/?$/);
    if (page) return send(req, res, join(root, "static", `${page[1]}.html`));
    send(req, res, join(root, "static/404.html"), 404);
  })
  .listen(port, () => console.log(`serving ${root} on http://localhost:${port}`));
