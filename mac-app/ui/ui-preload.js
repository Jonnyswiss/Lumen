const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('lumen', {
  ui: (cmd, arg) => ipcRenderer.invoke('ui', cmd, arg),
  status: () => ipcRenderer.invoke('status'),
  calendar: (cmd, arg) => ipcRenderer.invoke('calendar', cmd, arg),
  history: (cmd, arg) => ipcRenderer.invoke('history', cmd, arg),
  diary: (cmd, arg) => ipcRenderer.invoke('diary', cmd, arg),
  settings: (cmd, arg) => ipcRenderer.invoke('settings', cmd, arg),
  on: (ch, fn) => { if (['tabs', 'locked', 'usage', 'settings-changed', 'focus-address', 'update-ready', 'bookmarks', 'downloads', 'do', 'overlay', 'diary-changed', 'risk', 'history-changed', 'update-coming'].includes(ch)) ipcRenderer.on(ch, (e, d) => fn(d)); },
  blockedInfo: () => ipcRenderer.invoke('kf', { type: 'pageBlocked' })
});

// Zurück-Knopf in allen eigenen Lumen-Fenstern (Tagebuch, Einstellungen, Kalender, Verlauf …): schliesst das Fenster, zurück zum Browser
const BACK_PAGES = ['tagebuch.html', 'settings.html', 'verlauf.html', 'status.html', 'hilfe.html', 'kalender.html', 'downloads.html'];
window.addEventListener('DOMContentLoaded', () => {
  const page = location.pathname.split('/').pop();
  if (location.protocol !== 'lumen:' || !BACK_PAGES.includes(page)) return;
  const b = document.createElement('button');
  b.id = 'lumenBack'; b.type = 'button'; b.title = 'Zurück zum Browser (⌘[)';
  b.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg><span>Zurück</span>';
  b.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:2147483000;display:flex;align-items:center;gap:6px;padding:9px 16px 9px 12px;border-radius:22px;border:1px solid #e2d6bf;background:rgba(255,253,248,.96);color:#26304f;font:600 14px Nunito,-apple-system,sans-serif;box-shadow:0 4px 14px rgba(38,48,79,.14);cursor:pointer';
  b.onclick = () => ipcRenderer.invoke('ui', 'closeToBrowser');
  document.body.append(b);
  window.addEventListener('keydown', ev => { if (ev.metaKey && (ev.key === '[' || ev.key === 'ArrowLeft') && !/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) { ev.preventDefault(); ipcRenderer.invoke('ui', 'closeToBrowser'); } });
});
