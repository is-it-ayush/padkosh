import { useEffect } from "react";
import { Link } from "wouter";
import { setTitle } from "../lib/boot";
import { REPO } from "../lib/social";
import { CHANGES } from "../data/changes";

export function ChangesPage() {
  useEffect(() => {
    setTitle("Data changes");
    return () => setTitle();
  }, []);
  return (
    <div className="max-w-2xl pt-10 sm:pt-16">
      <p className="label">
        <Link href="/about" className="hover:text-signal">
          ← About
        </Link>
      </p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">Data changes</h1>
      <p className="mt-3 text-lg text-muted">What changed in the data, newest first.</p>
      <ol className="mt-10 space-y-8">
        {CHANGES.map((c) => (
          <li key={c.date} className="rule-t pt-3">
            <h2 className="label">
              <time dateTime={c.date}>
                {new Date(c.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
              </time>
            </h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed marker:text-signal">
              {c.items.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <p className="mt-10 text-muted">
        Every change is in the{" "}
        <a href={`${REPO}/commits/main`} className="underline decoration-1 underline-offset-2 hover:text-signal">
          history on GitHub
        </a>
        .
      </p>
    </div>
  );
}
