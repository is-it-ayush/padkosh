// Offline support. Pages and the API go to the network first and fall back to the last copy, so
// a new deploy is never hidden behind the cache. Hashed /assets/ files never change, so they are
// served from the cache. Search slices are already kept in IndexedDB by the app.
const SHELL = "/";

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
      const names = await caches.keys();
      // Keep only the newest cache: the one opened last by install.
      const keep = names[names.length - 1];
      await Promise.all(names.filter((n) => n !== keep).map((n) => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

async function current() {
  const names = await caches.keys();
  return caches.open(names[names.length - 1] ?? "padkosh");
}

async function networkFirst(request, fallback) {
  const cache = await current();
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(request, response.clone());
    return response;
  } catch (err) {
    const hit = (await cache.match(request, { ignoreSearch: request.mode === "navigate" })) ?? (fallback && (await cache.match(fallback)));
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, SHELL));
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
  } else if (url.pathname.startsWith("/api/term/") || url.pathname === "/api/meta") {
    event.respondWith(networkFirst(request));
  }
});
