import { useEffect, useState } from "react";
import type { Meta } from "@padkosh/shared";
import { fetchMeta } from "./api";
import { boot } from "./boot";

export function useMeta(): { meta: Meta | null; error: string | null } {
  const [meta, setMeta] = useState<Meta | null>(boot.meta ?? null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (boot.meta) return;
    fetchMeta().then(setMeta, (e: Error) => setError(e.message));
  }, []);
  return { meta, error };
}
