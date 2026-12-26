const CACHE = "agprice-shell-v8";
const BASE = new URL("./", self.location).pathname;

const shellUrls = () => [
  BASE,
  `${BASE}manifest.webmanifest`,
  `${BASE}favicon-32.png?v=price3`,
  `${BASE}favicon-48.png?v=price3`,
  `${BASE}apple-touch-icon.png?v=price3`,
  `${BASE}icon-192.png?v=price3`,
  `${BASE}icon-512.png?v=price3`,
  `${BASE}logo-header.png`,
  `${BASE}data/meta.json`,
  `${BASE}data/regions.json`,
  `${BASE}data/price-list/msk.json`,
];

const sameOrigin = (url) => url.origin === self.location.origin;

const putIfOk = async (cache, request, response) => {
  if (response && response.ok && response.type === "basic") {
    await cache.put(request, response.clone());
  }
};

const collectAssetUrls = (text, fromUrl) => {
  const urls = [];
  for (const match of text.matchAll(/(?:src|href)=["']([^"']+)["']/g)) {
    urls.push(new URL(match[1], fromUrl).href);
  }
  for (const match of text.matchAll(/url\((['"]?)([^'")]+)\1\)/g)) {
    urls.push(new URL(match[2], fromUrl).href);
  }
  return urls;
};

const precacheApp = async () => {
  const cache = await caches.open(CACHE);
  const pending = new Set(shellUrls().map((path) => new URL(path, self.location.origin).href));

  const indexUrl = new URL(BASE, self.location.origin).href;
  try {
    const indexResponse = await fetch(indexUrl, { cache: "reload" });
    if (indexResponse.ok) {
      await cache.put(indexUrl, indexResponse.clone());
      const html = await indexResponse.text();
      for (const assetUrl of collectAssetUrls(html, indexUrl)) {
        if (sameOrigin(new URL(assetUrl))) pending.add(assetUrl);
      }
    }
  } catch {
    // Первая установка не должна ждать сеть: оболочка догрузится при открытии.
  }

  await Promise.allSettled(
    [...pending].map(async (assetUrl) => {
      const response = await fetch(assetUrl);
      if (!response.ok) return;
      await cache.put(assetUrl, response.clone());
      const type = response.headers.get("content-type") || "";
      if (!type.includes("text/css")) return;
      const css = await response.text();
      await Promise.allSettled(
        collectAssetUrls(css, assetUrl).map(async (fontUrl) => {
          if (!sameOrigin(new URL(fontUrl))) return;
          const fontResponse = await fetch(fontUrl);
          if (fontResponse.ok) await cache.put(fontUrl, fontResponse);
        })
      );
    })
  );
};

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
  void precacheApp();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (!sameOrigin(url) || url.pathname.endsWith("/sw.js")) return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached =
        (await cache.match(request)) ||
        (request.mode === "navigate" ? await cache.match(BASE) : undefined);

      const refresh = fetch(request).then(async (response) => {
        await putIfOk(cache, request, response);
        if (request.mode === "navigate" && response.ok) {
          await cache.put(BASE, response.clone());
        }
        return response;
      });

      if (cached) {
        void refresh.catch(() => {});
        return cached;
      }

      try {
        return await refresh;
      } catch (error) {
        if (cached) return cached;
        throw error;
      }
    })()
  );
});
