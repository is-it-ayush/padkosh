# Viswakosh · विश्वकोश

A fast, open explorer for the **standard scientific and technical terms** fixed by India's
[Commission for Scientific and Technical Terminology](https://cstt.education.gov.in/) (CSTT).
Type an English term, get the approved equivalent in your chosen language (Hindi today), grouped by
domain, with a graph of related terms.

- **Search runs in the browser.** The index is split into shards by the first two letters of a term;
  each shard is fetched once, kept in IndexedDB, and searched locally with MiniSearch (prefix + typo
  tolerant, exact matches first).
- **Cloudflare D1** stores the data; a small Hono Worker serves shards, term detail and the SPA.
- **Swiss design:** 12-column grid, Inter + Noto Sans Devanagari, one signal red, dark mode,
  keyboard-first (`/` to search, `↑ ↓ Enter`), reduced-motion aware.

## Data

| Glossary (CSTT, English–Hindi) | Domain | Entries parsed |
|---|---|---:|
| Glossary of Computer Science | Computer Science | 7,841 |
| Glossary of Information Technology | Information Technology | 7,938 |
| Glossary of Linguistics (enlarged edition) | Linguistics | 6,757 |
| Glossary of Linguistics | Linguistics | 6,969 |
| Learner's Glossary of History | History | 923 |
| Space Science Glossary | Space Science | 8,282 |

After merging duplicates per domain: **32,427 terms, 39,375 Hindi equivalents.**

**Source policy.** v1 uses only the scans in the Internet Archive item
[`cstt-gloassaries`](https://archive.org/details/cstt-gloassaries). Nothing is scraped from CSTT
or the Shabd portal. The fetcher downloads one file at a time with a pause between requests and never
re-downloads a cached file. A structured export has been requested from CSTT.

**Quality.** Entries are rebuilt from OCR word coordinates (two-column en | hi layouts, with
continuation lines and cross-references handled). A plausibility spot-check of 90 random pairs
(15 per glossary) found ~87 correctly paired; about 7 % of English headwords carry OCR typos
(e.g. "tranfer"), and a handful of entries (4 of ~38.7k) absorbed neighbouring sub-entries. Pairs
that could not be parsed go to `pipeline/out/*.review.jsonl`; fixes go in
`pipeline/corrections.json`. **The printed glossary is authoritative.**

Terminology © CSTT, Ministry of Education, Government of India. Credit is shown on every page.

## Layout

```
apps/web/          Vite + React 19 + TypeScript + Tailwind v4 SPA
worker/            Cloudflare Worker (Hono): /api/meta, /api/shard/:lang/:prefix, /api/term/:id
  migrations/      D1 schema + the 22 scheduled languages
packages/shared/   types + normalise() shared by web and worker
pipeline/          Python (stdlib only): fetch → parse hOCR → SQL seed
```

## Develop

```sh
pnpm install
pnpm data:fetch          # polite download from the Internet Archive into pipeline/raw/
pnpm data:parse          # → pipeline/out/terms.jsonl + seed.sql
pnpm db:migrate:local && pnpm db:seed:local
pnpm dev                 # web on :5173 (proxies /api) + worker on :8787
pnpm typecheck && pnpm test && pnpm build
```

`normalise()` in `packages/shared` and `norm_en()` in `pipeline/build_sql.py` must stay identical;
both are covered by tests.

## Deploy

```sh
pnpm --filter @viswakosh/worker exec wrangler d1 create viswakosh   # put the id in worker/wrangler.jsonc
pnpm db:migrate:remote && pnpm db:seed:remote
pnpm deploy
```

Shard responses are cached as immutable only when the request's `?v=` matches the live data version,
so reseeding never pins stale shards.

## Licence

Code: [MIT](LICENSE). Data: CSTT, not covered by the MIT licence.
