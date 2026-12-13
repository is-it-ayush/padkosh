import { useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import type { Meta, TermResponse } from "@viswakosh/shared";
import { fetchTerm } from "../lib/api";
import { useLang } from "../lib/prefs";
import { TermGraph } from "../components/TermGraph";

export function TermPage({ id, meta }: { id: number; meta: Meta | null }) {
  const [lang] = useLang();
  const [, navigate] = useLocation();
  const [data, setData] = useState<TermResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!meta) return;
    let live = true;
    setError(null);
    fetchTerm(id, lang, meta.dataVersion).then(
      (d) => live && setData(d),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [id, lang, meta]);

  useEffect(() => {
    if (data) document.title = `${data.term.en} — Viswakosh`;
    return () => {
      document.title = "Viswakosh — विश्वकोश";
    };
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

  const { term, neighbours } = data;
  // neighbours grouped by glossary, this term's own domain first
  const byDomain = new Map<number, typeof neighbours>();
  for (const n of neighbours) byDomain.set(n.domainId, [...(byDomain.get(n.domainId) ?? []), n]);
  const groups = [...byDomain].sort(([a], [b]) => (a === term.domain.id ? -1 : b === term.domain.id ? 1 : a - b));
  const own = term.translations.filter((t) => t.lang === lang);
  const [primary, ...rest] = own;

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
          <Link href={`/?d=${term.domain.slug}`} className="mt-1 block font-medium hover:text-signal">
            {term.domain.nameEn}
          </Link>
          <p lang="hi" className="text-muted">
            {term.domain.nameHi}
          </p>
        </div>

        <div className="col-span-12 lg:col-span-10">
          <p className="label">English</p>
          <h1 className="mt-1 text-4xl font-semibold tracking-tight break-words sm:text-6xl lg:text-display">{term.en}</h1>
          <div className="rule-t mt-8 pt-3">
            <p className="label">{langInfo?.name ?? lang}</p>
            {primary ? (
              <>
                <p lang={lang} className="mt-2 text-5xl leading-tight font-semibold text-signal sm:text-7xl">
                  {primary.text}
                </p>
                {rest.length > 0 && (
                  <p lang={lang} className="mt-3 text-2xl">
                    {rest.map((t) => t.text).join(" · ")}
                  </p>
                )}
              </>
            ) : (
              <p className="mt-2 text-xl text-muted">No {langInfo?.name ?? lang} equivalent recorded yet.</p>
            )}
          </div>

          <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-4">
            {own.map((t, i) => (
              <div key={i} className="rule-t pt-2">
                <dt className="label">Source{own.length > 1 ? ` ${i + 1}` : ""}</dt>
                <dd className="mt-1">
                  <a href={t.source.url} className="underline decoration-1 underline-offset-2 hover:text-signal">
                    {t.source.title}
                  </a>
                  {t.page && <span className="text-muted"> · p. {t.page}</span>}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {neighbours.length > 0 && (
        <section className="grid-swiss mt-16 gap-y-4">
          <div className="col-span-12 lg:col-span-2">
            <p className="label">Neighbourhood</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{neighbours.length}</p>
            <p className="mt-2 text-sm text-muted">Terms sharing a word with “{term.en}”.</p>
          </div>
          <div className="col-span-12 lg:col-span-10">
            <TermGraph data={data} lang={lang} onOpen={(nid) => navigate(`/term/${nid}`)} />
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
                      </Link>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
            {groups.length > 1 && (
              <p className="mt-6 max-w-2xl text-sm text-muted">
                Each CSTT glossary was compiled separately, so the same English word can have different standard
                equivalents in different subjects (for example, a coined Hindi word in one and a transliteration in
                another). Use the one from your subject’s glossary.
              </p>
            )}
          </div>
        </section>
      )}
    </article>
  );
}
