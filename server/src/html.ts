// Fills the built index.html with per-page title, description, Open Graph tags,
// JSON-LD and the data the page needs on first render (#pk-data).
// Used at build time for the fixed pages and at request time for /term/:id.
import type { Browse, Meta, TermResponse } from "@padkosh/shared";

export const SITE_NAME = "Padkosh";
const TAGLINE = "Padkosh · पदकोश";
export const HEADLINE = "The real Hindi term, not a transliteration";
const DESCRIPTION =
  "Translate apps write एल्गोरिदम. The standard Hindi term is कलन विधि. Look up the official Hindi word for English scientific and technical terms, from the Government of India’s CSTT glossaries.";

export interface Page {
  path: string;
  title: string;
  description: string;
  jsonLd?: object | object[];
  noindex?: boolean;
  data: { meta: Meta; term?: TermResponse; termLang?: string; browse?: Browse };
}

const attr = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
// Safe inside <script>: no "</script>", no HTML comment openers, no line separators.
// "&" too, so the text reads the same if a parser ever treats it as HTML.
const scriptJson = (v: unknown) =>
  JSON.stringify(v).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

export function renderHtml(template: string, site: string, p: Page): string {
  const url = site + p.path;
  const image = `${site}/og.png`;
  const head = [
    `<title>${attr(p.title)}</title>`,
    `<meta name="description" content="${attr(p.description)}" />`,
    p.noindex ? `<meta name="robots" content="noindex" />` : `<link rel="canonical" href="${attr(url)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${attr(p.title)}" />`,
    `<meta property="og:description" content="${attr(p.description)}" />`,
    `<meta property="og:url" content="${attr(url)}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="algorithm: not एल्गोरिदम but कलन विधि. Padkosh, the real Hindi term." />`,
    `<meta property="og:locale" content="en_IN" />`,
    `<meta property="og:locale:alternate" content="hi_IN" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${attr(p.title)}" />`,
    `<meta name="twitter:description" content="${attr(p.description)}" />`,
    `<meta name="twitter:image" content="${image}" />`,
    ...(p.jsonLd ? [`<script type="application/ld+json">${scriptJson(p.jsonLd)}</script>`] : []),
    `<script type="application/json" id="pk-data">${scriptJson(p.data)}</script>`,
  ].join("\n    ");

  return template
    .replace(/\s*<meta name="description"[^>]*>/, "")
    .replace(/<title>[^<]*<\/title>/, () => head);
}

const fmt = (n: number) => n.toLocaleString("en-IN");

export function homePage(site: string, meta: Meta): Page {
  return {
    path: "/",
    title: `${TAGLINE} · ${HEADLINE}`,
    description: `Translate apps write एल्गोरिदम. The standard Hindi term is कलन विधि. Look up ${fmt(meta.totals.terms)} scientific and technical terms from the Government of India’s CSTT glossaries.`,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: SITE_NAME,
      alternateName: "पदकोश",
      url: `${site}/`,
      description: DESCRIPTION,
      inLanguage: ["en", "hi"],
      potentialAction: {
        "@type": "SearchAction",
        target: { "@type": "EntryPoint", urlTemplate: `${site}/?q={search_term_string}` },
        "query-input": "required name=search_term_string",
      },
    },
    data: { meta },
  };
}

export function domainsPage(meta: Meta): Page {
  return {
    path: "/domains",
    title: `Subject areas · ${SITE_NAME}`,
    description: `The CSTT glossaries in Padkosh: ${meta.domains.map((d) => d.nameEn).join(", ")}.`,
    data: { meta },
  };
}

export function aboutPage(meta: Meta): Page {
  return {
    path: "/about",
    title: `About · ${SITE_NAME}`,
    description:
      "Where Padkosh's terms come from, how they were read from CSTT glossary scans, and how accurate they are.",
    data: { meta },
  };
}

export function changesPage(meta: Meta): Page {
  return {
    path: "/changes",
    title: `Data changes · ${SITE_NAME}`,
    description: "Fixes to how Padkosh read the CSTT glossary scans, newest first.",
    data: { meta },
  };
}

