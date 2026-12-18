const prefix = 'yurt-sorun-gunlugu-';
const cacheName = 'yurt-sorun-gunlugu-v3';
const siteFiles = [
  './lib/etiket.js', './lib/label-svg.js', './lib/vendor/qrcode.mjs', './lib/vendor/LICENSE-qrcode.txt',
  './', './index.html', './style.css', './app.js', './lib/journal.js', './lib/petition.js',
  './lib/claude.js', './sw.js', './manifest.webmanifest', './ikon.svg', './ikon-192.png', './ikon-512.png',
];
const pendingIcons = new Set(['./ikon-192.png', './ikon-512.png']);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(siteFiles.filter(file => !pendingIcons.has(file)));
    await Promise.all(siteFiles.filter(file => pendingIcons.has(file)).map(async file => {
      const response = await fetch(file);
      if (response.ok) await cache.put(file, response);
      else if (response.status !== 404) throw new Error(`İkon yüklenemedi: ${file}`);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix) && name !== cacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      const response = await fetch(request);
      if (response.ok && response.status !== 206) {
        try { await cache.put(request, response.clone()); } catch { /* Ağ yanıtı kullanılabilir. */ }
      }
      return response;
    } catch {
      return await cache.match(request, { ignoreSearch: true }) ?? Response.error();
    }
  })());
});
