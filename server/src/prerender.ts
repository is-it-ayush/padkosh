// Build step: writes the fixed pages with their data inlined, plus sitemap.xml,
// robots.txt and llms.txt. Usage (bundled by scripts/vercel-output.mjs):
//   node prerender.mjs <db> <template.html> <static dir> <site>
import { readFileSync, writeFileSync } from "node:fs";
import type { Browse, Meta } from "@padkosh/shared";
import { createApp } from "./app";
import { openDb } from "./db";
import { aboutPage, browsePath, changesPage, checkPage, domainsPage, homePage, notFoundPage, renderHtml, savedPage } from "./html";

const [dbPath, templatePath, out, site] = process.argv.slice(2) as [string, string, string, string];
if (!site) throw new Error("usage: prerender <db> <template> <out> <site>");
const db = openDb(dbPath);
const template = readFileSync(templatePath, "utf8");
const app = createApp(db);
const meta = (await (await app.request("/api/meta")).json()) as Meta;

const pages = { "index.html": homePage(site, meta), "domains.html": domainsPage(meta), "about.html": aboutPage(meta), "changes.html": changesPage(meta), "check.html": checkPage(meta), "saved.html": savedPage(meta), "404.html": notFoundPage(meta) };
for (const [file, page] of Object.entries(pages)) writeFileSync(`${out}/${file}`, renderHtml(template, site, page));

const { results: ids } = await db.prepare("SELECT id FROM terms ORDER BY id").all<{ id: number }>();
// every A–Z page of every subject
const browse: string[] = [];
for (const d of meta.domains) {
  const b = (await (await app.request(`/api/browse/${d.slug}`)).json()) as Browse;
  for (const [letter, n] of b.letters) {
    for (let page = 1; page <= Math.ceil(n / 200); page++) browse.push(browsePath({ ...b, letter, page }));
  }
}
const urls = ["/", "/check", "/domains", "/about", "/changes", ...browse, ...ids.map((r) => `/term/${r.id}`)];
// Sitemaps hold at most 50,000 URLs each, so split them behind an index.
const loc = (u: string) => `<loc>${(site + u).replace(/&/g, "&amp;")}</loc>`;
const PER = 45000;
const parts = Math.ceil(urls.length / PER);
for (let i = 0; i < parts; i++) {
  writeFileSync(
    `${out}/sitemap-${i + 1}.xml`,
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      urls.slice(i * PER, (i + 1) * PER).map((u) => `<url>${loc(u)}</url>`).join("\n") +
      "\n</urlset>\n",
  );
}
writeFileSync(
  `${out}/sitemap.xml`,
  `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    Array.from({ length: parts }, (_, i) => `<sitemap>${loc(`/sitemap-${i + 1}.xml`)}</sitemap>`).join("\n") +
    "\n</sitemapindex>\n",
);

writeFileSync(`${out}/robots.txt`, `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);

const fmt = (n: number) => n.toLocaleString("en-IN");
writeFileSync(
  `${out}/llms.txt`,
  `# Padkosh

> The real Hindi term, not a transliteration. Standard Hindi equivalents of English scientific and technical terms (algorithm → कलन विधि, not एल्गोरिदम), taken from glossaries published by India's Commission for Scientific and Technical Terminology (CSTT). ${fmt(meta.totals.terms)} terms across ${meta.domains.length} subjects.

The terms were read from scans on the Internet Archive, so some have OCR mistakes. The printed glossary is the reference. Terms © CSTT, Ministry of Education, Government of India.

## Pages

- [Search](${site}/?q=algorithm): search by English term with \`?q=\`, by Hindi term (\`?q=कलन\`), or by a Hindi term typed in English letters (\`?q=kalan\`)
- [Term page](${site}/term/1): one term, its Hindi equivalents, source glossary and page, and related terms
- [Subject areas](${site}/domains): the glossaries included
- [Subject A–Z](${site}/domains/computer-science?l=a): \`/domains/{subject}?l={letter}&p={page}\`, a subject's terms by first letter
- [Check my text](${site}/check): paste Hindi; words that are English spelled out are marked with the standard term
- [About](${site}/about): sources and accuracy

## JSON API

- [Metadata](${site}/api/meta): languages, subjects, counts and the data version
- Check text: \`POST ${site}/api/check\` with \`{"text": "…", "lang": "hi"}\`; returns the words that look like English spelled out, each with CSTT's terms
- [Term](${site}/api/term/1?lang=hi): \`/api/term/{id}?lang=hi\`, one term with translations, sources and related terms
- [Shard](${site}/api/shard/hi/al): \`/api/shard/{lang}/{first two letters}\`, every term starting with those letters
- [Hindi shard](${site}/api/hshard/hi/%E0%A4%95%E0%A4%B2): \`/api/hshard/{lang}/{first two Hindi letters}\`, every term with a Hindi equivalent starting with them (कल here)
- [Sound shard](${site}/api/rshard/hi/kl): \`/api/rshard/{lang}/{first two letters of the sound key}\`, for Hindi typed in English letters. The key drops vowel length, aspiration and the short "a", so "kalan" and कलन both key to "kln"
- [Subject A–Z](${site}/api/browse/computer-science/a?p=1): \`/api/browse/{subject}/{letter}?p=\`, 200 terms a page
- [Pick](${site}/api/pick?seed=2026-01-01): \`/api/pick?seed=\`, one term; the same seed gives the same term

## Subjects

${meta.domains.map((d) => `- ${d.nameEn} (${d.nameHi}): ${fmt(d.terms)} terms`).join("\n")}
`,
);

console.log(`prerendered ${Object.keys(pages).length} pages, ${urls.length} sitemap urls`);
