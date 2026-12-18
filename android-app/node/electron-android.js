// Lumen für Android: Nachbildung der Electron-Schnittstellen, damit die Mac-App (mac-app/main.js)
// unverändert in Node auf dem Handy läuft. Fenster und Ansichten sind echte Android-WebViews;
// die Android-Seite (Kotlin) zeigt sie an und meldet Ereignisse zurück.
'use strict';
const { EventEmitter } = require('events');
const path = require('path');
const fs = require('fs');
const bridge = require('./bridge');

const USER_DATA = process.env.LUMEN_USERDATA;
const VERSION = process.env.LUMEN_VERSION || '0.0.0';
const log = (...a) => { try { console.log('[electron]', ...a); } catch {} };

// Unbekannte Methoden tun nichts (statt abzustürzen) und werden einmal gemeldet
const gemeldet = new Set();
function weich(obj, name) {
  return new Proxy(obj, {
    get(t, p, r) {
      if (p in t || typeof p === 'symbol') return Reflect.get(t, p, r);
      if (p === 'then' || p === 'toJSON') return undefined;
      const k = name + '.' + String(p);
      if (!gemeldet.has(k)) { gemeldet.add(k); log('fehlt:', k); }
      return stumm(k);
    }
  });
}
function stumm(name) {
  const f = function () {};
  return new Proxy(f, {
    get: (t, p) => (p === 'then' || typeof p === 'symbol') ? undefined : stumm(name + '.' + String(p)),
    apply: () => undefined,
    construct: () => weich({}, 'new ' + name)
  });
}

// ---------- Lumen-Adressen ----------
const toAndroid = u => String(u || '');

