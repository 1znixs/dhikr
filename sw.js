// Offline support: app files are served fresh when online and from cache when not.
// Bump CACHE when files should be refetched by installed apps.
const CACHE = 'dhikr-v51';
const ICON_CACHE = 'dhikr-icon'; // the icon drawn in the theme's color (runtime.js); kept across versions
const FILES = ['./', 'index.html', 'runtime.js', 'install.js', 'tour.js', 'android.js', 'manifest.json', 'icon-192.png', 'icon-512.png', 'icon-shape.png', 'quran-uthmani.txt',
  'screens/Dua.dc.html', 'screens/Home.dc.html', 'screens/Main.dc.html', 'screens/Nav.dc.html', 'screens/Quran.dc.html',
  'screens/Scene.dc.html', 'screens/Settings.dc.html', 'screens/Tasbih.dc.html'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== ICON_CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())
));

// only good responses are cached, so an error page can never replace a working file
const keep = (req, r) => { if (r && (r.ok || r.type === 'opaque')) { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return r; };

// manifest.json with the theme's icons in place of the icon files, when a theme is set
async function manifest(req) {
  let r = await fetch(req).catch(() => null);
  if (r && r.ok) keep(req, r); else r = (await caches.match(req, { ignoreSearch: true })) || r || Response.error();
  try {
    const saved = r.ok && await caches.match('icon.txt', { cacheName: ICON_CACHE });
    if (!saved) return r;
    const src = await saved.text(), m = await r.clone().json();
    m.icons = ['any', 'maskable'].map((purpose) => ({ src, sizes: '512x512', type: 'image/png', purpose }));
    return new Response(JSON.stringify(m), { headers: { 'Content-Type': 'application/manifest+json' } });
  } catch (err) { return r; }
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const local = new URL(e.request.url).origin === location.origin;
  if (local && /\/manifest\.json$/.test(new URL(e.request.url).pathname)) e.respondWith(manifest(e.request));
  else if (local) {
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
