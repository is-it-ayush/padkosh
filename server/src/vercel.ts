// Entry for the Vercel function: the API, plus server-filled HTML for /term/:id.
// The database and the built index.html sit next to the bundle.
import { readFileSync } from "node:fs";
import { getRequestListener } from "@hono/node-server";
import type { Browse, Meta, TermResponse } from "@padkosh/shared";
import { createApp } from "./app";
import { openDb } from "./db";
import { browsePage, notFoundPage, renderHtml, termPage } from "./html";

declare const __SITE__: string;

const here = (f: string) => new URL(`./${f}`, import.meta.url).pathname;
const api = createApp(openDb(here("padkosh.db")));
const template = readFileSync(here("template.html"), "utf8");

let meta: Promise<Meta> | null = null;
const getMeta = () => (meta ??= Promise.resolve(api.request("/api/meta")).then((r) => r.json() as Promise<Meta>));

// Browsers revalidate the HTML every time: it names this deployment's hashed scripts, which are
// gone after the next deploy, so a copy kept for minutes would load as a blank page. The CDN may
// keep it, since each deployment starts with an empty CDN cache.
const PAGE = "public, max-age=0, must-revalidate, s-maxage=31536000";
const MISSING = "public, max-age=0, must-revalidate";
const html = (body: string, status: number, cache: string) =>
  new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": cache } });

api.get("/term/:id{[0-9]+}", async (c) => {
  const lang = "hi"; // the only language with data; the client refetches for others
  const [m, res] = await Promise.all([getMeta(), api.request(`/api/term/${c.req.param("id")}?lang=${lang}`)]);
  const moved = res.status === 301 && res.headers.get("location")?.match(/^\/api\/term\/(\d+)/);
  if (moved) return c.redirect(`/term/${moved[1]}`, 301);
  if (!res.ok) return html(renderHtml(template, __SITE__, notFoundPage(m)), 404, MISSING);
  const t = (await res.json()) as TermResponse;
  return html(renderHtml(template, __SITE__, termPage(__SITE__, m, t, lang)), 200, PAGE);
});

api.get("/domains/:slug{[a-z0-9-]+}", async (c) => {
  const l = c.req.query("l");
  const p = c.req.query("p");
  const qs = new URLSearchParams({ lang: "hi", ...(p ? { p } : {}) });
  const [m, res] = await Promise.all([
    getMeta(),
    api.request(`/api/browse/${c.req.param("slug")}${l ? `/${encodeURIComponent(l)}` : ""}?${qs}`),
  ]);
  if (!res.ok) return html(renderHtml(template, __SITE__, notFoundPage(m)), 404, MISSING);
  const b = (await res.json()) as Browse;
  return html(renderHtml(template, __SITE__, browsePage(__SITE__, m, b)), 200, PAGE);
});

export default getRequestListener(api.fetch);
