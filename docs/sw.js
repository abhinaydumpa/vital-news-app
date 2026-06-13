/* Service worker: cache-first for the app shell, network-first for the data
   so opening the app always tries to show this morning's batch. */

const CACHE = "hcnews-v8";
const SHELL = [
  "./",
  "index.html",
  "styles.css",
  "app.js",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Audio seeking uses Range requests; partial (206) responses can't go in
  // the cache, so let the browser handle them directly.
  if (event.request.headers.get("range")) return;

  // Live search is never cached: the local /api/ proxy (PubMed + Google
  // News + Gemini overview) always goes straight to the network.
  if (url.pathname.startsWith("/api/") ||
      url.hostname === "generativelanguage.googleapis.com") return;

  // Google Fonts: cache-first so the installed app renders offline.
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    event.respondWith(
      caches.match(event.request).then((hit) =>
        hit || fetch(event.request).then((resp) => {
          const copy = resp.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          return resp;
        })
      )
    );
    return;
  }

  // Today's data (batch JSON + narrated briefing): network first, fall back
  // to the cached copy offline.
  if (url.pathname.includes("/data/")) {
    event.respondWith(
      fetch(event.request)
        .then((resp) => {
          const copy = resp.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          return resp;
        })
        .catch(() => caches.match(event.request))
    );
    return;
  }

  // App shell: stale-while-revalidate — serve the cached copy instantly,
  // but fetch the latest in the background so the next load is up to date.
  event.respondWith(
    caches.match(event.request).then((hit) => {
      const refresh = fetch(event.request).then((resp) => {
        if (resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return resp;
      }).catch(() => hit);
      return hit || refresh;
    })
  );
});
