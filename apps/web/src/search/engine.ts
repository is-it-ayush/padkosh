import MiniSearch from "minisearch";
import { normalise, normaliseHi, prefix2, type ShardRow } from "@padkosh/shared";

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

/** "en" matches English headwords; "hi" matches the Hindi terms (searching from Hindi to English). */
export type Mode = "en" | "hi";
const norm = (mode: Mode, s: string) => (mode === "hi" ? normaliseHi(s) : normalise(s));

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

  constructor(private mode: Mode = "en") {}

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
      docs.push({ id, en, norm: this.mode === "hi" ? tx.map(normaliseHi).join(" ") : normalise(en), tx, d });
    }
    this.ms.addAll(docs);
  }

  search(query: string, opts: { domains?: Set<number>; limit?: number } = {}): Hit[] {
    const q = norm(this.mode, query);
    if (prefix2(q).length < 2) return [];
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
      // English: the headword; Hindi: each translation on its own
      const forms = this.mode === "hi" ? (r.tx as string[]).map(normaliseHi) : [r.norm as string];
      let score = r.score;
      const exact = forms.includes(q);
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
