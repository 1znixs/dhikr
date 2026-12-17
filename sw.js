// Offline support: app files are served fresh when the PC is reachable and from cache when not.
const CACHE = 'dhikr-v1';
const FILES = ['./', 'index.html', 'runtime.js', 'manifest.json', 'icon-192.png', 'icon-512.png',
  'screens/Home.dc.html', 'screens/Main.dc.html', 'screens/Nav.dc.html', 'screens/Quran.dc.html',
  'screens/Scene.dc.html', 'screens/Settings.dc.html', 'screens/Tasbih.dc.html'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const local = new URL(e.request.url).origin === location.origin;
  if (local) {
    // network first so design updates show up; cache when offline
    e.respondWith(fetch(e.request).then((r) => {
      const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })));
  } else {
    // fonts: cache first
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
      const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r;
    })));
  }
});
