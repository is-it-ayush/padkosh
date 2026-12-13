import { Link } from "wouter";
import { useEffect } from "react";
import { FIELDS, type Meta } from "@padkosh/shared";
import { setTitle } from "../lib/boot";

export function DomainsPage({ meta }: { meta: Meta | null }) {
  useEffect(() => {
    setTitle("Subject areas");
    return () => setTitle();
  }, []);
  const domains = meta?.domains ?? [];
  const max = Math.max(1, ...domains.map((d) => d.terms));
  let n = 0;
  return (
    <div className="pt-10 sm:pt-16">
      <div className="grid-swiss gap-y-6">
        <div className="col-span-12 lg:col-span-2">
          <p className="label">Domains</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">{domains.length}</p>
        </div>
        <div className="col-span-12 lg:col-span-10">
          <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">Subject areas</h1>
          <p className="mt-4 max-w-xl text-lg text-muted">
            One glossary per subject, science and technology first. CSTT has published many more.
            These are the ones available as text so far.
          </p>
          {FIELDS.map((f) => {
            const list = domains.filter((d) => d.field === f.id);
            if (!list.length) return null;
            return (
              <section key={f.id} className="mt-12">
                <h2 className="label flex justify-between">
                  <span>{f.name}</span>
                  <span className="tabular-nums">{list.reduce((a, d) => a + d.terms, 0).toLocaleString("en-IN")} terms</span>
                </h2>
                <ol className="rule-t mt-3">
                  {list.map((d) => (
                    <li key={d.slug} className="border-b border-rule/15">
                      <Link href={`/domains/${d.slug}`} className="group grid grid-cols-12 items-baseline gap-x-6 py-5">
                        <span className="col-span-1 text-xs text-muted tabular-nums">{String(++n).padStart(2, "0")}</span>
                        <span className="col-span-11 sm:col-span-5">
                          <span className="block text-2xl font-semibold tracking-tight group-hover:text-signal">{d.nameEn}</span>
                          <span lang="hi" className="text-lg text-muted">
                            {d.nameHi}
                          </span>
                        </span>
                        <span className="col-span-11 col-start-2 mt-3 flex items-center gap-4 sm:col-span-6 sm:col-start-auto sm:mt-0">
                          <span className="h-2 flex-1 bg-wash">
                            <span
                              className="block h-full bg-ink transition-colors group-hover:bg-signal"
                              style={{ width: `${(d.terms / max) * 100}%` }}
                            />
                          </span>
                          <span className="w-16 text-right tabular-nums">{d.terms.toLocaleString("en-IN")}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