// ---------- webContents ----------
const alleWc = new Map();
let nextWcId = 1;
class NavigationHistory {
  constructor(wc) { this.wc = wc; }
  canGoBack() { return !!this.wc._st.canBack; }
  canGoForward() { return !!this.wc._st.canFwd; }
  goBack() { this.wc._cmd('goBack'); }
  goForward() { this.wc._cmd('goForward'); }
  getActiveIndex() { return this.wc._st.index || 0; }
  length() { return this.wc._st.length || 1; }
  clear() { this.wc._cmd('clearHistory'); }
}
class WebContents extends EventEmitter {
  constructor(opts = {}) {
    super();
    this.setMaxListeners(100);
    this.id = nextWcId++;
    this._st = { url: '', title: '', loading: false, canBack: false, canFwd: false };
    this._destroyed = false;
    this._zoom = 1;
    this._openHandler = null;
    this.session = opts.session || session.defaultSession;
    this.navigationHistory = new NavigationHistory(this);
    this.mainFrame = weich({ url: '', frames: [], framesInSubtree: [] }, 'mainFrame');
    this._kind = opts.kind || 'view';
    this._ua = '';
    alleWc.set(this.id, this);
    const wp = opts.webPreferences || {};
    bridge.post({ t: 'wc', op: 'create', wc: this.id, kind: this._kind, preload: wp.preload ? path.basename(wp.preload) : '',
      partition: this.session._name, transparent: wp.transparent || false, owner: opts.owner || 0 });
  }
  _cmd(op, extra = {}) { if (!this._destroyed) bridge.post({ t: 'wc', op, wc: this.id, ...extra }); }
  loadURL(url) {
    url = String(url);
    this._st.url = url; this.mainFrame.url = url; this._st.loading = true;
    this._cmd('loadURL', { url: toAndroid(url) });
    return new Promise(res => { const f = () => { this.removeListener('did-fail-load', f); this.removeListener('did-finish-load', f); res(); }; this.once('did-finish-load', f); this.once('did-fail-load', f); setTimeout(f, 20000); });
  }
  loadFile(f) { return this.loadURL('file://' + f); }
  getURL() { return this._st.url || ''; }
  getTitle() { return this._st.title || ''; }
  isLoading() { return !!this._st.loading; }
  isLoadingMainFrame() { return !!this._st.loading; }
  isDestroyed() { return this._destroyed; }
  isCrashed() { return false; }
  isFocused() { return !!this._st.focused; }
  focus() { this._cmd('focus'); }
  reload() { this._cmd('reload'); }
  reloadIgnoringCache() { this._cmd('reload'); }
  stop() { this._cmd('stop'); }
  canGoBack() { return this.navigationHistory.canGoBack(); }
  canGoForward() { return this.navigationHistory.canGoForward(); }
  goBack() { this.navigationHistory.goBack(); }
  goForward() { this.navigationHistory.goForward(); }
  close() { this.destroy(); }
  destroy() {
    if (this._destroyed) return;
    this._cmd('destroy');
    this._destroyed = true; alleWc.delete(this.id);
    this.emit('destroyed');
  }
  send(channel, ...args) { this._cmd('send', { ch: channel, args: sicher(args) }); }
  executeJavaScript(code) {
    if (this._destroyed) return Promise.reject(new Error('zerstört'));
    return bridge.request({ t: 'wc', op: 'exec', wc: this.id, code: String(code) }, 30000).then(r => {
      if (r && r.error) throw new Error(r.error);
      return r ? r.value : undefined;
    });
  }
  insertCSS(css) { this._cmd('insertCSS', { css: String(css) }); return Promise.resolve(String(Math.random())); }
  removeInsertedCSS() { return Promise.resolve(); }
  setWindowOpenHandler(fn) { this._openHandler = fn; }
  setUserAgent(ua) { this._ua = ua; this._cmd('setUserAgent', { ua }); }
  getUserAgent() { return this._ua || this.session.getUserAgent(); }
  getZoomFactor() { return this._zoom; }
  setZoomFactor(z) { this._zoom = z; this._cmd('setZoom', { zoom: z }); }
  getZoomLevel() { return Math.log(this._zoom) / Math.log(1.2); }
  setZoomLevel(l) { this.setZoomFactor(Math.pow(1.2, l)); }
  setVisualZoomLevelLimits() { return Promise.resolve(); }
  setBackgroundThrottling() {}
  setAudioMuted(m) { this._cmd('mute', { m: !!m }); }
  isAudioMuted() { return false; }
  isCurrentlyAudible() { return false; }
  getOSProcessId() { return 0; }
  getProcessId() { return 0; }
  print() { this._cmd('print'); }
  downloadURL(url) { this._cmd('download', { url: String(url) }); }
  copy() { this._cmd('edit', { a: 'copy' }); }
  cut() { this._cmd('edit', { a: 'cut' }); }
  paste() { this._cmd('edit', { a: 'paste' }); }
  selectAll() { this._cmd('edit', { a: 'selectAll' }); }
  undo() {} redo() {} delete() {}
  insertText(t) { this._cmd('insertText', { text: String(t) }); return Promise.resolve(); }
  replaceMisspelling() {}
  copyImageAt() {}
  findInPage(text) { this._cmd('find', { text: String(text) }); return 1; }
  stopFindInPage() { this._cmd('find', { text: '' }); }
  capturePage() { return Promise.resolve(nativeImage.createEmpty()); }
  openDevTools() {} closeDevTools() {} isDevToolsOpened() { return false; }
  setIgnoreMenuShortcuts() {}
  invalidate() {}
  getType() { return this._kind === 'window' ? 'window' : 'browserView'; }
  get hostWebContents() { return null; }
}
function wcWeich(opts) { return weich(new WebContents(opts), 'webContents'); }
function wcById(id) { return alleWc.get(id) || null; }

