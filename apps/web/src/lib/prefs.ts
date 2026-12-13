import { useSyncExternalStore } from "react";

type Listener = () => void;

function persisted<T extends string>(key: string, fallback: T) {
  const listeners = new Set<Listener>();
  let value = ((typeof localStorage !== "undefined" && localStorage.getItem(key)) as T | null) ?? fallback;
  return {
    get: () => value,
    set(next: T) {
      value = next;
      try {
        localStorage.setItem(key, next);
      } catch {
        /* private mode */
      }
      listeners.forEach((l) => l());
    },
    subscribe(l: Listener) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
}

export const langStore = persisted<string>("vk:lang", "hi");
export const themeStore = persisted<"light" | "dark">(
  "vk:theme",
  typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "dark" : "light",
);

export function useLang(): [string, (l: string) => void] {
  return [useSyncExternalStore(langStore.subscribe, langStore.get), langStore.set];
}

export function useTheme(): ["light" | "dark", () => void] {
  const t = useSyncExternalStore(themeStore.subscribe, themeStore.get);
  return [
    t,
    () => {
      const next = t === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      themeStore.set(next);
    },
  ];
}
