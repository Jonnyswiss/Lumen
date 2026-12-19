// Offline: die wenigen Dateien des Begleiters zwischenspeichern; neue Version lädt im Hintergrund nach.
const V = 'begleiter-2';
const DATEIEN = ['./', 'index.html', 'app.js', 'kurs-daten.js', 'style.css', 'manifest.webmanifest', 'icon-192.png', 'icon-64.png', 'apple-touch-icon.png', 'fraunces-latin-wght-normal.woff2', 'nunito-latin-wght-normal.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(DATEIEN)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(V).then(async c => {
    const alt = await c.match(e.request, { ignoreSearch: true });
    const neu = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => alt);
    return alt || neu;
  }));
});