// ---------- Ansichten und Fenster ----------
const alleFenster = new Set();
class View extends EventEmitter {
  constructor(opts = {}, owner) {
    super();
    const wp = opts.webPreferences || {};
    const ses = wp.session || (wp.partition ? session.fromPartition(wp.partition) : session.defaultSession);
    this.webContents = wcWeich({ webPreferences: wp, session: ses, kind: 'view' });
    this._wcId = this.webContents.id;
    this._visible = true;
    this._bounds = { x: 0, y: 0, width: 0, height: 0 };
    this.children = [];
  }
  setBounds(b) { this._bounds = { ...b }; bridge.post({ t: 'wc', op: 'bounds', wc: this._wcId, b }); }
  getBounds() { return { ...this._bounds }; }
  setVisible(v) { this._visible = !!v; bridge.post({ t: 'wc', op: 'visible', wc: this._wcId, v: !!v }); }
  getVisible() { return this._visible; }
  setBackgroundColor(c) { bridge.post({ t: 'wc', op: 'bg', wc: this._wcId, c: String(c) }); }
  setBorderRadius() {}
  addChildView(v) { this.children = this.children.filter(x => x !== v).concat(v); }
  removeChildView(v) { this.children = this.children.filter(x => x !== v); }
}
class ContentView {
  constructor(win) { this.win = win; this.children = []; }
  addChildView(v) {
    this.children = this.children.filter(x => x !== v).concat(v);
    bridge.post({ t: 'wc', op: 'attach', wc: v._wcId, win: this.win.webContents.id, order: this.children.map(x => x._wcId) });
  }
  removeChildView(v) {
    this.children = this.children.filter(x => x !== v);
    bridge.post({ t: 'wc', op: 'detach', wc: v._wcId });
  }
}
let fensterGroesse = { width: 400, height: 800 };
class BrowserWindow extends EventEmitter {
  constructor(opts = {}) {
    super();
    const wp = opts.webPreferences || {};
    const ses = wp.session || (wp.partition ? session.fromPartition(wp.partition) : session.defaultSession);
    this._shown = opts.show !== false;
    this.webContents = wcWeich({ webPreferences: wp, session: ses, kind: this._shown ? 'window' : 'hidden' });
    this.id = this.webContents.id;
    this.contentView = new ContentView(this);
    this._destroyed = false;
    alleFenster.add(this);
    this.webContents.on('destroyed', () => this._zu());
  }
  _zu() { if (this._destroyed) return; this._destroyed = true; alleFenster.delete(this); this.emit('closed'); }
  loadURL(u) { return this.webContents.loadURL(u); }
  loadFile(f) { return this.webContents.loadFile(f); }
  isDestroyed() { return this._destroyed; }
  close() { if (this._destroyed) return; const ev = { preventDefault() { this.d = true; } }; this.emit('close', ev); if (ev.d) return; this.webContents.destroy(); this._zu(); }
  destroy() { this.webContents.destroy(); this._zu(); }
  show() { this._shown = true; bridge.post({ t: 'wc', op: 'show', wc: this.id }); this.emit('show'); }
  showInactive() { this.show(); }
  hide() { this._shown = false; bridge.post({ t: 'wc', op: 'hide', wc: this.id }); }
  focus() { bridge.post({ t: 'wc', op: 'show', wc: this.id }); }
  blur() {}
  isVisible() { return this._shown; }
  isFocused() { return this._shown; }
  isMinimized() { return false; } isMaximized() { return true; } isFullScreen() { return false; }
  minimize() {} maximize() {} unmaximize() {} restore() {} setFullScreen() {} center() {}
  getContentSize() { return [fensterGroesse.width, fensterGroesse.height]; }
  getSize() { return this.getContentSize(); }
  getBounds() { return { x: 0, y: 0, ...fensterGroesse }; }
  getContentBounds() { return this.getBounds(); }
  setBounds() {} setSize() {} setContentSize() {} setPosition() {} setMinimumSize() {}
  setTitle(t) { this._title = t; } getTitle() { return this._title || 'Lumen'; }
  setMenuBarVisibility() {} setAutoHideMenuBar() {} setMenu() {} removeMenu() {}
  setAlwaysOnTop() {} setVisibleOnAllWorkspaces() {} setWindowButtonVisibility() {} setBackgroundColor() {}
  setProgressBar() {} flashFrame() {} setSkipTaskbar() {} setClosable() {} setMovable() {} setResizable() {}
  static getAllWindows() { return [...alleFenster].filter(w => !w._destroyed); }
  static getFocusedWindow() { return BrowserWindow.getAllWindows().find(w => w._shown) || null; }
  static fromWebContents(wc) { return BrowserWindow.getAllWindows().find(w => w.webContents === wc || w.webContents.id === (wc && wc.id)) || null; }
  static fromId(id) { return BrowserWindow.getAllWindows().find(w => w.id === id) || null; }
}
function fensterWeich(opts) { return weich(new BrowserWindow(opts), 'BrowserWindow'); }
const BrowserWindowKlasse = new Proxy(BrowserWindow, { construct: (t, a) => fensterWeich(a[0]) });
const WebContentsViewKlasse = new Proxy(View, { construct: (t, a) => weich(new View(a[0]), 'WebContentsView') });

