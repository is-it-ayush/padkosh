import { useEffect } from "react";
import { Link } from "wouter";
import { setTitle } from "../lib/boot";
import { toCsv, useBookmarks } from "../lib/bookmarks";

/** Terms saved in this browser, with a CSV download. */
export function SavedPage() {
  const { items, remove, clear } = useBookmarks();
  useEffect(() => {
    setTitle("Saved terms");
    return () => setTitle();
  }, []);

  const download = () => {
    const url = URL.createObjectURL(new Blob([toCsv(items, location.origin)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "padkosh-saved.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="pt-10 sm:pt-16">
      <div className="grid-swiss gap-y-6">
        <div className="col-span-12 lg:col-span-2">
          <p className="label">Saved</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">{items.length}</p>
        </div>
        <div className="col-span-12 lg:col-span-10">
          <h1 className="text-4xl font-semibold tracking-tight sm:text-6xl">Saved terms</h1>
          <p className="mt-4 max-w-xl text-lg text-muted">
            Kept in this browser only, and they open offline too. Download them as a spreadsheet to keep or share.
          </p>
          {items.length > 0 ? (
            <>
              <div className="mt-8 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={download}
                  className="bg-signal px-3 py-2 text-sm font-semibold text-paper transition-opacity hover:opacity-90"
                >
                  Download CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirm(`Remove all ${items.length} saved terms?`)) clear();
                  }}
                  className="border border-rule px-3 py-2 text-sm transition-colors hover:bg-ink hover:text-paper"
                >
                  Clear all
                </button>
              </div>
              <ol className="rule-t mt-8">
                {items.map((b) => (
                  <li key={b.id} className="flex items-baseline gap-4 border-b border-rule/15 py-3">
                    <Link href={`/term/${b.id}`} className="group min-w-0 flex-1">
                      <span className="font-medium group-hover:text-signal">{b.en}</span>
                      {b.text && (
                        <span lang="hi" className="ml-3 text-lg">
                          {b.text}
                        </span>
                      )}
                      <span className="block text-xs text-muted">{b.domain}</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => remove(b.id)}
                      aria-label={`Remove ${b.en}`}
                      className="label px-2 py-1 transition-colors hover:text-signal"
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p className="rule-t mt-8 pt-6 text-muted">
              Nothing saved yet. Open a term and press ☆ Save.{" "}
              <Link href="/" className="underline decoration-1 underline-offset-2 hover:text-signal">
                Search
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
