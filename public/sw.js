const CACHE = "agprice-shell-v3";
const BASE = new URL("./", self.location).pathname;
const SHELL = [
  BASE,
  `${BASE}manifest.webmanifest`,
  `${BASE}favicon-32.png`,
  `${BASE}favicon-48.png`,
  `${BASE}apple-touch-icon.png`,
  `${BASE}icon-192.png`,
  `${BASE}icon-512.png`,
  `${BASE}logo.png`,
  `${BASE}logo-header.png`,
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  event.respondWith(
    fetch(event.request).catch(() =>
      caches.match(event.request).then((cached) => cached || caches.match(BASE))
    )
  );
});
