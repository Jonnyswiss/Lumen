// Brücke zwischen den Seiten aus der Mac-App (Tagebuch, Bibel, Notfall/Fokus) und der iPhone-App.
(() => {
  window.lumenIOS = true;
  const post = (kind, cmd, arg) => window.webkit.messageHandlers.lumenui.postMessage({ kind, cmd, arg: arg === undefined ? null : arg });
  const listeners = {};
  // Alle Bereiche wie im Mac-Vorladeskript (ui-preload.js); unbekannte Befehle beantwortet die App mit null
  const NS = ['ui', 'calendar', 'history', 'diary', 'look', 'fokus', 'wetter', 'mail', 'karte', 'timer', 'aufgaben', 'notizen', 'side', 'uebersetzer',
    'werkzeuge', 'nachschlagen', 'dokumente', 'programm', 'schnellsuche', 'profil', 'umzug', 'haushalt', 'rechner', 'qr', 'abgleich', 'privat'];
  window.lumen = {
    settings: (cmd, arg) => post('settings', cmd, arg),
    status: () => post('status', 'get'),
    pw: () => Promise.resolve(null),
    on: (ch, fn) => { (listeners[ch] = listeners[ch] || []).push(fn); },
    blockedInfo: () => Promise.resolve(null)
  };
  for (const n of NS) window.lumen[n] = (cmd, arg) => post(n, cmd, arg);
  // Dokumente: PDF-Daten holt die Seite selbst über lumen://app/__dok/…
  window.lumen.dokumente = async (cmd, arg) => {
    const r = await post('dokumente', cmd, arg);
    if (r && r.datenUrl) r.daten = new Uint8Array(await (await fetch(r.datenUrl)).arrayBuffer());
    return r;
  };
  window.lumenLook = { look: () => post('look', 'get'), onChange: fn => window.lumen.on('look-changed', fn) };
  // Startseite (wie window.lumenStart am Mac)
  window.lumenStart = {
    today: () => post('start', 'today'),
    wetter: () => post('wetter', 'kurz'),
    wetterOpen: () => post('wetter', 'open'),
    werkzeug: n => post('start', 'werkzeug', n),
    seite: n => post('start', 'seite', n)
  };
  for (const n of ['openDiary', 'sos', 'calendar', 'look', 'heute', 'fokus', 'mail', 'statistik', 'programm', 'karte', 'symbole', 'ermutigung', 'ermutigungWeg', 'meinWort', 'nachrichten'])
    window.lumenStart[n] = () => post('start', n);
  // Seite „gesperrt“ (wie window.lumenBlocked am Mac)
  window.lumenBlocked = {
    info: () => post('blocked', 'info'),
    sos: () => post('blocked', 'sos'),
    diary: () => post('blocked', 'diary'),
    fokusEnde: () => post('blocked', 'fokusEnde'),
    schlafPlus: () => post('blocked', 'schlafPlus'),
    release: (pin, mode) => post('blocked', 'release', { pin: String(pin), mode: mode === 'always' ? 'always' : 'hour' }),
    anfrage: (art, grund, weg) => post('blocked', 'anfrage', { art: String(art || ''), grund: String(grund || '').slice(0, 200), weg: weg === 'mail' ? 'mail' : 'kopie' })
  };
  // Fenster schliessen (z. B. Ende der Einführung) = Blatt schliessen
  window.close = () => post('ui', 'closePage');
  // Standort über die App (CoreLocation) statt navigator.geolocation
  const geo = {
    getCurrentPosition(ok, fail) {
      post(location.pathname.endsWith('karte.html') ? 'karte' : 'wetter', 'pos').then(r => {
        if (r && typeof r.lat === 'number') ok({ coords: { latitude: r.lat, longitude: r.lon, accuracy: 1000 }, timestamp: Date.now() });
        else if (fail) fail({ code: (r && r.error) || 2, message: '' });
      });
    },
    watchPosition() { return 0; }, clearWatch() {}
  };
  try { Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true }); } catch (e) {}
  // Text markieren in Dokumenten: am iPhone gibt es kein «mouseup», darum nach der Auswahl nachreichen
  // Notizen am iPhone: eine Spalte nach der anderen (Ordner, Liste, Notiz) mit Zurück-Knöpfen
  if (location.pathname.endsWith('notizen.html')) {
    document.addEventListener('DOMContentLoaded', () => {
      const app = document.querySelector('.app'); if (!app) return;
      const zeige = v => { app.classList.remove('v-side', 'v-list', 'v-ed'); app.classList.add('v-' + v); };
      zeige('list');
      const knopf = (txt, v) => { const b = document.createElement('button'); b.className = 'ios-zurueck'; b.textContent = txt; b.onclick = ev => { ev.stopPropagation(); zeige(v); }; return b; };
      const einbauen = () => {
        const such = document.querySelector('#list .search'); if (such && !such.querySelector('.ios-zurueck')) such.prepend(knopf('‹ Ordner', 'side'));
        const tool = document.getElementById('tool'); if (tool && !tool.querySelector('.ios-zurueck')) tool.prepend(knopf('‹', 'list'));
      };
      einbauen(); new MutationObserver(einbauen).observe(app, { childList: true, subtree: true });
      app.addEventListener('click', ev => {
        const t = ev.target;
        if (t.closest('.ios-zurueck') || t.closest('.mehr') || t.closest('input')) return;
        if (t.closest('#side .it')) setTimeout(() => zeige('list'), 0);
        else if (t.closest('#list .n') || t.closest('#list .neu') || t.closest('.nichts button')) setTimeout(() => zeige('ed'), 0);
      }, true);
    });
  }
  if (location.pathname.endsWith('dokumente.html')) {
    let t = 0; document.addEventListener('selectionchange', () => { clearTimeout(t); t = setTimeout(() => document.dispatchEvent(new MouseEvent('mouseup')), 450); });
  }
  window.__lumenEmit = (ch, data) => (listeners[ch] || []).forEach(fn => { try { fn(data); } catch (e) {} });
})();
