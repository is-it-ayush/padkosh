import MiniSearch from "minisearch";
import { normalise, prefix2, type ShardRow } from "@viswakosh/shared";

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

  hasShard(prefix: string): boolean {
    return this.loaded.has(prefix);
  }

  addShard(prefix: string, rows: ShardRow[]): void {
    if (this.loaded.has(prefix)) return;
    this.loaded.add(prefix);
    this.ms.addAll(rows.map(([id, en, tx, d]) => ({ id, en, norm: normalise(en), tx, d })));
  }

  search(query: string, opts: { domains?: Set<number>; limit?: number } = {}): Hit[] {
    const q = normalise(query);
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
      const norm = r.norm as string;
      if (opts.domains?.size && !opts.domains.has(r.d as number)) continue;
      let score = r.score;
      const exact = norm === q;
      if (exact) score += 1000;
      else if (norm.startsWith(q)) score += 200 - norm.length;
      else if (words.every((w) => norm.split(" ").includes(w))) score += 50;
      hits.push({ id: r.id as number, en: r.en as string, tx: r.tx as string[], domainId: r.d as number, score, exact });
    }
    hits.sort((a, b) => b.score - a.score || a.en.localeCompare(b.en));
    return hits.slice(0, opts.limit ?? 60);
  }
}
