// Verbindung zwischen der App und der Bilderkennung (nsfwjs, läuft ganz auf dem iPhone).
(() => {
  let handler = null;
  const pending = [];
  window.kfc = {
    onClassify(cb) { handler = cb; pending.splice(0).forEach(cb); },
    reply(id, r) { window.webkit.messageHandlers.kfc.postMessage({ id, r }); }
  };
  window.__lumenJob = (id, b64, type) => {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const job = { id, bytes, type };
    if (handler) handler(job); else pending.push(job);
  };
})();
