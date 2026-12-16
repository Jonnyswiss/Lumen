const { ipcRenderer, webFrame } = require('electron');
const css = require('../../chrome-erweiterung/src/content.css');
webFrame.insertCSS(css);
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
    werkzeug: n => ipcRenderer.invoke('startInfo', 'werkzeug', n)
  });
}
if (location.href.startsWith('lumen://app/blocked')) {
  require('electron').contextBridge.exposeInMainWorld('lumenBlocked', {
    info: () => ipcRenderer.invoke('blockedPage'),
    sos: () => ipcRenderer.invoke('blockedPage', 'sos'),
    diary: () => ipcRenderer.invoke('blockedPage', 'diary'),
    fokusEnde: () => ipcRenderer.invoke('fokus', 'beenden'),
    schlafPlus: () => ipcRenderer.invoke('fokus', 'schlafPlus'),
    release: (pin, mode) => ipcRenderer.invoke('blockedPage', { release: { pin: String(pin), mode: mode === 'always' ? 'always' : 'hour' } })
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
require('./yt-src.js');
window.__kfBlockPage = () => ipcRenderer.invoke('kf', { type: 'blockPage' });
function start() { require('../../chrome-erweiterung/src/content.js'); }
if (document.documentElement) start();
else new MutationObserver((m, o) => { if (document.documentElement) { o.disconnect(); start(); } }).observe(document, { childList: true });
