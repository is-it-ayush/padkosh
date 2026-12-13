import type { Browse, CheckResponse, Meta, PickedTerm, Shard, TermResponse } from "@padkosh/shared";
import { createStore, delMany, get, keys, set } from "idb-keyval";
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

/** English headwords, Hindi terms, or terms typed in English letters (see server/src/app.ts). */
export type ShardKind = "shard" | "hshard" | "rshard";

let purged = false;
/** Shards of older data versions are never read again; drop them once per visit. */
function purgeOld(version: string) {
  if (purged || !idb) return;
  purged = true;
  void keys(idb)
    .then((all) => delMany(all.filter((k) => !String(k).startsWith(`${version}:`)), idb))
    .catch(() => undefined);
}

/**
 * Fetch one shard (the terms for one two-letter key). Cached in memory and in IndexedDB, keyed by
 * data version: a new release has a new version, so updated terms are always fetched fresh.
 */
export function fetchShard(version: string, lang: string, prefix: string, kind: ShardKind): Promise<Shard> {
  const key = `${version}:${kind}:${lang}:${prefix}`;
  let p = shardMemo.get(key);
  if (!p) {
    purgeOld(version);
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

export const termUrl = (id: number, lang: string, version: string) => `/api/term/${id}?lang=${lang}&v=${version}`;

export function fetchTerm(id: number, lang: string, version: string): Promise<TermResponse> {
  return json<TermResponse>(termUrl(id, lang, version));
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

/** Words in the text that look like English spelled out, with CSTT's terms. The text is not stored. */
export async function checkText(text: string, lang: string): Promise<CheckResponse> {
  const res = await fetch("/api/check", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ text, lang }),
  });
  if (!res.ok) throw new Error(`${res.status} /api/check`);
  return (await res.json()) as CheckResponse;
}
