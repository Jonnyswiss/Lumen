const { ipcRenderer, webFrame } = require('electron');
const css = require('../../chrome-erweiterung/src/content.css');
webFrame.insertCSS(css);
globalThis.chrome = { runtime: {
  sendMessage: (m, cb) => { ipcRenderer.invoke('kf', m).then(r => { if (m.type === 'classify' && r && r.ok) {} cb && cb(r); }, () => cb && cb(null)); },
  lastError: undefined,
  getURL: p => 'lumen://app/' + p
} };
window.__kfBlockPage = () => ipcRenderer.invoke('kf', { type: 'blockPage' });
function start() { require('../../chrome-erweiterung/src/content.js'); }
if (document.documentElement) start();
else new MutationObserver((m, o) => { if (document.documentElement) { o.disconnect(); start(); } }).observe(document, { childList: true });
