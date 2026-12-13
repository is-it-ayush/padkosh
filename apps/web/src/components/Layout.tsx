import type { ReactNode } from "react";
import { Link, useRoute } from "wouter";
import type { Meta } from "@padkosh/shared";
import { useColour, useTheme } from "../lib/prefs";
import { HANDLE, REPO, tweetMe, tweetShare } from "../lib/social";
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
    <footer className="rule-t mt-24 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-4 text-xs text-muted">
      <p>
        Terms ©{" "}
        <a className={link} href="https://cstt.education.gov.in/">
          CSTT, Government of India
        </a>{" "}
        · Made by{" "}
        <a className={link} href={`https://x.com/${HANDLE}`} rel="me">
          @{HANDLE}
        </a>
        {" · "}
        <a className={link} href={tweetMe} target="_blank" rel="noopener noreferrer">
          Say hi
        </a>
        {" · "}
        <a className={link} href={tweetShare} target="_blank" rel="noopener noreferrer">
          Share
        </a>
      </p>
      <p className="tabular-nums">
        <a className={link} href={REPO}>
          GitHub
        </a>
        {sha ? (
          <>
            {" · "}
            <a className={link} href={`${REPO}/commit/${sha}`} title={`Built ${builtOn}${meta ? `, data ${meta.dataVersion.slice(0, 7)}` : ""}`}>
              {sha.slice(0, 7)}
            </a>
          </>
        ) : null}
        {" · "}
        {builtOn}
      </p>
    </footer>
  );
}

export function Layout({ meta, children }: { meta: Meta | null; children: ReactNode }) {
  const [theme, toggle] = useTheme();
  const [colour, toggleColour] = useColour();
  return (
    <div className="mx-auto flex min-h-dvh max-w-[1440px] flex-col px-5 sm:px-8 lg:px-12">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:bg-signal focus:px-3 focus:py-1 focus:text-paper">
        Skip to content
      </a>
      <header className="rule-b flex flex-wrap items-center gap-x-3 gap-y-3 pt-6 pb-3 sm:grid sm:grid-cols-12 sm:items-end sm:gap-x-6">
        <Link href="/" className="flex items-baseline gap-3 sm:col-span-4">
          <span className="text-xl font-bold tracking-tight">Padkosh</span>
          <span lang="hi" className="text-xl font-bold text-signal">
            पदकोश
          </span>
        </Link>
        <nav aria-label="Primary" className="order-last flex w-full justify-between gap-3 sm:order-none sm:col-span-4 sm:w-auto sm:justify-start sm:gap-6">
          <NavLink href="/">Search</NavLink>
          <NavLink href="/check">Check</NavLink>
          <NavLink href="/domains">Subjects</NavLink>
          <NavLink href="/saved">Saved</NavLink>
          <NavLink href="/about">About</NavLink>
        </nav>
        <div className="ml-auto flex items-center justify-end gap-2 sm:col-span-4 sm:gap-3">
          <LangPicker meta={meta} />
          <button
            type="button"
            onClick={toggleColour}
            aria-label={colour === "plain" ? "Switch to full colours" : "Switch to simple colours"}
            title={colour === "plain" ? "Full colours" : "Simple colours"}
            className="grid size-8 shrink-0 place-items-center border border-rule transition-colors duration-150 hover:bg-wash"
          >
            {colour === "plain" ? (
              <span aria-hidden className="grid size-3.5 grid-cols-2">
                <span className="bg-[#c2006b]" />
                <span className="bg-[#ffa62b]" />
              </span>
            ) : (
              <span aria-hidden className="size-3.5 border border-ink" />
            )}
          </button>
          <button
            type="button"
            onClick={toggle}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
            className="grid size-8 shrink-0 place-items-center border border-rule text-xs transition-colors duration-150 hover:bg-ink hover:text-paper"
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
