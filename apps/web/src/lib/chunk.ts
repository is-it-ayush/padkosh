const KEY = "pk:chunk-reload";

/**
 * Load a code-split chunk. After a deploy, a tab still running the old build asks for chunks that
 * are gone; reload once to pick up the new build instead of leaving search or the graph broken.
 * A second failure within 30 s is passed on, so a real outage never loops.
 */
export function loadChunk<T>(load: () => Promise<T>): Promise<T> {
  return load().catch((err: unknown) => {
    let last = 0;
    try {
      last = Number(sessionStorage.getItem(KEY)) || 0;
    } catch {
      /* storage blocked */
    }
    if (navigator.onLine && Date.now() - last > 30_000) {
      try {
        sessionStorage.setItem(KEY, String(Date.now()));
      } catch {
        /* storage blocked */
      }
      location.reload();
      return new Promise<T>(() => {}); // the page is going away
    }
    throw err;
  });
}
