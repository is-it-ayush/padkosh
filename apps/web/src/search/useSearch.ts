import { useEffect, useMemo, useRef, useState } from "react";
import { normalise, prefix2 } from "@viswakosh/shared";
import { fetchShard } from "../lib/api";
import { Engine, type Hit } from "./engine";

const engines = new Map<string, Engine>();
function engineFor(version: string, lang: string): Engine {
  const key = `${version}:${lang}`;
  let e = engines.get(key);
  if (!e) engines.set(key, (e = new Engine()));
  return e;
}

export function useSearch(query: string, lang: string, version: string | undefined, domains: Set<number>) {
  const [hits, setHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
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
    const engine = engineFor(version, lang);
    const run = () => {
      if (id === seq.current) {
        setHits(engine.search(q, { domains }));
        setLoading(false);
      }
    };
    if (engine.hasShard(p)) {
      run();
      return;
    }
    setLoading(true);
    setError(null);
    fetchShard(version, lang, p)
      .then((s) => {
        engine.addShard(p, s.rows);
        run();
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
