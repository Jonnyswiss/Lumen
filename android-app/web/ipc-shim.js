// Lumen für Android: Ersatz für Electrons ipcRenderer/contextBridge in den WebViews.
// Nachrichten laufen über window.__lumenPort (Android prüft die Herkunft), synchrone über __lumenSync.
(function () {
  if (window.__lumenIpc) return;
  var port = window.__lumenPort;
  var n = 1, wait = new Map(), L = {};
  function b64(u8) { var s = ''; for (var i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s); }
  function enc(v) {
    if (v instanceof ArrayBuffer) return { __ab: b64(new Uint8Array(v)) };
    if (ArrayBuffer.isView(v)) return { __ab: b64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) };
    if (Array.isArray(v)) return v.map(enc);
    if (v && typeof v === 'object' && !(v instanceof Date)) { var o = {}; for (var k in v) if (typeof v[k] !== 'function') o[k] = enc(v[k]); return o; }
    return v;
  }
  function dec(v) {
    if (v && typeof v === 'object') {
      if (typeof v.__buf === 'string') { var s = atob(v.__buf), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
      if (Array.isArray(v)) return v.map(dec);
      var o = {}; for (var k in v) o[k] = dec(v[k]); return o;
    }
    return v;
  }
  function post(o) { if (port) port.postMessage(JSON.stringify(o)); }
  if (port) port.addEventListener('message', function (e) {
    var m; try { m = JSON.parse(e.data); } catch (x) { return; }
    if (m.k === 'ar') { var a = wait.get('a' + m.id); if (a) { wait.delete('a' + m.id); a[0](m.value); } return; }
    if (m.k === 'r') { var w = wait.get(m.id); if (w) { wait.delete(m.id); if (m.error) w[1](new Error(m.error)); else w[0](dec(m.value)); } }
  });
  var ipcRenderer = {
    invoke: function (ch) { var a = [].slice.call(arguments, 1); return new Promise(function (res, rej) { var id = n++; wait.set(id, [res, rej]); post({ k: 'invoke', id: id, ch: ch, args: enc(a) }); }); },
    send: function (ch) { post({ k: 'send', ch: ch, args: enc([].slice.call(arguments, 1)) }); },
    sendSync: function (ch) {
      try { var r = window.__lumenSync.sendSync(ch, JSON.stringify(enc([].slice.call(arguments, 1)))); return r ? dec(JSON.parse(r)) : undefined; } catch (e) { return undefined; }
    },
    sendToHost: function () {}, postMessage: function () {},
    on: function (ch, fn) { (L[ch] = L[ch] || []).push(fn); return ipcRenderer; },
    once: function (ch, fn) { var g = function () { ipcRenderer.removeListener(ch, g); fn.apply(null, arguments); }; return ipcRenderer.on(ch, g); },
    addListener: function (ch, fn) { return ipcRenderer.on(ch, fn); },
    removeListener: function (ch, fn) { L[ch] = (L[ch] || []).filter(function (f) { return f !== fn; }); return ipcRenderer; },
    off: function (ch, fn) { return ipcRenderer.removeListener(ch, fn); },
    removeAllListeners: function (ch) { if (ch) delete L[ch]; else L = {}; return ipcRenderer; }
  };
  window.__lumenIpc = {
    ipcRenderer: ipcRenderer,
    emit: function (ch, args) { (L[ch] || []).slice().forEach(function (f) { try { f.apply(null, [{ sender: ipcRenderer }].concat(dec(args || []))); } catch (e) { console.error(e); } }); }
  };
  var contextBridge = { exposeInMainWorld: function (k, v) { try { Object.defineProperty(window, k, { value: v, configurable: true, writable: true }); } catch (e) { window[k] = v; } } };
  var webFrame = {
    setZoomFactor: function () {}, getZoomFactor: function () { return 1; }, setZoomLevel: function () {}, getZoomLevel: function () { return 0; },
    setVisualZoomLevelLimits: function () {},
    insertCSS: function (css) { var s = document.createElement('style'); s.textContent = css; (document.head || document.documentElement).appendChild(s); return ''; },
    executeJavaScript: function (c) { try { return Promise.resolve((0, eval)(c)); } catch (e) { return Promise.reject(e); } },
    top: null, parent: null, routingId: 1
  };
  window.__lumenRequire = function (name) { return name === 'electron' ? { ipcRenderer: ipcRenderer, contextBridge: contextBridge, webFrame: webFrame } : {}; };
  window.__lumenAndroid = function (o) { post(Object.assign({ k: 'android' }, o)); };
  // Android-Befehl mit Antwort (nur für Lumen-Seiten; Android prüft die Herkunft)
  window.lumenAndroid = function (a, arg) { return new Promise(function (res, rej) { var id = n++; wait.set('a' + id, [res, rej]); post({ k: 'android', id: id, a: a, arg: arg }); setTimeout(function () { if (wait.has('a' + id)) { wait.delete('a' + id); res(null); } }, 120000); }); };
})();
