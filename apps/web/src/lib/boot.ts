import type { Meta, TermResponse } from "@padkosh/shared";

/** Data the server put in the page (see server/src/html.ts), so the first render needs no fetch. */
export interface Boot {
  meta?: Meta;
  term?: TermResponse;
  termLang?: string;
}

declare global {
  interface Window {
    __PK__?: Boot;
  }
}

export const boot: Boot = (typeof window !== "undefined" && window.__PK__) || {};

/** The inlined term, once: later visits to the same page fetch normally. */
export function takeBootTerm(id: number, lang: string): TermResponse | null {
  const t = boot.term;
  if (!t || t.term.id !== id || boot.termLang !== lang) return null;
  boot.term = undefined;
  return t;
}

const BASE = "Padkosh · पदकोश · English to Hindi technical terms";
export const setTitle = (t?: string) => {
  document.title = t ? `${t} · Padkosh` : BASE;
};
