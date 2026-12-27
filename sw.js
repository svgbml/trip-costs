'use strict';
// Newest files first, the kept copy when there is no internet. Other tools on this website have their own copies.
const CACHE = 'trip-costs';
const FILES = ['./', 'style.css', 'cabin.woff2', 'tool.js', 'kit-text.js', 'kit.js', 'calc.js', 'example.js', 'text.js', 'app.js', 'manifest.json', 'icon-180.png', 'icon-512.png'];
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const r = await fetch(e.request.url, { cache: 'no-cache', signal: AbortSignal.timeout(5000) });
      if (r.ok) await cache.put(e.request.url, r.clone());
      return r;
    } catch { return (await cache.match(e.request.url, { ignoreSearch: true })) || (e.request.mode === 'navigate' && (await cache.match('./'))) || Response.error(); }
  })());
});
