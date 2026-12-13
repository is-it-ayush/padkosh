import { Hono, type Context } from "hono";
import type {
  Browse,
  Domain,
  Language,
  Meta,
  Neighbour,
  PickedTerm,
  Sense,
  Shard,
  ShardRow,
  TermResponse,
  Translation,
} from "@padkosh/shared";
import { hiKey, normalise, normaliseHi, romanisable } from "@padkosh/shared";
import type { Db } from "./db";

const SEP = "\u001f";
// s-maxage lets the CDN keep responses; each deployment starts with an empty CDN cache.
const IMMUTABLE = "public, max-age=31536000, s-maxage=31536000, immutable";
const SHORT = "public, max-age=300, s-maxage=86400";
const STOP = new Set(["of", "the", "and", "for", "in", "on", "to", "a", "an", "by", "with", "or"]);
const STOP_HI = new Set(["का", "की", "के", "और", "में", "से", "को", "या", "एवं", "तथा", "पर", "है", "लिए", "द्वारा"]);
const PAGE = 200;
const LANG = /^[a-z]{2,3}$/;

/** FNV-1a, so the same seed (a date) always picks the same term. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (const ch of s) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193) >>> 0;
  return h;
}

const json = (body: unknown, cacheControl: string) =>
  new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": cacheControl },
  });

export function createApp(db: Db) {
  const app = new Hono();

  // The database is read-only, so its version can't change while the process runs.
  let version: Promise<string> | null = null;
  const dataVersion = () =>
    (version ??= db
      .prepare("SELECT value FROM meta WHERE key = 'dataVersion'")
      .first<{ value: string }>()
      .then((r) => r?.value ?? "0"));

  /** Immutable only when the client asked for the live data version, so a stale `?v=` never pins old rows. */
  const versioned = async (c: Context) => (c.req.query("v") === (await dataVersion()) ? IMMUTABLE : "no-store");

  app.get("/api/meta", async () => {
    const [langs, doms, totals, v] = await Promise.all([
      db
        .prepare(
          `SELECT l.code, l.name, l.native_name AS native, l.script,
                  (SELECT COUNT(DISTINCT term_id) FROM translations t WHERE t.lang_code = l.code) AS terms
           FROM languages l ORDER BY l.sort`,
        )
        .all<Language>(),
      db
        .prepare(
          `SELECT d.id, d.slug, d.name_en AS nameEn, d.name_hi AS nameHi, d.field,
                  (SELECT COUNT(*) FROM terms t WHERE t.domain_id = d.id) AS terms
           FROM domains d ORDER BY d.name_en`,
        )
        .all<Domain>(),
      db
        .prepare("SELECT (SELECT COUNT(*) FROM terms) AS terms, (SELECT COUNT(*) FROM translations) AS translations")
        .first<{ terms: number; translations: number }>(),
      dataVersion(),
    ]);
    const meta: Meta = {
      dataVersion: v,
      languages: langs.results,
      domains: doms.results,
      totals: totals ?? { terms: 0, translations: 0 },
    };
    return json(meta, SHORT);
  });

  app.get("/api/shard/:lang/:prefix", async (c) => {
    const lang = c.req.param("lang");
    const prefix = normalise(c.req.param("prefix")).replace(/ /g, "").slice(0, 2);
    if (!LANG.test(lang) || prefix.length !== 2) return c.json({ error: "bad shard" }, 400);
    const { results } = await db
      .prepare(
        `SELECT t.id, t.en, t.domain_id AS d, group_concat(tr.text, ?3) AS tx
         FROM terms t JOIN translations tr ON tr.term_id = t.id AND tr.lang_code = ?1
         WHERE t.prefix2 = ?2
         GROUP BY t.id ORDER BY t.en_norm`,
      )
      .bind(lang, prefix, SEP)
      .all<{ id: number; en: string; d: number; tx: string }>();
    const rows: ShardRow[] = results.map((r) => [r.id, r.en, r.tx.split(SEP), r.d]);
    const shard: Shard = { lang, prefix, rows };
    return json(shard, await versioned(c));
  });

  // Hindi search: terms with a translation whose first two letters are the key (see hiKey).
  app.get("/api/hshard/:lang/:key", async (c) => {
    const lang = c.req.param("lang");
    const key = c.req.param("key");
    if (!LANG.test(lang) || !key || hiKey(normaliseHi(key)) !== key) return c.json({ error: "bad shard" }, 400);
    const { results } = await db
      .prepare(
        `SELECT t.id, t.en, t.domain_id AS d, group_concat(tr.text, ?3) AS tx
         FROM terms t JOIN translations tr ON tr.term_id = t.id AND tr.lang_code = ?1
         WHERE t.id IN (SELECT term_id FROM translations WHERE lang_code = ?1 AND hkey = ?2)
         GROUP BY t.id ORDER BY t.en_norm`,
      )
      .bind(lang, key, SEP)
      .all<{ id: number; en: string; d: number; tx: string }>();
    const shard: Shard = { lang, prefix: key, rows: results.map((r) => [r.id, r.en, r.tx.split(SEP), r.d]) };
    return json(shard, await versioned(c));
  });

  // Typing in English letters: terms with a word whose sound key starts with `key` (see roman.ts).
  app.get("/api/rshard/:lang/:key", async (c) => {
    const lang = c.req.param("lang");
    const key = c.req.param("key");
    if (!LANG.test(lang) || !romanisable(lang) || !/^[a-z0-9]{2}$/.test(key)) return c.json({ error: "bad shard" }, 400);
    const { results } = await db
      .prepare(
        `SELECT t.id, t.en, t.domain_id AS d, group_concat(tr.text, ?3) AS tx
         FROM terms t JOIN translations tr ON tr.term_id = t.id AND tr.lang_code = ?1
         WHERE t.id IN (SELECT term_id FROM rkeys WHERE lang_code = ?1 AND k = ?2)
         GROUP BY t.id ORDER BY t.en_norm`,
      )
      .bind(lang, key, SEP)
      .all<{ id: number; en: string; d: number; tx: string }>();
    const shard: Shard = { lang, prefix: key, rows: results.map((r) => [r.id, r.en, r.tx.split(SEP), r.d]) };
    return json(shard, await versioned(c));
  });

  // A subject's terms by first letter, a page at a time. No letter: the subject's first one.
  app.get("/api/browse/:slug/:letter?", async (c) => {
    const asked = c.req.param("letter");
    const page = Math.max(1, Number(c.req.query("p") ?? 1) | 0);
    const lang = c.req.query("lang") ?? "hi";
    if (asked !== undefined && !/^[a-z#]$/.test(asked)) return c.json({ error: "bad letter" }, 400);
    if (!LANG.test(lang)) return c.json({ error: "bad lang" }, 400);
    const d = await db
      .prepare(
        `SELECT d.id, d.slug, d.name_en AS nameEn, d.name_hi AS nameHi, d.field,
                (SELECT COUNT(*) FROM terms t WHERE t.domain_id = d.id) AS terms
         FROM domains d WHERE d.slug = ?`,
      )
      .bind(c.req.param("slug"))
      .first<Domain>();
    if (!d) return c.json({ error: "not found" }, 404);
    const first = "CASE WHEN substr(t.en_norm, 1, 1) BETWEEN 'a' AND 'z' THEN substr(t.en_norm, 1, 1) ELSE '#' END";
    const { results: letters } = await db
      .prepare(`SELECT ${first} AS l, COUNT(*) AS n FROM terms t WHERE t.domain_id = ? GROUP BY l ORDER BY l`)
      .bind(d.id)
      .all<{ l: string; n: number }>();
    const letter = asked ?? letters.find((x) => x.l !== "#")?.l ?? letters[0]?.l ?? "a";
    const count = letters.find((x) => x.l === letter)?.n ?? 0;
    const pages = Math.max(1, Math.ceil(count / PAGE));
    // past the last page is a 404, so endless ?p= values don't each become a cached page
    if (page > pages) return c.json({ error: "not found" }, 404);
    const { results: rows } = await db
      .prepare(
        `SELECT t.id, t.en,
                (SELECT text FROM translations x WHERE x.term_id = t.id AND x.lang_code = ?3 ORDER BY x.id LIMIT 1) AS text
         FROM terms t WHERE t.domain_id = ?1 AND ${first} = ?2
         ORDER BY t.en_norm LIMIT ${PAGE} OFFSET ?4`,
      )
      .bind(d.id, letter, lang, (page - 1) * PAGE)
      .all<{ id: number; en: string; text: string | null }>();
    const body: Browse = {
      domain: d,
      letter,
      page,
      pages,
      letters: letters.map((x) => [x.l, x.n]),
      rows: rows.map((r) => [r.id, r.en, r.text]),
    };
    return json(body, SHORT);
  });

  // One term from the cleaner volumes: the same seed (e.g. today's date) gives the same term.
  let clean: Promise<number> | null = null;
  app.get("/api/pick", async (c) => {
    const seed = (c.req.query("seed") ?? String(Math.random())).slice(0, 64);
    clean ??= db
      .prepare(
        `SELECT COUNT(*) AS n FROM translations tr JOIN sources s ON s.id = tr.source_id
         WHERE s.noisy = 0 AND tr.lang_code = 'hi'`,
      )
      .first<{ n: number }>()
      .then((r) => r?.n ?? 0);
    const n = await clean;
    if (!n) return c.json({ error: "no terms" }, 404);
    const r = await db
      .prepare(
        `SELECT t.id, t.en, tr.text, d.slug, d.name_en AS nameEn
         FROM translations tr JOIN sources s ON s.id = tr.source_id
           JOIN terms t ON t.id = tr.term_id JOIN domains d ON d.id = t.domain_id
         WHERE s.noisy = 0 AND tr.lang_code = 'hi'
         ORDER BY tr.id LIMIT 1 OFFSET ?`,
      )
      .bind(hash(seed) % n)
      .first<{ id: number; en: string; text: string; slug: string; nameEn: string }>();
    if (!r) return c.json({ error: "no terms" }, 404);
    const body: PickedTerm = { id: r.id, en: r.en, text: r.text, domain: { slug: r.slug, nameEn: r.nameEn } };
    return json(body, /^\d{4}-\d{2}-\d{2}$/.test(seed) ? SHORT : "no-store");
  });

  app.get("/api/term/:id", async (c) => {
    const id = Number(c.req.param("id"));
    const lang = c.req.query("lang") ?? "hi";
    if (!Number.isInteger(id) || id <= 0 || id > 2 ** 31) return c.json({ error: "bad id" }, 400);
    if (!LANG.test(lang)) return c.json({ error: "bad lang" }, 400);
    const term = await db
      .prepare(
        `SELECT t.id, t.en, t.en_norm, d.id AS did, d.slug, d.name_en, d.name_hi, d.field,
                (SELECT COUNT(*) FROM terms x WHERE x.domain_id = d.id) AS dterms
         FROM terms t JOIN domains d ON d.id = t.domain_id WHERE t.id = ?`,
      )
      .bind(id)
      .first<{ id: number; en: string; en_norm: string; did: number; slug: string; name_en: string; name_hi: string; field: Domain["field"]; dterms: number }>();
    if (!term) return c.json({ error: "not found" }, 404);

    const tr = await db
      .prepare(
        `SELECT tr.lang_code AS lang, tr.text, tr.page, tr.leaf, s.slug, s.title, s.url, s.scan_url AS scanUrl, s.noisy
         FROM translations tr JOIN sources s ON s.id = tr.source_id
         WHERE tr.term_id = ? ORDER BY tr.lang_code = ? DESC, tr.id`,
      )
      .bind(id, lang)
      .all<{
        lang: string;
        text: string;
        page: string | null;
        leaf: number | null;
        slug: string;
        title: string;
        url: string;
        scanUrl: string | null;
        noisy: number;
      }>();

    // the same headword in other subjects
    const others = await db
      .prepare(
        `SELECT t.id, d.slug, d.name_en AS nameEn, d.name_hi AS nameHi, group_concat(tr.text, ?3) AS tx
         FROM terms t JOIN domains d ON d.id = t.domain_id
           JOIN translations tr ON tr.term_id = t.id AND tr.lang_code = ?2
         WHERE t.en_norm = ?1 AND t.id != ?4
         GROUP BY t.id ORDER BY d.name_en`,
      )
      .bind(term.en_norm, lang, SEP, id)
      .all<{ id: number; slug: string; nameEn: string; nameHi: string; tx: string }>();
    const senses: Sense[] = others.results.map((r) => ({
      id: r.id,
      domain: { slug: r.slug, nameEn: r.nameEn, nameHi: r.nameHi },
      texts: r.tx.split(SEP),
    }));
    const skip = new Set([id, ...senses.map((x) => x.id)]);

    const tokens = [...new Set(term.en_norm.split(" "))].filter((t) => t.length >= 3 && !STOP.has(t)).slice(0, 4);
    let neighbours: Neighbour[] = [];
    if (tokens.length) {
      const where = tokens.map(() => "(' ' || t.en_norm || ' ') LIKE ?").join(" OR ");
      const { results } = await db
        .prepare(
          `SELECT t.id, t.en, t.en_norm, t.domain_id AS domainId,
                  (SELECT text FROM translations x WHERE x.term_id = t.id AND x.lang_code = ? ORDER BY x.id LIMIT 1) AS text
           FROM terms t
           WHERE t.en_norm != ? AND (${where})
           ORDER BY (t.domain_id = ?) DESC, length(t.en_norm)
           LIMIT 60`,
        )
        .bind(lang, term.en_norm, ...tokens.map((t) => `% ${t} %`), term.did)
        .all<{ id: number; en: string; en_norm: string; domainId: number; text: string | null }>();
      neighbours = results
        .map((r) => ({
          id: r.id,
          en: r.en,
          text: r.text,
          domainId: r.domainId,
          shared: tokens.filter((t) => r.en_norm.split(" ").includes(t)),
          sharedHi: [] as string[],
        }))
        // prefer neighbours sharing more tokens, keep the graph legible
        .sort((a, b) => b.shared.length - a.shared.length)
        .slice(0, 30);
    }

    // Hindi word families: other terms whose translation uses a word from this one's
    const mine = tr.results.filter((r) => r.lang === lang).slice(0, 2);
    const words = [...new Set(mine.flatMap((r) => normaliseHi(r.text).split(" ")))]
      .filter((w) => w.length >= 3 && !STOP_HI.has(w))
      .slice(0, 4);
    if (words.length) {
      const { results } = await db
        .prepare(
          `SELECT t.id, t.en, t.domain_id AS domainId,
                  (SELECT text FROM translations x WHERE x.term_id = t.id AND x.lang_code = ?1 ORDER BY x.id LIMIT 1) AS text,
                  COUNT(*) AS n
           FROM hwords w JOIN terms t ON t.id = w.term_id
           WHERE w.lang_code = ?1 AND w.word IN (${words.map((_, i) => `?${i + 4}`).join(", ")}) AND t.en_norm != ?2
           GROUP BY t.id
           ORDER BY n DESC, (t.domain_id = ?3) DESC, length(t.en_norm)
           LIMIT 60`,
        )
        .bind(lang, term.en_norm, term.did, ...words)
        .all<{ id: number; en: string; domainId: number; text: string | null; n: number }>();
      const byId = new Map(neighbours.map((n) => [n.id, n]));
      const extra: Neighbour[] = [];
      // which words each one shares (any of its translations, not only the first shown)
      const ids = results.map((r) => r.id);
      const hits = ids.length
        ? await db
            .prepare(
              `SELECT term_id AS id, word FROM hwords
               WHERE lang_code = ? AND word IN (${words.map(() => "?").join(", ")}) AND term_id IN (${ids.map(() => "?").join(", ")})`,
            )
            .bind(lang, ...words, ...ids)
            .all<{ id: number; word: string }>()
        : { results: [] };
      for (const r of results) {
        const sharedHi = words.filter((w) => hits.results.some((h) => h.id === r.id && h.word === w));
        if (!sharedHi.length || skip.has(r.id)) continue;
        const n = byId.get(r.id);
        if (n) n.sharedHi = sharedHi;
        else extra.push({ id: r.id, en: r.en, text: r.text, domainId: r.domainId, shared: [], sharedHi });
      }
      neighbours = [...neighbours, ...extra.sort((a, b) => b.sharedHi.length - a.sharedHi.length).slice(0, 40 - neighbours.length)];
    }

    const translations: Translation[] = tr.results.map((r) => ({
      lang: r.lang,
      text: r.text,
      page: r.page,
      source: { slug: r.slug, title: r.title, url: r.url },
      scan: r.scanUrl && r.leaf != null ? r.scanUrl.replace("{n}", String(r.leaf)) : null,
      noisy: r.noisy === 1,
    }));
    const body: TermResponse = {
      term: {
        id: term.id,
        en: term.en,
        domain: { id: term.did, slug: term.slug, nameEn: term.name_en, nameHi: term.name_hi, terms: term.dterms, field: term.field },
        translations,
      },
      senses,
      neighbours,
    };
    return json(body, SHORT);
  });

  app.notFound((c) => c.json({ error: "not found" }, 404));

  return app;
}
