import type { ReactNode } from "react";
import { useEffect } from "react";
import type { Meta } from "@padkosh/shared";
import { setTitle } from "../lib/boot";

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

export function AboutPage({ meta }: { meta: Meta | null }) {
  useEffect(() => {
    setTitle("About");
    return () => setTitle();
  }, []);
  return (
    <div className="pt-10 sm:pt-16">
      <h1 className="mb-12 max-w-4xl text-4xl font-semibold tracking-tight sm:text-6xl">
        India’s standard technical terms, quick to look up.
      </h1>
      <Row n="01" title="What this is">
        <p>
          The <A href="https://cstt.education.gov.in/">Commission for Scientific and Technical Terminology</A> (CSTT)
          decides the official Hindi and regional-language words for English technical terms. Type an English term
          here and you get the standard word, the glossary it comes from, and related terms.
        </p>
      </Row>
      <Row n="02" title="Where the data comes from">
        <p>
          The {meta ? meta.totals.terms.toLocaleString("en-IN") + " " : ""}terms come from ten CSTT glossaries
          scanned on the <A href="https://archive.org/">Internet Archive</A>, from computer science to the humanities.
          Each page is rebuilt from the OCR text and cleaned up with scripts. Nothing is taken from CSTT’s own
          websites. The <A href="https://github.com/is-it-ayush/padkosh#data">full list</A> is on GitHub.
        </p>
        <p>OCR gets things wrong sometimes. Every term links to its glossary and page number, so you can check the print.</p>
      </Row>
      <Row n="03" title="Other languages">
        <p>
          CSTT publishes glossaries in all 22 scheduled languages. Only English–Hindi is here for now. The others show
          as “soon” in the language menu until their data is available.
        </p>
      </Row>
      <Row n="04" title="How search works">
        <p>
          Terms are split into small files by their first two letters. Your browser downloads a file the first time it
          needs it, keeps it, and searches it on your device. Results show up as you type, and small typos still match.
          Type in Devanagari and it searches the Hindi side instead.
        </p>
      </Row>
      <Row n="05" title="Credits">
        <p>
          Terms ©{" "}
          <A href="https://cstt.education.gov.in/">CSTT, Ministry of Education, Government of India</A>. Scans from
          the{" "}
          <A href="https://archive.org/">Internet Archive</A>
          . When in doubt, the printed glossary is the reference.
        </p>
        <p>
          Made by{" "}
          <A href="https://x.com/is_it_ayush">@is_it_ayush</A>
          . The code is on{" "}
          <A href="https://github.com/is-it-ayush/padkosh">GitHub</A>{" "}
          under the MIT licence, and issues and fixes to the data are welcome.
        </p>
      </Row>
    </div>
  );
}
