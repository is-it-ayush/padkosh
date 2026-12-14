import type { ReactNode } from "react";
import { useEffect } from "react";
import { Link } from "wouter";
import type { Meta } from "@padkosh/shared";
import { setTitle } from "../lib/boot";
import { HANDLE, REPO, tweetMe, tweetShare } from "../lib/social";
import { CHANGES } from "../data/changes";

function Row({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <section className="grid-swiss rule-t gap-y-3 py-8">
      <p className="label col-span-12 lg:col-span-2">{n}</p>
      <h2 className="col-span-12 text-2xl font-semibold tracking-tight lg:col-span-3">{title}</h2>
      <div className="col-span-12 max-w-2xl space-y-4 text-lg leading-relaxed lg:col-span-7">{children}</div>
    </section>
  );
}

const A = ({ href, children }: { href: string; children: ReactNode }) => (
  <a href={href} className="underline decoration-1 underline-offset-2 hover:text-signal">
    {children}
  </a>
);

const L = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="underline decoration-1 underline-offset-2 hover:text-signal">
    {children}
  </Link>
);

const fmt = (n: number) => n.toLocaleString("en-IN");

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div className="border-l border-rule pl-4">
      <p className="text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">{value}</p>
      <p className="label mt-1">{label}</p>
    </div>
  );
}

const button =
  "inline-flex items-center gap-2 border px-4 py-2.5 text-sm font-semibold transition-colors duration-150";

export function AboutPage({ meta }: { meta: Meta | null }) {
  useEffect(() => {
    setTitle("About");
    return () => setTitle();
  }, []);
  return (
    <div className="pt-10 sm:pt-16">
      <h1 className="max-w-4xl text-4xl font-semibold tracking-tight sm:text-6xl">
        The real Hindi term, <span className="text-signal">not a transliteration.</span>
      </h1>
      <p className="mt-6 max-w-2xl text-xl leading-relaxed text-muted">
        Ask a translate app or a chatbot for “algorithm” in Hindi and you often get <span lang="hi">एल्गोरिदम</span>:
        the English word, spelled in Devanagari. India already has a standard term,{" "}
        <span lang="hi" className="font-semibold text-ink">कलन विधि</span>, set by the government’s Commission for
        Scientific and Technical Terminology. Those terms sit in thick printed glossaries. Padkosh puts them in one
        search box, science and technology first.
      </p>

      <div className="mt-12 mb-16 grid grid-cols-2 gap-y-8 sm:grid-cols-4">
        <Stat value={meta ? fmt(meta.totals.terms) : "—"} label="English terms" />
        <Stat value={meta ? fmt(meta.totals.translations) : "—"} label="Hindi equivalents" />
        <Stat value={meta ? String(meta.domains.length) : "—"} label="Subjects" />
        <Stat value="10" label="Glossaries" />
      </div>

      <Row n="01" title="What you can do">
        <ul className="list-disc space-y-2 pl-5 marker:text-signal">
          <li>
            <strong className="font-semibold">Search</strong> in English, or in Hindi to go the other way. No Hindi
            keyboard? Type it in English letters: “kalan” finds <span lang="hi">कलन</span>. Small typos still match.
          </li>
          <li>
            <strong className="font-semibold">Check your text.</strong> Paste Hindi from a translate app or a chatbot and{" "}
            <L href="/check">Check</L> marks the English spelled out in it, with the real term for each.
          </li>
          <li>
            <strong className="font-semibold">Check the print.</strong> Every term links to its page in the scanned
            glossary.
          </li>
          <li>
            <strong className="font-semibold">Compare subjects.</strong> The same English word often has a different
            Hindi word in physics and in economics. Term pages show them side by side.
          </li>
          <li>
            <strong className="font-semibold">Browse</strong> a <L href="/domains">subject</L> A to Z, or follow the
            graph of related terms.
          </li>
          <li>
            <strong className="font-semibold">Copy or listen</strong> to a term. Listening uses your device’s own
            Hindi voice, if it has one.
          </li>
          <li>
            <strong className="font-semibold">Use it offline.</strong> Pages and searches you’ve opened, and every
            term you’ve saved, keep working without a connection, and update when you’re back online.
          </li>
          <li>
            <strong className="font-semibold">Save</strong> terms and download them as CSV from{" "}
            <L href="/saved">Saved</L>. They stay in your browser.
          </li>
        </ul>
      </Row>

      <Row n="02" title="Where the words come from">
        <p>
          The <A href="https://cstt.education.gov.in/">Commission for Scientific and Technical Terminology</A> (CSTT)
          publishes the glossaries. The ten used here were scanned and put on the{" "}
          <A href="https://archive.org/">Internet Archive</A>. I rebuild each page from the scan’s text and clean it up
          with scripts. The <A href={`${REPO}#data`}>list of glossaries</A> is on GitHub.
        </p>
        <p>
          Scans get misread. In a spot check about 29 in 30 entries were right. The three older volumes are rougher and
          are marked “OCR · may have errors”. When in doubt, trust the print, and please{" "}
          <A href={`${REPO}/issues/new`}>report a mistake</A>.
        </p>
      </Row>

      <Row n="03" title="Other languages">
        <p>
          CSTT has glossaries in all 22 scheduled languages. Only Hindi is here for now. The rest show as “soon” in the
          language menu.
        </p>
      </Row>

      <Row n="04" title="Data changes">
        <ol className="space-y-5">
          {CHANGES.map((c, i) => (
            <li key={i}>
              <p className="label">
                <time dateTime={c.date}>
                  {new Date(c.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                </time>
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-base marker:text-signal">
                {c.items.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
        <p className="text-base text-muted">
          Every change is in the <A href={`${REPO}/commits/main`}>history on GitHub</A>.
        </p>
      </Row>

      <Row n="05" title="Say hi">
        <p>Found a wrong word, want a glossary added, or just like it? Tell me on X, or share it with someone who’d use it.</p>
        <div className="flex flex-wrap gap-3">
          <a
            href={tweetMe}
            target="_blank"
            rel="noopener noreferrer"
            className={`${button} border-ink bg-ink text-paper hover:border-signal hover:bg-signal`}
          >
            Message @{HANDLE} ↗
          </a>
          <a
            href={tweetShare}
            target="_blank"
            rel="noopener noreferrer"
            className={`${button} border-rule hover:bg-ink hover:text-paper`}
          >
            Share Padkosh on X ↗
          </a>
        </div>
        <p className="text-base text-muted">
          The code is open source under MIT on <A href={REPO}>GitHub</A>. Terms © CSTT, Ministry of Education,
          Government of India.
        </p>
      </Row>
    </div>
  );
}
