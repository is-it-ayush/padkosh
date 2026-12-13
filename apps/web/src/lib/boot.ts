import type { Browse, Meta, TermResponse } from "@padkosh/shared";

/** Data the server put in the page (see server/src/html.ts), so the first render needs no fetch. */
export interface Boot {
  meta?: Meta;
  term?: TermResponse;
  termLang?: string;
  /** A subject's A–Z page, with the ?l= and ?p= it was rendered for. */
  browse?: Browse;
}

/** A JSON block, not a script, so the Content-Security-Policy can forbid inline scripts. */
function readBoot(): Boot {
  try {
    const el = typeof document !== "undefined" ? document.getElementById("pk-data") : null;
    return el?.textContent ? (JSON.parse(el.textContent) as Boot) : {};
  } catch {
    return {};
  }
}

export const boot: Boot = readBoot();

/** The inlined term, once: later visits to the same page fetch normally. */
export function takeBootTerm(id: number, lang: string): TermResponse | null {
  const t = boot.term;
  if (!t || t.term.id !== id || boot.termLang !== lang) return null;
  boot.term = undefined;
  return t;
}

const BASE = "Padkosh · पदकोश · The real Hindi term, not a transliteration";
export const setTitle = (t?: string) => {
  document.title = t ? `${t} · Padkosh` : BASE;
};

/** The inlined A–Z page, once. */
export function takeBootBrowse(slug: string, letter: string | null, page: number): Browse | null {
  const b = boot.browse;
  if (!b || b.domain.slug !== slug || (letter !== null && b.letter !== letter) || b.page !== page) return null;
  boot.browse = undefined;
  return b;
}
