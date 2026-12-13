import { useEffect, useState } from "react";
import { Link, useSearch as useQueryString } from "wouter";
import type { Browse, Meta } from "@padkosh/shared";
import { fetchBrowse } from "../lib/api";
import { setTitle, takeBootBrowse } from "../lib/boot";
import { useLang } from "../lib/prefs";

const LETTERS = ["#", ..."abcdefghijklmnopqrstuvwxyz"];

const href = (slug: string, l: string, p = 1) =>
  `/domains/${slug}?l=${encodeURIComponent(l)}${p > 1 ? `&p=${p}` : ""}`;

/** One subject's terms, A to Z, a page at a time. */
export function BrowsePage({ slug, meta }: { slug: string; meta: Meta | null }) {
  const qs = new URLSearchParams(useQueryString());
  const letter = qs.get("l");
  const page = Math.max(1, Number(qs.get("p")) || 1);
  const [lang] = useLang();
  const [data, setData] = useState<Browse | null>(() => takeBootBrowse(slug, letter, page));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (data && data.domain.slug === slug && (letter === null || data.letter === letter) && data.page === page) return;
    let live = true;
    setError(null);
    fetchBrowse(slug, letter, page, lang).then(
      (d) => live && setData(d),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, letter, page, lang]);

  useEffect(() => {
    if (!data) return;
    setTitle(`${data.domain.nameEn} terms: ${data.letter.toUpperCase()}`);
    return () => setTitle();
  }, [data]);

  if (error) {
    return (
      <div className="pt-16">
        <p className="label">Error</p>
        <p className="mt-2 text-2xl">{error.startsWith("404") ? "No such subject." : error}</p>
        <Link href="/domains" className="mt-6 inline-block underline underline-offset-4 hover:text-signal">
          ← All subjects
        </Link>
      </div>
    );
  }
  if (!data) return <div className="label pt-16">Loading…</div>;

  const { domain, rows, pages } = data;
  const counts = new Map(data.letters);
  const native = meta?.languages.find((l) => l.code === lang)?.native ?? "हिन्दी";
  const start = (data.page - 1) * 200;

  return (
    <div className="pt-10 sm:pt-16">
      <div className="grid-swiss gap-y-6">
        <div className="col-span-12 lg:col-span-2">
          <Link href="/domains" className="label transition-colors hover:text-signal">
            ← Subjects
          </Link>
          <p className="label mt-6">Terms</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">{domain.terms.toLocaleString("en-IN")}</p>
          <Link
            href={`/?d=${domain.slug}`}
            className="mt-4 block text-sm underline decoration-1 underline-offset-2 hover:text-signal"
          >
            Search this subject
          </Link>
        </div>
        <div className="col-span-12 lg:col-span-10">
          <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">{domain.nameEn}</h1>
          <p lang="hi" className="mt-1 text-2xl text-muted">
            {domain.nameHi}
          </p>

          <nav aria-label="Letters" className="rule-t mt-8 flex flex-wrap gap-1 pt-3">
            {LETTERS.map((l) => {
              const n = counts.get(l) ?? 0;
              const on = l === data.letter;
              if (!n)
                return (
                  <span key={l} aria-hidden className="grid size-9 place-items-center text-sm text-muted uppercase line-through">
                    {l}
                  </span>
                );
              return (
                <Link
                  key={l}
                  href={href(domain.slug, l)}
                  aria-current={on ? "page" : undefined}
                  aria-label={`${l === "#" ? "Numbers" : l.toUpperCase()}, ${n} terms`}
                  className={`grid size-9 place-items-center border text-sm font-semibold uppercase transition-colors duration-150 ${
                    on ? "border-signal bg-signal text-paper" : "border-rule hover:bg-ink hover:text-paper"
                  }`}
                >
                  {l}
                </Link>
              );
            })}
          </nav>

          <div className="rule-b label mt-8 grid grid-cols-[3rem_1fr] gap-x-3 pb-2 sm:grid-cols-12 sm:gap-x-6">
            <span className="sm:col-span-1">No.</span>
            <span className="sm:col-span-5">English</span>
            <span lang={lang} className="hidden sm:col-span-6 sm:block">
              {native}
            </span>
          </div>
          <ol>
            {rows.map(([id, en, text], i) => (
              <li key={id} className="border-b border-rule/15">
                <Link
                  href={`/term/${id}`}
                  className="group grid grid-cols-[3rem_1fr] items-baseline gap-x-3 py-2.5 sm:grid-cols-12 sm:gap-x-6"
                >
                  <span className="text-xs text-muted tabular-nums sm:col-span-1">{start + i + 1}</span>
                  <span className="font-medium group-hover:text-signal sm:col-span-5">{en}</span>
                  <span lang={lang} className="col-start-2 text-lg sm:col-span-6 sm:col-start-auto">
                    {text}
                  </span>
                </Link>
              </li>
            ))}
          </ol>

          {pages > 1 && (
            <nav aria-label="Pages" className="mt-8 flex items-center justify-between gap-4">
              {data.page > 1 ? (
                <Link href={href(domain.slug, data.letter, data.page - 1)} className="label hover:text-signal">
                  ← Previous
                </Link>
              ) : (
                <span />
              )}
              <span className="text-sm text-muted tabular-nums">
                Page {data.page} of {pages}
              </span>
              {data.page < pages ? (
                <Link href={href(domain.slug, data.letter, data.page + 1)} className="label hover:text-signal">
                  Next →
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}
