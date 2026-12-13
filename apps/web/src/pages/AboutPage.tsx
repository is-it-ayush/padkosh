import type { ReactNode } from "react";
import type { Meta } from "@viswakosh/shared";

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
  return (
    <div className="pt-10 sm:pt-16">
      <h1 className="mb-12 max-w-4xl text-4xl font-semibold tracking-tight sm:text-6xl">
        A fast, open index of India’s standard technical terms.
      </h1>
      <Row n="01" title="What this is">
        <p>
          The <A href="https://cstt.education.gov.in/">Commission for Scientific and Technical Terminology</A> (CSTT)
          fixes the official Hindi and regional-language equivalents for English technical terms. Viswakosh lets you
          type an English term and see its standard equivalent, by domain, with related terms around it.
        </p>
      </Row>
      <Row n="02" title="Where the data comes from">
        <p>
          The current {meta ? meta.totals.terms.toLocaleString("en-IN") : ""} terms are taken from CSTT glossaries
          digitised on the <A href="https://archive.org/details/cstt-gloassaries">Internet Archive</A>. We rebuild the
          two-column page layout from the OCR word positions, then clean it up automatically. Nothing is scraped from
          CSTT’s own servers.
        </p>
        <p>
          OCR makes mistakes. If a term looks wrong, the printed glossary (linked from each term with its page number)
          is the authority.
        </p>
      </Row>
      <Row n="03" title="More languages">
        <p>
          CSTT publishes glossaries in all 22 scheduled languages. We have asked CSTT for a structured export. Until we
          get one, only the English–Hindi glossaries are included; the other languages are listed in the picker as
          “soon”.
        </p>
      </Row>
      <Row n="04" title="How search works">
        <p>
          The index is split into small shards by the first two letters of a term. Your browser downloads a shard the
          first time you need it, keeps it, and searches it locally with prefix and typo-tolerant matching. Search keeps
          working without a network round-trip.
        </p>
      </Row>
      <Row n="05" title="Credits">
        <p>
          Terminology © CSTT, Ministry of Education, Government of India. Scans courtesy of the Internet Archive
          contributors. Code is MIT-licensed.
        </p>
      </Row>
    </div>
  );
}
