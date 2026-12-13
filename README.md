# Padkosh · पदकोश

**[padkosh.in](https://www.padkosh.in)**

**The real Hindi term, not a transliteration.** Translate apps and chatbots often give you the English
word spelled in Devanagari (एल्गोरिदम). India already has a standard term (कलन विधि). Padkosh looks it up
for English scientific and technical terms. The terms come from
glossaries published by India's [Commission for Scientific and Technical Terminology](https://cstt.education.gov.in/)
(CSTT). You can also search in Hindi to find the English term, even typed in English letters (`kalan`).

Each term shows its glossary and page, with a link to that page in the scan. It also shows the same
English word in other subjects, and a graph of related terms, including ones that share a Hindi word.
You can browse each subject A–Z, save terms and download them as CSV, or pick a random term.

## Data

| CSTT glossary (English–Hindi) | Entries |
|---|---:|
| Computer Science | 7,840 |
| Information Technology | 7,937 |
| Linguistics (enlarged edition) | 6,763 |
| Linguistics | 6,976 |
| Learner's Glossary of History | 923 |
| Space Science | 8,297 |
| Comprehensive Glossary: Sciences, Vol. 1 (A–K), 1994 | 52,840 |
| Comprehensive Glossary: Sciences, Vol. 2 (L–Z), 1994 | 60,325 |
| Comprehensive Glossary: Humanities and Social Sciences, Vol. 1 (A–K), 1973 | 24,977 |
| Comprehensive Glossary: Humanities and Social Sciences, Vol. 2 (L–Z), 1973 | 16,924 |
| Glossary of Designational Terms | 1,543 |

After merging duplicates within each subject: 186,006 terms and 219,387 Hindi equivalents. The
comprehensive glossaries tag each term with a subject code, so their terms are filed under physics,
economics, psychology and so on.

The only source is the Internet Archive; each glossary's item is listed in
[`pipeline/sources.json`](pipeline/sources.json). Nothing is scraped from CSTT or the Shabd portal.
The fetcher downloads each file once, straight from the server that holds the item.

Sciences Vol. 2 is the exception to "download the OCR": the archive's text layer reads its Hindi as
Cyrillic. I OCR its page images (the item's `_jp2.zip`) myself with Tesseract, in Docker:
`sh pipeline/ocr/run.sh sci-2` (about 6 s a page, so a couple of hours on a laptop).

Not here yet:
- **Consolidated Glossary of Administrative Terms:** parsed, but too many entries come out wrong
  (about one in three), so it is held back for now.

The pages are rebuilt from OCR word positions, so there are mistakes. In a check of 90 random pairs
from the first six glossaries, about 87 were right. The older comprehensive volumes are noisier
scans: about 4 in 5 entries are fully right (Sciences Vol. 2, from my own OCR, is about the same), and entries with garbled English are held back rather
than published. Lines the parser couldn't handle go to `pipeline/out/*.review.jsonl`, and fixes go
in `pipeline/corrections.json`. When in doubt, the printed glossary is the reference.

Terms © CSTT, Ministry of Education, Government of India.

## How it works

- `pipeline/` (Python, stdlib only) downloads the scans, parses the two-column pages and writes
  `data/seed.sql`, which is committed. `scripts/build-db.mjs` turns it into `data/padkosh.db`, a
  small read-only SQLite file.
- `server/` is a Hono app that reads that file: `/api/meta`, `/api/shard/:lang/:prefix`,
  `/api/hshard/:lang/:key` (Hindi), `/api/rshard/:lang/:key` (Hindi typed in English letters, keyed by sound), `/api/term/:id`, `/api/browse/:subject/:letter` and `/api/pick`.
- `apps/web/` is the Preact site. Search runs in the browser: terms are split into shards by their
  first two letters, each shard is fetched once, kept in IndexedDB and searched with MiniSearch.
- `packages/shared/` has the types, `normalise()` and `normaliseHi()`/`hiKey()`, which must match
  `norm_en()`, `norm_hi()` and `hi_key()` in `pipeline/build_sql.py`. Both sides test against the
  same fixtures.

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