// ---------- Sitzungen ----------
const sitzungen = new Map();
class Session extends EventEmitter {
  constructor(name) {
    super();
    this._name = name;
    this._ua = 'Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
    this._hooks = {};
    this._protocols = {};
    this._perm = null; this._permCheck = null;
    const self = this;
    this.webRequest = weich({
      onBeforeRequest(f, fn) { self._hooks.before = typeof f === 'function' ? f : fn; },
      onBeforeSendHeaders(f, fn) { self._hooks.headers = typeof f === 'function' ? f : fn; },
      onHeadersReceived(f, fn) { self._hooks.received = typeof f === 'function' ? f : fn; },
      onCompleted() {}, onErrorOccurred() {}, onResponseStarted() {}, onBeforeRedirect() {}, onSendHeaders() {}
    }, 'webRequest');
    this.protocol = weich({
      handle(scheme, fn) { self._protocols[scheme] = fn; },
      unhandle(scheme) { delete self._protocols[scheme]; },
      isProtocolHandled(scheme) { return !!self._protocols[scheme]; },
      registerFileProtocol() {}, registerStringProtocol() {}, registerBufferProtocol() {}
    }, 'protocol');
    this.cookies = weich({
      get: () => Promise.resolve([]), set: c => { bridge.post({ t: 'cookie', op: 'set', c: sicher(c) }); return Promise.resolve(); },
      remove: (url, name) => { bridge.post({ t: 'cookie', op: 'remove', url, name }); return Promise.resolve(); }, flushStore: () => Promise.resolve(), on() {}
    }, 'cookies');
  }
  getUserAgent() { return this._ua; }
  setUserAgent(ua) { this._ua = ua; }
  setPermissionRequestHandler(fn) { this._perm = fn; }
  setPermissionCheckHandler(fn) { this._permCheck = fn; }
  setDevicePermissionHandler() {}
  setSpellCheckerEnabled() {} setSpellCheckerLanguages() {}
  setPreloads() {} getPreloads() { return []; } registerPreloadScript() {}
  clearStorageData() { bridge.post({ t: 'session', op: 'clearStorage', name: this._name }); return Promise.resolve(); }
  clearCache() { bridge.post({ t: 'session', op: 'clearCache', name: this._name }); return Promise.resolve(); }
  clearHostResolverCache() { return Promise.resolve(); }
  flushStorageData() {}
  setProxy() { return Promise.resolve(); }
  resolveProxy() { return Promise.resolve('DIRECT'); }
  getCacheSize() { return Promise.resolve(0); }
  setDownloadPath() {}
  fetch(url, opts = {}) { return fetch(url, { ...opts, headers: { 'User-Agent': this._ua, ...(opts.headers || {}) } }); }
  static fromPartition(name) {
    if (!sitzungen.has(name)) sitzungen.set(name, weich(new Session(name), 'session'));
    return sitzungen.get(name);
  }
}
const session = {
  get defaultSession() { return Session.fromPartition(''); },
  fromPartition: n => Session.fromPartition(n),
  fromPath: n => Session.fromPartition(n)
};

// ---------- app ----------
let bereit = null;
const bereitPromise = new Promise(r => { bereit = r; });
const appObj = new EventEmitter();
Object.assign(appObj, {
  isPackaged: true,
  name: 'Lumen',
  commandLine: { hasSwitch: () => false, getSwitchValue: () => '', appendSwitch() {}, appendArgument() {} },
  getPath: n => {
    const p = { userData: USER_DATA, appData: USER_DATA, home: USER_DATA, temp: path.join(USER_DATA, '..', 'cache'), downloads: path.join(USER_DATA, 'Downloads'), documents: path.join(USER_DATA, 'Dokumente'), desktop: path.join(USER_DATA, 'Downloads'), exe: '/lumen', logs: path.join(USER_DATA, 'logs'), pictures: path.join(USER_DATA, 'Downloads'), music: path.join(USER_DATA, 'Downloads'), videos: path.join(USER_DATA, 'Downloads'), sessionData: USER_DATA }[n] || USER_DATA;
    try { fs.mkdirSync(p, { recursive: true }); } catch {}
    return p;
  },
  getAppPath: () => process.env.LUMEN_MAC,
  getVersion: () => VERSION,
  getName: () => 'Lumen',
  getLocale: () => 'de-CH',
  getSystemLocale: () => 'de-CH',
  getPreferredSystemLanguages: () => ['de-CH'],
  whenReady: () => bereitPromise,
  isReady: () => istBereit,
  quit: () => bridge.post({ t: 'app', op: 'quit' }),
  exit: () => bridge.post({ t: 'app', op: 'quit' }),
  relaunch: () => bridge.post({ t: 'app', op: 'relaunch' }),
  focus: () => bridge.post({ t: 'app', op: 'focus' }),
  hide() {}, show() {},
  setAsDefaultProtocolClient: () => false,
  isDefaultProtocolClient: () => true,
  removeAsDefaultProtocolClient: () => false,
  setBadgeCount: () => true,
  getBadgeCount: () => 0,
  setLoginItemSettings() {}, getLoginItemSettings: () => ({ openAtLogin: false }),
  getFileIcon: () => Promise.resolve(nativeImage.createEmpty()),
  requestSingleInstanceLock: () => true,
  setAppUserModelId() {}, disableHardwareAcceleration() {}, enableSandbox() {},
  showEmojiPanel() {}, setAboutPanelOptions() {},
  dock: weich({ hide() {}, show() {}, setBadge() {}, bounce() {}, setIcon() {} }, 'dock')
});
let istBereit = false;
const app = weich(appObj, 'app');

