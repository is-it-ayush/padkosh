// Offline support. Pages and the API go to the network first and fall back to the last copy, so
// a new deploy is never hidden behind the cache; a slow network gets the saved copy after 3 s. Hashed /assets/ files never change, so they are
// served from the cache. Search slices are already kept in IndexedDB by the app.
const SHELL = "/";
// Term and subject answers live in their own cache that a deploy does not clear, so saved terms
// stay readable offline after an update. The oldest go first past MAX_API.
const API = "padkosh-api";
const MAX_API = 600;

async function shellAssets() {
  const html = await (await fetch(SHELL, { cache: "no-cache" })).text();
  const found = new Set(html.match(/\/assets\/[\w.-]+\.(?:js|woff2|css)/g));
  // Lazy chunks (search engine, graph) are named inside the main scripts.
  for (const js of [...found].filter((f) => f.endsWith(".js"))) {
    const code = await (await fetch(js)).text();
    for (const m of code.matchAll(/assets\/[\w.-]+\.js/g)) found.add(`/${m[0]}`);
  }
  return { html, assets: [...found] };
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const { html, assets } = await shellAssets();
      const name = `padkosh-${assets.find((a) => /\/index-[\w-]+\.js$/.test(a)) ?? Date.now()}`;
      const cache = await caches.open(name);
      await cache.put(SHELL, new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } }));
      await cache.addAll(assets);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = (await caches.keys()).filter((n) => n !== API);
      // Keep only the newest shell cache (the one opened last by install) and the API cache.
      const keep = names[names.length - 1];
      await Promise.all(names.filter((n) => n !== keep).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

async function current() {
  const names = (await caches.keys()).filter((n) => n !== API);
  return caches.open(names[names.length - 1] ?? "padkosh");
}

async function trim(cache) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_API)).map((k) => cache.delete(k)));
}

// How long to wait for the network before showing the saved copy. The request carries on, and its
// answer replaces the saved copy for next time, so an updated term never stays stale for long.
const PATIENCE = 3000;

async function networkFirst(request, fallback, cache, capped = false) {
  const fresh = fetch(request).then((response) => {
    if (response.ok) {
      const copy = response.clone();
      // Deleted and put again, so the order of keys is the order last fetched and trim drops the oldest.
      cache
        .delete(request)
        .then(() => cache.put(request, copy))
        .then(() => capped && trim(cache))
        .catch(() => undefined);
    }
    return response;
  });
  fresh.catch(() => undefined); // a late failure after the saved copy was shown is not an error
  const saved = () =>
    cache
      .match(request, { ignoreSearch: request.mode === "navigate" })
      .then((hit) => hit ?? (fallback ? cache.match(fallback) : undefined));
  const slow = new Promise((resolve) => setTimeout(resolve, PATIENCE)).then(saved);
  try {
    // Whichever comes first: the network, or (after PATIENCE) a saved copy if there is one.
    const first = await Promise.race([fresh, slow.then((hit) => hit ?? fresh)]);
    return first;
  } catch (err) {
    const hit = await saved();
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(current().then((cache) => networkFirst(request, SHELL, cache)));
  } else if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      (async () => {
        const cache = await current();
        const hit = await cache.match(request);
        if (hit) return hit;
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
      })(),
    );
  } else if (url.pathname.startsWith("/api/term/") || url.pathname.startsWith("/api/browse/") || url.pathname === "/api/meta") {
    event.respondWith(caches.open(API).then((cache) => networkFirst(request, undefined, cache, true)));
  }
});
