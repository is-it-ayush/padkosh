// Build step: writes the fixed pages with their data inlined, plus sitemap.xml,
// robots.txt and llms.txt. Usage (bundled by scripts/vercel-output.mjs):
//   node prerender.mjs <db> <template.html> <static dir> <site>
import { readFileSync, writeFileSync } from "node:fs";
import type { Meta } from "@padkosh/shared";
import { createApp } from "./app";
import { openDb } from "./db";
import { aboutPage, domainsPage, homePage, notFoundPage, renderHtml } from "./html";

const [dbPath, templatePath, out, site] = process.argv.slice(2) as [string, string, string, string];
if (!site) throw new Error("usage: prerender <db> <template> <out> <site>");
const db = openDb(dbPath);
const template = readFileSync(templatePath, "utf8");
const meta = (await (await createApp(db).request("/api/meta")).json()) as Meta;

const pages = { "index.html": homePage(site, meta), "domains.html": domainsPage(meta), "about.html": aboutPage(meta), "404.html": notFoundPage(meta) };
for (const [file, page] of Object.entries(pages)) writeFileSync(`${out}/${file}`, renderHtml(template, site, page));

const { results: ids } = await db.prepare("SELECT id FROM terms ORDER BY id").all<{ id: number }>();
const urls = ["/", "/domains", "/about", ...ids.map((r) => `/term/${r.id}`)];
writeFileSync(
  `${out}/sitemap.xml`,
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls.map((u) => `<url><loc>${site}${u}</loc></url>`).join("\n") +
    "\n</urlset>\n",
);

writeFileSync(`${out}/robots.txt`, `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);

const fmt = (n: number) => n.toLocaleString("en-IN");
writeFileSync(
  `${out}/llms.txt`,
  `# Padkosh

> Standard Hindi equivalents of English scientific and technical terms, taken from glossaries published by India's Commission for Scientific and Technical Terminology (CSTT). ${fmt(meta.totals.terms)} terms across ${meta.domains.length} subjects.

The terms were read from scans on the Internet Archive, so some have OCR mistakes. The printed glossary is the reference. Terms © CSTT, Ministry of Education, Government of India.

## Pages

- [Search](${site}/?q=algorithm): search by English term with \`?q=\`
- [Term page](${site}/term/1): one term, its Hindi equivalents, source glossary and page, and related terms
- [Subject areas](${site}/domains): the glossaries included
- [About](${site}/about): sources and accuracy

## JSON API

- [Metadata](${site}/api/meta): languages, subjects, counts and the data version
- [Term](${site}/api/term/1?lang=hi): \`/api/term/{id}?lang=hi\`, one term with translations, sources and related terms
- [Shard](${site}/api/shard/hi/al): \`/api/shard/{lang}/{first two letters}\`, every term starting with those letters

## Subjects

${meta.domains.map((d) => `- ${d.nameEn} (${d.nameHi}): ${fmt(d.terms)} terms`).join("\n")}
`,
);

console.log(`prerendered ${Object.keys(pages).length} pages, ${urls.length} sitemap urls`);
