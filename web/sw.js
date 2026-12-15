/* Service worker e-keuangan: syarat pemasangan PWA di Android.
 * Strategi "jaringan dulu": berkas aplikasi selalu diambil terbaru; salinan tersimpan hanya dipakai bila offline.
 * Permintaan API (Supabase / /api) tidak pernah disimpan agar data keuangan tidak basi. */
const CACHE = 'ekeuangan-shell-v1';
self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/') || u.pathname.endsWith('/config.js')) return;
  e.respondWith(fetch(r).then((res) => {
    if (res.ok) { const c = res.clone(); caches.open(CACHE).then((x) => x.put(r, c)); }
    return res;
  }).catch(() => caches.match(r).then((m) => m || (r.mode === 'navigate' ? caches.match('/index.html') || caches.match('/') : undefined))));
});
