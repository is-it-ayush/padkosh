import { useEffect, useMemo, useRef, useState } from "react";
import { hiKey, isDevanagari, normalise, normaliseHi, prefix2 } from "@padkosh/shared";
import { fetchShard } from "../lib/api";
import type { Engine, Hit, Mode } from "./engine";

// MiniSearch loads with the first search, not with the page.
let engineModule: Promise<typeof import("./engine")> | null = null;
const engines = new Map<string, Engine>();
async function engineFor(version: string, lang: string, mode: Mode): Promise<Engine> {
  const key = `${version}:${lang}:${mode}`;
  let e = engines.get(key);
  if (!e) {
    const { Engine } = await (engineModule ??= import("./engine"));
    e = engines.get(key) ?? new Engine(mode);
    engines.set(key, e);
  }
  return e;
}

export function useSearch(query: string, lang: string, version: string | undefined, domains: Set<number>) {
  const [hits, setHits] = useState<Hit[]>([]);
  // Typing in Devanagari searches the other way: Hindi term → English.
  const mode: Mode = isDevanagari(query) ? "hi" : "en";
  const q = useMemo(() => (mode === "hi" ? normaliseHi(query) : normalise(query)), [query, mode]);
  const shardKey = (mode === "hi" ? hiKey : prefix2)(q);
  // Loading from the first render when the page opens with a query, so the results area is reserved.
  const [loading, setLoading] = useState(() => shardKey.length >= 2);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const domainKey = [...domains].sort().join(",");

  useEffect(() => {
    if (!version) return;
    const p = shardKey;
    if (p.length < 2) {
      setHits([]);
      setLoading(false);
      return;
    }
    const id = ++seq.current;
    const ready = engines.get(`${version}:${lang}:${mode}`);
    const run = (engine: Engine) => {
      if (id === seq.current) {
        setHits(engine.search(q, { domains }));
        setLoading(false);
      }
    };
    if (ready?.hasShard(p)) {
      run(ready);
      return;
    }
    setLoading(true);
    setError(null);
    Promise.all([engineFor(version, lang, mode), fetchShard(version, lang, p, mode === "hi")])
      .then(([engine, s]) => {
        engine.addShard(p, s.rows);
        run(engine);
      })
      .catch((e: Error) => {
        if (id === seq.current) {
          setError(e.message);
          setLoading(false);
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, mode, lang, version, domainKey]);

  return { hits, loading, error, normalised: q, mode };
}
