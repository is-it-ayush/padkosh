import { useEffect, useRef, useState } from "react";
import type { Meta } from "@padkosh/shared";
import { useLang } from "../lib/prefs";

/**
 * Target-language preference. Languages with data are selectable; the rest of
 * the Eighth Schedule is listed as "coming soon" so the scope is visible.
 */
export function LangPicker({ meta }: { meta: Meta | null }) {
  const [lang, setLang] = useLang();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const langs = meta?.languages ?? [];
  const current = langs.find((l) => l.code === lang);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-8 items-center gap-1.5 border border-rule px-2.5 text-sm whitespace-nowrap sm:gap-2 sm:px-3 transition-colors duration-150 hover:bg-ink hover:text-paper"
      >
        <span className="label !text-current max-[400px]:sr-only">EN →</span>
        <span lang={lang} className="font-semibold">
          {current?.native ?? "हिन्दी"}
        </span>
        <span aria-hidden className="text-2xs">
          ▾
        </span>
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label="Target language"
          className="rise absolute right-0 z-20 mt-1 max-h-[70vh] w-64 overflow-auto border border-rule bg-paper py-1 shadow-[6px_6px_0_0_var(--rule)]"
        >
          {langs.map((l) => {
            const available = l.terms > 0;
            return (
              <li key={l.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={l.code === lang}
                  disabled={!available}
                  onClick={() => {
                    setLang(l.code);
                    setOpen(false);
                  }}
                  className={`grid w-full grid-cols-[1fr_auto] items-baseline gap-2 px-3 py-1.5 text-left text-sm ${
                    available ? "hover:bg-ink hover:text-paper" : "cursor-not-allowed text-muted"
                  } ${l.code === lang ? "font-semibold" : ""}`}
                >
                  <span>
                    <span lang={l.code}>{l.native}</span> <span className="text-muted">· {l.name}</span>
                  </span>
                  <span className="text-2xs tabular-nums">
                    {available ? l.terms.toLocaleString("en-IN") : "soon"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
