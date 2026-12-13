import { Fragment, useEffect, useMemo, useState } from "react";
import { Link } from "wouter";
import type { CheckMatch, Meta } from "@padkosh/shared";
import { checkText } from "../lib/api";
import { setTitle } from "../lib/boot";
import { useLang } from "../lib/prefs";

const MAX = 20_000;
const EXAMPLE =
  "यह एल्गोरिदम डेटा को तेज़ी से सॉर्ट करता है। कैटलिस्ट मिलाने पर रिएक्शन तेज़ हो जाता है। हाइपोथीसिस को जाँचने के लिए सैटेलाइट से मिली इमेज का उपयोग किया गया।";

/** Paste text, see which words are English spelled out, and CSTT's term for each. */
export function CheckPage({ meta }: { meta: Meta | null }) {
  const [lang] = useLang();
  const langInfo = meta?.languages.find((l) => l.code === lang);
  const [text, setText] = useState("");
  const [checked, setChecked] = useState<{ text: string; matches: CheckMatch[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setTitle("Check my text");
    return () => setTitle();
  }, []);

  const run = (t: string) => {
    if (!t.trim()) return;
    setBusy(true);
    setError(null);
    checkText(t, lang).then(
      (r) => {
        setChecked({ text: t, matches: r.matches });
        setBusy(false);
      },
      (e: Error) => {
        setError(e.message);
        setBusy(false);
      },
    );
  };

  return (
    <div className="pt-10 sm:pt-16">
      <div className="grid-swiss gap-y-6">
        <div className="col-span-12 lg:col-span-2">
          <p className="label">Check</p>
        </div>
        <div className="col-span-12 lg:col-span-10">
          <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">Check my text</h1>
          <p className="mt-4 max-w-2xl text-lg text-muted">
            Paste {langInfo?.name ?? "Hindi"} from a translate app or an AI. I mark the words that are just English spelled
            out, like एल्गोरिदम, and show the standard CSTT term for each.
          </p>

          <form
            className="mt-10"
            onSubmit={(e) => {
              e.preventDefault();
              run(text);
            }}
          >
            <label htmlFor="text" className="sr-only">
              Text to check
            </label>
            <textarea
              id="text"
              lang={lang}
              value={text}
              maxLength={MAX}
              rows={7}
              onChange={(e) => setText(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) run(text);
              }}
              placeholder="यहाँ पाठ चिपकाएँ…"
              className="block w-full resize-y border-b-2 border-rule bg-transparent py-3 text-xl leading-relaxed outline-none placeholder:text-muted focus:border-signal"
            />
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
              <button
                type="submit"
                disabled={busy || !text.trim()}
                className="slab label bg-hero py-2 text-hero-k transition-opacity disabled:opacity-60 [.plain_&]:border [.plain_&]:border-rule [.plain_&]:px-4"
              >
                {busy ? "Checking…" : "Check"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setText(EXAMPLE);
                  run(EXAMPLE);
                }}
                className="label underline decoration-1 underline-offset-4 hover:text-signal"
              >
                Try an example
              </button>
              <span className="text-sm text-muted">Your text is checked on the server and not stored.</span>
            </div>
          </form>

          {error && (
            <p role="alert" className="mt-6 border border-signal px-4 py-2 text-sm text-signal">
              Couldn't check the text ({error}).
            </p>
          )}

          <div aria-live="polite">{checked && <Results text={checked.text} matches={checked.matches} lang={lang} />}</div>
        </div>
      </div>
    </div>
  );
}

function Results({ text, matches, lang }: { text: string; matches: CheckMatch[]; lang: string }) {
  const byWord = useMemo(() => new Map(matches.map((m) => [m.word, m])), [matches]);
  // Each match is a word or a phrase as it stands in the text; longest first, whole words only.
  const parts = useMemo(() => {
    if (!matches.length) return [text];
    const alt = [...byWord.keys()]
      .sort((a, b) => b.length - a.length)
      .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("|");
    return text.split(new RegExp(`(?<![\\p{L}\\p{M}])(${alt})(?![\\p{L}\\p{M}])`, "u"));
  }, [text, byWord, matches.length]);

  if (!matches.length) {
    return (
      <p className="mt-12 text-lg">
        Nothing spelled out that I recognise. <span className="text-muted">Matching is by sound, so it can miss some.</span>
      </p>
    );
  }
  return (
    <section className="mt-12">
      <p className="label">
        {matches.length} {matches.length === 1 ? "word" : "words"} to look at
      </p>
      <p lang={lang} className="mt-3 text-xl leading-loose whitespace-pre-wrap">
        {parts.map((p, i) =>
          byWord.has(p) ? (
            <mark key={i} className="bg-card px-0.5 text-card-ink underline decoration-signal decoration-2 underline-offset-4">
              {p}
            </mark>
          ) : (
            <Fragment key={i}>{p}</Fragment>
          ),
        )}
      </p>

      <div className="mt-10">
        <div className="slab label grid grid-cols-3 gap-x-4 bg-hero py-2 text-hero-k">
          <span>In your text</span>
          <span>English</span>
          <span>The real term</span>
        </div>
        <ul className="rule-t">
          {matches.map((m) => (
            <li key={m.word} className="grid grid-cols-3 items-baseline gap-x-4 border-b border-rule/15 py-3">
              {m.kind === "english" ? (
                <span className="font-medium">{m.word}</span>
              ) : (
                <s lang={lang} className="text-muted decoration-signal/70">
                  {m.word}
                </s>
              )}
              <span>{m.en}</span>
              <span>
                <Link href={`/term/${m.id}`} lang={lang} className="text-lg font-semibold text-signal hover:underline">
                  {m.terms[0]}
                </Link>
                {m.terms.length > 1 && (
                  <span lang={lang} className="block text-sm text-muted">
                    also {m.terms.slice(1).join(" · ")}
                  </span>
                )}
                <span className="block text-xs text-muted">{m.domain}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 max-w-2xl text-sm text-muted">
          Matching is by sound, so check each one. Terms are CSTT's, exactly as published; where subjects differ, the
          one most subjects use comes first.
        </p>
      </div>
    </section>
  );
}
