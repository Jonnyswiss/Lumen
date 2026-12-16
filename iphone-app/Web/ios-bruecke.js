// Brücke zwischen den Seiten aus der Mac-App (Tagebuch, Bibel, Notfall/Fokus) und der iPhone-App.
(() => {
  const post = (kind, cmd, arg) => window.webkit.messageHandlers.lumenui.postMessage({ kind, cmd, arg: arg === undefined ? null : arg });
  const listeners = {};
  window.lumen = {
    diary: (cmd, arg) => post('diary', cmd, arg),
    ui: (cmd, arg) => post('ui', cmd, arg),
    settings: () => Promise.resolve(null),
    history: (cmd, arg) => post('history', cmd, arg),
    status: () => post('status', 'get'),
    calendar: (cmd, arg) => post('calendar', cmd, arg),
    look: (cmd, arg) => post('look', cmd, arg),
    fokus: (cmd, arg) => post('fokus', cmd, arg),
    wetter: (cmd, arg) => post('wetter', cmd, arg),
    programm: (cmd, arg) => post('programm', cmd, arg),
    karte: (cmd, arg) => post('karte', cmd, arg),
    aufgaben: (cmd, arg) => post('aufgaben', cmd, arg),
    timer: (cmd, arg) => post('timer', cmd, arg),
    on: (ch, fn) => { (listeners[ch] = listeners[ch] || []).push(fn); },
    blockedInfo: () => Promise.resolve(null)
  };
  // Startseite (wie window.lumenStart am Mac)
  window.lumenStart = {
    today: () => post('start', 'today'),
    openDiary: () => post('start', 'openDiary'),
    sos: () => post('start', 'sos'),
    calendar: () => post('start', 'calendar'),
    look: () => post('start', 'look'),
    heute: () => post('start', 'heute'),
    fokus: () => post('start', 'fokus'),
    wetter: () => post('wetter', 'kurz'),
    wetterOpen: () => post('wetter', 'open'),
    statistik: () => post('start', 'statistik'),
    programm: () => post('start', 'programm'),
    karte: () => post('start', 'karte'),
    werkzeug: n => post('start', 'werkzeug', n)
  };
  // Seite „gesperrt“ (wie window.lumenBlocked am Mac)
  window.lumenBlocked = {
    info: () => post('blocked', 'info'),
    sos: () => post('blocked', 'sos'),
    diary: () => post('blocked', 'diary'),
    fokusEnde: () => post('blocked', 'fokusEnde'),
    schlafPlus: () => post('blocked', 'schlafPlus'),
    release: (pin, mode) => post('blocked', 'release', { pin: String(pin), mode: mode === 'always' ? 'always' : 'hour' })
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
  window.__lumenEmit = (ch, data) => (listeners[ch] || []).forEach(fn => { try { fn(data); } catch (e) {} });
})();
