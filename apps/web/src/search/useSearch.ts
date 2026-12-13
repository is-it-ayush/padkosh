import { useEffect, useMemo, useRef, useState } from "react";
import { normalise, prefix2 } from "@padkosh/shared";
import { fetchShard } from "../lib/api";
import type { Engine, Hit } from "./engine";

// MiniSearch loads with the first search, not with the page.
let engineModule: Promise<typeof import("./engine")> | null = null;
const engines = new Map<string, Engine>();
async function engineFor(version: string, lang: string): Promise<Engine> {
  const key = `${version}:${lang}`;
  let e = engines.get(key);
  if (!e) {
    const { Engine } = await (engineModule ??= import("./engine"));
    e = engines.get(key) ?? new Engine();
    engines.set(key, e);
  }
  return e;
}

export function useSearch(query: string, lang: string, version: string | undefined, domains: Set<number>) {
  const [hits, setHits] = useState<Hit[]>([]);
  // Loading from the first render when the page opens with a query, so the results area is reserved.
  const [loading, setLoading] = useState(() => prefix2(normalise(query)).length >= 2);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const domainKey = [...domains].sort().join(",");
  const q = useMemo(() => normalise(query), [query]);

  useEffect(() => {
    if (!version) return;
    const p = prefix2(q);
    if (p.length < 2) {
      setHits([]);
      setLoading(false);
      return;
    }
    const id = ++seq.current;
    const ready = engines.get(`${version}:${lang}`);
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
    Promise.all([engineFor(version, lang), fetchShard(version, lang, p)])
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
  }, [q, lang, version, domainKey]);

  return { hits, loading, error, normalised: q };
}
