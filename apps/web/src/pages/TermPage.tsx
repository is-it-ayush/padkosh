import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import type { Doubt, Meta, TermResponse } from "@padkosh/shared";
import { fetchTerm } from "../lib/api";
import { useLang } from "../lib/prefs";
import { useBookmarks } from "../lib/bookmarks";
import { setTitle, takeBootTerm } from "../lib/boot";
import { WordActions } from "../components/WordActions";
import { loadChunk } from "../lib/chunk";

// d3-force and the canvas code load after the term is on screen
const TermGraph = lazy(() => loadChunk(() => import("../components/TermGraph")).then((m) => ({ default: m.TermGraph })));

/** Why a reading is flagged (scripts/build-db.mjs). The text is shown exactly as read. */
const DOUBT: Record<Doubt, string> = {
  letters: "English letters or digits got mixed into this reading of the scan.",
  longer: "This looks like a longer term whose first English word the scan reading lost, or two terms run together.",
};

/** A prefilled GitHub issue for a wrong term (see .github/ISSUE_TEMPLATE/term-mistake.yml). */
function reportUrl(id: number, en: string, word?: string) {
  const q = new URLSearchParams({
    template: "term-mistake.yml",
    title: `Mistake: ${en}${word ? ` → ${word}` : ""}`,
    term: `${location.origin}/term/${id}`,
  });
  return `https://github.com/is-it-ayush/padkosh/issues/new?${q}`;
}

