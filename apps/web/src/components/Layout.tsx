import type { ReactNode } from "react";
import { Link, useRoute } from "wouter";
import type { Meta } from "@padkosh/shared";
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

const REPO = "https://github.com/is-it-ayush/padkosh";
const link = "underline decoration-1 underline-offset-2 transition-colors duration-150 hover:text-signal";
const builtOn = new Date(__BUILD__.date).toLocaleDateString("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

function Footer({ meta }: { meta: Meta | null }) {
  const sha = __BUILD__.sha;
  return (
    <footer className="grid-swiss rule-t mt-24 gap-y-8 pt-6 pb-10 text-xs leading-relaxed text-muted">
      <div className="col-span-12 sm:col-span-6 lg:col-span-4">
        <p className="label mb-2">Padkosh</p>
        <p>Standard Hindi words for English scientific and technical terms.</p>
        <p>Terms © CSTT, Ministry of Education, Government of India.</p>
        <p className="mt-2">
          Made by{" "}
          <a className={link} href="https://x.com/is_it_ayush" rel="me">
            @is_it_ayush
          </a>
        </p>
      </div>
      <div className="col-span-12 sm:col-span-6 lg:col-span-3">
        <p className="label mb-2">Source</p>
        <p>
          Read from scans on the{" "}
          <a className={link} href="https://archive.org/details/cstt-gloassaries">
            Internet Archive
          </a>
          , so expect the odd OCR mistake. The printed glossary is the reference.
        </p>
      </div>
      <div className="col-span-6 lg:col-span-2">
        <p className="label mb-2">Code</p>
        <p>
          <a className={link} href={REPO}>
            is-it-ayush/padkosh
          </a>
        </p>
        <p>MIT licence</p>
      </div>
      <div className="col-span-6 tabular-nums lg:col-span-3 lg:text-right">
        <p className="label mb-2">Build</p>
        <p>
          {sha ? (
            <a className={`${link} font-mono`} href={`${REPO}/commit/${sha}`}>
              {sha.slice(0, 7)}
            </a>
          ) : (
            "local"
          )}{" "}
          · {builtOn}
        </p>
        {meta ? <p>Data {meta.dataVersion.slice(0, 7)}</p> : null}
      </div>
    </footer>
  );
}

export function Layout({ meta, children }: { meta: Meta | null; children: ReactNode }) {
  const [theme, toggle] = useTheme();
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1440px] flex-col px-5 sm:px-8 lg:px-12">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:bg-signal focus:px-3 focus:py-1 focus:text-paper">
        Skip to content
      </a>
      <header className="grid-swiss rule-b items-end gap-y-3 pt-6 pb-3">
        <Link href="/" className="col-span-12 flex items-baseline gap-3 sm:col-span-4">
          <span className="text-xl font-bold tracking-tight">Padkosh</span>
          <span lang="hi" className="text-xl font-bold text-signal">
            पदकोश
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

      <Footer meta={meta} />
    </div>
  );
}
