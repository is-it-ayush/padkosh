import { useEffect, useState } from "react";
import type { Meta } from "@viswakosh/shared";
import { fetchMeta } from "./api";

export function useMeta(): { meta: Meta | null; error: string | null } {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetchMeta().then(setMeta, (e: Error) => setError(e.message));
  }, []);
  return { meta, error };
}
