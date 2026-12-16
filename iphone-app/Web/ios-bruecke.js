// Brücke zwischen den Seiten aus der Mac-App (Tagebuch, Bibel, Notfall/Fokus) und der iPhone-App.
(() => {
  const post = (kind, cmd, arg) => window.webkit.messageHandlers.lumenui.postMessage({ kind, cmd, arg: arg === undefined ? null : arg });
  const listeners = {};
  window.lumen = {
    diary: (cmd, arg) => post('diary', cmd, arg),
    ui: (cmd, arg) => post('ui', cmd, arg),
    settings: () => Promise.resolve(null),
    on: (ch, fn) => { (listeners[ch] = listeners[ch] || []).push(fn); },
    blockedInfo: () => Promise.resolve(null)
  };
  // Startseite (wie window.lumenStart am Mac)
  window.lumenStart = {
    today: () => post('start', 'today'),
    openDiary: () => post('start', 'openDiary'),
    sos: () => post('start', 'sos')
  };
  window.__lumenEmit = (ch, data) => (listeners[ch] || []).forEach(fn => { try { fn(data); } catch (e) {} });
})();
