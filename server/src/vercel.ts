// Entry for the Vercel function: the API, plus server-filled HTML for /term/:id.
// The database and the built index.html sit next to the bundle.
import { readFileSync } from "node:fs";
import { getRequestListener } from "@hono/node-server";
import type { Meta, TermResponse } from "@padkosh/shared";
import { createApp } from "./app";
import { openDb } from "./db";
import { notFoundPage, renderHtml, termPage } from "./html";

declare const __SITE__: string;

const here = (f: string) => new URL(`./${f}`, import.meta.url).pathname;
const api = createApp(openDb(here("padkosh.db")));
const template = readFileSync(here("template.html"), "utf8");

let meta: Promise<Meta> | null = null;
const getMeta = () => (meta ??= Promise.resolve(api.request("/api/meta")).then((r) => r.json() as Promise<Meta>));

const html = (body: string, status: number, cache: string) =>
  new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": cache } });

api.get("/term/:id{[0-9]+}", async (c) => {
  const lang = "hi"; // the only language with data; the client refetches for others
  const [m, res] = await Promise.all([getMeta(), api.request(`/api/term/${c.req.param("id")}?lang=${lang}`)]);
  if (!res.ok) return html(renderHtml(template, __SITE__, notFoundPage(m)), 404, "public, max-age=300");
  const t = (await res.json()) as TermResponse;
  return html(renderHtml(template, __SITE__, termPage(__SITE__, m, t, lang)), 200, "public, max-age=300, s-maxage=31536000");
});

export default getRequestListener(api.fetch);
