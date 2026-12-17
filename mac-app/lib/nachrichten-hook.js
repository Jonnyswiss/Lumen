// Wird in WhatsApp/Telegram/Threema Web in die Seite gelegt (auch von main.js bei dom-ready). Meldet Mitteilungen über die Konsole an Lumen.
module.exports = `(() => { if (window.__lumenN) return; window.__lumenN = 1;
  const melden = (t, o) => { try { console.debug('\u0001LUMEN-N' + JSON.stringify({ t: String(t || '').slice(0, 200), b: String((o && o.body) || '').slice(0, 400), g: String((o && o.tag) || '').slice(0, 100) })); } catch (e) {} };
  class N extends EventTarget {
    constructor(t, o) { super(); this.title = t; this.body = (o && o.body) || ''; this.tag = (o && o.tag) || ''; this.data = o && o.data; this.onclick = null; this.onclose = null; this.onshow = null; this.onerror = null; melden(t, o); }
    close() {}
    static get permission() { return 'granted'; }
    static requestPermission(cb) { if (typeof cb === 'function') cb('granted'); return Promise.resolve('granted'); }
  }
  try { Object.defineProperty(window, 'Notification', { value: N, configurable: true, writable: true }); } catch (e) {}
  try { if (window.ServiceWorkerRegistration) ServiceWorkerRegistration.prototype.showNotification = function (t, o) { melden(t, o); return Promise.resolve(); }; } catch (e) {}
  try { const q = navigator.permissions && navigator.permissions.query && navigator.permissions.query.bind(navigator.permissions);
    if (q) navigator.permissions.query = d => d && d.name === 'notifications' ? Promise.resolve({ state: 'granted', name: 'notifications', onchange: null, addEventListener() {}, removeEventListener() {} }) : q(d); } catch (e) {}
})();`;
