import { Link } from "wouter";
import { useEffect, useState } from "react";
import { FIELDS, type Field, type Meta } from "@padkosh/shared";
import { setTitle } from "../lib/boot";

export function DomainsPage({ meta }: { meta: Meta | null }) {
  useEffect(() => {
    setTitle("Subject areas");
    return () => setTitle();
  }, []);
  // One domain open at a time; all closed to start.
  const [open, setOpen] = useState<Field | null>(null);
  const domains = meta?.domains ?? [];
  const max = Math.max(1, ...domains.map((d) => d.terms));
  const groups = FIELDS.map((f) => ({ ...f, list: domains.filter((d) => d.field === f.id) })).filter((g) => g.list.length);
  let start = 0;
  return (
    <div className="pt-10 sm:pt-16">
      <div className="grid-swiss gap-y-6">
        <div className="col-span-12 flex gap-10 lg:col-span-2 lg:flex-col lg:gap-4">
          <div>
            <p className="label">Domains</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{groups.length}</p>
          </div>
          <div>
            <p className="label">Subjects</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{domains.length}</p>
          </div>
        </div>
        <div className="col-span-12 lg:col-span-10">
          <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">Subject areas</h1>
          <p className="mt-4 max-w-xl text-lg text-muted">
            {domains.length} subjects in {groups.length} domains, science and technology first. CSTT has published many
            more. These are the ones available as text so far.
          </p>
          <div className="mt-12 flex flex-col gap-3">
            {groups.map((g) => {
              const first = start;
              start += g.list.length;
              const expanded = open === g.id;
              const panel = `domain-${g.id}`;
              return (
                <section key={g.id}>
                  <h2>
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={panel}
                      onClick={() => setOpen(expanded ? null : g.id)}
                      className="label slab flex w-full items-center justify-between gap-4 bg-band py-2 text-left text-band-ink hover:underline"
                    >
                      <span className="flex items-center gap-3">
                        <span aria-hidden className="inline-block w-3 text-center text-sm leading-none">
                          {expanded ? "−" : "+"}
                        </span>
                        {g.name}
                        <span className="font-normal">· {g.list.length} subjects</span>
                      </span>
                      <span className="tabular-nums">{g.list.reduce((a, d) => a + d.terms, 0).toLocaleString("en-IN")} terms</span>
                    </button>
                  </h2>
                  <ol id={panel} hidden={!expanded} className="rule-t">
                    {g.list.map((d, i) => (
                      <li key={d.slug} className="border-b border-rule/15">
                        <Link href={`/domains/${d.slug}`} className="group grid grid-cols-12 items-baseline gap-x-6 py-5">
                          <span className="col-span-1 text-xs text-muted tabular-nums">{String(first + i + 1).padStart(2, "0")}</span>
                          <span className="col-span-11 sm:col-span-5">
                            <span className="block text-2xl font-semibold tracking-tight group-hover:text-signal">{d.nameEn}</span>
                            <span lang="hi" className="text-lg text-muted">
                              {d.nameHi}
                            </span>
                          </span>
                          <span className="col-span-11 col-start-2 mt-3 flex items-center gap-4 sm:col-span-6 sm:col-start-auto sm:mt-0">
                            <span className="h-2 flex-1 bg-wash">
                              <span
                                className="block h-full bg-bar transition-colors group-hover:bg-bar-hover"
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
    </div>
  );
}
