import { useEffect } from "react";
import { Route, Switch, useLocation } from "wouter";
import { Layout } from "./components/Layout";
import { useMeta } from "./lib/useMeta";
import { keepOffline } from "./lib/bookmarks";
import { useLang } from "./lib/prefs";
import { SearchPage } from "./pages/SearchPage";
import { TermPage } from "./pages/TermPage";
import { DomainsPage } from "./pages/DomainsPage";
import { AboutPage } from "./pages/AboutPage";
import { BrowsePage } from "./pages/BrowsePage";
import { SavedPage } from "./pages/SavedPage";
import { CheckPage } from "./pages/CheckPage";
import { ChangesPage } from "./pages/ChangesPage";

export function App() {
  const { meta, error } = useMeta();
  const [location, navigate] = useLocation();

  // "/" focuses search from anywhere
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      e.preventDefault();
      const q = document.getElementById("q") as HTMLInputElement | null;
      if (q) {
        q.focus();
        q.select();
      } else navigate("/");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location]);

  // Saved terms readable offline: fetched once the page is idle, for the current data and language.
  const [lang] = useLang();
  const version = meta?.dataVersion;
  useEffect(() => {
    if (!version) return;
    const t = setTimeout(() => void keepOffline(lang, version), 4000);
    return () => clearTimeout(t);
  }, [lang, version]);

  return (
    <Layout meta={meta}>
      {error && (
        <p role="alert" className="mt-6 border border-signal px-4 py-2 text-sm text-signal">
          Couldn't load the data ({error}).
        </p>
      )}
      <Switch>
        <Route path="/">
          <SearchPage meta={meta} />
        </Route>
        <Route path="/term/:id">{(p) => <TermPage id={Number(p.id)} meta={meta} />}</Route>
        <Route path="/domains">
          <DomainsPage meta={meta} />
        </Route>
        <Route path="/domains/:slug">{(p) => <BrowsePage slug={p.slug} meta={meta} />}</Route>
        <Route path="/check">
          <CheckPage meta={meta} />
        </Route>
        <Route path="/saved">
          <SavedPage />
        </Route>
        <Route path="/changes">
          <ChangesPage />
        </Route>
        <Route path="/about">
          <AboutPage meta={meta} />
        </Route>
        <Route>
          <div className="pt-16">
            <p className="label">404</p>
            <p className="mt-2 text-2xl">Page not found.</p>
          </div>
        </Route>
      </Switch>
    </Layout>
  );
}
