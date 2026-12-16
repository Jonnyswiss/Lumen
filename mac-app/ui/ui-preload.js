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
