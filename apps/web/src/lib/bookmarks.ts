import { useSyncExternalStore } from "react";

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
    return Array.isArray(v) ? v : [];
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

const cell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** CSV with a BOM, so Excel opens the Devanagari correctly. */
export function toCsv(items: Bookmark[], origin: string): string {
  const rows = [["English", "Hindi", "Subject", "Link"], ...items.map((b) => [b.en, b.text ?? "", b.domain, `${origin}/term/${b.id}`])];
  return "﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
