// Offline support: app files are served fresh when online and from cache when not.
// Bump CACHE when files should be refetched by installed apps.
const CACHE = 'dhikr-v41';
const FILES = ['./', 'index.html', 'runtime.js', 'install.js', 'push.js', 'tour.js', 'manifest.json', 'icon-192.png', 'icon-512.png', 'quran-uthmani.txt',
  'screens/Dua.dc.html', 'screens/Home.dc.html', 'screens/Main.dc.html', 'screens/Nav.dc.html', 'screens/Quran.dc.html',
  'screens/Scene.dc.html', 'screens/Settings.dc.html', 'screens/Tasbih.dc.html'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())
));

// only good responses are cached, so an error page can never replace a working file
const keep = (req, r) => { if (r && (r.ok || r.type === 'opaque')) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return r; };

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const local = new URL(e.request.url).origin === location.origin;
  if (local) {
    // network first so updates show up; cache when offline or when the server answers with an error
    e.respondWith(fetch(e.request).then((r) => {
      if (r.ok) return keep(e.request, r);
      return caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || r);
    }).catch(() => caches.match(e.request, { ignoreSearch: true })));
  } else {
    // fonts: cache first
    e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => keep(e.request, r))));
  }
});

// reminders sent by the dhikr-push server
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'ذِكر', {
    body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', dir: 'rtl', lang: 'ar', tag: d.tag || 'dhikr', data: { url: d.url || './' }
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.startsWith(self.registration.scope)) { c.navigate(url).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
