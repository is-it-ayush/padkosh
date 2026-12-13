import { Hono, type Context } from "hono";
import type {
  Domain,
  Language,
  Meta,
  Neighbour,
  Shard,
  ShardRow,
  TermResponse,
  Translation,
} from "@viswakosh/shared";
import { normalise } from "@viswakosh/shared";

type Env = { DB: D1Database; ASSETS: Fetcher };
type C = Context<{ Bindings: Env }>;

const app = new Hono<{ Bindings: Env }>();

const SEP = "\u001f";
const IMMUTABLE = "public, max-age=31536000, immutable";
const SHORT = "public, max-age=300";
const STOP = new Set(["of", "the", "and", "for", "in", "on", "to", "a", "an", "by", "with", "or"]);

/**
 * Serve from the edge cache when possible; store successful JSON responses.
 * `policy` may be a function resolved on a miss; returning null skips caching.
 */
async function cached(
  c: C,
  policy: string | (() => Promise<string | null>),
  build: () => Promise<unknown>,
): Promise<Response> {
  const cache = (caches as unknown as { default: Cache }).default;
  const key = new Request(c.req.url, { method: "GET" });
  const hit = await cache.match(key);
  if (hit) return hit;
  const body = await build();
  const cacheControl = typeof policy === "string" ? policy : await policy();
  const res = new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": cacheControl ?? "no-store" },
  });
  if (cacheControl) c.executionCtx.waitUntil(cache.put(key, res.clone()));
  return res;
}

/** Immutable only when the client asked for the live data version, so a stale `?v=` never pins new rows. */
const versioned = (c: C) => async () =>
  c.req.query("v") === (await dataVersion(c.env.DB)) ? IMMUTABLE : null;

async function dataVersion(db: D1Database): Promise<string> {
  const row = await db.prepare("SELECT value FROM meta WHERE key = 'dataVersion'").first<{ value: string }>();
  return row?.value ?? "0";
}

app.get("/api/meta", (c) =>
  cached(c, SHORT, async () => {
    const db = c.env.DB;
    const [langs, doms, totals, version] = await Promise.all([
      db
        .prepare(
          `SELECT l.code, l.name, l.native_name AS native, l.script,
                  (SELECT COUNT(DISTINCT term_id) FROM translations t WHERE t.lang_code = l.code) AS terms
           FROM languages l ORDER BY l.sort`,
        )
        .all<Language>(),
      db
        .prepare(
          `SELECT d.id, d.slug, d.name_en AS nameEn, d.name_hi AS nameHi,
                  (SELECT COUNT(*) FROM terms t WHERE t.domain_id = d.id) AS terms
           FROM domains d ORDER BY d.name_en`,
        )
        .all<Domain>(),
      db
        .prepare("SELECT (SELECT COUNT(*) FROM terms) AS terms, (SELECT COUNT(*) FROM translations) AS translations")
        .first<{ terms: number; translations: number }>(),
      dataVersion(db),
    ]);
    const meta: Meta = {
      dataVersion: version,
      languages: langs.results,
      domains: doms.results,
      totals: totals ?? { terms: 0, translations: 0 },
    };
    return meta;
  }),
);

app.get("/api/shard/:lang/:prefix", async (c) => {
  const lang = c.req.param("lang");
  const prefix = normalise(c.req.param("prefix")).replace(/ /g, "").slice(0, 2);
  if (!/^[a-z]{2,3}$/.test(lang) || prefix.length !== 2) return c.json({ error: "bad shard" }, 400);
  return cached(c, versioned(c), async () => {
    const { results } = await c.env.DB.prepare(
      `SELECT t.id, t.en, t.domain_id AS d, group_concat(tr.text, ?3) AS tx
       FROM terms t JOIN translations tr ON tr.term_id = t.id AND tr.lang_code = ?1
       WHERE t.prefix2 = ?2
       GROUP BY t.id ORDER BY t.en_norm`,
    )
      .bind(lang, prefix, SEP)
      .all<{ id: number; en: string; d: number; tx: string }>();
    const rows: ShardRow[] = results.map((r) => [r.id, r.en, r.tx.split(SEP), r.d]);
    const shard: Shard = { lang, prefix, rows };
    return shard;
  });
});

app.get("/api/term/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const lang = c.req.query("lang") ?? "hi";
  if (!Number.isInteger(id) || id <= 0) return c.json({ error: "bad id" }, 400);
  const db = c.env.DB;
  const term = await db
    .prepare(
      `SELECT t.id, t.en, t.en_norm, d.id AS did, d.slug, d.name_en, d.name_hi,
              (SELECT COUNT(*) FROM terms x WHERE x.domain_id = d.id) AS dterms
       FROM terms t JOIN domains d ON d.id = t.domain_id WHERE t.id = ?`,
    )
    .bind(id)
    .first<{ id: number; en: string; en_norm: string; did: number; slug: string; name_en: string; name_hi: string; dterms: number }>();
  if (!term) return c.json({ error: "not found" }, 404);

  return cached(c, SHORT, async () => {
    const tr = await db
      .prepare(
        `SELECT tr.lang_code AS lang, tr.text, tr.page, s.slug, s.title, s.url
         FROM translations tr JOIN sources s ON s.id = tr.source_id
         WHERE tr.term_id = ? ORDER BY tr.lang_code = ? DESC, tr.id`,
      )
      .bind(id, lang)
      .all<{ lang: string; text: string; page: string | null; slug: string; title: string; url: string }>();

    const tokens = [...new Set(term.en_norm.split(" "))].filter((t) => t.length >= 3 && !STOP.has(t)).slice(0, 4);
    let neighbours: Neighbour[] = [];
    if (tokens.length) {
      const where = tokens.map(() => "(' ' || t.en_norm || ' ') LIKE ?").join(" OR ");
      const { results } = await db
        .prepare(
          `SELECT t.id, t.en, t.en_norm, t.domain_id AS domainId,
                  (SELECT text FROM translations x WHERE x.term_id = t.id AND x.lang_code = ? ORDER BY x.id LIMIT 1) AS text
           FROM terms t
           WHERE t.id != ? AND (${where})
           ORDER BY (t.domain_id = ?) DESC, length(t.en_norm)
           LIMIT 60`,
        )
        .bind(lang, id, ...tokens.map((t) => `% ${t} %`), term.did)
        .all<{ id: number; en: string; en_norm: string; domainId: number; text: string | null }>();
      neighbours = results
        .map((r) => ({
          id: r.id,
          en: r.en,
          text: r.text,
          domainId: r.domainId,
          shared: tokens.filter((t) => r.en_norm.split(" ").includes(t)),
        }))
        // prefer neighbours sharing more tokens, keep the graph legible
        .sort((a, b) => b.shared.length - a.shared.length)
        .slice(0, 40);
    }

    const translations: Translation[] = tr.results.map((r) => ({
      lang: r.lang,
      text: r.text,
      page: r.page,
      source: { slug: r.slug, title: r.title, url: r.url },
    }));
    const body: TermResponse = {
      term: {
        id: term.id,
        en: term.en,
        domain: { id: term.did, slug: term.slug, nameEn: term.name_en, nameHi: term.name_hi, terms: term.dterms },
        translations,
      },
      neighbours,
    };
    return body;
  });
});

app.notFound((c) => (c.req.path.startsWith("/api/") ? c.json({ error: "not found" }, 404) : c.env.ASSETS.fetch(c.req.raw)));

export default app;