export function checkPage(meta: Meta): Page {
  return {
    path: "/check",
    title: `Check my text · ${SITE_NAME}`,
    description:
      "Paste Hindi from a translate app or an AI. Padkosh marks the words that are English spelled out, like एल्गोरिदम, and shows the standard CSTT term for each.",
    data: { meta },
  };
}

export function savedPage(meta: Meta): Page {
  return { path: "/saved", title: `Saved terms · ${SITE_NAME}`, description: DESCRIPTION, noindex: true, data: { meta } };
}

/** The URL of one A–Z page; the first page of the subject's first letter is the plain subject URL. */
export function browsePath(b: Pick<Browse, "domain" | "letter" | "page" | "letters">): string {
  const first = b.letters.find(([l]) => l !== "#")?.[0] ?? b.letters[0]?.[0];
  if (b.letter === first && b.page === 1) return `/domains/${b.domain.slug}`;
  return `/domains/${b.domain.slug}?l=${encodeURIComponent(b.letter)}${b.page > 1 ? `&p=${b.page}` : ""}`;
}

export function browsePage(site: string, meta: Meta, b: Browse): Page {
  const L = b.letter === "#" ? "numbers" : b.letter.toUpperCase();
  const sample = b.rows.slice(0, 3).map(([, en, text]) => (text ? `${en} (${text})` : en));
  const path = browsePath(b);
  const title = `${b.domain.nameEn} terms in Hindi: ${L}${b.page > 1 ? `, page ${b.page}` : ""} · ${SITE_NAME}`;
  const description =
    `English–Hindi ${b.domain.nameEn} (${b.domain.nameHi}) terms starting with ${L}, from CSTT glossaries` +
    (sample.length ? `: ${sample.join(", ")}…` : ".");
  return {
    path,
    title,
    description,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "DefinedTermSet",
      name: `${b.domain.nameEn} · ${b.domain.nameHi}`,
      url: site + path,
      hasDefinedTerm: b.rows.slice(0, 50).map(([id, en, text]) => ({
        "@type": "DefinedTerm",
        name: en,
        ...(text ? { alternateName: text } : {}),
        url: `${site}/term/${id}`,
      })),
    },
    data: { meta, browse: b },
  };
}

export function notFoundPage(meta: Meta): Page {
  return { path: "/404", title: `Page not found · ${SITE_NAME}`, description: DESCRIPTION, noindex: true, data: { meta } };
}

export function termPage(site: string, meta: Meta, t: TermResponse, lang: string): Page {
  const { term } = t;
  const own = term.translations.filter((x) => x.lang === lang);
  const words = own.map((x) => x.text);
  const src = own[0]?.source;
  const page = own[0]?.page;
  const path = `/term/${term.id}`;
  const title = words.length
    ? `${term.en} in Hindi: ${words[0]} · ${SITE_NAME}`
    : `${term.en} · ${SITE_NAME}`;
  const description = words.length
    ? `The standard Hindi term for “${term.en}” (${term.domain.nameEn}) is ${words.map((w) => `“${w}”`).join(", ")}. ` +
      `Standard term from the CSTT ${src?.title ?? "glossary"}${page ? `, page ${page}` : ""}.`
    : `“${term.en}” from the CSTT ${term.domain.nameEn} glossary.`;
  return {
    path,
    title,
    description,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "DefinedTerm",
      name: term.en,
      ...(words.length ? { alternateName: words } : {}),
      description,
      url: site + path,
      inLanguage: "en",
      inDefinedTermSet: {
        "@type": "DefinedTermSet",
        name: src?.title ?? `CSTT ${term.domain.nameEn} glossary`,
        ...(src?.url ? { url: src.url } : {}),
        publisher: { "@type": "GovernmentOrganization", name: "Commission for Scientific and Technical Terminology" },
      },
    },
    data: { meta, term: t, termLang: lang },
  };
}
