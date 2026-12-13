import { useSyncExternalStore } from "react";
import { termUrl } from "./api";

/** A saved term, kept in this browser only. */
export interface Bookmark {
  id: number;
  en: string;
  text: string | null;
  domain: string;
  /** ms since epoch */
  at: number;
}

const KEY = "pk:bookmarks";
const listeners = new Set<() => void>();
let list: Bookmark[] = read();

function read(): Bookmark[] {
  try {
    const v = JSON.parse((typeof localStorage !== "undefined" && localStorage.getItem(KEY)) || "[]");
    // drop anything malformed (hand-edited storage, an older format)
    return Array.isArray(v)
      ? v.filter((b): b is Bookmark => Number.isInteger(b?.id) && typeof b.en === "string" && typeof b.domain === "string")
      : [];
  } catch {
    return [];
  }
}

function write(next: Bookmark[]) {
  list = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private mode */
  }
  listeners.forEach((l) => l());
}

// another tab changed them
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    list = read();
    listeners.forEach((l) => l());
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useBookmarks() {
  const items = useSyncExternalStore(subscribe, () => list);
  return {
    items,
    has: (id: number) => items.some((b) => b.id === id),
    toggle: (b: Omit<Bookmark, "at">) =>
      write(items.some((x) => x.id === b.id) ? items.filter((x) => x.id !== b.id) : [{ ...b, at: Date.now() }, ...items]),
    remove: (id: number) => write(items.filter((x) => x.id !== id)),
    clear: () => write([]),
  };
}

/** One CSV field. A leading = + - @ or tab would make Excel or Sheets run it as a formula,
 * so those get a ' in front (some terms really do start with "-"). */
const cell = (raw: string) => {
  const s = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV with a BOM, so Excel opens the Devanagari correctly. */
export function toCsv(items: Bookmark[], origin: string): string {
  const rows = [["English", "Hindi", "Subject", "Link"], ...items.map((b) => [b.en, b.text ?? "", b.domain, `${origin}/term/${b.id}`])];
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

/**
 * Fetch each saved term the service worker has not kept yet for this data version and language,
 * one at a time, so saved terms open offline. Data updates change the URL, hence the check on load.
 */
export async function keepOffline(lang: string, version: string): Promise<number> {
  if (typeof caches === "undefined" || !navigator.serviceWorker?.controller || !navigator.onLine) return 0;
  let n = 0;
  for (const { id } of list) {
    const url = termUrl(id, lang, version);
    if (await caches.match(url)) continue;
    const res = await fetch(url).catch(() => null);
    if (!res?.ok) break;
    await res.arrayBuffer(); // read it through, so the worker's copy completes
    n++;
  }
  return n;
}
