import type { ReactNode } from "react";
import { Link, useRoute } from "wouter";
import type { Meta } from "@viswakosh/shared";
import { useTheme } from "../lib/prefs";
import { LangPicker } from "./LangPicker";

function NavLink({ href, children }: { href: string; children: ReactNode }) {
  const [active] = useRoute(href === "/" ? "/" : `${href}/*?`);
  return (
    <Link
      href={href}
      className={`relative py-1 text-sm font-medium transition-colors duration-150 hover:text-signal ${
        active ? "text-ink after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-signal" : "text-muted"
      }`}
    >
      {children}
    </Link>
  );
}

export function Layout({ meta, children }: { meta: Meta | null; children: ReactNode }) {
  const [theme, toggle] = useTheme();
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1440px] flex-col px-5 sm:px-8 lg:px-12">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:bg-signal focus:px-3 focus:py-1 focus:text-white">
        Skip to content
      </a>
      <header className="grid-swiss rule-b items-end gap-y-3 pt-6 pb-3">
        <Link href="/" className="col-span-12 flex items-baseline gap-3 sm:col-span-4">
          <span className="text-xl font-bold tracking-tight">Viswakosh</span>
          <span lang="hi" className="text-xl font-semibold text-signal">
            विश्वकोश
          </span>
        </Link>
        <nav aria-label="Primary" className="col-span-7 flex gap-6 sm:col-span-4">
          <NavLink href="/">Search</NavLink>
          <NavLink href="/domains">Domains</NavLink>
          <NavLink href="/about">About</NavLink>
        </nav>
        <div className="col-span-5 flex items-center justify-end gap-3 sm:col-span-4">
          <LangPicker meta={meta} />
          <button
            type="button"
            onClick={toggle}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            className="grid size-8 place-items-center border border-rule text-xs transition-colors duration-150 hover:bg-ink hover:text-paper"
          >
            {theme === "dark" ? "☀" : "●"}
          </button>
        </div>
      </header>

      <main id="main" className="flex-1">
        {children}
      </main>

      <footer className="grid-swiss rule-t mt-24 gap-y-2 py-6 text-xs text-muted">
        <p className="col-span-12 sm:col-span-6">
          Terms © Commission for Scientific and Technical Terminology (CSTT), Ministry of Education, Government of India.
        </p>
        <p className="col-span-12 sm:col-span-4">
          Text via the{" "}
          <a className="underline decoration-1 underline-offset-2 hover:text-signal" href="https://archive.org/details/cstt-gloassaries">
            Internet Archive
          </a>
          . OCR may contain errors; the printed glossary is authoritative.
        </p>
        <p className="col-span-12 sm:col-span-2 sm:text-right">
          {meta ? <span className="tabular-nums">v {meta.dataVersion.slice(0, 7)}</span> : null}
        </p>
      </footer>
    </div>
  );
}
