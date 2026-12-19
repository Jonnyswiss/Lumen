// Offline: die wenigen Dateien des Begleiters zwischenspeichern; neue Version lädt im Hintergrund nach.
// Dazu Sofort-Meldungen: Lumen schickt sie verschlüsselt über den Mitteilungsdienst des Handys hierher.
importScripts('speicher.js');
const V = 'begleiter-3';
const DATEIEN = ['./', 'index.html', 'app.js', 'speicher.js', 'kurs-daten.js', 'style.css', 'manifest.webmanifest', 'icon-192.png', 'icon-64.png', 'apple-touch-icon.png', 'fraunces-latin-wght-normal.woff2', 'nunito-latin-wght-normal.woff2'];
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

// Jede Meldung muss sichtbar sein (sonst entzieht iOS die Erlaubnis). Gespeichert wird sie nur hier auf dem Handy.
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let m = null; try { m = e.data && e.data.json(); } catch {}
    if (!m || typeof m.t !== 'string') m = { t: '?', z: Date.now() };
    m = { t: String(m.t).slice(0, 20), k: String(m.k || '').slice(0, 20), d: Math.round(+m.d || 0), z: +m.z || Date.now(), g: String(m.g || '').slice(0, 30), p: String(m.p || '').slice(0, 20), an: Date.now() };
    const personen = await LumenSpeicher.lesen('personen', {});
    const n = (personen[m.p] && personen[m.p].name) || Object.values(personen)[0]?.name || 'Deine Person';
    const liste = await LumenSpeicher.lesen('meldungen', []);
    liste.unshift(m); await LumenSpeicher.schreiben('meldungen', liste.slice(0, 200));
    const leben = await LumenSpeicher.lesen('leben', {});
    leben[m.p + '|' + m.g] = { p: m.p, g: m.g, z: m.z }; await LumenSpeicher.schreiben('leben', leben);
    const tx = LumenSpeicher.text(m, n);
    const zeit = new Date(m.z).toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' });
    await self.registration.showNotification(tx.titel, { body: `${tx.text} (${zeit})`, icon: 'icon-192.png', badge: 'icon-64.png', tag: m.t === 'leben' ? 'leben-' + m.p : undefined, silent: !!tx.leise, data: { ziel: './#meldungen' } });
    for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ meldung: true });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const ziel = new URL((e.notification.data && e.notification.data.ziel) || './#meldungen', self.registration.scope).href;
    for (const c of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) { if ('focus' in c) { await c.focus(); c.navigate && c.navigate(ziel).catch(() => {}); return; } }
    await self.clients.openWindow(ziel);
  })());
});
