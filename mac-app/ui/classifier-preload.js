const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('kfc', {
  onClassify: fn => ipcRenderer.on('classify', (e, job) => fn(job)),
  reply: (id, result) => ipcRenderer.send('classified', { id, result })
});
