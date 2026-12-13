# Padkosh · पदकोश

Look up the standard Hindi word for an English scientific or technical term. The terms come from
glossaries published by India's [Commission for Scientific and Technical Terminology](https://cstt.education.gov.in/)
(CSTT). Each term shows its glossary, page number and a graph of related terms.

## Data

| CSTT glossary (English–Hindi) | Entries |
|---|---:|
| Computer Science | 7,841 |
| Information Technology | 7,938 |
| Linguistics (enlarged edition) | 6,757 |
| Linguistics | 6,969 |
| Learner's Glossary of History | 923 |
| Space Science | 8,282 |

After merging duplicates within each subject: 32,427 terms and 39,375 Hindi equivalents.

The only source is the Internet Archive item
[`cstt-gloassaries`](https://archive.org/details/cstt-gloassaries). Nothing is scraped from CSTT or
the Shabd portal. The fetcher downloads one file at a time, waits between requests and never
downloads the same file twice.

The pages are rebuilt from OCR word positions, so there are mistakes. In a check of 90 random pairs,
about 87 were right. Around 7% of English headwords have OCR typos ("tranfer"), and a few entries
swallowed a neighbour. Lines the parser couldn't handle go to `pipeline/out/*.review.jsonl`, and
fixes go in `pipeline/corrections.json`. When in doubt, the printed glossary is the reference.

Terms © CSTT, Ministry of Education, Government of India.

## How it works

- `pipeline/` (Python, stdlib only) downloads the scans, parses the two-column pages and builds
  `pipeline/out/padkosh.db`, a small read-only SQLite file.
- `api/` is a Hono app that reads that file: `/api/meta`, `/api/shard/:lang/:prefix`, `/api/term/:id`.
- `apps/web/` is the React site. Search runs in the browser: terms are split into shards by their
  first two letters, each shard is fetched once, kept in IndexedDB and searched with MiniSearch.
- `packages/shared/` has the types and `normalise()`, which must match `norm_en()` in
  `pipeline/build_sql.py`. Both are tested.

## Develop

Needs Node 22.13+ (for `node:sqlite`), pnpm and Python 3.

```sh
pnpm install
pnpm data:fetch     # download the scans into pipeline/raw/
pnpm data:parse     # parse, then build pipeline/out/padkosh.db
pnpm dev            # site on :5173, API on :8787
pnpm typecheck && pnpm test
```

## Deploy

The site is deployed to Vercel from a local build. `scripts/vercel-output.mjs` writes
`.vercel/output` with the static site and the API as one Node function, with the database
bundled next to it.

```sh
pnpm deploy         # build, write .vercel/output, vercel deploy --prebuilt --prod
```

## Licence

The code is [MIT](LICENSE). The terms belong to CSTT and aren't covered by that licence.
