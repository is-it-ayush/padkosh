import { useEffect, useMemo, useRef, useState } from "react";
import { hiKey, isDevanagari, normalise, normaliseHi, prefix2, romanisable, romanKeyLatin, romanShard } from "@padkosh/shared";
import { fetchShard, type ShardKind } from "../lib/api";
import type { Engine, Hit, Mode } from "./engine";
import { loadChunk } from "../lib/chunk";

// MiniSearch loads with the first search, not with the page.
let engineModule: Promise<typeof import("./engine")> | null = null;
const engines = new Map<string, Engine>();
async function engineFor(version: string, lang: string, mode: Mode): Promise<Engine> {
  const key = `${version}:${lang}:${mode}`;
  let e = engines.get(key);
  if (!e) {
    const { Engine } = await (engineModule ??= loadChunk(() => import("./engine")).catch((err: unknown) => {
      engineModule = null; // try again on the next search
      throw err;
    }));
    e = engines.get(key) ?? new Engine(mode, lang);
    engines.set(key, e);
  }
  return e;
}

const KIND: Record<Mode, ShardKind> = { en: "shard", hi: "hshard", roman: "rshard" };

interface Opts {
  domains: Set<number>;
  prefer: Set<number>;
}

/** One search in one mode: loads the shard it needs, then matches. */
function useModeSearch(mode: Mode | null, q: string, shardKey: string, lang: string, version: string | undefined, opts: Opts) {
  const [hits, setHits] = useState<Hit[]>([]);
  // Loading from the first render when the page opens with a query, so the results area is reserved.
  const [loading, setLoading] = useState(() => !!mode && shardKey.length >= 2);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const domainKey = [...opts.domains].sort().join(",");
  const preferKey = [...opts.prefer].sort().join(",");

  useEffect(() => {
    if (!version) return;
    const id = ++seq.current;
    if (!mode || shardKey.length < 2) {
      setHits([]);
      setLoading(false);
      return;
    }
    const run = (engine: Engine) => {
      if (id === seq.current) {
        setHits(engine.search(q, opts));
        setLoading(false);
      }
    };
    const ready = engines.get(`${version}:${lang}:${mode}`);
    if (ready?.hasShard(shardKey)) {
      run(ready);
      return;
    }
    setLoading(true);
    setError(null);
    Promise.all([engineFor(version, lang, mode), fetchShard(version, lang, shardKey, KIND[mode])])
      .then(([engine, s]) => {
        engine.addShard(shardKey, s.rows);
        run(engine);
      })
      .catch((e: Error) => {
        if (id === seq.current) {
          setError(e.message);
          setLoading(false);
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, mode, shardKey, lang, version, domainKey, preferKey]);

  return { hits, loading, error };
}

/**
 * Search as you type. Devanagari searches Hindi → English. English letters search the English
 * headwords and, for a language in an Indian script, also the terms written in English letters
 * ("sounds": "bal" finds बल).
 */
export function useSearch(query: string, lang: string, version: string | undefined, domains: Set<number>, prefer: Set<number>) {
  const mode: Mode = isDevanagari(query) ? "hi" : "en";
  const q = useMemo(() => (mode === "hi" ? normaliseHi(query) : normalise(query)), [query, mode]);
  const shardKey = (mode === "hi" ? hiKey : prefix2)(q);
  const roman = mode === "en" && romanisable(lang);
  const rq = useMemo(() => (roman ? romanKeyLatin(query) : ""), [query, roman]);

  const main = useModeSearch(mode, q, shardKey, lang, version, { domains, prefer });
  const sounds = useModeSearch(roman ? "roman" : null, query, romanShard(rq), lang, version, { domains, prefer });

  return {
    hits: main.hits,
    // Only words that sound the same, unless English found nothing: otherwise every English
    // word would drag in Hindi words that merely start alike.
    sounds: main.loading ? [] : main.hits.length ? sounds.hits.filter((h) => h.exact).slice(0, 8) : sounds.hits.slice(0, 12),
    loading: main.loading,
    error: main.error,
    normalised: q,
    mode,
  };
}