// ---------- ipcMain ----------
const handlers = new Map();
const ipcMainObj = new EventEmitter();
ipcMainObj.setMaxListeners(200);
Object.assign(ipcMainObj, {
  handle: (ch, fn) => handlers.set(ch, fn),
  handleOnce: (ch, fn) => handlers.set(ch, async (...a) => { handlers.delete(ch); return fn(...a); }),
  removeHandler: ch => handlers.delete(ch)
});
const ipcMain = ipcMainObj;

// ---------- weitere Module ----------
const nativeImage = {
  createEmpty: () => weich({ isEmpty: () => true, toDataURL: () => '', toPNG: () => Buffer.alloc(0), resize() { return this; }, getSize: () => ({ width: 0, height: 0 }) }, 'nativeImage'),
  createFromPath: () => nativeImage.createEmpty(),
  createFromBuffer: b => weich({ isEmpty: () => !b || !b.length, toDataURL: () => 'data:image/png;base64,' + Buffer.from(b || []).toString('base64'), toPNG: () => b, resize() { return this; }, getSize: () => ({ width: 0, height: 0 }) }, 'nativeImage'),
  createFromDataURL: d => nativeImage.createFromBuffer(Buffer.from(String(d).split(',')[1] || '', 'base64'))
};
const shell = weich({
  openExternal: url => { bridge.post({ t: 'shell', op: 'openExternal', url: String(url) }); return Promise.resolve(); },
  openPath: p => { bridge.post({ t: 'shell', op: 'openPath', path: String(p) }); return Promise.resolve(''); },
  showItemInFolder: p => bridge.post({ t: 'shell', op: 'openPath', path: String(p) }),
  trashItem: p => { try { fs.rmSync(p, { recursive: true, force: true }); } catch {} return Promise.resolve(); },
  beep() {}
}, 'shell');
let zwischenablage = '';
const clipboard = weich({
  writeText: t => { zwischenablage = String(t); bridge.post({ t: 'clipboard', text: zwischenablage }); },
  readText: () => zwischenablage,
  clear: () => { zwischenablage = ''; bridge.post({ t: 'clipboard', text: '' }); },
  writeImage() {}, readImage: () => nativeImage.createEmpty(), availableFormats: () => ['text/plain']
}, 'clipboard');
class Notification extends EventEmitter {
  constructor(o = {}) { super(); this.o = o; this.id = Math.random().toString(36).slice(2); }
  show() { bridge.post({ t: 'notify', id: this.id, title: String(this.o.title || 'Lumen'), body: String(this.o.body || ''), silent: !!this.o.silent }); offeneMitteilungen.set(this.id, this); }
  close() { bridge.post({ t: 'notify', op: 'close', id: this.id }); }
  static isSupported() { return true; }
}
const offeneMitteilungen = new Map();
const Menu = weich({
  buildFromTemplate: tpl => weich({ items: tpl || [], popup() { menuZeigen(tpl); }, closePopup() {}, append() {}, insert() {} }, 'menu'),
  setApplicationMenu() {}, getApplicationMenu: () => null
}, 'Menu');
// Kontextmenüs: als Liste zum Antippen auf Android
const offeneMenues = new Map();
function menuZeigen(tpl) {
  const id = Math.random().toString(36).slice(2);
  const flach = [];
  const geh = (items, prefix) => { for (const it of items || []) { if (!it || it.type === 'separator' || it.visible === false) continue; if (it.submenu) geh(it.submenu, (prefix ? prefix + ' › ' : '') + (it.label || '')); else if (it.label) flach.push({ label: (prefix ? prefix + ' › ' : '') + it.label, enabled: it.enabled !== false, checked: it.type === 'checkbox' || it.type === 'radio' ? !!it.checked : null, it }); } };
  geh(tpl, '');
  offeneMenues.set(id, flach);
  bridge.post({ t: 'menu', id, items: flach.map(x => ({ label: x.label, enabled: x.enabled, checked: x.checked })) });
}
function menuGewaehlt(id, i) {
  const l = offeneMenues.get(id); offeneMenues.delete(id);
  const x = l && l[i]; if (!x || !x.enabled || typeof x.it.click !== 'function') return;
  const it = x.it; if (x.checked !== null) it.checked = !it.checked;
  try { it.click(it, BrowserWindow.getFocusedWindow(), {}); } catch (e) { log('menu', e); }
}
const dialog = weich({
  showMessageBox: (w, o) => frageDialog(o || w),
  showMessageBoxSync: () => 0,
  showOpenDialog: (w, o) => bridge.request({ t: 'dialog', op: 'open', o: sicher(o || w) }, 600000).then(r => r || { canceled: true, filePaths: [] }),
  showSaveDialog: (w, o) => bridge.request({ t: 'dialog', op: 'save', o: sicher(o || w) }, 600000).then(r => r || { canceled: true }),
  showErrorBox: (t, c) => frageDialog({ message: t, detail: c, buttons: ['OK'] })
}, 'dialog');
function frageDialog(o) {
  return bridge.request({ t: 'dialog', op: 'message', o: { message: o.message || '', detail: o.detail || '', buttons: o.buttons || ['OK'], cancelId: o.cancelId } }, 600000)
    .then(r => ({ response: r && Number.isInteger(r.response) ? r.response : (o.cancelId ?? 0), checkboxChecked: false }));
}
// Daten verschlüsseln: der Schlüssel liegt im Android-Keystore; Android gibt ihn beim Start nur an diesen Prozess
const crypto = require('crypto');
const SAFE_KEY = Buffer.from(process.env.LUMEN_SAFE_KEY || '', 'hex');
const safeStorage = weich({
  isEncryptionAvailable: () => SAFE_KEY.length === 32,
  encryptString: t => {
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', SAFE_KEY, iv);
    const enc = Buffer.concat([c.update(String(t), 'utf8'), c.final()]);
    return Buffer.concat([Buffer.from('LA1'), iv, c.getAuthTag(), enc]);
  },
  decryptString: b => {
    b = Buffer.from(b); if (b.slice(0, 3).toString() !== 'LA1') throw new Error('Unbekanntes Format');
    const d = crypto.createDecipheriv('aes-256-gcm', SAFE_KEY, b.slice(3, 15)); d.setAuthTag(b.slice(15, 31));
    return Buffer.concat([d.update(b.slice(31)), d.final()]).toString('utf8');
  },
  getSelectedStorageBackend: () => 'android'
}, 'safeStorage');
const systemPreferences = weich({
  canPromptTouchID: () => true,
  promptTouchID: reason => bridge.request({ t: 'biometric', reason: String(reason || '') }, 120000).then(r => { if (!r || !r.ok) throw new Error('abgebrochen'); }),
  getMediaAccessStatus: () => 'granted', askForMediaAccess: () => Promise.resolve(true),
  isTrustedAccessibilityClient: () => true, getUserDefault: () => '', subscribeNotification: () => 0, unsubscribeNotification() {},
  getAccentColor: () => 'a8781fff', getColor: () => '#000000', isDarkMode: () => false, getEffectiveAppearance: () => 'light'
}, 'systemPreferences');
const screen = weich({
  getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, ...fensterGroesse }, bounds: { x: 0, y: 0, ...fensterGroesse }, size: fensterGroesse, workAreaSize: fensterGroesse, scaleFactor: 2 }),
  getAllDisplays: () => [screen.getPrimaryDisplay()],
  getDisplayNearestPoint: () => screen.getPrimaryDisplay(),
  getDisplayMatching: () => screen.getPrimaryDisplay(),
  getCursorScreenPoint: () => ({ x: 0, y: 0 }),
  on() {}
}, 'screen');
const nativeTheme = weich(Object.assign(new EventEmitter(), { shouldUseDarkColors: false, themeSource: 'system', shouldUseHighContrastColors: false }), 'nativeTheme');
const protocol = weich({
  registerSchemesAsPrivileged() {},
  handle: (s, fn) => session.defaultSession.protocol.handle(s, fn),
  isProtocolHandled: () => true
}, 'protocol');
const net = weich({
  fetch: (url, o) => {
    const u = String(url && url.url || url);
    if (u.startsWith('file://')) {
      try { const b = fs.readFileSync(decodeURIComponent(new URL(u).pathname)); return Promise.resolve(new Response(b)); } catch { return Promise.resolve(new Response('', { status: 404 })); }
    }
    return fetch(url, o);
  },
  request: () => { throw new Error('net.request gibt es auf Android nicht'); },
  isOnline: () => true,
  online: true
}, 'net');
const webContents = weich({
  getAllWebContents: () => [...alleWc.values()].filter(w => !w._destroyed),
  fromId: id => wcById(id),
  getFocusedWebContents: () => null
}, 'webContents');
const powerMonitor = weich(Object.assign(new EventEmitter(), { getSystemIdleTime: () => 0, getSystemIdleState: () => 'active', isOnBatteryPower: () => false }), 'powerMonitor');
const globalShortcut = weich({ register: () => true, unregister() {}, unregisterAll() {}, isRegistered: () => false }, 'globalShortcut');
const powerSaveBlocker = weich({ start: () => 1, stop() {}, isStarted: () => false }, 'powerSaveBlocker');
const contentTracing = weich({}, 'contentTracing');
const crashReporter = weich({ start() {} }, 'crashReporter');
const desktopCapturer = weich({ getSources: () => Promise.resolve([]) }, 'desktopCapturer');
const MenuItem = function (o) { return o; };
const Tray = function () { return weich({ setToolTip() {}, setContextMenu() {}, on() {}, destroy() {}, setImage() {}, setTitle() {} }, 'tray'); };

