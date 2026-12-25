/* AniRift caches only public, same-origin static files. Never cache accounts,
   APIs, community content, third-party players, or video streams here. */
const CACHE = 'anirift-static-v1';
const CORE = [
  '/offline.html',
  '/brand/logo.png',
  '/brand/icon.png',
  '/brand/app-icon.png',
  '/brand/app-icon-192.png',
  '/brand/placeholder.svg',
  '/brand/inter.woff2',
  '/brand/outfit.woff2',
];
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(CORE))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('anirift-static-') && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/')
  )
    return;
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((response) => (response.status >= 500 ? caches.match('/offline.html') : response))
        .catch(() => caches.match('/offline.html')),
    );
    return;
  }
  if (!url.pathname.startsWith('/assets/') && !url.pathname.startsWith('/brand/')) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const saved = await cache.match(event.request);
      if (saved) return saved;
      const response = await fetch(event.request);
      if (response.ok) {
        await cache.put(event.request, response.clone());
        const keys = (await cache.keys()).filter((request) =>
          new URL(request.url).pathname.startsWith('/assets/'),
        );
        if (keys.length > 140)
          await Promise.all(keys.slice(0, keys.length - 140).map((key) => cache.delete(key)));
      }
      return response;
    }),
  );
});
