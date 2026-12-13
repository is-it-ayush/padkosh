import MiniSearch from "minisearch";
import { normalise, normaliseHi, prefix2, romanKey, romanKeyLatin, romanShard, type ShardRow } from "@padkosh/shared";

export interface Hit {
  id: number;
  en: string;
  tx: string[];
  domainId: number;
  score: number;
  exact: boolean;
}

interface Doc {
  id: number;
  en: string;
  norm: string;
  tx: string[];
  d: number;
}

/**
 * British and American spellings compared as one, for matching only: the glossaries print
 * "magnetisation" and "colour", people often type "magnetization" and "color".
 */
export function foldSpelling(s: string): string {
  return s
    .replace(/(?<=[a-z]{3})i[sz](?=(?:e|es|ed|er|ers|ing|ation|ations|able)\b)/g, "is")
    .replace(/(?<=[a-z]{2})y[sz](?=(?:e|es|ed|er|ers|ing)\b)/g, "ys")
    .replace(/\b(arm|behavi|cand|col|demean|endeav|fav|ferv|flav|harb|hon|hum|lab|neighb|od|rig|rum|sav|splend|tum|val|vap|vig)our/g, "$1or")
    .replace(/\b(cent|fib|lit|lust|meag|sab|scept|somb|spect|theat)re\b/g, "$1er");
}

/**
 * "en" matches English headwords; "hi" matches the Hindi terms (searching from Hindi to English);
 * "roman" matches the terms' sound keys, for a term typed in English letters ("bal" → बल).
 */
export type Mode = "en" | "hi" | "roman";

/**
 * Client-side index over the shards loaded so far for one language.
 * Shards are added incrementally; search is prefix + fuzzy over headwords,
 * with exact and starts-with matches ranked first.
 */
export class Engine {
  private ms = new MiniSearch<Doc>({
    fields: ["norm"],
    storeFields: ["en", "norm", "tx", "d"],
    tokenize: (s) => s.split(" ").filter(Boolean),
    processTerm: (t) => t,
  });
  private loaded = new Set<string>();
  private ids = new Set<number>(); // a term can sit in several Hindi shards, once per translation

  constructor(
    private mode: Mode = "en",
    private lang = "hi",
  ) {}

  /** How a query or a term is compared in this mode. */
  private norm(s: string, typed: boolean): string {
    if (this.mode === "hi") return normaliseHi(s);
    if (this.mode === "roman") return typed ? romanKeyLatin(s) : romanKey(s, this.lang);
    return foldSpelling(normalise(s));
  }

  hasShard(prefix: string): boolean {
    return this.loaded.has(prefix);
  }

  addShard(prefix: string, rows: ShardRow[]): void {
    if (this.loaded.has(prefix)) return;
    this.loaded.add(prefix);
    const docs: Doc[] = [];
    for (const [id, en, tx, d] of rows) {
      if (this.ids.has(id)) continue;
      this.ids.add(id);
      docs.push({ id, en, norm: this.mode === "en" ? foldSpelling(normalise(en)) : tx.map((t) => this.norm(t, false)).join(" "), tx, d });
    }
    this.ms.addAll(docs);
  }

  /**
   * `prefer`: subjects ranked a little higher when the match is otherwise as good
   * (science and technology, the terms translate apps get wrong).
   */
  search(query: string, opts: { domains?: Set<number>; prefer?: Set<number>; limit?: number } = {}): Hit[] {
    const q = this.norm(query, true);
    if ((this.mode === "roman" ? romanShard(q) : prefix2(q)).length < 2) return [];
    const words = q.split(" ");
    const results = this.ms.search(q, {
      prefix: true,
      fuzzy: (term) => (term.length > 4 ? 0.2 : false),
      combineWith: "AND",
      boost: { norm: 1 },
    });
    const hits: Hit[] = [];
    for (const r of results) {
      if (opts.domains?.size && !opts.domains.has(r.d as number)) continue;
      // English: the headword; otherwise each translation on its own
      const forms = this.mode === "en" ? [r.norm as string] : (r.tx as string[]).map((t) => this.norm(t, false));
      let score = r.score + (opts.prefer?.has(r.d as number) ? 30 : 0);
      // A typed sound matches a whole word of the term: "vidhi" is exact for कलन विधि.
      const exact = forms.includes(q) || (this.mode === "roman" && forms.some((f) => f.split(" ").includes(q)));
      const starts = forms.filter((f) => f.startsWith(q));
      if (exact) score += 1000;
      else if (starts.length) score += 200 - Math.min(...starts.map((f) => f.length));
      else if (forms.some((f) => words.every((w) => f.split(" ").includes(w)))) score += 50;
      hits.push({ id: r.id as number, en: r.en as string, tx: r.tx as string[], domainId: r.d as number, score, exact });
    }
    hits.sort((a, b) => b.score - a.score || a.en.localeCompare(b.en));
    return hits.slice(0, opts.limit ?? 60);
  }
}