// JSON-fähig machen (für die Brücke)
function sicher(x) {
  try { return JSON.parse(JSON.stringify(x, (k, v) => (v && v.type === 'Buffer' && Array.isArray(v.data)) ? { __buf: Buffer.from(v.data).toString('base64') } : v)); } catch { return null; }
}

// ---------- Nachrichten von Android ----------
function ereignisObjekt(wc, extra = {}) {
  return Object.assign({ sender: wc, senderFrame: wc ? { url: wc.getURL(), top: null, parent: null, routingId: 1, processId: 1 } : null, frameId: 1, processId: 1, returnValue: undefined, preventDefault() { this.defaultPrevented = true; }, defaultPrevented: false, reply: (ch, ...a) => wc && wc.send(ch, ...a) }, extra);
}
function auspacken(args) {
  return (args || []).map(function u(v) {
    if (v && typeof v === 'object') {
      if (typeof v.__buf === 'string') return Buffer.from(v.__buf, 'base64');
      if (v.__ab && typeof v.__ab === 'string') return new Uint8Array(Buffer.from(v.__ab, 'base64'));
      if (Array.isArray(v)) return v.map(u);
      const o = {}; for (const k of Object.keys(v)) o[k] = u(v[k]); return o;
    }
    return v;
  });
}
const RESOURCE = { mainFrame: 'mainFrame', subFrame: 'subFrame', image: 'image', script: 'script', stylesheet: 'stylesheet', media: 'media', font: 'font', xhr: 'xhr', other: 'other' };
async function anfrage(m) {
  const wc = wcById(m.wc);
  const ses = wc ? wc.session : session.defaultSession;
  const before = ses._hooks.before, headers = ses._hooks.headers;
  const d = { id: Math.random(), url: m.url, method: m.method || 'GET', resourceType: RESOURCE[m.type] || 'other', webContents: wc, webContentsId: m.wc, frame: null, referrer: m.referrer || '', timestamp: Date.now(), uploadData: [] };
  let res = {};
  if (before) res = await new Promise(r => { try { before(d, x => r(x || {})); } catch (e) { log('webRequest', e); r({}); } });
  if (res.cancel || res.redirectURL) return res;
  if (headers && /^https:/.test(m.url)) {
    const h = await new Promise(r => { try { headers({ ...d, requestHeaders: { ...(m.headers || {}) } }, x => r(x || {})); } catch { r({}); } });
    if (h && h.requestHeaders) {
      const extra = {}; for (const [k, v] of Object.entries(h.requestHeaders)) if ((m.headers || {})[k] !== v) extra[k] = v;
      if (Object.keys(extra).length) return { addHeaders: extra };
    }
  }
  return {};
}
async function protokoll(m) {
  const wc = wcById(m.wc);
  const ses = wc ? wc.session : session.defaultSession;
  const fn = ses._protocols.lumen || session.defaultSession._protocols.lumen;
  if (!fn) return { status: 404 };
  const r = await fn(new Request(m.url, { headers: m.headers || {} }));
  const b = Buffer.from(await r.arrayBuffer());
  const h = {}; r.headers.forEach((v, k) => { h[k] = v; });
  return { status: r.status, headers: h, body: b.toString('base64') };
}

