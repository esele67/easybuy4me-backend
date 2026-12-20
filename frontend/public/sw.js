/* EasyBuy4Me service worker.
   Caches the app shell and static files only. It never touches the API
   (a different domain), non-GET requests, or anything private. */

const VERSION = "v1";
const SHELL_CACHE = `eb4m-shell-${VERSION}`;
const ASSET_CACHE = `eb4m-assets-${VERSION}`;

const PRECACHE = [
  "/",
  "/offline.html",
  "/manifest.webmanifest",
  "/logo.png",
  "/favicon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

const STATIC_FILES = ["/logo.png", "/favicon.png", "/manifest.webmanifest"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) =>
        Promise.allSettled(PRECACHE.map((url) => cache.add(url)))
      )
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();

      await Promise.all(
        keys
          .filter(
            (key) =>
              key.startsWith("eb4m-") &&
              key !== SHELL_CACHE &&
              key !== ASSET_CACHE
          )
          .map((key) => caches.delete(key))
      );

      await self.clients.claim();
    })()
  );
});

// The page asks for the update once the member taps "Update".
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // API calls and third-party files go straight to the network.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api")) return;

  // Page loads: network first, so members always get the newest app.
  // Offline, fall back to the saved shell, then to the offline page.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put("/", copy));
          }
          return response;
        })
        .catch(
          async () =>
            (await caches.match("/")) ||
            (await caches.match("/offline.html")) ||
            Response.error()
        )
    );
    return;
  }

  const cacheable =
    url.pathname.startsWith("/assets/") ||
    url.pathname.startsWith("/icons/") ||
    STATIC_FILES.includes(url.pathname);

  if (!cacheable) return;

  // Static files: show the saved copy instantly, refresh it in the background.
  event.respondWith(
    caches.open(ASSET_CACHE).then(async (cache) => {
      const cached = await cache.match(request);

      const network = fetch(request)
        .then((response) => {
          if (response.ok) cache.put(request, response.clone());
          return response;
        })
        .catch(() => cached);

      return (await (cached || network)) || Response.error();
    })
  );
});