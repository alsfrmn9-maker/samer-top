/* Samer Top S 1.7.0 — Service Worker (Network-first for API/HTML, cache-bustable static assets) */
const CACHE_PREFIX = 'samer-top-cache-';
const CACHE_NAME = `${CACHE_PREFIX}s170-20261225-001`;
const ASSET_VERSION = 's170-20261225-001';

const STATIC_ASSETS = [
  `/styles.css?v=${ASSET_VERSION}`,
  `/app.js?v=${ASSET_VERSION}`,
  `/assets/hero.jpg?v=${ASSET_VERSION}`,
  `/assets/preset60.jpg?v=${ASSET_VERSION}`,
  `/assets/preset120.jpg?v=${ASSET_VERSION}`,
  `/assets/preset_blend.jpg?v=${ASSET_VERSION}`,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key))))
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache API, SSE, SW, or HTML navigation requests
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname === '/sw.js' ||
    request.mode === 'navigate' ||
    url.pathname.endsWith('.html')
  ) {
    event.respondWith(fetch(request, { cache: 'no-store' }));
    return;
  }

  // Network-first with cache fallback for assets so updates apply immediately
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