bridge.onMessage(async m => {
  switch (m.t) {
    case 'ready':
      fensterGroesse = { width: m.width || 400, height: m.height || 800 };
      istBereit = true; appObj.emit('ready', {}, {}); bereit();
      return;
    case 'size':
      fensterGroesse = { width: m.width, height: m.height };
      for (const w of BrowserWindow.getAllWindows()) w.emit('resize');
      return;
    case 'invoke': {
      const wc = wcById(m.wc); const fn = handlers.get(m.ch);
      if (!fn) return { error: 'Kein Handler: ' + m.ch };
      try { return { value: sicher([await fn(ereignisObjekt(wc), ...auspacken(m.args))])[0] }; } catch (e) { log('invoke', m.ch, e && e.stack); return { error: String(e && e.message || e) }; }
    }
    case 'send': {
      const wc = wcById(m.wc); const ev = ereignisObjekt(wc);
      try { ipcMain.emit(m.ch, ev, ...auspacken(m.args)); } catch (e) { log('send', m.ch, e && e.stack); }
      return { value: sicher([ev.returnValue])[0] };
    }
    case 'wcState': {
      const wc = wcById(m.wc); if (!wc) return;
      Object.assign(wc._st, m.st || {}); if (m.st && m.st.url != null) wc.mainFrame.url = m.st.url;
      return;
    }
    case 'wcEvent': {
      const wc = wcById(m.wc); if (!wc) return;
      if (m.st) { Object.assign(wc._st, m.st); if (m.st.url != null) wc.mainFrame.url = m.st.url; }
      const ev = ereignisObjekt(wc);
      try { wc.emit(m.name, ev, ...(m.args || [])); } catch (e) { log('event', m.name, e && e.stack); }
      if (m.name === 'did-finish-load') try { wc.emit('dom-ready', ev); } catch {}
      return { prevented: !!ev.defaultPrevented };
    }
    case 'willNavigate': {
      const wc = wcById(m.wc); if (!wc) return { prevented: false };
      const ev = ereignisObjekt(wc, { url: m.url, isMainFrame: true });
      try { wc.emit(m.redirect ? 'will-redirect' : 'will-navigate', ev, m.url); } catch (e) { log('will-navigate', e && e.stack); }
      return { prevented: !!ev.defaultPrevented };
    }
    case 'windowOpen': {
      const wc = wcById(m.wc); if (!wc) return { action: 'deny' };
      let r = { action: 'deny' };
      try { if (wc._openHandler) r = wc._openHandler({ url: m.url, disposition: m.disposition || 'foreground-tab', frameName: '', features: '', referrer: { url: wc.getURL() } }) || r; } catch (e) { log('open', e); }
      return { action: r.action || 'deny' };
    }
    case 'request': return anfrage(m);
    case 'protocol': return protokoll(m);
    case 'permission': {
      const wc = wcById(m.wc); const ses = wc ? wc.session : session.defaultSession;
      if (!ses._perm) return { ok: true };
      return new Promise(r => { try { ses._perm(wc, m.perm, ok => r({ ok: !!ok }), { requestingUrl: m.url }); } catch { r({ ok: false }); } setTimeout(() => r({ ok: false }), 5000); });
    }
    case 'menu': menuGewaehlt(m.id, m.i); return;
    case 'closeWindow': { const w = BrowserWindow.getAllWindows().find(x => x.id === m.wc); if (w) w.close(); return; }
    case 'notifyClick': { const n = offeneMitteilungen.get(m.id); if (n) n.emit('click'); return; }
    case 'appEvent': {
      if (m.name === 'open-url') { const ev = { preventDefault() {} }; appObj.emit('open-url', ev, m.url); return; }
      appObj.emit(m.name, { preventDefault() {} }); return;
    }
    case 'download': return require('./downloads').neu(m, { wcById, ereignisObjekt, session });
    case 'android': return require('./android').nachricht(m);
  }
});

module.exports = {
  app, ipcMain, BrowserWindow: BrowserWindowKlasse, WebContentsView: WebContentsViewKlasse, BrowserView: WebContentsViewKlasse, webContents, session, protocol, net,
  Menu, MenuItem, shell, Notification, dialog, clipboard, safeStorage, systemPreferences, screen, nativeTheme, nativeImage, powerMonitor,
  globalShortcut, powerSaveBlocker, contentTracing, crashReporter, desktopCapturer, Tray,
  // intern für die Android-Teile
  __intern: { handlers, wcById, alleWc, sicher, ereignisObjekt, session, Session }
};
