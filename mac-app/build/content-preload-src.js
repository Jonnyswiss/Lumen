const { ipcRenderer, webFrame } = require('electron');
const css = require('../../chrome-erweiterung/src/content.css');
webFrame.insertCSS(css);
require('../lib/wischen.js')(ipcRenderer); // Wischen zurück/vor und Zoom-Anzeige
// Messenger im Web (WhatsApp, Telegram, Threema): Mitteilungen gehen an Lumen statt direkt an den Mac.
// Lumen prüft den Text, zählt neue Nachrichten (Zahl oben rechts) und zeigt dann selbst die Mitteilung.
if (/^(web\.whatsapp\.com|web\.telegram\.org|web\.threema\.ch)$/.test(location.host)) webFrame.executeJavaScript(require('../lib/nachrichten-hook.js')).catch(() => {});
globalThis.chrome = { runtime: {
  sendMessage: (m, cb) => { ipcRenderer.invoke('kf', m).then(r => { if (m.type === 'classify' && r && r.ok) {} cb && cb(r); }, () => cb && cb(null)); },
  lastError: undefined,
  getURL: p => 'lumen://app/' + p
} };
// Nur die eigene Startseite bekommt die Tagesübersicht (kein Zugriff für fremde Webseiten)
if (location.href.startsWith('lumen://app/start')) {
  require('electron').contextBridge.exposeInMainWorld('lumenStart', {
    today: () => ipcRenderer.invoke('startInfo'),
    openDiary: () => ipcRenderer.invoke('startInfo', 'openDiary'),
    sos: () => ipcRenderer.invoke('startInfo', 'sos'),
    calendar: () => ipcRenderer.invoke('startInfo', 'calendar'),
    look: () => ipcRenderer.invoke('startInfo', 'look'),
    heute: () => ipcRenderer.invoke('startInfo', 'heute'),
    fokus: () => ipcRenderer.invoke('startInfo', 'fokus'),
    wetter: () => ipcRenderer.invoke('wetter', 'kurz'),
    wetterOpen: () => ipcRenderer.invoke('wetter', 'open'),
    mail: () => ipcRenderer.invoke('startInfo', 'mail'),
    statistik: () => ipcRenderer.invoke('startInfo', 'statistik'),
    programm: () => ipcRenderer.invoke('startInfo', 'programm'),
    karte: () => ipcRenderer.invoke('startInfo', 'karte'),
    werkzeug: n => ipcRenderer.invoke('startInfo', 'werkzeug', n),
    seite: n => ipcRenderer.invoke('startInfo', 'seite', n),
    symbole: () => ipcRenderer.invoke('startInfo', 'symbole'),
    ermutigung: () => ipcRenderer.invoke('startInfo', 'ermutigung'),
    ermutigungWeg: () => ipcRenderer.invoke('startInfo', 'ermutigungWeg'),
    meinWort: () => ipcRenderer.invoke('startInfo', 'meinWort'),
    nachrichten: () => ipcRenderer.invoke('startInfo', 'nachrichten')
  });
}
if (location.href.startsWith('lumen://app/blocked')) {
  require('electron').contextBridge.exposeInMainWorld('lumenBlocked', {
    info: () => ipcRenderer.invoke('blockedPage'),
    sos: () => ipcRenderer.invoke('blockedPage', 'sos'),
    diary: () => ipcRenderer.invoke('blockedPage', 'diary'),
    fokusEnde: () => ipcRenderer.invoke('fokus', 'beenden'),
    schlafPlus: () => ipcRenderer.invoke('fokus', 'schlafPlus'),
    release: (pin, mode) => ipcRenderer.invoke('blockedPage', { release: { pin: String(pin), mode: mode === 'always' ? 'always' : 'hour' } }),
    anfrage: (art, grund, weg) => ipcRenderer.invoke('blockedPage', { anfrage: { art: String(art || ''), grund: String(grund || '').slice(0, 200), weg: weg === 'mail' ? 'mail' : 'kopie' } })
  });
}
// Eigene Lumen-Seiten in Tabs (Startseite, Bibel, Sperrseite): Darstellung lesen
if (location.href.startsWith('lumen://app/')) {
  require('electron').contextBridge.exposeInMainWorld('lumenLook', {
    look: () => ipcRenderer.invoke('look', 'get'),
    onChange: fn => ipcRenderer.on('look-changed', (e, l) => fn(l))
  });
}
require('./pw-src.js');
require('./pf-src.js');
// Sprache der Seite melden (für «automatisch übersetzen»; nur der Sprachcode)
if (/^https:$/.test(location.protocol) && window.top === window) window.addEventListener('DOMContentLoaded', () => { const l = document.documentElement.lang; if (l) require('electron').ipcRenderer.send('seitensprache', l); });
require('./yt-src.js');
// Werbeblocker (Werbeflächen ausblenden) und Cookie-Banner ablehnen; Lumen entscheidet im Hauptprozess, ob er für diese Seite gilt
// Bot-Prüfungen (Turnstile, hCaptcha, reCAPTCHA) bleiben unberührt, sonst lassen sie nicht durch (19.12.)
const botPruefung = /^https:\/\/(challenges\.cloudflare\.com|([a-z0-9-]+\.)*hcaptcha\.com|www\.recaptcha\.net|www\.google\.com\/recaptcha)(\/|$)|\/cdn-cgi\/challenge-platform\//i.test(location.href);
if (/^https?:/.test(location.href) && !botPruefung) { require('@ghostery/adblocker-electron-preload'); require('./cookies-src.js'); }
// Suchfelder auf Webseiten: unpassende Begriffe gar nicht erst absenden
if (/^https?:/.test(location.href)) {
  const suchfeld = el => el && el.tagName && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(search|text|)$/i.test(el.type || ''))) && (el.type === 'search' || /such|search|query|^q$|keyword|term|find/i.test((el.name || '') + ' ' + (el.id || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.placeholder || '') + ' ' + (el.getAttribute('role') || '')) || (el.form && /search|such/i.test((el.form.action || '') + ' ' + (el.form.getAttribute('role') || ''))));
  const sperren = (e, el) => { e.preventDefault(); e.stopImmediatePropagation(); try { el.value = ''; } catch {} ipcRenderer.send('suchsperre'); };
  const pruefen = el => { const v = el && el.value; return !!v && ipcRenderer.sendSync('suchpruefung', String(v).slice(0, 300)); };
  window.addEventListener('keydown', e => { if (e.key !== 'Enter') return; const el = e.target; if (suchfeld(el) && pruefen(el)) sperren(e, el); }, true);
  window.addEventListener('submit', e => { const f = e.target; if (!f || !f.elements) return; for (const el of f.elements) if (suchfeld(el) && pruefen(el)) return sperren(e, el); }, true);
  // Während des Tippens: sobald ein unpassender Begriff dasteht, Feld leeren (keine Vorschläge dazu)
  let tt = null;
  window.addEventListener('input', e => { const el = e.target; if (!suchfeld(el)) return; clearTimeout(tt); tt = setTimeout(() => { if (pruefen(el)) { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); el.placeholder = require('./lt.js')('Dieser Suchbegriff ist gesperrt'); } }, 900); }, true);
}
window.__kfBlockPage = () => ipcRenderer.invoke('kf', { type: 'blockPage' });
function start() { require('../../chrome-erweiterung/src/content.js'); }
if (document.documentElement) start();
else new MutationObserver((m, o) => { if (document.documentElement) { o.disconnect(); start(); } }).observe(document, { childList: true });
