'use strict';

const scope = self.registration.scope;
const cachePrefix = 'stillpoint-shell:' + scope;
const cacheName = cachePrefix + ':v5';
const shellPaths = [
  'index.html', 'style.css', 'app.js', 'pwa.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];
const shellUrls = new Set(shellPaths.map(path => new URL(path, scope).href));
const indexUrl = new URL('index.html', scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...shellUrls].map(url => new Request(url, {cache: 'reload'})));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter(name => name.startsWith(cachePrefix + ':') && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  url.search = '';
  url.hash = '';
  const appNavigation = event.request.mode === 'navigate' &&
    (url.href === scope || url.href === indexUrl);
  const cachedUrl = appNavigation ? indexUrl : url.href;
  if (!shellUrls.has(cachedUrl)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(cachedUrl)) || fetch(event.request);
  })());
});
