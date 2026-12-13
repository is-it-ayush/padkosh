import type { Browse, Meta, PickedTerm, Shard, TermResponse } from "@padkosh/shared";
import { createStore, get, set } from "idb-keyval";
import { boot } from "./boot";

const idb = typeof indexedDB !== "undefined" ? createStore("padkosh", "shards") : null;

async function json<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return (await res.json()) as T;
}

let metaPromise: Promise<Meta> | null = boot.meta ? Promise.resolve(boot.meta) : null;
export function fetchMeta(): Promise<Meta> {
  metaPromise ??= json<Meta>("/api/meta").catch((e) => {
    metaPromise = null;
    throw e;
  });
  return metaPromise;
}

const shardMemo = new Map<string, Promise<Shard>>();

/**
 * Fetch one shard (all terms whose normalised headword starts with `prefix`).
 * Cached in memory and in IndexedDB, keyed by data version, so each shard is
 * downloaded once per dataset release.
 */
export function fetchShard(version: string, lang: string, prefix: string, hindi = false): Promise<Shard> {
  const kind = hindi ? "hshard" : "shard";
  const key = `${version}:${kind}:${lang}:${prefix}`;
  let p = shardMemo.get(key);
  if (!p) {
    p = (async () => {
      if (idb) {
        const hit = await get<Shard>(key, idb).catch(() => undefined);
        if (hit) return hit;
      }
      const shard = await json<Shard>(`/api/${kind}/${lang}/${encodeURIComponent(prefix)}?v=${version}`);
      if (idb) void set(key, shard, idb).catch(() => undefined);
      return shard;
    })();
    p.catch(() => shardMemo.delete(key));
    shardMemo.set(key, p);
  }
  return p;
}

export function fetchTerm(id: number, lang: string, version: string): Promise<TermResponse> {
  return json<TermResponse>(`/api/term/${id}?lang=${lang}&v=${version}`);
}

/** One page of a subject's A–Z list; no letter gives the subject's first. */
export function fetchBrowse(slug: string, letter: string | null, page: number, lang: string): Promise<Browse> {
  const l = letter ? `/${encodeURIComponent(letter)}` : "";
  return json<Browse>(`/api/browse/${encodeURIComponent(slug)}${l}?p=${page}&lang=${lang}`);
}

/** The same seed gives the same term; leave it out for a random one. */
export function fetchPick(seed?: string): Promise<PickedTerm> {
  return json<PickedTerm>(seed ? `/api/pick?seed=${encodeURIComponent(seed)}` : `/api/pick?r=${Math.random().toString(36).slice(2)}`);
}
