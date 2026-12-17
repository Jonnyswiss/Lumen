// Cookie-Banner automatisch ablehnen («nur nötige Cookies») mit DuckDuckGo-Autoconsent (MPL-2.0).
// Läuft in der abgeschirmten Welt des Lumen-Preloads; Regeln kommen lokal aus Lumen, nichts geht ins Netz.
const { ipcRenderer } = require('electron');
const AutoConsent = require('@duckduckgo/autoconsent').default;
if (/^https?:/.test(location.href)) {
  ipcRenderer.invoke('lumen-cookies', location.href).then(r => {
    if (!r) return;
    let consent = null, rest = false;
    // Kein bekannter Hinweis abgelehnt: Cookie-Hinweis nur ausblenden (Ersatz), einmal je Seite
    const ausblenden = () => {
      if (rest || !document.documentElement) return; rest = true;
      const ids = new Set(), classes = new Set();
      for (const el of document.querySelectorAll('[id],[class]')) { if (el.id) ids.add(el.id); for (const c of el.classList) classes.add(c); if (ids.size + classes.size > 8000) break; }
      ipcRenderer.invoke('lumen-cookies-rest', location.href, { ids: [...ids], classes: [...classes] }).catch(() => {});
    };
    const send = async msg => {
      if (!msg) return;
      if (msg.type === 'init') setTimeout(() => consent && consent.receiveMessageCallback({ type: 'initResp', rules: r.rules, config: r.config }), 0);
      else if (msg.type === 'eval') {
        const result = await ipcRenderer.invoke('lumen-cookies-eval', msg.snippetId).catch(() => false);
        if (consent) consent.receiveMessageCallback({ type: 'evalResp', id: msg.id, result });
      } else if (msg.type === 'autoconsentDone') ipcRenderer.send('lumen-cookies-fertig');
      else if (msg.type === 'report' && msg.state && ['nothingDetected', 'optOutFailed'].includes(msg.state.lifecycle)) ausblenden();
    };
    consent = new AutoConsent(send);
  }).catch(() => {});
}
