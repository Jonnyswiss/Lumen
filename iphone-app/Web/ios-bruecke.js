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
    fokus: () => post('start', 'fokus')
  };
  // Seite „gesperrt“ (wie window.lumenBlocked am Mac)
  window.lumenBlocked = {
    info: () => post('blocked', 'info'),
    sos: () => post('blocked', 'sos'),
    diary: () => post('blocked', 'diary'),
    fokusEnde: () => post('blocked', 'fokusEnde'),
    release: (pin, mode) => post('blocked', 'release', { pin: String(pin), mode: mode === 'always' ? 'always' : 'hour' })
  };
  // Fenster schliessen (z. B. Ende der Einführung) = Blatt schliessen
  window.close = () => post('ui', 'closePage');
  window.__lumenEmit = (ch, data) => (listeners[ch] || []).forEach(fn => { try { fn(data); } catch (e) {} });
})();
