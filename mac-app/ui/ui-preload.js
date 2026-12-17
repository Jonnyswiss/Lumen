const { contextBridge, ipcRenderer } = require('electron');
// Lumen-Funktionen nur für Lumen-eigene Seiten, nie für fremde Webseiten
if (location.protocol === 'lumen:' && location.host === 'app') contextBridge.exposeInMainWorld('lumen', {
  ui: (cmd, arg) => ipcRenderer.invoke('ui', cmd, arg),
  status: () => ipcRenderer.invoke('status'),
  calendar: (cmd, arg) => ipcRenderer.invoke('calendar', cmd, arg),
  history: (cmd, arg) => ipcRenderer.invoke('history', cmd, arg),
  diary: (cmd, arg) => ipcRenderer.invoke('diary', cmd, arg),
  settings: (cmd, arg) => ipcRenderer.invoke('settings', cmd, arg),
  look: (cmd, arg) => ipcRenderer.invoke('look', cmd, arg),
  fokus: (cmd, arg) => ipcRenderer.invoke('fokus', cmd, arg),
  pw: (cmd, arg) => ipcRenderer.invoke('passwoerter', cmd, arg),
  profil: (cmd, arg) => ipcRenderer.invoke('profil', cmd, arg),
  umzug: (cmd, pw) => ipcRenderer.invoke('umzug', cmd, pw),
  wetter: (cmd, arg) => ipcRenderer.invoke('wetter', cmd, arg),
  mail: (cmd, arg) => ipcRenderer.invoke('mail', cmd, arg),
  karte: (cmd, arg) => ipcRenderer.invoke('karte', cmd, arg),
  timer: (cmd, arg) => ipcRenderer.invoke('timer', cmd, arg),
  aufgaben: (cmd, arg) => ipcRenderer.invoke('aufgaben', cmd, arg),
  side: cmd => ipcRenderer.invoke('side', cmd),
  uebersetzer: (cmd, arg) => ipcRenderer.invoke('uebersetzer', cmd, arg),
  werkzeuge: (cmd, arg) => ipcRenderer.invoke('werkzeuge', cmd, arg),
  nachschlagen: (cmd, arg) => ipcRenderer.invoke('nachschlagen', cmd, arg),
  dokumente: (cmd, arg) => ipcRenderer.invoke('dokumente', cmd, arg),
  programm: (cmd, arg) => ipcRenderer.invoke('programm', cmd, arg),
  schnellsuche: (cmd, arg) => ipcRenderer.invoke('schnellsuche', cmd, arg),
  on: (ch, fn) => { if (['tabs', 'locked', 'usage', 'settings-changed', 'focus-address', 'update-ready', 'bookmarks', 'downloads', 'do', 'overlay', 'diary-changed', 'risk', 'history-changed', 'update-coming', 'look-changed', 'inner', 'fokuszeit', 'timer', 'side', 'zoom', 'werbeblocker', 'nachrichten'].includes(ch)) ipcRenderer.on(ch, (e, d) => fn(d)); },
  blockedInfo: () => ipcRenderer.invoke('kf', { type: 'pageBlocked' })
});

// Lumen-Seiten (Tagebuch, Einstellungen, Kalender …) laufen im Browser-Fenster; zurück geht über den Zurück-Pfeil oben oder ⌘[ / Esc-frei
const BACK_PAGES = ['patron.html', 'sicherung.html', 'profil.html', 'werkzeuge.html', 'nachschlagen.html', 'uebersetzer.html', 'dokumente.html', 'timer.html', 'aufgaben.html', 'karte.html', 'programm.html', 'statistik.html', 'mail.html', 'wetter.html', 'passwoerter.html', 'fokuszeiten.html', 'heute.html', 'warum.html', 'darstellung.html', 'tagebuch.html', 'settings.html', 'verlauf.html', 'status.html', 'hilfe.html', 'kalender.html'];
window.addEventListener('DOMContentLoaded', () => {
  const page = location.pathname.split('/').pop();
  if (location.protocol !== 'lumen:' || !BACK_PAGES.includes(page)) return;
  window.addEventListener('keydown', ev => { if (ev.metaKey && (ev.key === '[' || ev.key === 'ArrowLeft') && !/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) { ev.preventDefault(); ipcRenderer.invoke('ui', 'closeToBrowser'); } });
});
