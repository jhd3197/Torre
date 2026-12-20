/* Cache only versioned UI assets. Games, accounts, API responses and page
   navigations always go to the server that owns the data. */
const cacheName = `torre-assets-v1:${self.registration.scope}`;
const maxAssets = 128;
const scope = new URL(self.registration.scope);

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin ||
      url.search || !url.pathname.startsWith(`${scope.pathname}assets/`) ||
      !/-[A-Za-z0-9_-]{8,}\.(js|css|woff2?|svg|webp|png|mp3|wav)$/.test(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName).catch(() => null);
    const saved = await cache?.match(request).catch(() => null);
    if (saved) return saved;
    const response = await fetch(request);
    if (cache && response.status === 200 && !response.redirected &&
        !/text\/html|application\/json/i.test(response.headers.get('Content-Type') || '') &&
        !/private|no-store/i.test(response.headers.get('Cache-Control') || '')) {
      event.waitUntil(cache.put(request, response.clone()).then(async () => {
        const keys = await cache.keys();
        await Promise.all(keys.slice(0, Math.max(0, keys.length - maxAssets)).map(key => cache.delete(key)));
      }).catch(() => {}));
    }
    return response;
  })());
});