export function TermPage({ id, meta }: { id: number; meta: Meta | null }) {
  const [lang] = useLang();
  const [, navigate] = useLocation();
  const [data, setData] = useState<TermResponse | null>(() => takeBootTerm(id, lang));
  const [error, setError] = useState<string | null>(null);
  const marks = useBookmarks();

  useEffect(() => {
    if (!meta || (data && data.term.id === id && data.term.translations[0]?.lang === lang)) return;
    let live = true;
    setError(null);
    fetchTerm(id, lang, meta.dataVersion).then(
      (d) => {
        if (!live) return;
        setData(d);
        // An old link: the server followed the term to its new id.
        if (d.term.id !== id) navigate(`/term/${d.term.id}`, { replace: true });
      },
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [id, lang, meta]);

  useEffect(() => {
    if (!data) return;
    const hi = data.term.translations.find((t) => t.lang === lang)?.text;
    setTitle(hi ? `${data.term.en} in Hindi: ${hi}` : data.term.en);
    return () => setTitle();
  }, [data]);

  const langInfo = meta?.languages.find((l) => l.code === lang);
  const domainById = useMemo(() => new Map((meta?.domains ?? []).map((d) => [d.id, d])), [meta]);

  if (error) {
    return (
      <div className="pt-16">
        <p className="label">Error</p>
        <p className="mt-2 text-2xl">{error.startsWith("404") ? "No such term." : error}</p>
        <Link href="/" className="mt-6 inline-block underline underline-offset-4 hover:text-signal">
          ← Back to search
        </Link>
      </div>
    );
  }
  if (!data || data.term.id !== id) {
    return <div className="label pt-16">Loading…</div>;
  }

  const { term, neighbours, senses } = data;
  // neighbours grouped by glossary, this term's own domain first
  const byDomain = new Map<number, typeof neighbours>();
  for (const n of neighbours) byDomain.set(n.domainId, [...(byDomain.get(n.domainId) ?? []), n]);
  const groups = [...byDomain].sort(([a], [b]) => (a === term.domain.id ? -1 : b === term.domain.id ? 1 : a - b));
  const own = term.translations.filter((t) => t.lang === lang);
  const [primary, ...rest] = own;
  // One card per place in the print: equivalents from the same page share it.
  const sources: { key: string; texts: string[]; source: (typeof own)[number]["source"]; page: string | null; scan: string | null; doubt: Doubt | null; noisy: boolean }[] = [];
  for (const t of own) {
    const key = `${t.source.url}|${t.page ?? ""}|${t.scan ?? ""}`;
    const g = sources.find((x) => x.key === key);
    if (g) {
      g.texts.push(t.text);
      g.doubt ??= t.doubt;
      g.noisy ||= !!t.noisy;
    } else sources.push({ key, texts: [t.text], source: t.source, page: t.page, scan: t.scan, doubt: t.doubt, noisy: !!t.noisy });
  }

  return (
    <article className="rise pt-10 sm:pt-16">
      <div className="grid-swiss gap-y-6">
        <div className="col-span-12 lg:col-span-2">
          <button
            type="button"
            onClick={() => (history.length > 1 ? history.back() : navigate("/"))}
            className="label transition-colors hover:text-signal"
          >
            ← Back
          </button>
          <p className="label mt-6">Domain</p>
          <Link href={`/domains/${term.domain.slug}`} className="mt-1 block font-medium hover:text-signal">
            {term.domain.nameEn}
          </Link>
          <p lang="hi" className="text-muted">
            {term.domain.nameHi}
          </p>
        </div>

        <div className="col-span-12 lg:col-span-10">
          <p className="label">English</p>
          <h1 className="mt-1 text-4xl font-semibold tracking-tight break-words sm:text-6xl lg:text-display">{term.en}</h1>
          <button
            type="button"
            aria-pressed={marks.has(term.id)}
            onClick={() =>
              marks.toggle({ id: term.id, en: term.en, text: primary?.text ?? null, domain: term.domain.nameEn })
            }
            className={`label mt-4 border px-2.5 py-1.5 transition-colors duration-150 ${
              marks.has(term.id) ? "border-signal bg-signal text-paper" : "border-rule hover:bg-ink hover:text-paper"
            }`}
          >
            {marks.has(term.id) ? "★ Saved" : "☆ Save"}
          </button>
          <div className="rule-t mt-8 pt-3">
            <p className="label">{langInfo?.name ?? lang}</p>
            {primary ? (
              <>
                <p lang={lang} className="mt-2 text-5xl leading-tight font-semibold break-words text-signal sm:text-7xl">
                  {primary.text}
                </p>
                {primary.doubt && (
                  <p className="mt-3 max-w-xl text-sm">
                    <span className="label mr-2 border border-signal px-1.5 py-0.5 text-signal">May be misread</span>
                    {DOUBT[primary.doubt]}{" "}
                    {primary.scan && (
                      <a href={primary.scan} target="_blank" rel="noopener" className="underline decoration-1 underline-offset-2 hover:text-signal">
                        Check the print ↗
                      </a>
                    )}
                  </p>
                )}
                {rest.length > 0 && (
                  <p lang={lang} className="mt-3 text-2xl">
                    {rest.map((t) => t.text).join(" · ")}
                  </p>
                )}
                <div className="mt-5">
                  <WordActions text={primary.text} lang={lang} />
                </div>
              </>
            ) : (
              <p className="mt-2 text-xl text-muted">No {langInfo?.name ?? lang} equivalent recorded yet.</p>
            )}
          </div>

          <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-4">
            {sources.map((g, i) => (
              <div key={g.key} className="rule-t pt-2">
                <dt className="label">Source{sources.length > 1 ? ` ${i + 1}` : ""}</dt>
                <dd className="mt-1">
                  {sources.length > 1 && (
                    <span lang={lang} className="mb-1 block text-base">
                      {g.texts.join(" · ")}
                    </span>
                  )}
                  <a href={g.source.url} className="underline decoration-1 underline-offset-2 hover:text-signal">
                    {g.source.title}
                  </a>
                  {g.page && <span className="text-muted"> · p. {g.page}</span>}
                  {g.scan && (
                    <a
                      href={g.scan}
                      target="_blank"
                      rel="noopener"
                      className="mt-1 block font-medium text-signal underline decoration-1 underline-offset-2"
                    >
                      See it in the print ↗
                    </a>
                  )}
                  {g.doubt && (
                    <span className="label mt-1 mr-1 inline-block border border-signal px-1.5 py-0.5 text-signal" title={DOUBT[g.doubt]}>
                      May be misread
                    </span>
                  )}
                  {g.noisy && (
                    <span
                      className="label mt-1 inline-block border border-rule px-1.5 py-0.5"
                      title="This volume's scan is hard to read, so the OCR has more mistakes. Check the print."
                    >
                      OCR · may have errors
                    </span>
                  )}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 text-sm text-muted">
            Words read from scans can be wrong.{" "}
            <a href={reportUrl(term.id, term.en, own[0]?.text)} className="underline decoration-1 underline-offset-2 hover:text-signal">
              Report a mistake
            </a>
          </p>
        </div>
      </div>

      {senses.length > 0 && (
        <section className="grid-swiss mt-16 gap-y-4">
          <div className="col-span-12 lg:col-span-2">
            <p className="label">Other subjects</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{senses.length + 1}</p>
            <p className="mt-2 text-sm text-muted">The same word, as each subject's glossary gives it.</p>
          </div>
          <div className="col-span-12 lg:col-span-10">
            <table className="w-full text-left">
              <thead className="label">
                <tr className="rule-b">
                  <th scope="col" className="w-1/3 pb-2 font-[inherit]">Subject</th>
                  <th scope="col" lang={lang} className="pb-2 font-[inherit]">
                    {langInfo?.native ?? "हिन्दी"}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-rule/15 bg-wash">
                  <td className="py-2.5 pr-4 align-baseline font-medium">
                    {term.domain.nameEn} <span className="text-xs text-muted">· this page</span>
                  </td>
                  <td lang={lang} className="py-2.5 align-baseline text-lg">
                    {own.map((t) => t.text).join(" · ") || "—"}
                  </td>
                </tr>
                {senses.map((x) => (
                  <tr key={x.id} className="border-b border-rule/15">
                    <td className="py-2.5 pr-4 align-baseline">
                      <Link href={`/term/${x.id}`} className="font-medium underline decoration-1 underline-offset-2 hover:text-signal">
                        {x.domain.nameEn}
                      </Link>
                    </td>
                    <td lang={lang} className="py-2.5 align-baseline text-lg">
                      {x.texts.join(" · ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {neighbours.length > 0 && (
        <section className="grid-swiss mt-16 gap-y-4">
          <div className="col-span-12 lg:col-span-2">
            <p className="label">Neighbourhood</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{neighbours.length}</p>
            <p className="mt-2 text-sm text-muted">
              Terms sharing an English word with “{term.en}”, or a Hindi word with its term.
            </p>
          </div>
          <div className="col-span-12 lg:col-span-10">
            <Suspense fallback={<div className="h-[440px] w-full border border-rule sm:h-[600px]" />}>
              <TermGraph data={data} lang={lang} onOpen={(nid) => navigate(`/term/${nid}`)} />
            </Suspense>
            {groups.map(([domainId, items]) => (
              <div key={domainId} className="mt-8">
                {groups.length > 1 && (
                  <p className="label rule-b pb-2">
                    {domainById.get(domainId)?.nameEn}
                    {domainId === term.domain.id ? " · this glossary" : ""} · {items.length}
                  </p>
                )}
                <ol className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
                  {items.map((n) => (
                    <li key={n.id} className="border-b border-rule/15">
                      <Link href={`/term/${n.id}`} className="group block py-2.5">
                        <span className="font-medium group-hover:text-signal">{n.en}</span>
                        {n.text && (
                          <span lang={lang} className="block text-muted">
                            {n.text}
                          </span>
                        )}
                        {n.shared.length === 0 && n.sharedHi.length > 0 && (
                          <span className="label mt-0.5 block">
                            shares <span lang={lang}>{n.sharedHi.join(", ")}</span>
                          </span>
                        )}
                      </Link>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
            {groups.length > 1 && (
              <p className="mt-6 max-w-2xl text-sm text-muted">
                CSTT made each glossary separately, so one English word can have a different Hindi term in each
                subject. Go with the one from your subject.
              </p>
            )}
          </div>
        </section>
      )}
    </article>
  );
}
