import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearch as useQueryString } from "wouter";
import { FIELDS, type Meta, type PickedTerm } from "@padkosh/shared";
import { fetchPick } from "../lib/api";
import { useLang } from "../lib/prefs";
import type { Hit } from "../search/engine";
import { useSearch } from "../search/useSearch";

/**
 * What a translate app or chatbot tends to give (the English word spelled in Devanagari) next to
 * the standard CSTT term. The left column is illustrative; the right is from the glossaries.
 */
const EXAMPLES: [en: string, spelled: string, term: string][] = [
  ["algorithm", "एल्गोरिदम", "कलन विधि"],
  ["catalyst", "कैटलिस्ट", "उत्प्रेरक"],
  ["compiler", "कंपाइलर", "संकलक"],
  ["hypothesis", "हाइपोथीसिस", "परिकल्पना"],
  ["satellite", "सैटेलाइट", "उपग्रह"],
];

/** Science and technology first: they are what translate apps most often get wrong. */
const preferred = (meta: Meta | null) => new Set((meta?.domains ?? []).filter((d) => d.field !== "humanities").map((d) => d.id));

export function SearchPage({ meta }: { meta: Meta | null }) {
  const [, navigate] = useLocation();
  const qs = new URLSearchParams(useQueryString());
  const [query, setQuery] = useState(qs.get("q") ?? "");
  const domainSlugs = useMemo(() => new Set((qs.get("d") ?? "").split(",").filter(Boolean)), [qs.get("d")]);
  const [lang] = useLang();
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLOListElement>(null);

  const domainIds = useMemo(
    () => new Set((meta?.domains ?? []).filter((d) => domainSlugs.has(d.slug)).map((d) => d.id)),
    [meta, domainSlugs],
  );
  const domainById = useMemo(() => new Map((meta?.domains ?? []).map((d) => [d.id, d])), [meta]);
  const prefer = useMemo(() => preferred(meta), [meta]);
  const { hits, sounds, loading, error, normalised, mode } = useSearch(query, lang, meta?.dataVersion, domainIds, prefer);
  const langInfo = meta?.languages.find((l) => l.code === lang);

  // keep ?q= and ?d= in the URL so searches are shareable
  useEffect(() => {
    const p = new URLSearchParams();
    if (query) p.set("q", query);
    if (domainSlugs.size) p.set("d", [...domainSlugs].join(","));
    const next = p.toString();
    if (next !== new URLSearchParams(window.location.search).toString()) {
      navigate(next ? `/?${next}` : "/", { replace: true });
    }
  }, [query, domainSlugs, navigate]);

  useEffect(() => {
    setActive(0);
  }, [normalised, lang, domainIds]);

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  // one subject at a time from the menu; ?d= still accepts a comma list
  const setDomain = (slug: string) => {
    const p = new URLSearchParams();
    if (query) p.set("q", query);
    if (slug) p.set("d", slug);
    navigate(`/?${p.toString()}`, { replace: true });
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, hits.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && hits[active]) {
      navigate(`/term/${hits[active].id}`);
    } else if (e.key === "Escape") {
      setQuery("");
    }
  };

  const showResults = normalised.replace(/ /g, "").length >= 2;

  return (
    <div className="pt-10 sm:pt-16">
      <section className="grid-swiss gap-y-6">
        <div className="col-span-12 lg:col-span-2">
          <p className="label">01 — Search</p>
        </div>
        <div className="col-span-12 lg:col-span-10">
          <h1 className="mb-6 max-w-3xl text-xl leading-snug font-semibold tracking-tight text-balance sm:text-2xl">
            The real {langInfo?.name ?? "Hindi"} term, <span className="text-signal">not a transliteration.</span>
          </h1>
          <label htmlFor="q" className="sr-only">
            English or Hindi term
          </label>
          <div className="rule-b flex items-end gap-4 pb-2">
            <input
              id="q"
              ref={input}
              type="search"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={onKey}
              placeholder="Type a term"
              lang={mode === "hi" ? "hi" : "en"}
              role="combobox"
              aria-expanded={showResults && hits.length > 0}
              aria-controls="results"
              aria-activedescendant={hits[active] ? `hit-${hits[active].id}` : undefined}
              className="w-full min-w-0 bg-transparent text-3xl font-semibold tracking-tight placeholder:text-muted/50 focus:outline-none sm:text-6xl lg:text-display [&::-webkit-search-cancel-button]:hidden"
            />
            <kbd className="mb-2 hidden shrink-0 border border-rule px-1.5 text-2xs text-muted sm:block">/</kbd>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted">
            <span className="tabular-nums">
              {meta ? meta.totals.terms.toLocaleString("en-IN") : "—"} terms
            </span>
            <span>
              {mode === "hi" ? (
                <>
                  <span lang={lang} className="font-semibold text-ink">{langInfo?.native ?? "हिन्दी"}</span> → English
                </>
              ) : (
                <>
                  English → <span lang={lang} className="font-semibold text-ink">{langInfo?.native ?? "हिन्दी"}</span>
                </>
              )}
            </span>
            {mode === "en" && !query && (
              <span>
                or type <span lang="hi">हिन्दी</span>, even as “bal”
              </span>
            )}
            {meta && (
              <label className="flex items-center gap-2">
                <span className="sr-only">Subject</span>
                <select
                  value={[...domainSlugs][0] ?? ""}
                  onChange={(e) => setDomain(e.target.value)}
                  className={`max-w-56 cursor-pointer border-b bg-transparent py-0.5 pr-1 text-sm transition-colors hover:text-ink focus:outline-none focus-visible:border-signal ${
                    domainSlugs.size ? "border-signal font-semibold text-signal" : "border-rule"
                  }`}
                >
                  <option value="" className="bg-paper text-ink">All subjects</option>
                  {FIELDS.map((f) => (
                    <optgroup key={f.id} label={f.name} className="bg-paper text-ink">
                      {meta.domains
                        .filter((d) => d.field === f.id)
                        .map((d) => (
                          <option key={d.slug} value={d.slug} className="bg-paper text-ink">
                            {d.nameEn} ({d.terms.toLocaleString("en-IN")})
                          </option>
                        ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            )}
            {loading && <span className="text-signal">loading index…</span>}
            {error && <span className="text-signal">Couldn’t load: {error}</span>}
          </div>
        </div>
      </section>

      {showResults ? (
        <section aria-live="polite" className="grid-swiss mt-12">
          <div className="col-span-12 lg:col-span-2">
            <p className="label">02 — Results</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{hits.length || sounds.length}</p>
          </div>
          <div className="col-span-12 mt-4 lg:col-span-10 lg:mt-0">
            <div
              className={`rule-b label grid grid-cols-[2rem_1fr] gap-x-3 pb-2 sm:grid-cols-12 sm:gap-x-6 ${
                !hits.length && !loading && sounds.length ? "hidden" : ""
              }`}
            >
              <span className="sm:col-span-1">No.</span>
              <span className="sm:col-span-4">English</span>
              <span lang={lang} className="hidden sm:col-span-5 sm:block">
                {langInfo?.native ?? "हिन्दी"}
              </span>
              <span className="hidden sm:col-span-2 sm:block">Domain</span>
            </div>
            {hits.length === 0 && loading ? (
              // Holds the page height while the first shard loads, so the footer doesn't jump.
              <div aria-hidden className="min-h-[100svh]" />
            ) : hits.length === 0 ? (
              !sounds.length && (
                <p className="py-10 text-muted">
                  Nothing for “{query.trim()}”. Try another spelling, or clear the subject filter.
                </p>
              )
            ) : (
              <ol id="results" ref={list} role="listbox" aria-label="Results">
                {hits.map((h, i) => (
                  <li
                    key={h.id}
                    id={`hit-${h.id}`}
                    data-i={i}
                    role="option"
                    aria-selected={i === active}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => navigate(`/term/${h.id}`)}
                    className={`group relative grid cursor-pointer grid-cols-[2rem_1fr] items-baseline gap-x-3 gap-y-0.5 border-b border-rule/15 py-3 transition-colors duration-100 sm:grid-cols-12 sm:gap-x-6 sm:gap-y-0 ${
                      i === active ? "bg-wash" : ""
                    }`}
                    style={{ animationDelay: `${Math.min(i, 12) * 12}ms` }}
                  >
                    <span
                      aria-hidden
                      className={`absolute top-0 bottom-0 -left-3 w-1 bg-signal transition-opacity duration-100 ${
                        i === active ? "opacity-100" : "opacity-0"
                      }`}
                    />
                    <span className="text-xs text-muted tabular-nums sm:col-span-1">{String(i + 1).padStart(2, "0")}</span>
                    <span className="font-medium sm:col-span-4">
                      {mode === "en" ? <Highlight text={h.en} q={normalised} /> : h.en}
                    </span>
                    <span lang={lang} className="col-start-2 text-lg sm:col-span-5 sm:col-start-auto">
                      {mode === "hi" ? <Highlight text={h.tx[0]!} q={normalised} /> : h.tx[0]}
                      {h.tx.length > 1 && <span className="text-muted">, {h.tx.slice(1).join(", ")}</span>}
                    </span>
                    <span className="col-start-2 text-xs text-muted sm:col-span-2 sm:col-start-auto">
                      {domainById.get(h.domainId)?.nameEn}
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {sounds.length > 0 && (
              <Sounds hits={sounds} query={query.trim()} lang={lang} native={langInfo?.native ?? "हिन्दी"} domainName={(id) => domainById.get(id)?.nameEn} />
            )}
          </div>
        </section>
      ) : (
        <Intro meta={meta} onPick={(w) => { setQuery(w); input.current?.focus(); }} />
      )}
    </div>
  );
}

/** Terms whose words sound like what was typed in English letters ("bal" → बल). */
function Sounds({ hits, query, lang, native, domainName }: { hits: Hit[]; query: string; lang: string; native: string; domainName: (id: number) => string | undefined }) {
  return (
    <div className="mt-10">
      <p className="label rule-b pb-2">
        <span lang={lang}>{native}</span> words that sound like “{query}”
      </p>
      <ul>
        {hits.map((h) => (
          <li key={h.id} className="border-b border-rule/15">
            <Link href={`/term/${h.id}`} className="group grid grid-cols-[1fr_auto] items-baseline gap-x-6 py-3 sm:grid-cols-12">
              <span lang={lang} className="text-lg group-hover:text-signal sm:col-span-5">
                {h.tx.join(", ")}
              </span>
              <span className="font-medium sm:col-span-5">{h.en}</span>
              <span className="hidden text-xs text-muted sm:col-span-2 sm:block">{domainName(h.domainId)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Highlight({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const i = text.toLowerCase().indexOf(q);
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="bg-transparent text-signal">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

/** Today's date in India, so everyone gets the same term of the day. */
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

function Daily() {
  const [pick, setPick] = useState<PickedTerm | null>(null);
  const [daily, setDaily] = useState(true);
  useEffect(() => {
    fetchPick(today()).then(setPick, () => undefined);
  }, []);
  const another = () => {
    setDaily(false);
    fetchPick().then(setPick, () => undefined);
  };
  return (
    <div className="rule-t mt-8 min-h-[7.5rem] pt-3">
      <div className="flex items-baseline justify-between gap-4">
        <p className="label">{daily ? "Term of the day" : "Random term"}</p>
        <button type="button" onClick={another} className="label transition-colors hover:text-signal">
          Another ↻
        </button>
      </div>
      {pick && (
        <Link href={`/term/${pick.id}`} className="group mt-2 block">
          <span className="block text-xl font-semibold group-hover:text-signal">{pick.en}</span>
          <span lang="hi" className="block text-2xl text-signal">
            {pick.text}
          </span>
          <span className="text-xs text-muted">{pick.domain.nameEn}</span>
        </Link>
      )}
    </div>
  );
}

function Intro({ meta, onPick }: { meta: Meta | null; onPick: (w: string) => void }) {
  return (
    <section className="grid-swiss mt-16 gap-y-10">
      <div className="col-span-12 lg:col-span-2">
        <p className="label">02 — Index</p>
      </div>
      <div className="col-span-12 sm:col-span-6 lg:col-span-5">
        <p className="text-mega font-bold tracking-tighter tabular-nums">
          {meta ? Math.round(meta.totals.terms / 1000) : "—"}
          <span className="text-signal">k</span>
        </p>
        <p className="mt-4 max-w-sm text-lg leading-snug">
          standard scientific and technical terms, as set by the Government of India’s CSTT.
        </p>
        <Daily />
        <div className="mt-8">
          <div className="rule-b label grid grid-cols-3 gap-x-4 pb-2">
            <span>Try</span>
            <span>Spelled out</span>
            <span>The real term</span>
          </div>
          <ul>
            {EXAMPLES.map(([en, spelled, term]) => (
              <li key={en} className="border-b border-rule/15">
                <button
                  type="button"
                  onClick={() => onPick(en)}
                  className="group grid w-full grid-cols-3 items-baseline gap-x-4 py-2 text-left"
                >
                  <span className="font-medium underline decoration-1 underline-offset-4 group-hover:text-signal">{en}</span>
                  <s lang="hi" className="text-muted decoration-signal/70">
                    {spelled}
                  </s>
                  <span lang="hi" className="text-lg font-semibold text-signal">
                    {term}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="col-span-12 sm:col-span-6 lg:col-span-5">
        <p className="label rule-b pb-2">Science and technology</p>
        <ol>
          {(meta?.domains ?? [])
            .filter((d) => d.field !== "humanities")
            .sort((a, b) => b.terms - a.terms)
            .slice(0, 6)
            .map((d) => (
              <li key={d.slug} className="border-b border-rule/15">
                <Link href={`/domains/${d.slug}`} className="group flex items-baseline justify-between gap-3 py-3">
                  <span>
                    <span className="font-medium group-hover:text-signal">{d.nameEn}</span>{" "}
                    <span lang="hi" className="text-muted">
                      {d.nameHi}
                    </span>
                  </span>
                  <span className="text-muted tabular-nums">{d.terms.toLocaleString("en-IN")}</span>
                </Link>
              </li>
            ))}
        </ol>
        <Link href="/domains" className="label mt-4 inline-block hover:text-signal">
          All {meta?.domains.length ?? ""} subjects →
        </Link>
      </div>
    </section>
  );
}
