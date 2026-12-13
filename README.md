# Padkosh · पदकोश

**[padkosh.in](https://www.padkosh.in)**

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

- `pipeline/` (Python, stdlib only) downloads the scans, parses the two-column pages and writes
  `data/seed.sql`, which is committed. `scripts/build-db.mjs` turns it into `data/padkosh.db`, a
  small read-only SQLite file.
- `server/` is a Hono app that reads that file: `/api/meta`, `/api/shard/:lang/:prefix`, `/api/term/:id`.
- `apps/web/` is the Preact site. Search runs in the browser: terms are split into shards by their
  first two letters, each shard is fetched once, kept in IndexedDB and searched with MiniSearch.
- `packages/shared/` has the types and `normalise()`, which must match `norm_en()` in
  `pipeline/build_sql.py`. Both are tested.

## Develop

Needs Node 24 (for `node:sqlite`), pnpm and Python 3.

```sh
pnpm install
pnpm dev            # builds data/padkosh.db, then site on :5173 and API on :8787
pnpm typecheck && pnpm test
```

To rebuild the data from the scans (only needed when the parser changes):

```sh
pnpm data:fetch     # download the scans into pipeline/raw/
pnpm data:parse     # parse, write data/seed.sql, rebuild the database
```

## Deploy

Vercel builds every push to `main`. `pnpm vercel:output` builds the site and the database, then
`scripts/vercel-output.mjs` writes `.vercel/output`: the static site plus the API as one Node
function with the database next to it. The fixed pages are prerendered with their title, Open
Graph tags and data, and `/term/:id` pages are filled in by the function, so every term has its
own title, description and link preview. The build also writes `sitemap.xml`, `robots.txt` and
`llms.txt`.

## Contributing

`main` is protected: changes go through a pull request with one approval, and CI (typecheck,
tests, pipeline tests and a full build, run in parallel) has to pass.

## Licence

The code is [MIT](LICENSE). The terms belong to CSTT and aren't covered by that licence.
