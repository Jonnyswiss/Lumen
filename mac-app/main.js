const { app, BrowserWindow, WebContentsView, webContents, session, protocol, ipcMain, net, Menu, shell, dialog, clipboard, safeStorage: schluesselbundSpeicher, systemPreferences, screen, utilityProcess } = require('electron');
const i18n = require('./lib/i18n'); // Lumen in vier Sprachen: übersetzt Menüs, Dialoge und Mitteilungen
const { Notification } = i18n.einhaengen(require('electron'));
const pwLib = require('./lib/passwoerter');
// Mac: eigener Tresor statt Schlüsselbund, damit macOS nach Updates nicht mehr nach dem Passwort fragt (siehe lib/tresor.js).
// Windows: Datenverschlüsselung von Windows (fragt nie nach).
const tresorLib = require('./lib/tresor');
let tresor = null;
const safeStorage = process.platform === 'darwin'
  ? ['isEncryptionAvailable', 'encryptString', 'decryptString'].reduce((o, f) => (o[f] = (...a) => (tresor || (tresor = tresorLib.create(app.getPath('userData'), { name: app.getName(), fallback: schluesselbundSpeicher })))[f](...a), o), {})
  : schluesselbundSpeicher;
const profilLib = require('./lib/profil');
const umzugLib = require('./lib/umzug');
const privatLib = require('./lib/privat'); // Touch ID / eigener Code für private Bereiche (1.87)
const path = require('path');
const { pathToFileURL } = require('url');
const settings = require('./lib/settings');
const plattform = require('./lib/plattform'); // Mac oder Windows: Systempfade und Schutz
const werbe = require('./lib/werbeblocker'); // Werbeblocker und Cookie-Banner (lokal)
const webappIds = new Set(); // Messenger, Karte, Zoom: ohne Werbeblocker, damit sie sicher laufen
const filter = require('./lib/filter');
const dienste = require('./lib/dienste'); // Schutzregeln für schwierige Dienste und eigene Web-Apps (18.12.)

// Sicherheit: Fernsteuerung/Fehlersuche von aussen (Startoptionen im Terminal) würde den Filter aushebeln
if (app.isPackaged && ['remote-debugging-port', 'remote-debugging-pipe', 'remote-allow-origins', 'inspect', 'inspect-brk', 'inspect-port', 'js-flags']
  .some(sw => app.commandLine.hasSwitch(sw)) || (app.isPackaged && process.argv.some(a => /^--(inspect|remote-debugging)/.test(a)))) {
  app.exit(0);
}

const UI = path.join(__dirname, 'ui');

// ---------- Private Bereiche (Touch ID oder eigener Code, 1.87) ----------
// Jeder Kanal einer Lumen-Seite gibt nichts heraus, solange ihr privater Bereich gesperrt ist.
// So bleibt z. B. das Tagebuch zu, auch wenn die Seite auf einem Umweg geladen würde.
let privatSt = null;
const pv = () => privatSt || (privatSt = privatLib.create(app.getPath('userData'), { nurMitCode: process.platform !== 'darwin' }));
{
  const ipcHandle = ipcMain.handle.bind(ipcMain);
  ipcMain.handle = (kanal, fn) => ipcHandle(kanal, (e, ...a) => {
    if (kanal !== 'privat') { let u = ''; try { u = e.sender.getURL() || ''; } catch {} const seite = privatLib.seiteVon(u); if (seite && pv().gesperrt(seite)) return null; }
    return fn(e, ...a);
  });
}
const DATA = path.join(__dirname, 'data');
const BLOCKED = 'lumen://app/blocked.html';
const START = 'lumen://app/start.html';
const BAR_HEIGHT = 112;
const SIDE_W = 60; // schmale Seitenleiste links; beim Drüberfahren klappt sie über der Seite auf (200)
let sideView = null, sideOpen = false, sideTop = false, sidePanel = false; // sidePanel: Fenster «Alle Werkzeuge» über der Seite

protocol.registerSchemesAsPrivileged([
  { scheme: 'lumen', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
]);
const fs = require('fs');
const os = require('os');
const { Readable } = require('stream');
const dlFiles = new Map(); // Token → Datei für die Videoprüfung

let s = null;          // aktuelle Einstellungen
let ses = null;        // Sitzung für Webseiten
let win = null;        // Browserfenster
let settingsWin = null;
let classifierWin = null;
let splash = null;      // Startbild-Ansicht beim Öffnen
let splashSchonGezeigt = false;
let overlay = null;    // null | 'sos' | 'focus'
let locked = null;     // null | 'quiet' | 'limit'
const tabs = [];       // { id, view }
let activeId = null;
let nextTabId = 1;
const stats = { pages: 0, images: 0 };

function publicSettings() {
  const { pinHash, pinSalt, ...rest } = s;
  return { ...rest, dienste: dienste.liste(), beliebt: dienste.BELIEBT.map(x => ({ k: x.k, name: x.name, host: new URL(x.url).hostname.replace(/^www\./, ''), gruppe: x.gruppe || '', key: dienste.schluessel(x.url) })), webApps: webAppsLaden().map(w => ({ id: w.id, name: waName(w.name), host: w.host, key: dienste.schluessel(w.url) })), remoteCodes: fs.existsSync(settings.REMOTE_KEY), hasPin: !!pinHash, protected: settings.isProtected(), daemon: settings.daemonInstalled(), platform: process.platform, stats };
}
function reloadSettings() {
  const before = JSON.stringify(s);
  s = settings.load();
  if (before !== JSON.stringify(s)) broadcast('settings-changed', publicSettings());
}

// ---------- Protokoll für die eigenen Seiten ----------
function serveUi(ses) {
  ses.protocol.handle('lumen', req => {
    const u = new URL(req.url);
    if (u.pathname.startsWith('/__dl/')) return serveDl(req, u.pathname.slice(6));
    if (u.pathname.startsWith('/__dt/')) return serveDt(u.pathname.slice(6));
    if (u.pathname === '/webapps.js') return new Response(webAppsSkript(), { headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' } });
    if (u.pathname === '/sprache.js') return new Response(i18n.sprachSkript(), { headers: { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' } });
    const file = path.normalize(path.join(UI, decodeURIComponent(u.pathname)));
    if (!file.startsWith(UI)) return new Response('Nicht gefunden', { status: 404 });
    // Diktieren: ONNX-Laufzeit braucht die richtigen Typen für .mjs und .wasm
    const typ = { '.mjs': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream' }[path.extname(file)];
    if (typ) return net.fetch(pathToFileURL(file).toString()).then(r => new Response(r.body, { status: r.status, headers: { 'Content-Type': typ } }));
    return net.fetch(pathToFileURL(i18n.lokaleDatei(file)).toString());
  });
}

function serveDl(req, token) {
  const file = dlFiles.get(token);
  if (!file || !fs.existsSync(file)) return new Response('', { status: 404 });
  const size = fs.statSync(file).size;
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  let start = 0, end = size - 1, status = 200;
  if (range) { start = range[1] ? +range[1] : 0; end = range[2] ? Math.min(+range[2], size - 1) : size - 1; status = 206; }
  const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': String(end - start + 1) };
  if (status === 206) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
  return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })), { status, headers });
}

// Lesemodus-Skript mit den Texten in der Sprache von Lumen
function readerJs() {
  let js = require('./lib/reader');
  for (const k of ['Schliessen', 'Auf dieser Seite gibt es keinen längeren Text zum Lesen.', 'ca. {0} Min. Lesezeit']) js = js.split("'" + k + "'").join(JSON.stringify(i18n.t(k)));
  return js;
}
// ---------- Webseiten übersetzen (über den Übersetzungsdienst von Google, translate.goog) ----------
const UE_SPRACHEN = [['de', 'Deutsch'], ['en', 'Englisch'], ['fr', 'Französisch'], ['it', 'Italienisch'], ['es', 'Spanisch'], ['pt', 'Portugiesisch'], ['pl', 'Polnisch'], ['hr', 'Kroatisch'], ['sq', 'Albanisch'], ['tr', 'Türkisch']];
function ohneUebersetzung(url) {
  try {
    const u = new URL(url); if (!u.hostname.endsWith('.translate.goog')) return url;
    const h = u.hostname.slice(0, -'.translate.goog'.length).replace(/--/g, '\u0000').replace(/-/g, '.').replace(/\u0000/g, '-');
    for (const k of [...u.searchParams.keys()]) if (k.startsWith('_x_tr_')) u.searchParams.delete(k);
    return 'https://' + h + u.pathname + (u.searchParams.toString() ? '?' + u.searchParams : '') + u.hash;
  } catch { return url; }
}
function mitUebersetzung(url, ziel) {
  try {
    const u = new URL(ohneUebersetzung(url)); if (!/^https?:$/.test(u.protocol)) return null;
    const h = u.hostname.replace(/-/g, '--').replace(/\./g, '-');
    const t = new URL('https://' + h + '.translate.goog' + u.pathname + u.search + u.hash);
    t.searchParams.set('_x_tr_sl', 'auto'); t.searchParams.set('_x_tr_tl', ziel); t.searchParams.set('_x_tr_hl', i18n.sprache());
    return t.toString();
  } catch { return null; }
}
let ueAuto = null;
const ueFile = () => path.join(app.getPath('userData'), 'uebersetzen.json');
const ueLaden = () => { if (ueAuto === null) { try { ueAuto = JSON.parse(fs.readFileSync(ueFile(), 'utf8')).auto || ''; } catch { ueAuto = ''; } } return ueAuto; };
function uebersetzenMenu(t) {
  if (!t) return;
  const wc = t.view.webContents, url = wc.getURL(), an = url !== ohneUebersetzung(url);
  if (!/^https?:/.test(url)) return;
  const items = UE_SPRACHEN.map(([c, n]) => ({ label: 'Auf ' + n + ' übersetzen', click: () => { const z = mitUebersetzung(url, c); if (z) wc.loadURL(z); } }));
  if (an) items.unshift({ label: 'Original anzeigen', click: () => { wc.__lumenOriginal = ohneUebersetzung(url); wc.loadURL(wc.__lumenOriginal); } }, { type: 'separator' });
  items.push({ type: 'separator' }, { label: 'Fremdsprachige Seiten automatisch auf Deutsch', type: 'checkbox', checked: !!ueLaden() && ueLaden() === i18n.sprache(), click: m => { ueAuto = m.checked ? i18n.sprache() : ''; try { fs.writeFileSync(ueFile(), JSON.stringify({ auto: ueAuto })); } catch {} } });
  items.push({ type: 'separator' }, { label: 'Übersetzt wird mit dem Dienst von Google', enabled: false });
  Menu.buildFromTemplate(items).popup({ window: win });
}
// Seite meldet ihre Sprache: bei «automatisch» fremdsprachige Seiten einmal übersetzen
// Texte, die Lumen in Webseiten einblendet, in der gewählten Sprache (nur die angefragten, bekannten Texte)
ipcMain.on('lumen-inhalt-t', (e, liste) => { e.returnValue = Array.isArray(liste) ? Object.fromEntries(liste.slice(0, 60).filter(k => typeof k === 'string').map(k => [k, i18n.t(k)])) : {}; });
ipcMain.on('seitensprache', (e, lang) => {
  const ziel = ueLaden(); if (!ziel || typeof lang !== 'string') return;
  const l = lang.toLowerCase().slice(0, 2), url = e.sender.getURL();
  if (!/^[a-z]{2}$/.test(l) || l === ziel || !/^https:/.test(url) || url !== ohneUebersetzung(url)) return;
  if (!tabs.some(t => t.view.webContents === e.sender)) return;
  if (/(^|\.)(google\.|youtube\.com|apple\.com|icloud\.com|localhost)/.test(new URL(url).hostname)) return;
  if (e.sender.__lumenOriginal === url) return; // «Original anzeigen» gewählt
  const z = mitUebersetzung(url, ziel); if (z) e.sender.loadURL(z);
});

// ---------- Adressfilter ----------
function setupFilter() {
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (d, cb) => {
    const cu = ohneUebersetzung(d.url); // übersetzte Seiten werden wie das Original geprüft
    const r = filter.check(cu, effS(), DATA);
    if (s.enabled && (/^(mainFrame|subFrame)$/.test(d.resourceType) || (/^(xhr|fetch|other)$/.test(d.resourceType) && /search|suggest|complete|query|such/i.test(d.url.split('?')[0]))) && suchfilter.badUrl(cu) && !hilfeSeite(cu)) {
      if (d.resourceType === 'mainFrame') suchSperre(d.webContents);
      return cb({ cancel: true });
    }
    if (d.resourceType === 'mainFrame' && inSchlaf() && !eveningAllowed(cu)) {
      const wc = d.webContents;
      if (wc) { lastBlocked.set(wc.id, d.url); setImmediate(() => { if (!wc.isDestroyed()) wc.loadURL(BLOCKED + '#schlaf'); }); }
      return cb({ cancel: true });
    }
    if (d.resourceType === 'mainFrame' && s.enabled && inEvening() && !eveningAllowed(cu)) {
      const wc = d.webContents;
      if (wc) setImmediate(() => { if (!wc.isDestroyed()) wc.loadURL(BLOCKED + '#abend'); });
      return cb({ cancel: true });
    }
    if (d.resourceType === 'mainFrame' && s.enabled && s.youtubeRuhig !== false) { // Shorts als normales Video öffnen
      const m = /^https:\/\/(?:www\.|m\.)?youtube\.com\/shorts\/([\w-]{6,})/.exec(d.url);
      if (m) return cb({ redirectURL: 'https://www.youtube.com/watch?v=' + m[1] });
    }
    if (d.resourceType === 'mainFrame' && s.enabled && /^https?:/.test(cu)) { // Schutzregeln: Instagram, TikTok …
      const dz = dienstZiel(d.webContents, cu);
      if (dz) return cb(dz.redirect ? { redirectURL: dz.redirect } : { cancel: true });
    }
    if (d.resourceType === 'mainFrame' && r !== 'block') {
      const z = fzActive();
      if (z && !fzAllowed(z, cu)) {
        const wc = d.webContents; lastBlocked.set(wc && wc.id, d.url);
        if (wc) setImmediate(() => { if (!wc.isDestroyed()) wc.loadURL(BLOCKED + '#fokus'); });
        return cb({ cancel: true });
      }
    }
    if (r !== 'block' && !(r && r.redirect)) { const w = werbe.netz(d); if (w) return cb(w); } // Werbung und Tracker: nur zusätzlich sperren
    if (r === 'allow') return cb({});
    if (r === 'block') {
      if (d.resourceType === 'mainFrame' && d.webContents) {
        stats.pages++; countDay('pages');
        const wc = d.webContents;
        let host = ''; try { host = new URL(cu).hostname.replace(/^www\./, ''); } catch {}
        const own = (s.blocklist || []).some(b => host === b || host.endsWith('.' + b));
        if (!own) noteBlocked('explizit', host);
        lastBlocked.set(wc.id, d.url);
        setImmediate(() => { if (!wc.isDestroyed()) wc.loadURL(BLOCKED + (own ? '#eigene' : '#explizit')); });
      }
      return cb({ cancel: true });
    }
    if (r.redirect) return cb({ redirectURL: r.redirect });
    cb({});
  });
  ses.webRequest.onBeforeSendHeaders({ urls: ['https://*/*'] }, (d, cb) => {
    if (s.enabled && s.safeSearch && filter.needsYouTubeRestrict(d.url) && !ytFreiAktiv(d.webContents, d.resourceType === 'mainFrame' ? d.url : null)) {
      d.requestHeaders['YouTube-Restrict'] = 'Moderate'; // «Strict» sperrte auch viele harmlose Videos; Bild- und Videofilter laufen zusätzlich
    }
    cb({ requestHeaders: d.requestHeaders });
  });
  ses.setPermissionRequestHandler((wc, perm, cb, d) => cb(['fullscreen', 'clipboard-sanitized-write'].includes(perm) || (perm === 'geolocation' && !!inner && inner.name === 'karte' && inner.view.webContents === wc && MAPS_OK(String((d && d.requestingUrl) || wc.getURL()))) ||
    (['media', 'display-capture'].includes(perm) && !!inner && istWebApp(inner.name) && webappDef(inner.name).kamera && inner.view.webContents === wc && webappDef(inner.name).ok(String((d && d.requestingUrl) || wc.getURL()))) || (['media', 'display-capture', 'notifications'].includes(perm) && !!inner && MESSENGER.includes(inner.name) && inner.view.webContents === wc && WEBAPPS[inner.name].ok(String((d && d.requestingUrl) || wc.getURL()))))); // Standort nur für Google Maps; Kamera/Mikrofon nur für Zoom und Messenger in ihrer Lumen-Seite
}

// ---------- Bilderkennung (lokal, im verborgenen Fenster) ----------
let jobId = 0;
const jobs = new Map();
const cache = new Map();
function createClassifier() {
  classifierWin = new BrowserWindow({
    show: false,
    webPreferences: { preload: path.join(__dirname, 'ui', 'classifier-preload.js'), backgroundThrottling: false, sandbox: true }
  });
  classifierWin.loadURL('lumen://app/classifier.html');
  classifierWin.on('closed', () => { classifierWin = null; });
}
ipcMain.on('classified', (e, { id, result }) => {
  const j = jobs.get(id);
  if (j) { jobs.delete(id); j(result); }
});
function classifierJob(payload, timeout = 30000) {
  if (!classifierWin) createClassifier();
  const id = ++jobId;
  return new Promise(resolve => {
    jobs.set(id, resolve);
    classifierWin.webContents.send('classify', { id, ...payload });
    setTimeout(() => { if (jobs.has(id)) { jobs.delete(id); resolve({ ok: false, error: 'timeout' }); } }, timeout);
  });
}
const classifyBytes = (bytes, type, prio) => classifierJob({ bytes, type, prio: !!prio });
function verdictOf(sc) {
  if (!sc) return 'ok';
  const explicit = sc.porn + sc.hentai;
  if (s.strictness === 'strict' || riskNow(0)) return (explicit >= 0.3 || sc.sexy >= 0.45 || explicit + sc.sexy >= 0.6) ? 'bad' : 'ok';
  return (explicit >= 0.55 || sc.sexy >= 0.85) ? 'bad' : 'ok';
}

async function classify(msg) {
  const key = msg.dataUrl ? null : msg.src;
  if (key && cache.has(key)) return cache.get(key);
  let result;
  try {
    let bytes, type;
    if (msg.dataUrl) {
      const m = /^data:([^;,]*)(;base64)?,(.*)$/s.exec(msg.dataUrl);
      if (!m) throw new Error('data-url');
      type = m[1];
      bytes = m[2] ? Buffer.from(m[3], 'base64') : Buffer.from(decodeURIComponent(m[3]));
    } else {
      const res = await ses.fetch(msg.src);
      if (!res.ok) throw new Error('http ' + res.status);
      type = res.headers.get('content-type') || '';
      bytes = Buffer.from(await res.arrayBuffer());
    }
    result = await classifyBytes(bytes, type, msg.src === 'video-frame'); // Videobilder zuerst
  } catch (e) {
    result = { ok: false, error: String(e.message || e) };
  }
  if (key && result.ok) {
    cache.set(key, result);
    if (cache.size > 5000) cache.delete(cache.keys().next().value);
  }
  return result;
}

function hostAllowed(host) {
  host = (host || '').toLowerCase().replace(/^www\./, '');
  return effS().allowlist.some(d => host === d || host.endsWith('.' + d));
}
// ---- Freigabe-Code aus der Ferne (Code-App der Vertrauensperson) ----
const totp = require('./lib/totp');
const begleiter = require('./lib/begleiter');
// ---- Anfragen an die Vertrauensperson (Lumen Begleiter) ----
// Pro gesperrter Adresse eine offene Anfrage; der Antwort-Code gilt nur für diese (prüft allein der Wächter).
let anfragenFile = null, anfragen = null;
function anfragenLoad() {
  if (anfragen) return anfragen;
  anfragenFile = path.join(app.getPath('userData'), 'anfragen.json');
  try { anfragen = JSON.parse(fs.readFileSync(anfragenFile, 'utf8')) || {}; } catch { anfragen = {}; }
  const cut = Date.now() - 7 * 86400000;
  for (const [u, a] of Object.entries(anfragen)) if (!a || a.at < cut) delete anfragen[u];
  return anfragen;
}
function anfragenSave() { try { fs.writeFileSync(anfragenFile, JSON.stringify(anfragen)); } catch {} }
const begleiterName = () => { try { return String(lookOut().anzeigeName || '').slice(0, 40); } catch { return ''; } };
const usedCodes = new Set();
function verifyRemoteCode(c) {
  const r = settings.readRemoteCodes(); if (!r || !Array.isArray(r.list)) return false;
  const now = totp.windowNow();
  for (const e of r.list) {
    if (Math.abs(e.w - now) > 1 || usedCodes.has(e.w + ':' + c)) continue;
    if (totp.hashCode(c, r.salt, e.w) === e.h) { usedCodes.add(e.w + ':' + c); return true; }
  }
  return false;
}
// ---- Freigaben durch die Vertrauensperson ----
const lastBlocked = new Map();   // webContents-ID -> zuletzt gesperrte Adresse (nur im Speicher)
const tempAllow = new Map();     // Host -> erlaubt bis
// Anlaufstellen (Hilfe bei Sucht, Seelsorge, Notfall) sind immer erreichbar, auch wenn Wörter wie «Porno» im Namen oder Text stehen.
const HILFE_HOSTS = (() => {
  try {
    const w = {}; require('vm').runInNewContext(fs.readFileSync(path.join(__dirname, 'ui', 'anlaufstellen-daten.js'), 'utf8'), { window: w });
    const flach = v => v && typeof v === 'object' ? Object.values(v) : [v], H = new Set();
    for (const x of w.LUMEN_ANLAUF.stellen) for (const u of [...flach(x.web), ...flach(x.chat), ...flach(x.mail)]) {
      try { const h = new URL(u).hostname.toLowerCase().replace(/^www\./, ''); if (h !== 'apps.apple.com') H.add(h); } catch {}
    }
    return [...H];
  } catch { return []; }
})();
const hilfeSeite = u => { try { const h = new URL(u).hostname.toLowerCase().replace(/^www\./, ''); return HILFE_HOSTS.some(d => h === d || h.endsWith('.' + d)); } catch { return false; } };
function effS() {
  const now = Date.now(), t = [...HILFE_HOSTS];
  for (const [h, until] of tempAllow) if (until > now) t.push(h); else tempAllow.delete(h);
  return { ...s, allowlist: [...(s.allowlist || []), ...t] };
}
function pinFehler(r) {
  if (r === 'zuviele') return 'Zu viele falsche Versuche. Bitte in 15 Minuten nochmals versuchen.';
  if (r === 'keinWaechter') return 'Der Lumen-Wächter antwortet gerade nicht. Bitte den Mac neu starten und nochmals versuchen.';
  return '';
}
// ---- Schutzregeln für schwierige Dienste (lib/dienste.js), im Browser wie als Web-App ----
const dienstFrei = new Map(); // Regel-Schlüssel -> freigegeben bis
function dienstZiel(wc, url) {
  const st = dienste.stufe(url, s);
  if (st === 'offen') return null;
  const sperre = art => { if (wc) { lastBlocked.set(wc.id, url); setImmediate(() => { if (!wc.isDestroyed()) wc.loadURL(BLOCKED + '#' + art); }); } return { cancel: true }; };
  if (st === 'zu') return sperre('dienstzu');
  if (st === 'freigabe') return (dienstFrei.get(dienste.schluessel(url)) || 0) > Date.now() ? null : sperre('dienst');
  if (dienste.teilZu(url, s)) return sperre('dienstteil');
  const z = dienste.startZiel(url, s);
  return z ? { redirect: z } : null;
}
function dienstHaken(wc) {
  let umgeleitet = 0;
  // Instagram & Co. wechseln Seiten ohne neues Laden; auch dann gelten die Regeln
  wc.on('did-navigate-in-page', (ev, url, isMain) => {
    if (isMain === false || !s.enabled || !/^https?:/.test(url)) return;
    const r = dienstZiel(wc, url);
    if (r && r.redirect && Date.now() - umgeleitet > 15000) { umgeleitet = Date.now(); wc.loadURL(r.redirect); }
  });
  wc.on('dom-ready', () => {
    if (wc.isDestroyed() || !s.enabled) return;
    const url = wc.getURL(); if (!/^https?:/.test(url) || dienste.stufe(url, s) !== 'schutz') return;
    let d = null; try { d = dienste.finde(new URL(url).hostname); } catch {}
    if (d && d.css) wc.insertCSS(d.css).catch(() => {});
    if (d && d.js) wc.executeJavaScript(d.js).catch(() => {});
  });
}
// Abgelaufene Freigaben schliessen (auch wenn die Seite noch offen ist)
setInterval(() => {
  if (!ses || !s.enabled) return;
  for (const wc of webContents.getAllWebContents()) {
    try {
      if (wc.isDestroyed() || wc.session !== ses) continue;
      const u = wc.getURL(); if (!/^https?:/.test(u)) continue;
      const st = dienste.stufe(u, s);
      if (st === 'zu' || (st === 'freigabe' && (dienstFrei.get(dienste.schluessel(u)) || 0) <= Date.now())) { lastBlocked.set(wc.id, u); wc.loadURL(BLOCKED + (st === 'zu' ? '#dienstzu' : '#dienst')); }
    } catch {}
  }
}, 20000);
async function releaseBlocked(wc, arg) {
  const url = lastBlocked.get(wc.id);
  if (!url) return { ok: false, error: 'Keine gesperrte Seite gefunden.' };
  if (!s.pinHash) return { ok: false, error: 'Es ist noch kein Passwort der Vertrauensperson festgelegt.' };
  const given = String(arg.pin || '').trim(), nur = given.replace(/\s/g, '');
  let byCode = /^\d{6}$/.test(nur) && verifyRemoteCode(nur);
  const an = anfragenLoad()[url];
  if (!byCode && an && /^\d{6}$/.test(nur)) { // Antwort-Code aus dem Begleiter: entscheidet selbst über 1 Stunde oder immer
    const r = await settings.waechterFrage({ cmd: 'anfrage', a: an.a, z: an.ziel, code: nur });
    if (r.ergebnis === 'stunde' || r.ergebnis === 'immer') { byCode = true; arg = { ...arg, mode: r.ergebnis === 'immer' ? 'always' : 'hour' }; delete anfragen[url]; anfragenSave(); }
    else if (r.ergebnis === 'zuviele') return { ok: false, error: pinFehler('zuviele') };
  }
  const pinOk = byCode ? true : await settings.checkPinAsync(s, given);
  if (pinOk !== true) { await new Promise(r => setTimeout(r, 1500)); return { ok: false, error: pinFehler(pinOk) || 'Passwort oder Code stimmt nicht.' }; }
  let host = ''; try { host = new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch { return { ok: false }; }
  if (dienste.stufe(url, s) === 'freigabe') { // TikTok & Co.: Freigabe gilt 30 Minuten, der Filter bleibt dabei an
    dienstFrei.set(dienste.schluessel(url), Date.now() + dienste.FREIGABE_MIN * 60000);
    countDay('freigaben'); lastBlocked.delete(wc.id);
    setImmediate(() => { if (!wc.isDestroyed()) wc.loadURL(url); });
    return { ok: true, minuten: dienste.FREIGABE_MIN };
  }
  const kanal = tgKanal(url);
  if (kanal) { // Telegram-Kanal oder -Gruppe einzeln freigeben
    if (arg.mode === 'always') {
      try { await settings.save({ ...s, telegramFrei: [...new Set([...(s.telegramFrei || []), kanal])] }); } catch (err) { return { ok: false, error: 'Nicht gespeichert: ' + err.message }; }
      s = settings.load();
    } else tgFreiZeit.set(kanal, Date.now() + 60 * 60000);
    countDay('freigaben'); lastBlocked.delete(wc.id);
    setImmediate(() => { if (!wc.isDestroyed()) wc.loadURL(url); });
    return { ok: true };
  }
  if (arg.mode === 'always') {
    const next = { ...s, allowlist: [...new Set([...(s.allowlist || []), host])] };
    try { await settings.save(next); } catch (err) { return { ok: false, error: 'Nicht gespeichert: ' + err.message }; }
    s = settings.load(); broadcast('settings-changed', publicSettings());
  } else tempAllow.set(host, Date.now() + 60 * 60000);
  cache.clear(); countDay('freigaben');
  lastBlocked.delete(wc.id);
  setImmediate(() => { if (!wc.isDestroyed()) wc.loadURL(url); });
  return { ok: true };
}

ipcMain.handle('kf', async (e, msg) => {
  switch (msg && msg.type) {
    case 'getPageConfig': {
      const own = (e.sender.getURL() || '').startsWith('lumen://app/');
      const allowed = own || hostAllowed(msg.host);
      const on = s.enabled && !allowed;
      return { active: on && s.imageFilter, video: on && s.videoFilter, text: on && s.textFilter, strictness: s.strictness, shop: s.shopMode !== false && !riskNow(0) && !inEvening(), yt: s.enabled && s.youtubeRuhig !== false };
    }
    case 'classify': {
      const r = await classify(msg);
      return r;
    }
    case 'imageHidden': stats.images++; countDay('images'); return true;
    case 'blockPage':
      stats.pages++; countDay('pages'); noteBlocked('text', '');
      if (!e.sender.isDestroyed()) { forgetHistory(e.sender.getURL()); lastBlocked.set(e.sender.id, e.sender.getURL()); }
      if (!e.sender.isDestroyed()) e.sender.loadURL(BLOCKED + '#text');
      return true;
    case 'pageBlocked': return true;
  }
  return null;
});

// ---------- Lesezeichen ----------
let bookmarks = [];
let bookmarksFile = null;
const DEFAULT_BOOKMARKS = [
  { url: 'https://catholon.com/', title: 'catholon.com' },
  { url: 'lumen://app/bibel.html', title: 'Bibel (Allioli)' },
  { url: 'https://www.vaticannews.va/de/tagesevangelium.html', title: 'Tagesevangelium' },
  { url: 'https://www.srf.ch/news', title: 'SRF News' }
];
function loadBookmarks() {
  bookmarksFile = path.join(app.getPath('userData'), 'bookmarks.json');
  try { bookmarks = JSON.parse(fs.readFileSync(bookmarksFile, 'utf8')); } catch { bookmarks = DEFAULT_BOOKMARKS.slice(); }
}
function saveBookmarks() { try { fs.writeFileSync(bookmarksFile, JSON.stringify(bookmarks, null, 2)); } catch {} }

// ---------- Downloads: erst prüfen, dann speichern ----------
const downloads = [];
let dlSeq = 0;
let downloadsWin = null;
const IMG = /\.(jpe?g|png|gif|webp|bmp|avif|heic|heif|tiff?)$/i;
const VID = /\.(mp4|m4v|mov|webm|mkv|avi|wmv|flv|mpe?g|3gp|ogv|ts)$/i;
const VID_DECODABLE = /\.(mp4|m4v|mov|webm|ogv)$/i;
const ARCHIVE = /\.(zip)$/i;
const OPAQUE = /\.(rar|7z|tar|gz|tgz|bz2|xz|iso|img)$/i;
// Programme und Installer (z. B. ein anderer Browser) nur mit Freigabe der Vertrauensperson
// Programme: am Mac pkg, dmg, app; unter Windows zusätzlich exe, msi, msix, appx und Skripte
const PROGRAMM = plattform.WIN ? /\.(pkg|mpkg|dmg|app|exe|msi|msix|msixbundle|appx|appxbundle|bat|cmd|com|scr|ps1|vbs|jar)$/i : /\.(pkg|mpkg|dmg|app)$/i;
const PROGRAMM_IN_ZIP = plattform.WIN ? /(^|\/)[^/]+\.app(\/|$)|\.(pkg|mpkg|dmg|exe|msi|msix|msixbundle|appx|appxbundle|bat|cmd|com|scr|ps1|vbs|jar)$/i : /(^|\/)[^/]+\.app(\/|$)|\.(pkg|mpkg|dmg)$/i;
const PROGRAMM_GRUND = 'Programme und Installer brauchen die Freigabe deiner Vertrauensperson.';
const NEVER = /\.(torrent)$/i;
const publicDl = d => ({ id: d.id, name: d.name, state: d.state, reason: d.reason || '', received: d.received, total: d.total, done: !!d.path, freigabe: !!d.wartet && !!s.pinHash });
async function downloadFreigeben(arg) {
  const d = arg && downloads.find(x => x.id === arg.id);
  if (!s.pinHash) return { ok: false, error: 'Es ist noch kein Passwort der Vertrauensperson festgelegt.' };
  if (!d || !d.wartet || !fs.existsSync(d.wartet)) return { ok: false, error: 'Die Datei ist nicht mehr da. Bitte nochmals herunterladen.' };
  const given = String(arg.pin || '').trim(), code = given.replace(/\s/g, '');
  const ok = (/^\d{6}$/.test(code) && verifyRemoteCode(code)) || (await settings.checkPinAsync(s, given));
  if (ok !== true) { await new Promise(r => setTimeout(r, 1500)); return { ok: false, error: pinFehler(ok) || 'Passwort oder Code stimmt nicht.' }; }
  const dest = uniquePath(app.getPath('downloads'), d.name);
  try { fs.renameSync(d.wartet, dest); } catch { fs.copyFileSync(d.wartet, dest); fs.rmSync(d.wartet, { force: true }); }
  d.wartet = null; d.path = dest; d.state = 'Fertig (freigegeben)'; d.reason = '';
  countDay('freigaben'); sendDownloads();
  return { ok: true };
}
function sendDownloads() {
  const list = downloads.map(publicDl);
  for (const w of [win, downloadsWin]) if (w && !w.isDestroyed()) w.webContents.send('downloads', list);
}
function openDownloads() {
  if (downloadsWin && !downloadsWin.isDestroyed()) return downloadsWin.focus();
  downloadsWin = new BrowserWindow({ width: 520, height: 480, title: 'Downloads', parent: win || undefined,
    webPreferences: { preload: path.join(__dirname, 'ui', 'ui-preload.js'), sandbox: true, devTools: false } });
  downloadsWin.setMenuBarVisibility(false);
  downloadsWin.loadURL('lumen://app/downloads.html');
}
function uniquePath(dir, name) {
  const ext = path.extname(name), base = path.basename(name, ext);
  let p = path.join(dir, name), n = 1;
  while (fs.existsSync(p)) p = path.join(dir, `${base} (${n++})${ext}`);
  return p;
}
const sh = (cmd, args) => new Promise(res => require('child_process').execFile(cmd, args, { maxBuffer: 1 << 24 }, (e, out) => res(e ? null : out)));

async function checkDownload(file, name) {
  const strict = s.strictness === 'strict';
  if (!s.enabled) return { ok: true };
  if (NEVER.test(name)) return { ok: false, reason: 'Torrent-Dateien sind gesperrt.' };
  if (PROGRAMM.test(name)) return { ok: false, programm: true, reason: PROGRAMM_GRUND };
  if (IMG.test(name)) {
    const r = await classifierJob({ bytes: fs.readFileSync(file), type: '' }, 5 * 60000);
    if (!r.ok) return strict ? { ok: false, reason: 'Bild konnte nicht geprüft werden.' } : { ok: true };
    return verdictOf(r.scores) === 'bad' ? { ok: false, reason: 'Das Bild ist unangemessen.' } : { ok: true };
  }
  if (VID.test(name)) {
    if (!VID_DECODABLE.test(name)) return { ok: false, reason: 'Dieses Videoformat kann nicht geprüft werden.' };
    const token = require('crypto').randomUUID();
    dlFiles.set(token, file);
    try {
      const r = await classifierJob({ video: 'lumen://app/__dl/' + token, strict }, 10 * 60000);
      if (!r.ok) return { ok: false, reason: 'Das Video konnte nicht geprüft werden.' };
      return r.bad ? { ok: false, reason: `Unangemessene Szenen gefunden (${r.badFrames} von ${r.frames} Stichproben).` } : { ok: true };
    } finally { dlFiles.delete(token); }
  }
  if (ARCHIVE.test(name)) {
    const list = plattform.WIN ? await sh(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-tf', file]) : await sh('/usr/bin/unzip', ['-Z1', file]);
    if (list === null) return strict ? { ok: false, reason: 'Archiv konnte nicht geprüft werden.' } : { ok: true };
    const entries = list.split(/\r?\n/);
    if (entries.some(e => PROGRAMM_IN_ZIP.test(e))) return { ok: false, programm: true, reason: PROGRAMM_GRUND };
    if (entries.some(e => VID.test(e) || IMG.test(e) || ARCHIVE.test(e) || OPAQUE.test(e) || NEVER.test(e)))
      return { ok: false, reason: 'Das Archiv enthält Bilder, Videos oder weitere Archive, die nicht geprüft werden können.' };
    return { ok: true };
  }
  if (OPAQUE.test(name)) return strict ? { ok: false, reason: 'Der Inhalt dieser Datei kann nicht geprüft werden.' } : { ok: true };
  return { ok: true };
}

function setupDownloads() {
  const tmpDir = path.join(os.tmpdir(), 'lumen-downloads');
  fs.mkdirSync(tmpDir, { recursive: true });
  ses.on('will-download', (e, item) => {
    const name = item.getFilename().replace(plattform.WIN ? /[\/:\\<>"|?*\x00-\x1f]/g : /[\/:]/g, '_');
    const tmp = uniquePath(tmpDir, name);
    item.setSavePath(tmp);
    const d = { id: ++dlSeq, name, state: 'Lädt …', received: 0, total: item.getTotalBytes() };
    downloads.unshift(d);
    openDownloads(); sendDownloads();
    item.on('updated', () => { d.received = item.getReceivedBytes(); d.total = item.getTotalBytes(); sendDownloads(); });
    item.once('done', async (ev, state) => {
      if (state !== 'completed') { d.state = 'Abgebrochen'; fs.rmSync(tmp, { force: true }); return sendDownloads(); }
      d.state = 'Wird geprüft …'; sendDownloads();
      let r;
      try { r = await checkDownload(tmp, name); } catch (err) { r = { ok: false, reason: 'Prüfung fehlgeschlagen.' }; }
      if (!r.ok && r.programm) { d.wartet = tmp; d.state = 'Blockiert'; d.reason = r.reason; return sendDownloads(); } // bleibt bis zur Freigabe liegen
      if (!r.ok) { fs.rmSync(tmp, { force: true }); d.state = 'Blockiert'; d.reason = r.reason; return sendDownloads(); }
      const dest = uniquePath(app.getPath('downloads'), name);
      try { fs.renameSync(tmp, dest); } catch { fs.copyFileSync(tmp, dest); fs.rmSync(tmp, { force: true }); }
      d.path = dest; d.state = 'Fertig'; sendDownloads();
    });
  });
}

// ---------- Tabs ----------
function tabState(t) {
  const wc = t.view.webContents;
  let url = wc.getURL();
  if (url.startsWith('lumen://app/start')) url = '';
  return { id: t.id, title: wc.getTitle() || 'Neuer Tab', url, loading: wc.isLoading(),
    canBack: wc.navigationHistory.canGoBack(), canForward: wc.navigationHistory.canGoForward(), active: t.id === activeId,
    bookmarked: bookmarks.some(b => b.url === wc.getURL()) };
}
function sendTabs() {
  if (win && !win.isDestroyed()) { win.webContents.send('tabs', tabs.map(tabState)); win.webContents.send('bookmarks', bookmarks); }
}
// ---------- Lumen-Seiten (Tagebuch, Einstellungen, Kalender …) im selben Fenster statt in neuen Fenstern ----------
let inner = null; // { name, view, shim }
const INNER_TITLES = { anlaufstellen: 'Anlaufstellen', kurs: 'Gemeinsam unterwegs', zuhause: 'Zuhause schützen', einstellungen: 'Einstellungen', touchid: 'Touch ID und Code', tagebuch: 'Tagebuch', settings: 'Schutz und Filter', verlauf: 'Verlauf', kalender: 'Kalender', dateitresor: 'Dateitresor', sprachassistent: 'Sprachassistent', status: 'Status', hilfe: 'Einführung', darstellung: 'Darstellung', fokuszeiten: 'Fokuszeiten', passwoerter: 'Passwörter', wetter: 'Wetter und Karte', mail: 'Mail', statistik: 'Meine Statistik', programm: 'Mein Plan', karte: 'Karte', timer: 'Timer und Wecker', rechner: 'Rechner', qr: 'QR-Codes', nachschlagen: 'Nachschlagen', dokumente: 'Dokumente', uebersetzer: 'Übersetzer', aufgaben: 'Aufgaben', notizen: 'Notizen', haushalt: 'Haushaltsbuch', kontakte: 'Kontakte', ki: 'Lumi', warum: 'Warum es sich lohnt', heute: 'Tagesheiliger', werkzeuge: 'Alle Werkzeuge', leiste: 'Deine Seitenleiste', patron: 'Mein Patron', profil: 'Mein Profil', sicherung: 'Umzug und Sicherung', abgleich: 'Abgleich zwischen Geräten' };
function innerPage(name, hash) {
  if (!win || win.isDestroyed()) return null;
  const zu = pv().gesperrt(name); // privater Bereich: zuerst Touch ID oder eigener Code
  if (inner && inner.name === name && inner.view.webContents && !inner.view.webContents.isDestroyed()) { if (hash) { if (zu) inner.warte = hash; else inner.view.webContents.loadURL('lumen://app/' + name + '.html' + hash); } layout(); inner.view.webContents.focus(); return inner.shim; }
  closeInner(true);
  const view = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'ui', 'ui-preload.js'), sandbox: true, devTools: false } });
  view.setBackgroundColor('#fbf4e8');
  win.contentView.addChildView(view);
  view.webContents.loadURL(zu ? 'lumen://app/privat.html#' + name : 'lumen://app/' + name + '.html' + (hash || ''));
  view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  const vwc = view.webContents; // nach dem Schliessen ist view.webContents nicht mehr gesetzt
  const shim = {
    webContents: vwc,
    isDestroyed: () => !vwc || vwc.isDestroyed() || !inner || inner.view !== view,
    focus: () => { if (vwc && !vwc.isDestroyed()) vwc.focus(); }, show: () => layout(), close: () => { if (inner && inner.view === view) closeInner(); },
    isMinimized: () => false, restore: () => {}, on: () => {}, setMenuBarVisibility: () => {}
  };
  inner = { name, view, shim, warte: zu ? (hash || '') : '' };
  layout(); view.webContents.focus();
  win.webContents.send('inner', { name, title: INNER_TITLES[name] || 'Lumen' });
  return shim;
}
function closeInner(quiet) {
  if (!inner) return;
  const v = inner.view, name = inner.name; inner = null;
  try { win.contentView.removeChildView(v); } catch {}
  // Messenger laufen im Hintergrund weiter, damit neue Nachrichten gezählt und gemeldet werden
  if (!(msgBg[name] && msgBg[name].view === v && nachrEinst().hintergrund !== false)) { try { v.webContents.close(); } catch {} if (msgBg[name] && msgBg[name].view === v) delete msgBg[name]; }
  else bgUnterlegen(v);
  if (!quiet) { layout(); if (win && !win.isDestroyed()) win.webContents.send('inner', null); }
}
// Hintergrund-Messenger zuunterst ins Fenster legen (unter alle Tabs), statt sie ohne Fenster und ohne Grösse laden zu lassen
function bgUnterlegen(v) {
  if (!win || win.isDestroyed()) return;
  const b = Object.values(msgBg).find(x => x.view === v); if (!b) return;
  try { win.contentView.removeChildView(v); } catch {}
  try { v.setVisible(false); win.contentView.addChildView(v, 0); b.unten = true; } catch { b.unten = false; }
}
function layout() {
  if (!win) return;
  const [w, h] = win.getContentSize();
  if (inner) {
    const showI = !overlay;
    inner.view.setVisible(showI);
    if (showI) inner.view.setBounds({ x: SIDE_W, y: BAR_HEIGHT, width: Math.max(0, w - SIDE_W), height: Math.max(0, h - BAR_HEIGHT) });
  }
  let gedeckt = !!inner && !overlay;
  for (const t of tabs) {
    const show = t.id === activeId && !locked && !overlay && !inner;
    t.view.setVisible(show);
    if (show) { gedeckt = true; t.view.setBounds({ x: SIDE_W, y: BAR_HEIGHT, width: Math.max(0, w - SIDE_W), height: Math.max(0, h - BAR_HEIGHT) }); }
  }
  // Messenger im Hintergrund: in voller Grösse unter der offenen Seite, damit sie fertig laden und beim Öffnen sofort da sind.
  // Sichtbar nur, solange eine Seite sie ganz verdeckt (nie bei Sperre, Übersicht oder Startanimation).
  for (const n of Object.keys(msgBg)) {
    const b = msgBg[n]; if (!b || (inner && inner.view === b.view) || !b.unten) continue;
    try { b.view.setVisible(gedeckt && !locked && !overlay && !splash); b.view.setBounds({ x: SIDE_W, y: BAR_HEIGHT, width: Math.max(0, w - SIDE_W), height: Math.max(0, h - BAR_HEIGHT) }); } catch {}
  }
  if (sideView) {
    sideView.setVisible(!(locked || overlay));
    if (locked || overlay) sidePanel = false;
    sideView.setBounds({ x: 0, y: BAR_HEIGHT, width: sidePanel ? w : sideOpen ? 200 : SIDE_W, height: Math.max(0, h - BAR_HEIGHT) });
    if (!splash) win.contentView.addChildView(sideView); // immer zuoberst, damit die aufgeklappte Leiste über der Seite liegt
    if (palette) { palette.setBounds({ x: 0, y: 0, width: w, height: h }); win.contentView.addChildView(palette); }
    if (asOffen && asView) { asView.setBounds({ x: 0, y: 0, width: w, height: h }); win.contentView.addChildView(asView); }
    try { sideView.webContents.send('side', { nachr: nachrZahlen(), messenger: sichtbarAn(), start: wzStart(), leiste: wzLeiste(), zuletzt: wzZuletzt(), panel: sidePanel, inner: inner ? inner.name : null, url: (active() && active().view.webContents.getURL()) || '', gesperrt: !!(locked || overlay) }); } catch {}
  }
}
function createSide() {
  sideView = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'ui', 'ui-preload.js'), sandbox: true, devTools: false } });
  sideView.setBackgroundColor('#00000000'); // durchsichtig: das Fenster «Alle Werkzeuge» liegt über der Seite
  sideView.webContents.loadURL('lumen://app/seitenleiste.html');
  sideView.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  sideView.webContents.on('did-finish-load', layout);
  win.contentView.addChildView(sideView); layout();
}
// Symbole auf der Startseite (bis 10, selbst gewählt); alles Übrige steht in der Seitenleiste (werkzeuge.json)
const WZ_ALLE = ['tagebuch', 'programm', 'kurs', 'anlaufstellen', 'heute', 'patron', 'bibel', 'statistik', 'kalender', 'kontakte', 'mail', 'whatsapp', 'telegram', 'threema', 'zoom', 'aufgaben', 'notizen', 'haushalt', 'karte', 'wetter', 'nachrichten', 'dokumente', 'dateitresor', 'uebersetzer', 'nachschlagen', 'ki', 'timer', 'rechner', 'qr', 'fokuszeiten', 'passwoerter', 'profil', 'sicherung', 'zuhause', 'darstellung'];
const WZ_STANDARD = ['tagebuch', 'heute', 'bibel', 'programm', 'kalender', 'mail', 'karte'];
let wzCache = null;
function wzStart() {
  if (!wzCache) wzCache = wzLaden().start;
  if (!Array.isArray(wzCache)) wzCache = WZ_STANDARD.slice();
  return wzCache.filter(k => (WZ_ALLE.includes(k) || istWebApp(k)) && (!MESSENGER.includes(k) || messengerAn().includes(k)) && (k !== 'zuhause' || s.zuhauseSchutz)).slice(0, 10);
}
// Nach dem Update auf die aufgeräumte Leiste: einmal fragen, was in die Seitenleiste soll (wer sie schon gewählt hat, wird nicht gefragt)
function maybeLeiste() {
  const d = wzLaden();
  if (!s.setupDone || d.leisteGewaehlt || d.leisteGefragt || locked || overlay || !win || win.isDestroyed()) return;
  d.leisteGefragt = true; wzSpeichern();
  innerPage('leiste');
}
// Seitenleiste selbst gewählt (Aufräumen 19.12.): werkzeuge.json { start, leiste, zuletzt }. Ohne Wahl gilt ein Vorschlag, und Lumen fragt einmal.
const WZ_PERSOENLICH = ['profil', 'passwoerter', 'fokuszeiten', 'sicherung', 'zuhause', 'darstellung'];
const WZ_LEISTE_STANDARD = ['tagebuch', 'programm', 'aufgaben', 'notizen', 'kalender', 'mail'];
let wzDaten = null;
const wzFile = () => path.join(app.getPath('userData'), 'werkzeuge.json');
function wzLaden() { if (!wzDaten) { try { wzDaten = JSON.parse(fs.readFileSync(wzFile(), 'utf8')) || {}; } catch { wzDaten = {}; } } return wzDaten; }
function wzSpeichern() { try { fs.writeFileSync(wzFile(), JSON.stringify({ ...wzLaden(), start: wzCache || wzLaden().start })); } catch {} }
const wzGueltig = k => (WZ_ALLE.includes(k) || istWebApp(k)) && (!MESSENGER.includes(k) || messengerAn().includes(k)) && (k !== 'zuhause' || s.zuhauseSchutz);
function wzLeiste() {
  const d = wzLaden(), l = Array.isArray(d.leiste) ? d.leiste : [...WZ_LEISTE_STANDARD, ...messengerAn()];
  return [...new Set(l)].filter(wzGueltig).slice(0, 12);
}
function wzZuletzt() { const l = wzLeiste(); return (wzLaden().zuletzt || []).filter(k => wzGueltig(k) && !l.includes(k) && !WZ_PERSOENLICH.includes(k)).slice(0, 3); }
function wzBenutzt(k) {
  if ((!WZ_ALLE.includes(k) && !istWebApp(k)) || WZ_PERSOENLICH.includes(k)) return; // Einstellungs-Seiten zählen nicht
  const d = wzLaden(); const z = [k, ...(d.zuletzt || []).filter(x => x !== k)].slice(0, 8);
  if (JSON.stringify(z) === JSON.stringify(d.zuletzt)) return;
  d.zuletzt = z; wzSpeichern(); layout();
}
function wzLeisteSetzen(l) {
  if (!Array.isArray(l)) return wzLeiste();
  const d = wzLaden(); d.leiste = [...new Set(l.filter(k => typeof k === 'string' && (WZ_ALLE.includes(k) || istWebApp(k))))].slice(0, 12); d.leisteGewaehlt = true;
  wzSpeichern(); layout(); return wzLeiste();
}
ipcMain.handle('leiste', (e, cmd, arg) => { // Seitenleiste wählen: «Alle Werkzeuge», Seitenleiste, Einrichtung, Einstellungen
  const u = e.sender.getURL() || '';
  if (!/^lumen:\/\/app\/(werkzeuge|seitenleiste|wizard|einstellungen|leiste)\.html/.test(u)) return null;
  if (cmd === 'get') return { leiste: wzLeiste(), gewaehlt: !!wzLaden().leisteGewaehlt, messenger: sichtbarAn() };
  if (cmd === 'setzen') return wzLeisteSetzen(arg);
  if (cmd === 'dazu' && typeof arg === 'string') return wzLeisteSetzen([...wzLeiste().filter(k => k !== arg), arg]);
  if (cmd === 'weg' && typeof arg === 'string') return wzLeisteSetzen(wzLeiste().filter(k => k !== arg));
  if (cmd === 'menu' && typeof arg === 'string' && (WZ_ALLE.includes(arg) || istWebApp(arg))) { // Rechtsklick auf ein Werkzeug
    const inL = wzLeiste().includes(arg), st = wzStart(), inS = st.includes(arg);
    Menu.buildFromTemplate([
      { label: 'Öffnen', click: () => { sidePanel = false; layout(); seiteOeffnen(arg); } },
      { type: 'separator' },
      { label: inL ? 'Aus der Seitenleiste nehmen' : 'In die Seitenleiste', click: () => { wzLeisteSetzen(inL ? wzLeiste().filter(k => k !== arg) : [...wzLeiste(), arg]); wzSeiteNeu(); } },
      { label: inS ? 'Von der Startseite nehmen' : 'Auf die Startseite', enabled: inS || st.length < 10, click: () => { wzCache = inS ? st.filter(k => k !== arg) : [...st, arg]; wzSpeichern(); layout(); startNeuLaden(); wzSeiteNeu(); } }
    ]).popup({ window: BrowserWindow.fromWebContents(e.sender) || win });
    return true;
  }
  return null;
});
function wzSeiteNeu() { try { if (inner && inner.name === 'werkzeuge' && !inner.view.webContents.isDestroyed()) inner.view.webContents.reload(); } catch {} }
function startNeuLaden() { for (const t of tabs) { try { if (t.view.webContents.getURL().startsWith('lumen://app/start')) t.view.webContents.reload(); } catch {} } }
ipcMain.handle('werkzeuge', async (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/werkzeuge')) return null;
  if (cmd === 'start') return wzStart();
  if (cmd === 'messenger') return sichtbarAn();
  if (cmd === 'webapps') return webAppsLaden().map(w => ({ id: w.id, name: waName(w.name), host: w.host, stufe: dienste.stufe(w.url, s) }));
  if (cmd === 'webappPruefen') { const u = waAdresse(arg); return u ? { ...waPruefen(u), url: u } : { ok: false, leer: true }; }
  if (cmd === 'webappNeu') return webAppNeu(arg);
  if (cmd === 'webappWeg') return webAppWeg(String(arg || ''));
  if (cmd === 'beliebt') { const da = new Set(webAppsLaden().map(w => w.id)); return dienste.BELIEBT.map(x => ({ k: x.k, url: x.url, name: x.name, gruppe: x.gruppe || '', da: da.has('w_' + x.k), stufe: dienste.stufe(x.url, s) })).filter(x => x.stufe !== 'zu'); }
  if (cmd === 'paket') { const r = []; for (const x of dienste.BELIEBT.filter(x => x.gruppe === arg)) r.push(await webAppNeu({ k: x.k }, true)); waGeaendert(); return { ok: r.some(x => x.ok) }; }
  if (cmd === 'setzen' && Array.isArray(arg)) {
    wzCache = [...new Set(arg.filter(k => WZ_ALLE.includes(k) || istWebApp(k)))].slice(0, 10);
    wzSpeichern();
    layout(); startNeuLaden(); return wzCache;
  }
  return null;
});
ipcMain.handle('side', (e, cmd) => {
  if (!sideView || e.sender !== sideView.webContents) return null;
  if (cmd === 'auf' || cmd === 'zu') { sideOpen = cmd === 'auf'; if (!sideOpen) sidePanel = false; layout(); }
  if (cmd === 'panel' || cmd === 'panelZu') { sidePanel = cmd === 'panel' && !locked && !overlay; if (sidePanel) sideView.webContents.focus(); layout(); }
  return true;
});
function seiteOeffnen(arg) {
  const t = active();
  if (locked || overlay) return;
  if (sidePanel) { sidePanel = false; layout(); }
  if (arg === 'leiste-waehlen') return innerPage('werkzeuge', '#leiste');
  if (arg === 'darstellung-sprache') return innerPage('darstellung', '#sprache');
  if (['tagebuch', 'bibel', 'nachrichten'].includes(arg)) wzBenutzt(arg);
  if (arg === 'tagebuch') openDiary(); else if (arg === 'verlaufSeite') openHistory(); else if (arg === 'bibel') { closeInner(); if (t) t.view.webContents.loadURL('lumen://app/bibel.html'); } else if (arg === 'nachrichten') { closeInner(); newTab('https://www.srf.ch/news'); } else if (arg === 'settings') openSettings(); else if (SEITEN.includes(arg) || istWebApp(arg)) openPage(arg); else if (arg === 'webapp-neu') innerPage('werkzeuge', '#neu');
}
// Webseiten zoomen: ⌘+ / ⌘− / ⌘0, Trackpad und Knopf in der Leiste. Chromium merkt sich die Stufe je Webseite.
const ZOOM_STUFEN = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];
function seiteZoom(r) {
  const t = active(); if (!t || inner) return; const wc = t.view.webContents;
  const f = wc.getZoomFactor(); let n = 1;
  if (r > 0) n = ZOOM_STUFEN.find(z => z > f + 0.01) || 3; else if (r < 0) n = [...ZOOM_STUFEN].reverse().find(z => z < f - 0.01) || 0.5;
  wc.setZoomFactor(n); zoomMelden(); zoomHinweis(Math.round(n * 100));
}
function zoomMelden() { const t = active(); if (win && !win.isDestroyed() && t) win.webContents.send('zoom', Math.round(t.view.webContents.getZoomFactor() * 100)); sendWerbe(); }
function zoomMenu() {
  const t = active(); if (!t) return; const p = Math.round(t.view.webContents.getZoomFactor() * 100);
  Menu.buildFromTemplate([{ label: 'Vergrössern', accelerator: 'CmdOrCtrl+Plus', click: () => seiteZoom(1) }, { label: 'Verkleinern', accelerator: 'CmdOrCtrl+-', click: () => seiteZoom(-1) }, { label: 'Originalgrösse (100 %)', accelerator: 'CmdOrCtrl+0', click: () => seiteZoom(0) }, { type: 'separator' }, { label: 'Jetzt: ' + p + ' %', enabled: false }]).popup({ window: win });
}
// Rechtsklick (Zwei-Finger-Klick) zum Kopieren und Einsetzen: überall in Lumen (Tabs, Lumen-Seiten, Adressleiste, Mail, Messenger, Karte)
const kmText = t => String(t || '').replace(/\s+/g, ' ').trim();
let kmBibel = null;
function kmBibelRef(q) { // «Joh 3,16», «1 Kor 13», «Psalm 23» → Bibelseite
  if (!kmBibel) { try { kmBibel = JSON.parse(fs.readFileSync(path.join(__dirname, 'ui', 'bibel', 'index.json'), 'utf8')); } catch { kmBibel = []; } }
  const m = /^\s*((?:[1-5]\s*\.?\s*)?[a-zäöüß]+)\.?\s*(\d{1,3})(?:\s*[,:.]\s*(\d{1,3}))?(?:\s*[-–]\s*\d{1,3})?\s*$/i.exec(q || '');
  if (!m) return null;
  const nm = x => String(x).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s.]/g, '');
  const n = nm(m[1]); if (n.length < 2) return null;
  const b = kmBibel.find(x => nm(x[2]) === n) || kmBibel.find(x => nm(x[1]).replace(/^das(\d)?buch(der|des)?/, '$1').startsWith(n));
  if (!b) return null;
  const c = Math.max(1, Math.min(+m[2], b[3])), v = +(m[3] || 0);
  return { ref: encodeURIComponent(b[2]) + '/' + c + (v ? '/' + v : ''), titel: b[2] + ' ' + c + (v ? ',' + v : '') };
}
const kmSprechen = new Set();
function kmVorlesen(wc, text) {
  const t = String(text || '').slice(0, 20000); if (!t) return;
  kmSprechen.add(wc.id); wc.once('did-start-navigation', () => kmSprechen.delete(wc.id));
  wc.executeJavaScript(`(()=>{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(${JSON.stringify(t)});u.lang=document.documentElement.lang||'de-DE';speechSynthesis.speak(u);})()`).catch(() => {});
}
function kmAufgabe(t) { const a = agLoad(), x = agClean({ t: t.slice(0, 200), datum: todayStr() }); if (x) { a.liste.push(x); agSave(); } }
function kmTagebuch(t, quelle) {
  const dd = diaryLoad(), d = dd.days[todayStr()] ||= {};
  d.notizen = ((d.notizen ? d.notizen + '\n\n' : '') + '„' + t.slice(0, 2000) + '“' + (quelle ? ' (' + quelle + ')' : '')).slice(0, 20000);
  diarySave(); broadcastDiary();
}
const kmWortFile = () => path.join(app.getPath('userData'), 'meinwort.json');
function kmMeinWort() { try { const w = JSON.parse(fs.readFileSync(kmWortFile(), 'utf8')); return w && w.tag === todayStr() ? w : null; } catch { return null; } }
function bearbeitenPunkte(p, wc) {
  const f = p.editFlags || {}, items = [];
  for (const w of (p.dictionarySuggestions || []).slice(0, 4)) items.push({ label: w, click: () => wc.replaceMisspelling(w) });
  if (items.length) items.push({ type: 'separator' });
  items.push({ label: 'Widerrufen', role: 'undo', enabled: f.canUndo !== false }, { label: 'Wiederholen', role: 'redo', enabled: f.canRedo !== false }, { type: 'separator' },
    { label: 'Ausschneiden', role: 'cut', enabled: f.canCut !== false }, { label: 'Kopieren', role: 'copy', enabled: f.canCopy !== false }, { label: 'Einsetzen', role: 'paste', enabled: f.canPaste !== false },
    { label: 'Als reinen Text einsetzen', role: 'pasteAndMatchStyle', enabled: f.canPaste !== false }, { label: 'Alles auswählen', role: 'selectAll' });
  // Adresse und Kontakt aus «Mein Profil» (Zahlungsangaben bleiben beim Ausfüllen mit Touch ID)
  try {
    const st = pfS(), ad = st.available() ? st.adresse() : {};
    const N = [['given-name', 'Vorname'], ['family-name', 'Nachname'], ['street-address', 'Strasse'], ['address-line2', 'Adresszusatz'], ['postal-code', 'PLZ'], ['address-level2', 'Ort'], ['country', 'Land'], ['email', 'E-Mail'], ['tel', 'Telefon']];
    const sub = N.filter(([k]) => ad[k]).map(([k, l]) => ({ label: l + ': ' + String(ad[k]).slice(0, 40), click: () => wc.insertText(String(ad[k])) }));
    if (ad['given-name'] && ad['family-name']) sub.unshift({ label: 'Name: ' + ad['given-name'] + ' ' + ad['family-name'], click: () => wc.insertText(ad['given-name'] + ' ' + ad['family-name']) });
    items.push({ type: 'separator' }, sub.length ? { label: 'Aus «Mein Profil» einsetzen', submenu: sub } : { label: 'Aus «Mein Profil» einsetzen …', click: () => openPage('profil') });
  } catch {}
  if (process.platform === 'darwin') items.push({ label: 'Emoji und Symbole …', click: () => app.showEmojiPanel() });
  return items;
}
// Zwei-Finger-Klick: ein Menü für Tabs ('tab'), Lumen-Seiten ('lumen') und Mail/Messenger/Karte ('app')
async function kontextMenue(wc, p, art) {
  if (wc.isDestroyed()) return;
  const url = wc.getURL(), web = /^https?:/.test(url), items = [], sep = () => items.push({ type: 'separator' });
  const sel = String(p.selectionText || '').trim().slice(0, 4000), selK = kmText(sel);
  const darf = !locked && !overlay;
  if (p.isEditable) {
    items.push(...bearbeitenPunkte(p, wc)); sep();
    // KI-Hilfe: markierten Text verbessern und auf Wunsch gleich im Feld ersetzen
    if (sel && darf && kiBereit()) { const k = (modus, o) => () => kiOeffnen(modus, sel, o, wc); items.push({ label: 'Lumi', submenu: [{ label: 'Verbessern', click: k('verbessern', { ton: 'freundlich' }) }, { label: 'Förmlicher', click: k('verbessern', { ton: 'foermlich' }) }, { label: 'Kürzer machen', click: k('verbessern', { ton: 'kuerzer' }) }, { label: 'Übersetzen …', click: k('uebersetzen') }] }); sep(); }
  }
  if (sel && !p.isEditable) {
    items.push({ label: 'Kopieren', role: 'copy' }); sep();
    const kurz = selK.length > 28 ? selK.slice(0, 26) + '…' : selK;
    if (darf && selK.split(' ').length <= 4) items.push({ label: `«${kurz}» nachschlagen`, click: () => openPageQ('nachschlagen', selK) });
    if (darf) items.push({ label: 'Auswahl übersetzen', click: () => openPageQ('uebersetzer', selK) });
    if (darf && kiBereit()) items.push({ label: 'Lumi', submenu: [{ label: 'Erklären', click: () => kiOeffnen('gespraech', i18n.t('Erkläre mir bitte einfach:') + ' ' + sel) }, { label: 'Zusammenfassen', click: () => kiOeffnen('zusammenfassen', sel) }, { label: 'Übersetzen', click: () => kiOeffnen('uebersetzen', sel) }] });
    if (darf && selK.length <= 200 && !(s.enabled && suchfilter.bad(selK))) items.push({ label: 'Mit Google suchen (gefiltert)', click: () => newTab('https://www.google.com/search?safe=active&q=' + encodeURIComponent(selK)) });
    items.push(kmSprechen.has(wc.id) ? { label: 'Vorlesen stoppen', click: () => { kmSprechen.delete(wc.id); wc.executeJavaScript('speechSynthesis.cancel()').catch(() => {}); } } : { label: 'Vorlesen', click: () => kmVorlesen(wc, sel) });
    sep();
    const br = kmBibelRef(selK);
    if (br && darf) items.push({ label: 'Bibelstelle öffnen: ' + br.titel, click: () => { closeInner(); const t = active(), u = 'lumen://app/bibel.html#' + br.ref; if (t && art === 'tab' && t.view.webContents === wc) wc.loadURL(u); else newTab(u); } });
    items.push({ label: 'Als Aufgabe merken', click: () => kmAufgabe(selK) });
    let quelle = ''; try { quelle = web ? new URL(url).hostname.replace(/^www\./, '') : ''; } catch {}
    // Bibel: Stelle aus der Adresse (#Buch/Kapitel)
    const bm = /^lumen:\/\/app\/bibel\.html#([^/]+)\/(\d+)/.exec(url);
    if (bm) quelle = decodeURIComponent(bm[1]) + ' ' + bm[2];
    items.push({ label: 'Ins Tagebuch übernehmen', click: () => kmTagebuch(selK, quelle) });
    if (bm) {
      sep();
      items.push({ label: 'Bibelvers kopieren mit Stellenangabe', click: () => clipboard.writeText('„' + selK + '“ (' + quelle + ')') },
        { label: 'Vers als Wort für heute merken', click: () => { try { fs.writeFileSync(kmWortFile(), JSON.stringify({ tag: todayStr(), text: selK.slice(0, 400), ref: quelle, bible: '#' + bm[1] + '/' + bm[2] })); } catch {} for (const w of require('electron').webContents.getAllWebContents()) if ((w.getURL() || '').startsWith('lumen://app/start')) w.reload(); } });
    }
    sep();
  }
  if (p.linkURL && /^(https?|mailto):/.test(p.linkURL)) {
    const l = p.linkURL, http = /^https?:/.test(l);
    if (http && darf) items.push({ label: 'Link in neuem Tab öffnen', click: () => { closeInner(); newTab(l); } }, { label: 'Link im Hintergrund öffnen', click: () => newTab(l, true) });
    items.push({ label: 'Link kopieren', click: () => clipboard.writeText(l.replace(/^mailto:/, '')) });
    if (http && darf) items.push({ label: 'QR-Code für diesen Link …', click: () => openPageQ('qr', l) });
    if (http) items.push({ label: 'Link als Lesezeichen sichern', enabled: !bookmarks.some(b => b.url === l), click: () => { bookmarks.push({ url: l, title: (kmText(p.linkText) || l).slice(0, 60) }); saveBookmarks(); sendTabs(); } },
      { label: 'Link per Mail senden', click: () => shell.openExternal('mailto:?subject=' + encodeURIComponent(kmText(p.linkText).slice(0, 80)) + '&body=' + encodeURIComponent(l)) });
    sep();
  }
  if (p.mediaType === 'image' && /^https?:/.test(p.srcURL || '') && !p.isEditable) {
    // Nur Bilder, die der Bildfilter freigegeben hat
    let ok = false; try { ok = await wc.executeJavaScript(`(()=>{const e=document.elementFromPoint(${+p.x},${+p.y});const i=e&&(e.tagName==='IMG'?e:e.closest&&e.closest('img'));return !!i&&i.getAttribute('data-kf')==='ok';})()`); } catch {}
    if (ok) {
      const src = p.srcURL;
      if (darf) items.push({ label: 'Bild in neuem Tab öffnen', click: () => { closeInner(); newTab(src); } });
      items.push({ label: 'Bild kopieren', click: () => wc.copyImageAt(p.x, p.y) }, { label: 'Bild sichern unter …', click: () => wc.downloadURL(src) }, { label: 'Bildadresse kopieren', click: () => clipboard.writeText(src) });
      sep();
    }
  }
  if (!sel && !p.isEditable && !p.linkURL && p.mediaType !== 'image') {
    if (url.startsWith('lumen://app/start')) {
      if (darf) items.push({ label: 'Startseite anpassen …', click: () => openPage('werkzeuge') }, { label: 'Darstellung …', click: () => openPage('darstellung') });
    } else if (art === 'tab') {
      items.push({ label: 'Zurück', enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() }, { label: 'Vorwärts', enabled: wc.navigationHistory.canGoForward(), click: () => wc.navigationHistory.goForward() }, { label: 'Neu laden', click: () => wc.reload() });
      if (web) {
        const hat = bookmarks.some(b => b.url === url); sep();
        items.push({ label: hat ? 'Lesezeichen entfernen' : 'Lesezeichen setzen', click: () => { const i = bookmarks.findIndex(b => b.url === url); if (i >= 0) bookmarks.splice(i, 1); else bookmarks.push({ url, title: (wc.getTitle() || url).slice(0, 60) }); saveBookmarks(); sendTabs(); } },
          { label: 'Link der Seite kopieren', click: () => clipboard.writeText(url) },
          { label: 'QR-Code für diese Seite …', enabled: darf, click: () => openPageQ('qr', url) },
          { label: 'Im Lesemodus öffnen', enabled: darf, click: () => wc.executeJavaScript(readerJs()).catch(() => {}) });
        sep();
        items.push({ label: 'Seite auf Deutsch übersetzen', click: () => seiteUebersetzen(wc, i18n.sprache()) });
        if (darf && kiBereit()) items.push({ label: 'Seite von Lumi zusammenfassen lassen', click: async () => { let t = ''; try { t = await wc.executeJavaScript("((document.querySelector('article')||document.querySelector('main')||document.body).innerText||'').slice(0,24000)"); } catch {} if (t.trim()) kiOeffnen('zusammenfassen', t, { titel: wc.getTitle() }); } });
      } else sep();
      items.push(kmSprechen.has(wc.id) ? { label: 'Vorlesen stoppen', click: () => { kmSprechen.delete(wc.id); wc.executeJavaScript('speechSynthesis.cancel()').catch(() => {}); } }
        : { label: 'Seite vorlesen', click: async () => { let t = ''; try { t = await wc.executeJavaScript("((document.querySelector('article')||document.querySelector('main')||document.body).innerText||'').slice(0,20000)"); } catch {} kmVorlesen(wc, t); } },
        { label: 'Drucken …', click: () => wc.print() });
      sep();
      const z = Math.round(wc.getZoomFactor() * 100);
      items.push({ label: 'Zoom (jetzt ' + z + ' %)', submenu: [{ label: 'Vergrössern', click: () => seiteZoom(1) }, { label: 'Verkleinern', click: () => seiteZoom(-1) }, { label: 'Originalgrösse (100 %)', click: () => seiteZoom(0) }] });
    }
  }
  while (items.length && items[items.length - 1].type === 'separator') items.pop();
  while (items.length && items[0].type === 'separator') items.shift();
  for (let i = items.length - 1; i > 0; i--) if (items[i].type === 'separator' && items[i - 1].type === 'separator') items.splice(i, 1);
  if (items.length && !wc.isDestroyed()) Menu.buildFromTemplate(items).popup({ window: BrowserWindow.fromWebContents(wc) || win || undefined });
}
function bearbeitenMenue(wc) {
  const art = (wc.getURL() || '').startsWith('lumen://') ? 'lumen' : 'app';
  wc.on('context-menu', (ev, p) => kontextMenue(wc, p, (wc.getURL() || '').startsWith('lumen://') ? 'lumen' : art));
}
app.on('web-contents-created', (e, wc) => setImmediate(() => { if (!wc.isDestroyed() && wc.listenerCount('context-menu') === 0) bearbeitenMenue(wc); }));

function newTab(url = START, hintergrund) {
  const view = new WebContentsView({
    webPreferences: {
      session: ses,
      preload: path.join(__dirname, 'ui', 'content-preload.js'),
      sandbox: true, contextIsolation: true, nodeIntegrationInSubFrames: true, devTools: false
    }
  });
  const t = { id: nextTabId++, view };
  tabs.push(t);
  win.contentView.addChildView(view);
  if (splash) win.contentView.addChildView(splash); // Startbild bleibt oben
  const wc = view.webContents;
  wc.setVisualZoomLevelLimits(1, 3).catch(() => {}); // Zoomen mit zwei Fingern auf dem Trackpad
  wc.on('zoom-changed', (ev, dir) => seiteZoom(dir === 'in' ? 1 : -1));
  wc.on('did-navigate', () => setTimeout(zoomMelden, 300));
  wc.setWindowOpenHandler(({ url, disposition }) => { if (messengerLink(url)) return { action: 'deny' }; if (/^https?:/.test(url)) newTab(url, disposition === 'background-tab'); return { action: 'deny' }; }); // ⌘-Klick: neuer Tab im Hintergrund
  wc.on('will-navigate', (ev, url) => { if (url.startsWith('lumen://app/tagebuch')) { ev.preventDefault(); return openDiary(); } { const sv = privatLib.seiteVon(url); if (sv && pv().geschuetzt(sv)) { ev.preventDefault(); return seiteOeffnen(sv === 'verlauf' ? 'verlaufSeite' : sv); } } if (ev.isMainFrame !== false && messengerLink(url, wc)) return ev.preventDefault(); if (!/^(https?|lumen):/.test(url)) { ev.preventDefault(); if (/^mailto:/.test(url)) shell.openExternal(url); } });
  wc.on('will-redirect', (ev, url, inPlace, mainFrame) => { if ((ev.isMainFrame != null ? ev.isMainFrame : mainFrame) && /^https?:/.test(wc.getURL()) && messengerLink(url, wc)) ev.preventDefault(); }); // Umleitung einer Seite zu wa.me & Co.
  for (const evName of ['did-navigate', 'did-navigate-in-page', 'page-title-updated', 'did-start-loading', 'did-stop-loading']) wc.on(evName, sendTabs);
  wc.on('context-menu', (ev, p) => kontextMenue(wc, p, 'tab')); // Zwei-Finger-Klick
  wc.on('did-navigate', (e, u) => recordHistory(wc, u));
  for (const ev of ['did-navigate', 'did-navigate-in-page']) wc.on(ev, (e, u) => { ermutigungPruefen(u); meldungLinkPruefen(u); });
  wc.on('did-navigate-in-page', (e, u, main) => { if (main && s.enabled && suchfilter.badUrl(u)) return suchSperre(wc); if (main) recordHistory(wc, u); });
  wc.on('page-title-updated', (e, title) => updateHistoryTitle(wc.getURL(), title));
  wc.loadURL(url);
  if (hintergrund && activeId != null) { layout(); sendTabs(); } else activate(t.id);
  return t;
}
function lesezeichenUmschalten(t) {
  if (!t || t.view.webContents.isDestroyed()) return;
  const url = t.view.webContents.getURL();
  if (!/^https?:/.test(url)) return;
  const i = bookmarks.findIndex(b => b.url === url);
  if (i >= 0) bookmarks.splice(i, 1); else bookmarks.push({ url, title: (t.view.webContents.getTitle() || url).slice(0, 60) });
  saveBookmarks(); sendTabs();
}
// Trackpad-Gesten (lib/wischen.js im Preload): Wischen mit zwei Fingern = zurück/vor, Zoom-Anzeige
ipcMain.on('geste', (e, d) => {
  const wc = e.sender, an = lookLoad().wischen !== false && !locked && !overlay;
  const istInner = !!(inner && inner.view.webContents === wc), t = tabs.find(x => x.view.webContents === wc), istTab = !!(t && t.id === activeId && !inner);
  if (d && d.frage) { e.returnValue = !an ? { an: false } : istInner ? { an: true, zurueck: true, vor: false } : istTab ? { an: true, zurueck: wc.navigationHistory.canGoBack(), vor: wc.navigationHistory.canGoForward() } : { an: false }; return; }
  if (!an) return;
  if (istInner && d === 'zurueck') { innerZurueck(); if (win && !win.isDestroyed()) win.webContents.focus(); }
  else if (istTab && d === 'zurueck') wc.navigationHistory.goBack();
  else if (istTab && d === 'vor') wc.navigationHistory.goForward();
});
ipcMain.on('geste-zoom', (e, scale) => {
  const t = active(); if (!t || t.view.webContents !== e.sender || !Number.isFinite(+scale)) return;
  zoomHinweis(Math.round(t.view.webContents.getZoomFactor() * Math.max(1, Math.min(5, +scale)) * 100));
});
function zoomHinweis(p) { if (win && !win.isDestroyed()) win.webContents.send('zoomHinweis', p); }
function activate(id) { activeId = id; layout(); sendTabs(); zoomMelden(); }
// ---- Ermutigungen der Vertrauensperson (Link aus dem Lumen Begleiter) → still auf die Startseite ----
const ermFile = () => path.join(app.getPath('userData'), 'ermutigungen.json');
function ermutigungen() { try { const l = JSON.parse(fs.readFileSync(ermFile(), 'utf8')); return Array.isArray(l) ? l : []; } catch { return []; } }
function ermutigungPruefen(url) {
  const er = begleiter.ermutigungAus(url); if (!er) return;
  const l = ermutigungen(); if (l.some(x => x.t === er.t && x.d === er.d)) return;
  l.push({ ...er, at: Date.now() }); try { fs.writeFileSync(ermFile(), JSON.stringify(l.slice(-50))); } catch {}
  if (Notification.isSupported()) new Notification({ title: 'Eine Ermutigung für dich', body: 'Sie steht jetzt auf deiner Startseite.' }).show();
}
function ermutigungAktuell() { const l = ermutigungen(), x = l[l.length - 1]; return x && !x.weg && Date.now() - x.at < 14 * 86400000 ? { t: x.t, v: x.v, at: x.at } : null; }
function closeTab(id) {
  const i = tabs.findIndex(t => t.id === id);
  if (i < 0) return;
  const [t] = tabs.splice(i, 1);
  win.contentView.removeChildView(t.view);
  t.view.webContents.close();
  if (!tabs.length) newTab();
  else if (activeId === id) activate(tabs[Math.min(i, tabs.length - 1)].id);
  else sendTabs();
}
const active = () => tabs.find(t => t.id === activeId);

function toUrl(input) {
  const q = String(input || '').trim();
  if (!q) return START;
  if (/^https?:\/\//i.test(q)) return q;
  if (/^[^\s]+\.[a-z]{2,}(\/.*)?$/i.test(q)) return 'https://' + q;
  return 'https://www.google.com/search?safe=active&q=' + encodeURIComponent(q);
}

// Windows: Farbe der Fensterknöpfe an die Kopfzeile anpassen (meldet browser.html)
ipcMain.handle('titelfarbe', (e, f) => {
  if (!plattform.WIN || !win || win.isDestroyed() || e.sender !== win.webContents || !f) return;
  const ok = c => typeof c === 'string' && /^rgba?\([\d\s.,]+\)$|^#[0-9a-f]{3,8}$/i.test(c);
  const hex = c => { const m = /rgba?\((\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(c); return m ? '#' + [m[1], m[2], m[3]].map(x => (+x).toString(16).padStart(2, '0')).join('') : c; };
  if (ok(f.bg) && ok(f.fg)) try { win.setTitleBarOverlay({ color: hex(f.bg), symbolColor: hex(f.fg), height: 36 }); } catch {}
});
ipcMain.handle('ui', (e, cmd, arg) => {
  const t = active();
  switch (cmd) {
    case 'navigate': closeInner(); if (t && !locked && !overlay) { const ziel = toUrl(arg); if (s.enabled && (suchfilter.badUrl(ziel) || (!/^https?:/i.test(String(arg || '').trim()) && suchfilter.bad(arg)))) suchSperre(t.view.webContents); else t.view.webContents.loadURL(ziel); } break;
    case 'back': if (inner) { innerZurueck(); break; } if (t) t.view.webContents.navigationHistory.goBack(); break;
    case 'forward': if (t) t.view.webContents.navigationHistory.goForward(); break;
    case 'reload': if (inner && webappDef(inner.name)) { const iw = inner.view.webContents; iw.__waVersuche = 0; if (iw.isCrashed() || iw.__waTimer) waNeuLaden(iw, inner.name); else iw.reload(); break; } if (t) t.view.webContents.reload(); break; // in einer Web-App lädt der Knopf die Web-App neu, nicht den Tab dahinter
    case 'newTab': closeInner(); if (!locked && !overlay) newTab(); break;
    case 'nachrichten': nachrMenu(); break;
    case 'openLink': if (typeof arg === 'string' && /^https?:\/\//.test(arg) && !locked && !overlay) { closeInner(); newTab(arg); } break;
    case 'closeTab': closeTab(arg); break;
    case 'innerZu': if (inner) { closeInner(); win.webContents.focus(); } break; // eigener Tab der Messenger-/Web-App-Ansicht
    case 'activate': closeInner(); activate(arg); break;
    case 'openSettings': openSettings(); break;
    case 'closeToBrowser': { if (inner && e.sender === inner.view.webContents) { closeInner(); win.webContents.focus(); break; } const bw = BrowserWindow.fromWebContents(e.sender); if (bw && bw !== win && !bw.isDestroyed()) bw.close(); if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } break; }
    case 'closeWizard': if (wizardWin && !wizardWin.isDestroyed()) wizardWin.close(); setTimeout(maybeTour, 700); break; // Einführung direkt nach der Einrichtung
    case 'restart': app.relaunch(); app.exit(0); break;
    case 'updateNow': if (updateQuitAt) quitForUpdate(); break;
    case 'toggleBookmark': lesezeichenUmschalten(t); break;
    case 'removeBookmark': { const i = bookmarks.findIndex(b => b.url === arg); if (i >= 0) { bookmarks.splice(i, 1); saveBookmarks(); sendTabs(); } break; }
    case 'moveBookmark': {
      const from = bookmarks.findIndex(b => b.url === (arg && arg.url));
      const to = Math.max(0, Math.min(bookmarks.length - 1, Number(arg && arg.to)));
      if (from >= 0 && Number.isInteger(to) && from !== to) { const [b] = bookmarks.splice(from, 1); bookmarks.splice(to, 0, b); saveBookmarks(); sendTabs(); }
      break;
    }
    case 'openBookmark': if (arg && arg.startsWith('lumen://app/tagebuch')) { openDiary(); break; } closeInner(); if (t && !locked && !overlay && /^(https?:|lumen:\/\/app\/bibel)/.test(arg)) t.view.webContents.loadURL(arg); break;
    case 'openDownloads': openDownloads(); break;
    case 'openDiary': openDiary(); break;
    case 'openHistory': openHistory(); break;
    case 'openCalendar': openPage('kalender', 'Lumen – Kalender', 1040, 820); break;
    case 'reader': { const at = active(); if (at && /^https?:/.test(at.view.webContents.getURL()) && !locked && !overlay) at.view.webContents.executeJavaScript(readerJs()).catch(() => {}); break; }
    case 'openStatus': openPage('status', 'Lumen – Status', 640, 760); break;
    case 'openWarum': openPage('warum'); break;
    case 'openDatenschutz': openPage('datenschutz'); break;
    case 'openPasswoerter': openPage('passwoerter'); break;
    case 'uebersetzen': uebersetzenMenu(t); break;
    case 'werbeblocker': werbeMenu(t); break;
    case 'schnellsuche': openPalette(); break;
    case 'assistent': asZuhoeren(true); break;
    case 'openMail': openPage('mail'); break;
    case 'openKarte': openPage('karte'); break;
    case 'home': closeInner(); if (!locked && !overlay) { if (t) t.view.webContents.loadURL(START); else newTab(); } break;
    case 'seite': seiteOeffnen(arg); break;
    case 'openLook': openPage('darstellung', 'Lumen – Darstellung', 720, 820); break;
    case 'einfuehrungOeffne': einfuehrungOeffne(arg); break;
    case 'openHelp': openPage('hilfe', 'Lumen – Einführung', 760, 720); break;
    case 'sos': startSos(); break;
    case 'sosWon': if (Date.now() >= sosUntil()) { const e = sosEntry(); if (e) e.widerstanden = true; diaryLog(d => { d.siege = (d.siege || 0) + 1; }); broadcastDiary(); closeOverlay(); } break;
    case 'sosNote': return sosNote(arg);
    case 'move': return noteMove(arg);
    case 'sosAnlauf': if (overlay === 'sos') closeOverlay(); if (!locked) openPage('anlaufstellen'); break; // Notfall: mit echten Menschen reden ist ein guter Ausweg
    case 'closeOverlay': if (overlay === 'sos' && Date.now() >= sosUntil()) closeOverlay(); break;
    case 'focusDone': {
      if (overlay !== 'focus' || !arg) break;
      diaryLog(d => { (d.fokus ||= []).push({ zeit: new Date().toTimeString().slice(0, 5), art: focusKind, ziel: String(arg.ziel || '').slice(0, 300), hilft: !!arg.hilft, naechster: String(arg.next || '').slice(0, 300) }); });
      broadcastDiary();
      focus.distract = 0; focus.browse = 0;
      if (arg.action === 'continue' && arg.hilft) focus.graceUntil = Date.now() + 10 * 60000;
      else if (focusKind === 'distract' && t && /^https?:/.test(t.view.webContents.getURL())) t.view.webContents.loadURL(START);
      closeOverlay();
      break;
    }
    case 'downloads': return downloads.map(publicDl);
    case 'downloadFreigeben': return downloadFreigeben(arg);
    case 'openDok': { const d = downloads.find(x => x.id === arg); if (d && d.path && /\.(pdf|txt|md)$/i.test(d.path)) { dkLoad(); dkErlaubt.add(d.path); openPageQ('dokumente', d.path); } break; }
    case 'showDownload': { const d = downloads.find(x => x.id === arg); if (d && d.path) shell.showItemInFolder(d.path); break; }
    case 'openDownload': { const d = downloads.find(x => x.id === arg); if (d && d.path) shell.openPath(d.path); break; }
    case 'zoom': seiteZoom(arg === 0 ? 0 : arg > 0 ? 1 : -1); break;
    case 'zoomMenu': zoomMenu(); break;
    case 'mehrMenu': mehrMenu(t); break; // «…» oben rechts (Aufräumen 19.12.)
    case 'profilMenu': profilMenu(); break;
    case 'profilbild': return profilBild();
    case 'timerStand': return tmStand(); // laufender Timer als kleine Anzeige oben in der Leiste, auf jedem Tab (Wunsch 19.12.)
    case 'openTimer': openPage('timer'); break;
    case 'state': return { tabs: tabs.map(tabState), locked, usage: usageInfo(), bookmarks, overlay: overlay ? { mode: overlay, ...focusInfo(), kind: focusKind, until: sosUntil(), ...(() => { const e = sosEntry() || {}; return { gedanken: e.gedanken || '', ausloeser: e.ausloeser || [], gefuehle: e.gefuehle || [], drang: e.drang || 0 }; })() } : null };
  }
  return true;
});

// ---------- Aufräumen (19.12.): «…»-Menü und Profilbild oben rechts ----------
// Seltener gebrauchte Knöpfe der Leiste wohnen im «…»-Menü; das Profilbild öffnet «Mein Profil» und das Persönliche.
function mehrMenu(t) {
  if (locked || overlay) return;
  const url = t && !inner ? t.view.webContents.getURL() : '', web = /^https?:/.test(url);
  const z = t ? Math.round(t.view.webContents.getZoomFactor() * 100) : 100;
  const spaeter = f => () => setTimeout(f, 60); // zweites Menü erst, wenn das erste zu ist
  Menu.buildFromTemplate([
    { label: 'Lesemodus', accelerator: 'Shift+CmdOrCtrl+R', registerAccelerator: false, enabled: web, click: () => { if (t && !locked && !overlay) t.view.webContents.executeJavaScript(readerJs()).catch(() => {}); } },
    { label: t && bookmarks.some(b => b.url === url) ? 'Lesezeichen entfernen' : 'Lesezeichen setzen', accelerator: 'CmdOrCtrl+D', registerAccelerator: false, enabled: web, click: () => lesezeichenUmschalten(t) },
    { label: 'Seite übersetzen …', enabled: web, click: spaeter(() => uebersetzenMenu(t)) },
    { label: 'Seitengrösse', enabled: web, submenu: [{ label: 'Vergrössern', click: () => seiteZoom(1) }, { label: 'Verkleinern', click: () => seiteZoom(-1) }, { label: 'Originalgrösse (100 %)', click: () => seiteZoom(0) }, { type: 'separator' }, { label: 'Jetzt: ' + z + ' %', enabled: false }] },
    { type: 'separator' },
    { label: 'Passwörter', accelerator: 'Alt+CmdOrCtrl+P', registerAccelerator: false, click: () => openPage('passwoerter') },
    { label: 'Verlauf', accelerator: 'CmdOrCtrl+Y', registerAccelerator: false, click: () => openHistory() },
    { label: 'Downloads', click: () => openDownloads() },
    { label: 'Werbeblocker …', enabled: web, click: spaeter(() => werbeMenu(t)) }
  ]).popup({ window: win });
}
function profilBild() {
  const l = lookOut(); let foto = '';
  try { const st = pfS(); if (st.available()) foto = st.foto() || ''; } catch {}
  return { foto: typeof foto === 'string' && foto.startsWith('data:image/jpeg;base64,') ? foto : '', name: String(l.anzeigeName || '').slice(0, 40) };
}
function profilBildSenden() { try { if (win && !win.isDestroyed()) win.webContents.send('profilbild', profilBild()); } catch {} }
function profilMenu() {
  if (locked || overlay) return;
  const n = profilBild().name;
  Menu.buildFromTemplate([
    ...(n ? [{ label: n, enabled: false }, { type: 'separator' }] : []),
    { label: 'Mein Profil', click: () => openPage('profil') },
    { label: 'Passwörter', click: () => openPage('passwoerter') },
    ...(plattform.WIN ? [] : [{ label: 'Touch ID und Code', click: () => openPage('touchid') }]),
    { label: 'Meine Statistik', click: () => openPage('statistik') },
    { type: 'separator' },
    { label: 'Einstellungen', click: () => seiteOeffnen('einstellungen') }
  ]).popup({ window: win });
}

// ---------- Werbeblocker: Menü am Schild-Knopf ----------
function werbeMenu(t) {
  const url = t && !inner ? t.view.webContents.getURL() : '';
  const i = werbe.info(/^https?:/.test(url) ? url : '');
  const neu = () => { if (t && /^https?:/.test(url)) t.view.webContents.reload(); sendWerbe(); };
  const items = [
    { label: i.an ? (i.heuteWerbung ? `Heute ${i.heuteWerbung} Werbungen und Tracker blockiert` : 'Werbeblocker ist an') : 'Werbeblocker ist aus', enabled: false }
  ];
  if (i.an && i.heuteCookies) items.push({ label: `${i.heuteCookies} Cookie-Hinweise abgelehnt`, enabled: false });
  items.push({ type: 'separator' });
  if (i.host && i.an) items.push({ label: 'Auf ' + i.host + ' blockieren', type: 'checkbox', checked: !i.ausnahme, click: m => { werbe.setzen('seite', m.checked, url); neu(); } });
  items.push({ label: 'Werbung und Tracker blockieren', type: 'checkbox', checked: i.an, click: m => { werbe.setzen('an', m.checked); neu(); } });
  items.push({ label: 'Cookie-Hinweise automatisch ablehnen', type: 'checkbox', checked: i.cookies, enabled: i.an, click: m => { werbe.setzen('cookies', m.checked); neu(); } });
  if (i.ausnahmen.length) items.push({ type: 'separator' }, { label: 'Ausnahmen', submenu: i.ausnahmen.map(h => ({ label: h + ' wieder blockieren', click: () => { werbe.setzen('entfernen', h); neu(); } })) });
  items.push({ type: 'separator' }, { label: 'Läuft nur auf diesem Mac. Messenger, Karte und Zoom bleiben unberührt.', enabled: false });
  Menu.buildFromTemplate(items).popup({ window: win });
}
function sendWerbe() {
  const t = active(); const url = t && !inner ? t.view.webContents.getURL() : '';
  const i = werbe.info(/^https?:/.test(url) ? url : '');
  if (win && !win.isDestroyed()) win.webContents.send('werbeblocker', { an: i.an && !i.ausnahme, web: !!i.host });
}

// ---------- Schnellsuche (⌘K): Werkzeuge, Seiten, Lesezeichen, Bibelstellen, Einstellungen ----------
let palette = null;
function closePalette() {
  if (!palette) return;
  const v = palette; palette = null;
  try { win.contentView.removeChildView(v); } catch {}
  try { v.webContents.close(); } catch {}
  const t = active();
  if (inner && inner.view.webContents && !inner.view.webContents.isDestroyed()) inner.view.webContents.focus(); else if (t) t.view.webContents.focus();
}
function openPalette() {
  if (!win || win.isDestroyed() || overlay || splash) return;
  if (palette) return closePalette();
  if (win.isMinimized()) win.restore(); win.show(); win.focus();
  palette = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'ui', 'ui-preload.js'), sandbox: true, devTools: false } });
  palette.setBackgroundColor('#00000000');
  palette.webContents.loadURL('lumen://app/schnellsuche.html');
  palette.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  palette.webContents.on('will-navigate', ev => ev.preventDefault());
  const v = palette;
  palette.webContents.on('did-finish-load', () => { if (palette === v) v.webContents.focus(); });
  palette.webContents.on('blur', () => setTimeout(() => { if (palette === v && win && win.isFocused() && !v.webContents.isDestroyed() && !v.webContents.isFocused()) closePalette(); }, 120));
  win.contentView.addChildView(palette);
  layout();
}
function schnellNavigieren(arg) {
  closeInner();
  if (locked || overlay) return;
  const ziel = toUrl(arg);
  const t = active();
  if (s.enabled && (suchfilter.badUrl(ziel) || (!/^https?:/i.test(String(arg || '').trim()) && suchfilter.bad(arg)))) { if (t) suchSperre(t.view.webContents); return; }
  if (t) t.view.webContents.loadURL(ziel); else newTab(ziel);
}
ipcMain.handle('schnellsuche', (e, cmd, arg) => {
  if (!palette || e.sender !== palette.webContents) return null;
  if (cmd === 'daten') {
    const t = active(), url = t ? t.view.webContents.getURL() : '';
    return { messenger: sichtbarAn(), lesezeichen: bookmarks.slice(0, 300), tabs: tabs.map(x => ({ id: x.id, title: x.view.webContents.getTitle() || 'Neuer Tab', url: x.view.webContents.getURL(), aktiv: x.id === activeId })),
      gesperrt: !!locked, glaube: glaube(), web: /^https?:/.test(url) && !inner, werbe: werbe.info(/^https?:/.test(url) ? url : '') };
  }
  if (cmd === 'verlauf') {
    const q = String(arg || '').toLowerCase().trim(); if (q.length < 2 || pv().gesperrt('verlauf')) return []; // Verlauf ist privat und gerade zu
    const seen = new Set(), out = [];
    const h = histLoad();
    for (let i = h.length - 1; i >= 0 && out.length < 6; i--) {
      const x = h[i]; if (!x || !x.url || seen.has(x.url)) continue;
      if (((x.title || '') + ' ' + x.url).toLowerCase().includes(q)) { seen.add(x.url); out.push({ url: x.url, title: x.title || x.url }); }
    }
    return out;
  }
  if (cmd === 'zu') { closePalette(); return true; }
  if (cmd !== 'los' || !arg || typeof arg !== 'object') return null;
  closePalette();
  const t = active();
  switch (arg.art) {
    case 'seite': {
      const k = String(arg.k || '');
      if (k === 'home') { closeInner(); if (!locked) { if (t) t.view.webContents.loadURL(START); else newTab(); } }
      else if (k === 'verlauf') openHistory();
      else if (k === 'downloads') openDownloads();
      else if (['status', 'hilfe', 'warum', 'datenschutz'].includes(k)) openPage(k);
      else if (k === 'sos') { if (!glaube()) startSos(); }
      else if (k === 'nachrichten' && locked) break;
      else seiteOeffnen(k);
      break;
    }
    case 'einst': openSettings(String(arg.sec || '')); break;
    case 'url': if (typeof arg.url === 'string' && /^https?:\/\//i.test(arg.url)) schnellNavigieren(arg.url); break;
    case 'suche': if (typeof arg.q === 'string' && arg.q.trim()) schnellNavigieren(arg.q.slice(0, 500)); break;
    case 'tab': if (tabs.some(x => x.id === arg.id)) { closeInner(); activate(arg.id); } break;
    case 'bibel': closeInner(); if (!locked && typeof arg.ref === 'string' && /^[\w%.-]+(\/\d{1,3}){0,2}$/.test(arg.ref)) { const u = 'lumen://app/bibel.html#' + arg.ref; if (t) t.view.webContents.loadURL(u); else newTab(u); } break;
    case 'q': if (['nachschlagen', 'uebersetzer', 'rechner', 'qr', 'ki'].includes(arg.seite)) openPageQ(arg.seite, arg.q); break;
    case 'aktion':
      if (arg.k === 'neuerTab') { closeInner(); if (!locked) newTab(); }
      else if (arg.k === 'lesemodus') { if (t && /^https?:/.test(t.view.webContents.getURL()) && !locked) { closeInner(); t.view.webContents.executeJavaScript(readerJs()).catch(() => {}); } }
      else if (arg.k === 'lesezeichen') { closeInner(); win.webContents.send('do', 'toggleBookmark'); }
      else if (arg.k === 'werbeblocker') setTimeout(() => werbeMenu(active()), 50);
      break;
  }
  return true;
});

// ---------- Sprachassistent «Hey Lumen» (Wunsch 19.12.): Weckwort und feste Befehle, kein KI-Gespräch ----------
// Ein verborgenes Fenster hört zu (nur solange Lumen offen ist) und erkennt die Sprache mit Whisper auf dem Mac.
// Erst wenn «Hey Lumen» erkannt ist, geht der Satz hierher; die Karte (assistent.html) zeigt, was Lumen getan hat.
const assistentKern = require('./ui/assistent-kern.js');
const AS_STANDARD = { an: false, empf: 'mittel', vorlesen: true, ton: true, pause: false, stimme: '' };
let asFile = null, asCfg = null, asHoerer = null, asHoererBereit = false, asModellBereit = false, asJetzt = false, asTaste = false, asLeerT = null;
let asView = null, asViewBereit = false, asWarte = [], asOffen = false, asLetzt = null, asGesperrt = false, asPauseAlt = false;
const asLoad = () => { if (asCfg) return asCfg; asFile = path.join(app.getPath('userData'), 'assistent.json'); try { asCfg = { ...AS_STANDARD, ...JSON.parse(fs.readFileSync(asFile, 'utf8')) }; } catch { asCfg = { ...AS_STANDARD }; } return asCfg; };
const asSave = () => { try { fs.writeFileSync(asFile, JSON.stringify(asCfg)); } catch {} };
const asModellDa = () => fs.existsSync(path.join(__dirname, 'ui', 'diktat', 'whisper-base', 'onnx', 'encoder_model_quantized.onnx'));
function asMikrofon() { if (process.platform !== 'darwin') return 'granted'; try { return systemPreferences.getMediaAccessStatus('microphone'); } catch { return 'granted'; } }
function asPause() { if (!asLoad().pause) return false; try { return !!(inSchlaf() || fzActive() || timerFokus); } catch { return false; } }
const asSoll = () => asLoad().an && !asGesperrt && !asPause() && asMikrofon() === 'granted' && asModellDa();
const asHoererSenden = m => { if (asHoerer && !asHoerer.isDestroyed() && asHoererBereit) asHoerer.webContents.send('assistent', m); };
function asStand() { const c = asLoad(); return { ...c, mikrofon: asMikrofon(), hoert: asSoll() && !!asHoerer && asModellBereit, laedt: asSoll() && !asModellBereit, pausiert: c.an && asPause(), modell: asModellDa(), mac: process.platform === 'darwin' }; }
function asStatusSenden() {
  const st = asStand();
  if (win && !win.isDestroyed()) win.webContents.send('assistent', { hoert: st.hoert, an: st.an });
  if (inner && inner.name === 'sprachassistent' && inner.view.webContents && !inner.view.webContents.isDestroyed()) inner.view.webContents.send('assistent', { stand: st });
}
function asHoererStart() {
  if (asHoerer && !asHoerer.isDestroyed()) return;
  asHoererBereit = false; asModellBereit = false;
  asHoerer = new BrowserWindow({ show: false, width: 200, height: 120, skipTaskbar: true, focusable: false,
    webPreferences: { preload: path.join(__dirname, 'ui', 'ui-preload.js'), sandbox: true, devTools: false, backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' } });
  const h = asHoerer;
  h.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  h.webContents.on('will-navigate', ev => ev.preventDefault());
  h.webContents.on('render-process-gone', () => { try { h.destroy(); } catch {} });
  h.on('closed', () => { if (asHoerer === h) { asHoerer = null; asHoererBereit = false; asModellBereit = false; } asStatusSenden(); });
  h.loadURL('lumen://app/assistent-hoerer.html');
}
function asHoererStopp() { clearTimeout(asLeerT); if (asHoerer && !asHoerer.isDestroyed()) asHoerer.close(); }
// Zuhören ein/aus nach Einstellung, Pause, Bildschirmsperre. Ohne Weckwort bleibt der Hörer nach ⌥ Leertaste noch 3 Minuten bereit.
function asAktualisieren() {
  if (asSoll()) { clearTimeout(asLeerT); asHoererStart(); asHoererSenden({ cmd: 'konfig', weck: true, empf: asLoad().empf }); }
  else if (asHoerer) {
    asHoererSenden({ cmd: 'konfig', weck: false, empf: asLoad().empf });
    if (!asTaste) { clearTimeout(asLeerT); asLeerT = setTimeout(() => { if (!asSoll() && !asTaste) asHoererStopp(); }, asGesperrt || !asLoad().an ? 0 : 180000); }
  }
  asStatusSenden();
}
// ⌥ Leertaste, Klick auf das Mikrofon oder das Licht: sofort zuhören, ohne Weckwort
async function asZuhoeren(ausTaste) {
  if (!win || win.isDestroyed()) return;
  if (!asModellDa()) return asZeigen({ zustand: 'fehler', titel: asT('Die Spracherkennung fehlt'), text: asT('Diese Lumen-Version wurde ohne Spracherkennung gebaut. Ein Update bringt sie mit.') });
  if (asMikrofon() !== 'granted') {
    let ok = false; try { ok = process.platform !== 'darwin' || await systemPreferences.askForMediaAccess('microphone'); } catch {}
    if (!ok) return asZeigen({ zustand: 'fehler', titel: asT('Kein Zugriff auf das Mikrofon'), text: asT('Erlaube ihn in den Systemeinstellungen › Datenschutz & Sicherheit › Mikrofon › Lumen.') });
  }
  asTaste = true; clearTimeout(asLeerT);
  asZeigen({ zustand: 'hoert', taste: !!ausTaste });
  asHoererStart();
  if (asHoererBereit) asHoererSenden({ cmd: 'jetzt' }); else asJetzt = true;
}
function asTasteEnde() { if (!asTaste) return; asTaste = false; asAktualisieren(); }
// ---------- Karte über dem Fenster ----------
function asViewSicher() {
  if (asView && asView.webContents && !asView.webContents.isDestroyed()) return asView;
  asViewBereit = false;
  asView = new WebContentsView({ webPreferences: { preload: path.join(__dirname, 'ui', 'ui-preload.js'), sandbox: true, devTools: false, autoplayPolicy: 'no-user-gesture-required' } });
  asView.setBackgroundColor('#00000000');
  asView.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  asView.webContents.on('will-navigate', ev => ev.preventDefault());
  asView.webContents.on('render-process-gone', () => { asSchliessen(); asView = null; });
  asView.webContents.loadURL('lumen://app/assistent.html');
  return asView;
}
function asAnKarte(m) { if (asView && asViewBereit && !asView.webContents.isDestroyed()) asView.webContents.send('assistent', m); else asWarte.push(m); }
function asZeigen(m) {
  if (!win || win.isDestroyed() || splash) return;
  if (palette) closePalette();
  const v = asViewSicher();
  if (!asOffen) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); asOffen = true; win.contentView.addChildView(v); layout(); v.webContents.focus(); }
  asAnKarte(m);
}
function asSchliessen() {
  asHoererSenden({ cmd: 'stumm', an: false }); asHoererSenden({ cmd: 'abbrechen' }); asTasteEnde();
  if (!asOffen) return; asOffen = false; asWarte = [];
  try { win.contentView.removeChildView(asView); } catch {}
  const t = active();
  if (inner && inner.view.webContents && !inner.view.webContents.isDestroyed()) inner.view.webContents.focus(); else if (t) t.view.webContents.focus();
}
function asKonfigKarte() { const c = asLoad(); asAnKarte({ konfig: { vorlesen: c.vorlesen, ton: c.ton, stimme: c.stimme } }); }
function asVomHoerer(m) {
  if (process.env.LUMEN_AS_DEBUG && m.art !== 'pegel') console.log('AS', JSON.stringify(m));
  switch (m.art) {
    case 'gestartet': asHoererBereit = true; asHoererSenden({ cmd: 'konfig', weck: asSoll(), empf: asLoad().empf }); if (asJetzt) { asJetzt = false; asHoererSenden({ cmd: 'jetzt' }); } break;
    case 'bereit': asModellBereit = true; asStatusSenden(); break;
    case 'geweckt': asZeigen({ zustand: 'hoert' }); break;
    case 'pegel': if (asOffen) asAnKarte({ zustand: 'pegel', p: +m.p || 0 }); break;
    case 'denkt': if (asOffen) asAnKarte({ zustand: 'denkt' }); break;
    case 'befehl': if (typeof m.text === 'string') asBefehl(m.text.slice(0, 600)); break;
    case 'nichts': if (asOffen) asAnKarte({ zustand: 'nichts' }); asTasteEnde(); break;
    case 'fehler':
      asTasteEnde();
      if (m.text === 'mikrofon') asZeigen({ zustand: 'fehler', titel: asT('Das Mikrofon liess sich nicht einschalten'), text: asT('Erlaube es in den Systemeinstellungen › Datenschutz & Sicherheit › Mikrofon › Lumen, oder schliesse eine andere App, die es gerade braucht.') });
      else if (asOffen) asAnKarte({ zustand: 'fehler', titel: asT('Die Spracherkennung konnte nicht starten'), text: asT('Versuche es nochmals.') });
      break;
  }
  return true;
}
const AS_SELBST = ['uhrzeit', 'datum', 'rechnen', 'vorlesen', 'hilfe', 'unbekannt'];
// Antworten in der Sprache von Lumen: deutscher Text mit {0}, {1} … als Schlüssel im Wörterbuch (i18n/*.json)
const asT = (s, ...a) => { let r = i18n.t(s); a.forEach((x, i) => { r = r.split('{' + i + '}').join(String(x)); }); return r; };
// Uhrzeit zum Vorlesen: auf Deutsch «9 Uhr 30» statt «09:30 Uhr», sonst so lassen
const asSprechZeit = t => i18n.sprache() === 'de' ? t.replace(/(\d\d):(\d\d) Uhr/, (m, h, mi) => +h + ' Uhr' + (+mi ? ' ' + +mi : '')) : t;
const asSeite = k => i18n.t(assistentKern.NAMEN[k] || k);
const AS_TAGE = { de: ['Heute', 'Morgen', 'Übermorgen'], fr: ['Aujourd’hui', 'Demain', 'Après-demain'], it: ['Oggi', 'Domani', 'Dopodomani'], en: ['Today', 'Tomorrow', 'The day after tomorrow'] };
// Sieht der Satz wie eine Wissensfrage aus? (für die KI-Hilfe)
const asIstFrage = t => /\?\s*$/.test(t) || /^(wer|was|wie|wann|wo|warum|wieso|weshalb|welche[rsmn]?|erkläre?|erzähl|qui|que|quoi|comment|quand|où|pourquoi|quel(le)?s?|chi|che|cosa|come|quando|dove|perché|quale|who|what|how|when|where|why|which|explain|tell me)\b/i.test(String(t).trim());
async function asBefehl(text) {
  asTasteEnde();
  const b = assistentKern.verstehen(text, new Date(), i18n.sprache()); let gesagt = String(text).replace(/[.。]+$/, '').trim().slice(0, 200);
  if (b.art === 'leer') { if (asOffen) asAnKarte({ zustand: 'nichts' }); return; }
  if (b.art === 'stopp') return asSchliessen();
  // KI-Hilfe (falls eingeschaltet): Wissensfragen, die kein fester Befehl sind, beantwortet das eigene Modell
  // «Hey Lumen, frag Lumi …» geht immer an Lumi (Whisper schreibt den Namen manchmal «Lumie» oder «Lumy»)
  const anLumi = /^(?:frag(?:e)?|demande à|chiedi a|ask)\s+lum(?:i|ie|y)[,:.]?\s+(.+)$/i.exec(gesagt) || /^lum(?:i|ie|y)[,:]\s*(.+)$/i.exec(gesagt);
  if (anLumi || ((b.art === 'unbekannt' || (b.art === 'q' && b.seite === 'nachschlagen')) && asIstFrage(gesagt))) if (kiBereit() && !locked && !overlay) {
    if (anLumi) gesagt = anLumi[1];
    asZeigen({ zustand: 'ergebnis', gesagt, antwort: { art: 'info', titel: asT('Ich überlege …'), text: asT('Lumi sucht auf deinem Mac eine Antwort.') } });
    const r = await ki().kurzeAntwort(gesagt);
    if (r.fehler) return asZeigen({ zustand: 'ergebnis', gesagt, antwort: { art: 'warn', titel: asT('Das hat nicht geklappt'), text: r.fehler } });
    return asZeigen({ zustand: 'ergebnis', gesagt, antwort: { art: 'info', titel: 'Lumi', text: r.text + (r.gefiltert ? '' : '\n' + asT('KI-Antwort, kann Fehler enthalten')), sprich: r.text, knoepfe: [{ t: asT('Bei Lumi weiterfragen'), a: 'oeffnen:ki', p: true }] } });
  }
  if (AS_SELBST.includes(b.art)) return asZeigen({ zustand: 'selbst', gesagt, befehl: b });
  let antwort;
  try { antwort = await asAusfuehren(b); } catch (err) { antwort = { art: 'warn', titel: asT('Das hat nicht geklappt'), text: String((err && err.message) || '') }; }
  if (antwort) asZeigen({ zustand: 'ergebnis', gesagt, antwort });
}
if (process.env.LUMEN_AS_DEBUG) global.lumenAsBefehl = asBefehl; // nur zum Prüfen ohne Mikrofon
const asNeuLaden = name => { if (inner && inner.name === name && inner.view.webContents && !inner.view.webContents.isDestroyed()) inner.view.webContents.reload(); };
const asUhr = ms => new Date(ms).toTimeString().slice(0, 5);
const asSperrAntwort = () => ({ art: 'info', titel: asT('Lumen ist gerade gesperrt'), text: asT('Das geht erst wieder, wenn die Sperre vorbei ist.') });
function asOeffnen(k) {
  const t = active();
  if (k === 'startseite') { closeInner(); if (!locked) { if (t) t.view.webContents.loadURL(START); else newTab(); } }
  else if (k === 'neuerTab') { closeInner(); if (!locked) newTab(); }
  else if (k === 'verlauf') openHistory();
  else if (k === 'downloads') openDownloads();
  else seiteOeffnen(k);
}
async function asAusfuehren(b) {
  const K = assistentKern;
  switch (b.art) {
    case 'oeffnen': {
      if ((locked || overlay) && !['verlauf', 'downloads'].includes(b.seite)) return asSperrAntwort();
      asOeffnen(b.seite);
      return { titel: b.seite === 'neuerTab' ? asSeite(b.seite) : asT('{0} ist offen', asSeite(b.seite)), schnellZu: true };
    }
    case 'zurueck': { const t = active(); if (inner) closeInner(); else if (t && t.view.webContents.navigationHistory.canGoBack()) t.view.webContents.navigationHistory.goBack(); return { titel: asT('Zurück'), schnellZu: true }; }
    case 'aufgabe': {
      if (b.termin && b.datum) { // Termin mit Datum: in den Lumen-Kalender (mit Erinnerung 30 Minuten vorher, wenn eine Zeit genannt ist)
        const r = termine().setzen({ t: b.t, datum: b.datum, von: b.zeit, ganz: !b.zeit, erin: b.zeit ? 30 : null });
        if (!r.ok) return { art: 'warn', titel: asT('Der Termin liess sich nicht speichern'), text: asT(r.error || '') };
        asLetzt = { art: 'termin', id: r.id }; asNeuLaden('kalender');
        const wann = K.datumText(b.datum, b.zeit, undefined, i18n.sprache());
        return { titel: asT('Termin gespeichert'), text: b.t + ' · ' + wann + (b.zeit ? '\n' + asT('Lumen erinnert dich 30 Minuten vorher.') : ''), knoepfe: [{ t: asT('Rückgängig'), a: 'rueck' }, { t: asT('Kalender'), a: 'oeffnen:kalender' }], sprich: asT('Termin gespeichert: {0}, {1}.', b.t, asSprechZeit(wann)) };
      }
      const x = agClean({ t: b.t, datum: b.datum, zeit: b.zeit }); if (!x) return null;
      agLoad().liste.push(x); agSave(); asLetzt = { art: 'aufgabe', id: x.id }; asNeuLaden('aufgaben'); asNeuLaden('kalender');
      const wann = K.datumText(x.datum, x.zeit, undefined, i18n.sprache());
      const titel = asT(b.termin ? 'Termin gespeichert' : x.zeit ? 'Erinnerung gespeichert' : 'Aufgabe gespeichert');
      return { titel, text: x.t + (wann ? ' · ' + wann : '') + (x.zeit ? '\n' + asT('Lumen erinnert dich mit einer Mitteilung.') : ''), knoepfe: [{ t: asT('Rückgängig'), a: 'rueck' }, { t: asT('Öffnen'), a: 'oeffnen:aufgaben' }], sprich: wann ? asT('Gespeichert: {0}, {1}.', x.t, asSprechZeit(wann)) : asT('Gespeichert: {0}.', x.t) };
    }
    case 'notiz': {
      const a = nzLoad(), esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const worte = b.text.split(/\s+/), titel = worte.length <= 8 ? b.text : worte.slice(0, 6).join(' ') + ' …';
      const n = { id: nzId(), erstellt: Date.now(), geaendert: Date.now(), titel: titel.slice(0, 200), html: worte.length <= 8 ? '' : '<p>' + esc(b.text) + '</p>', ordner: '', pin: false };
      a.notizen.push(n); nzSave(true); asLetzt = { art: 'notiz', id: n.id }; asNeuLaden('notizen');
      return { titel: asT('Notiz gespeichert'), text: b.text, knoepfe: [{ t: asT('Rückgängig'), a: 'rueck' }, { t: asT('Öffnen'), a: 'oeffnen:notizen' }], sprich: asT('Notiert.') };
    }
    case 'timer': {
      const t = tmLoad();
      if (t.laeuft && t.laeuft.sperre && t.laeuft.phase === 'arbeit') return { art: 'info', titel: asT('Gerade läuft eine Lernzeit'), text: asT('Sie lässt sich nur auf der Timer-Seite beenden.'), knoepfe: [{ t: asT('Timer öffnen'), a: 'oeffnen:timer' }] };
      const l = { titel: b.titel || asT('Timer'), arbeit: b.min, pause: 0, runden: 1, runde: 1, phase: 'arbeit', sperre: false };
      t.laeuft = l; tmPhase(l); tmSave(); tmSend(); asLetzt = { art: 'timer', start: l.start };
      const d = K.dauerText(b.min, i18n.sprache());
      return { titel: asT('Timer läuft: {0}', d), text: (b.titel ? b.titel + ' · ' : '') + asT('fertig um {0} Uhr. Lumen meldet sich mit einem Ton.', asUhr(l.ende)), knoepfe: [{ t: asT('Abbrechen'), a: 'rueck' }, { t: asT('Timer öffnen'), a: 'oeffnen:timer' }], sprich: asT('Timer für {0} läuft.', d) };
    }
    case 'timerStopp': {
      const t = tmLoad(), l = t.laeuft;
      if (!l) return { art: 'info', titel: asT('Es läuft gerade kein Timer'), schnellZu: false };
      if (l.sperre && l.phase === 'arbeit') return { art: 'info', titel: asT('Gerade läuft eine Lernzeit'), text: asT('Sie lässt sich nur auf der Timer-Seite beenden.'), knoepfe: [{ t: asT('Timer öffnen'), a: 'oeffnen:timer' }] };
      t.laeuft = null; timerFokus = null; clearTimeout(tmT); tmSave(); tmSend();
      return { titel: asT('Timer beendet'), text: l.titel, sprich: asT('Timer beendet.') };
    }
    case 'timerStand': {
      const l = tmLoad().laeuft; if (!l) return { art: 'info', titel: asT('Es läuft gerade kein Timer') };
      const rest = Math.max(0, l.ende - Date.now()) / 60000, d = K.dauerText(rest >= 2 ? Math.round(rest) : Math.round(rest * 60) / 60, i18n.sprache());
      return { art: 'info', titel: asT('Noch {0}', d), text: l.titel + ' · ' + asT('fertig um {0} Uhr', asUhr(l.ende)), sprich: asT('Noch {0}.', d) };
    }
    case 'wecker': {
      const t = tmLoad(); if (t.wecker.length >= 20) return { art: 'info', titel: asT('Du hast schon 20 Wecker'), knoepfe: [{ t: asT('Wecker öffnen'), a: 'oeffnen:timer' }] };
      const w = { id: String(Date.now()), zeit: b.zeit, titel: '', tage: [], an: true }; t.wecker.push(w); tmSave(); tmSend(); asLetzt = { art: 'wecker', id: w.id };
      const wann = K.datumText(b.datum, b.zeit, undefined, i18n.sprache()), de = i18n.sprache() === 'de';
      return { titel: asT('Wecker gestellt: {0} Uhr', b.zeit), text: (wann ? wann.replace(/^./, c => c.toUpperCase()) + '. ' : '') + asT('Lumen muss dann offen sein.'), knoepfe: [{ t: asT('Rückgängig'), a: 'rueck' }, { t: asT('Wecker öffnen'), a: 'oeffnen:timer' }],
        sprich: de ? 'Wecker gestellt auf ' + +b.zeit.slice(0, 2) + ' Uhr' + (+b.zeit.slice(3) ? ' ' + +b.zeit.slice(3) : '') + '.' : asT('Wecker gestellt auf {0}.', b.zeit) };
    }
    case 'suche': {
      if (locked || overlay) return asSperrAntwort();
      setTimeout(() => { asSchliessen(); schnellNavigieren(b.q); }, 700);
      return { art: 'info', titel: asT('Ich suche nach «{0}»', b.q), text: asT('Gefiltert wie jede Suche in Lumen.'), schnellZu: true };
    }
    case 'q': {
      if (locked || overlay) return asSperrAntwort();
      setTimeout(() => { asSchliessen(); openPageQ(b.seite, b.q); }, 700);
      return { art: 'info', titel: asT(b.seite === 'uebersetzer' ? 'Übersetzer: «{0}»' : 'Nachschlagen: «{0}»', b.q), schnellZu: true };
    }
    case 'notfall': {
      if (glaube()) return { art: 'info', titel: asT('Atme ruhig durch'), text: asT('Du bist nicht allein. Halte kurz inne und sprich ein Gebet oder schreib auf, was dich bewegt.'), knoepfe: [{ t: asT('Tagebuch'), a: 'oeffnen:tagebuch' }, { t: asT('Heute'), a: 'oeffnen:heute' }] };
      asSchliessen(); startSos(); return null;
    }
    case 'wetter': {
      await wxRefresh().catch(() => {}); const w = wxLoad();
      if (!w.ort) return { art: 'info', titel: asT('Für das Wetter brauche ich deinen Ort'), text: asT('Lege ihn einmal auf der Seite «Wetter» fest.'), knoepfe: [{ t: asT('Wetter öffnen'), a: 'oeffnen:wetter', p: true }] };
      const d = w.daten; if (!d || !d.daily) return { art: 'info', titel: asT('Das Wetter ist gerade nicht erreichbar'), text: asT('Ohne Internet kann Lumen es nicht abfragen.') };
      const i = Math.min(b.tag || 0, d.daily.time.length - 1), code = i18n.t((WX_CODES[d.daily.weather_code[i]] || [''])[0]);
      const max = Math.round(d.daily.temperature_2m_max[i]), min = Math.round(d.daily.temperature_2m_min[i]), regen = d.daily.precipitation_probability_max ? d.daily.precipitation_probability_max[i] : null;
      const tag = i <= 2 ? (AS_TAGE[i18n.sprache()] || AS_TAGE.de)[i] : asT('Am {0}', d.daily.time[i]), jetzt = i === 0 && d.current ? Math.round(d.current.temperature_2m) : null;
      return { art: 'info', gross: (jetzt != null ? jetzt : max) + '°', titel: w.ort.name + (code ? ': ' + code : ''), text: asT('{0} {1}° bis {2}°', tag, min, max) + (regen != null ? asT(', Regenrisiko {0} %', regen) : ''), knoepfe: [{ t: asT('Wetter öffnen'), a: 'oeffnen:wetter' }],
        sprich: asT('{0} in {1}: {2}{3} bis {4} Grad', tag, w.ort.name, code ? code + ', ' : '', min, max) + (regen != null && regen >= 30 ? asT(', Regenrisiko {0} Prozent', regen) : '') + '.' };
    }
    case 'aus': {
      asLoad().an = false; asSave(); asAktualisieren();
      return { art: 'info', titel: asT('Ich höre nicht mehr zu'), text: asT('Einschalten: Werkzeuge › Sprachassistent. Mit ⌥ Leertaste hörst du mich trotzdem jederzeit einmal.'), knoepfe: [{ t: asT('Einstellungen'), a: 'oeffnen:sprachassistent' }] };
    }
  }
  return null;
}
function asKnopf(a) {
  if (a === 'rueck') {
    const l = asLetzt; asLetzt = null; if (!l) return null;
    if (l.art === 'aufgabe') { const g = agLoad(); g.liste = g.liste.filter(x => x.id !== l.id); agSave(); asNeuLaden('aufgaben'); return { art: 'info', titel: asT('Aufgabe entfernt') }; }
    if (l.art === 'termin') { termine().loeschen(l.id); asNeuLaden('kalender'); return { art: 'info', titel: asT('Termin entfernt') }; }
    if (l.art === 'notiz') { const z = nzLoad(); z.notizen = z.notizen.filter(x => x.id !== l.id); nzSave(true); asNeuLaden('notizen'); return { art: 'info', titel: asT('Notiz entfernt') }; }
    if (l.art === 'wecker') { const t = tmLoad(); t.wecker = t.wecker.filter(x => x.id !== l.id); tmSave(); tmSend(); return { art: 'info', titel: asT('Wecker entfernt') }; }
    if (l.art === 'timer') { const t = tmLoad(); if (t.laeuft && t.laeuft.start === l.start && !t.laeuft.sperre) { t.laeuft = null; clearTimeout(tmT); tmSave(); tmSend(); } return { art: 'info', titel: asT('Timer abgebrochen') }; }
    return null;
  }
  const m = /^(oeffnen|rechner):(.{1,300})$/.exec(a); if (!m) return null;
  asSchliessen();
  if (m[1] === 'oeffnen' && /^[a-zA-Z]+$/.test(m[2])) { if (!(locked || overlay)) asOeffnen(m[2]); }
  else if (m[1] === 'rechner') openPageQ('rechner', m[2]);
  return null;
}
ipcMain.handle('assistent', async (e, cmd, arg) => {
  const wc = e.sender, url = wc.getURL() || '';
  if (asHoerer && !asHoerer.isDestroyed() && wc === asHoerer.webContents) return cmd === 'hoerer' && arg && typeof arg === 'object' ? asVomHoerer(arg) : null;
  if (asView && asView.webContents && wc === asView.webContents) {
    if (cmd === 'bereit') { asViewBereit = true; asKonfigKarte(); const w = asWarte; asWarte = []; for (const m of w) asAnKarte(m); return true; }
    if (cmd === 'zu') { asSchliessen(); return true; }
    if (cmd === 'hoeren') { asZuhoeren(false); return true; }
    if (cmd === 'spricht') { asHoererSenden({ cmd: 'stumm', an: !!arg }); return true; }
    if (cmd === 'knopf') return asKnopf(String(arg || ''));
    return null;
  }
  if (url.startsWith('lumen://app/sprachassistent')) {
    if (cmd === 'stand') return asStand();
    if (cmd === 'setzen' && arg && typeof arg === 'object') {
      const c = asLoad();
      if ('an' in arg) { c.an = !!arg.an; if (c.an && asMikrofon() !== 'granted' && process.platform === 'darwin') { try { await systemPreferences.askForMediaAccess('microphone'); } catch {} } }
      if (['tief', 'mittel', 'hoch'].includes(arg.empf)) c.empf = arg.empf;
      for (const k of ['vorlesen', 'ton', 'pause']) if (k in arg) c[k] = !!arg[k];
      if (typeof arg.stimme === 'string') c.stimme = arg.stimme.slice(0, 120);
      asSave(); asKonfigKarte(); asAktualisieren(); return asStand();
    }
    if (cmd === 'jetzt') { asZuhoeren(true); return true; }
    if (cmd === 'mikrofonFreigabe') { if (process.platform === 'darwin') shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone'); return true; }
    return null;
  }
  return null;
});

// ---------- Einstellungen ----------
const unlockedUntil = new Map();
const isUnlocked = wc => !s.pinHash || (unlockedUntil.get(wc.id) || 0) > Date.now();

let wizardWin = null;
function openWizard() {
  if (wizardWin && !wizardWin.isDestroyed()) return wizardWin.focus();
  wizardWin = new BrowserWindow({
    width: 680, height: 720, resizable: false, title: 'Lumen einrichten', backgroundColor: '#fbf4e8', parent: win || undefined, modal: !!win,
    webPreferences: { preload: path.join(__dirname, 'ui', 'ui-preload.js'), sandbox: true, devTools: false }
  });
  wizardWin.setMenuBarVisibility(false);
  wizardWin.loadURL('lumen://app/wizard.html');
}
// ---- Notfall und Fokus-Wächter ----
const DISTRACT = ['srf.ch', '20min.ch', 'blick.ch', 'watson.ch', 'nzz.ch', 'tagesanzeiger.ch', 'bazonline.ch', 'luzernerzeitung.ch', 'aargauerzeitung.ch', 'nau.ch', 'cash.ch',
  'spiegel.de', 'bild.de', 'welt.de', 'n-tv.de', 'tagesschau.de', 'zdf.de', 'faz.net', 'sueddeutsche.de', 'focus.de', 't-online.de', 'stern.de', 'zeit.de', 'orf.at', 'krone.at',
  'cnn.com', 'bbc.com', 'bbc.co.uk', 'nytimes.com', 'theguardian.com', 'foxnews.com', 'reuters.com', 'apnews.com', 'aljazeera.com', 'news.google.com', 'msn.com', 'yahoo.com', 'gmx.ch', 'web.de',
  'youtube.com', 'reddit.com', 'instagram.com', 'facebook.com', 'tiktok.com', 'x.com', 'twitter.com', 'threads.net', '9gag.com', 'twitch.tv', 'pinterest.com', 'tumblr.com', 'vimeo.com', 'dailymotion.com',
  'amazon.de', 'amazon.com', 'galaxus.ch', 'digitec.ch', 'zalando.ch', 'aliexpress.com', 'temu.com', 'wish.com', 'ricardo.ch', 'tutti.ch', 'ebay.de', 'ebay.ch', 'anibis.ch',
  'transfermarkt.de', 'transfermarkt.ch', 'kicker.de', 'sport1.de', 'ran.de', 'chess.com', 'wikipedia.org'];
// Kirchliches zählt nie als Ablenkung
const CHURCH_SITES = ['vaticannews.va', 'vatican.va', 'catholon.com', 'kath.ch', 'katholisch.de', 'domradio.de', 'kath.net', 'catholicnewsagency.com', 'ewtn.de', 'ewtn.com',
  'die-tagespost.de', 'kirche-in-not.ch', 'kirche-in-not.de', 'petrusbruderschaft.de', 'fssp.org', 'pius.info', 'bistum-chur.ch', 'bistum-basel.ch', 'bistum-stgallen.ch',
  'kathpedia.com', 'erzabtei-beuron.de', 'stundenbuch.katholisch.de', 'bibleserver.com', 'radiovaticana.va', 'opusdei.org', 'kirchenzeitung.ch', 'livenet.ch', 'adoremus.ch'];
const CHURCH_WORDS = /\b(messe|heilige messe|hl\. messe|rosenkranz|predigt|katechese|katechismus|heilige[rn]?|gebet|beten|papst|kirche|kirchlich|evangelium|bibel|jesus|christus|maria|gottesdienst|anbetung|beichte|eucharistie|liturgie|vatikan|bischof|priester|kloster|novene|vesper|laudes|lobpreis|glaube|catholic|katholisch|rosary|sermon|homily|mass)\b/i;
const DEFAULT_ALTERNATIVES = ['Laufen oder spazieren gehen', '20 Liegestützen', 'Jemanden anrufen', 'Kalt duschen', 'Rosenkranz beten', 'Aufräumen', 'Ein Buch lesen', 'Zu den anderen gehen'];
const focus = { distract: 0, browse: 0, away: 0, graceUntil: 0, lastHost: '' };
let focusKind = null;
function hostIn(host, list) { host = host.replace(/^www\./, ''); return list.some(d => host === d || host.endsWith('.' + d)); }
function focusInfo() {
  const dd = diaryLoad(), today = dd.days[todayStr()] || {};
  const open = (today.tasks || []).flat().filter(x => x && x.t && !x.d).map(x => x.t);
  const c = dd.config || {};
  return { tasks: open.slice(0, 9), leitsatz: today.leitsatz || '', why: c.why || '', contact: c.contact || '',
    alternativen: (c.alternativen && c.alternativen.length ? c.alternativen : DEFAULT_ALTERNATIVES), alternative: (sosEntry() || {}).alternative || '', plaene: Array.isArray(c.plaene) ? c.plaene : [] };
}
function todayStr(d = new Date()) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
const SERVER_KEYS = ['notfall', 'fokus', 'siege', 'fallZeit', 'sperren', 'zeit', 'bewegung', 'lernzeit'];
// Bewegung statt Bildschirm: kurze Übung als erledigt vermerken (aus Notfall, Fokus-Pause oder Tagebuch)
function noteMove(arg) {
  if (!arg || typeof arg.t !== 'string') return false;
  diaryLog(d => { (d.bewegung ||= []).push({ t: arg.t.slice(0, 80), zeit: new Date().toTimeString().slice(0, 5), anlass: ['notfall', 'fokus', 'risiko', 'tagebuch'].includes(arg.anlass) ? arg.anlass : 'tagebuch' }); });
  broadcastDiary(); return true;
}
function diaryLog(fn) { const dd = diaryLoad(), k = todayStr(); dd.days[k] ||= {}; fn(dd.days[k]); dd.days[k]._t = Date.now(); diarySave(); }
// Notfall: sperrt den Browser 12 Minuten lang ganz (übersteht auch einen Neustart)
const SOS_MIN = 12;
const sosUntil = () => diaryLoad().sosUntil || 0;
function sosEntry() { const dd = diaryLoad(), e = dd.sosEntry; return e && dd.days[e.day] && (dd.days[e.day].notfall || [])[e.i]; }
function sosNote(arg) {
  const e = sosEntry(); if (!e || !arg) return false;
  if (typeof arg.gedanken === 'string') e.gedanken = arg.gedanken.slice(0, 4000);
  if (Array.isArray(arg.ausloeser)) e.ausloeser = arg.ausloeser.map(String).slice(0, 12);
  if (Array.isArray(arg.gefuehle)) e.gefuehle = arg.gefuehle.map(String).slice(0, 12);
  if (typeof arg.alternative === 'string') e.alternative = arg.alternative.slice(0, 200);
  if ('drangNachher' in arg) e.drangNachher = Math.max(0, Math.min(10, Math.round(+arg.drangNachher || 0)));
  if ('drang' in arg) e.drang = Math.max(0, Math.min(10, Math.round(+arg.drang || 0)));
  diarySave(); broadcastDiary(); return true;
}
function broadcastDiary() { if (diaryWin && !diaryWin.isDestroyed()) diaryWin.webContents.send('diary-changed'); }
// Modus (Wahl 17.12.): 'glaube' = sicher surfen und im Glauben wachsen, ohne Reinheits-Teile; 'kampf' = alles (Standard für Bestehende)
const glaube = () => s && s.modus === 'glaube';
function startSos() {
  if (glaube()) return;
  const dd = diaryLoad();
  if (!(dd.sosUntil > Date.now())) {
    dd.sosUntil = Date.now() + SOS_MIN * 60000;
    const k = todayStr(); dd.days[k] ||= {};
    (dd.days[k].notfall ||= []).push({ zeit: new Date().toTimeString().slice(0, 5), gedanken: '', ausloeser: [], widerstanden: false });
    dd.sosEntry = { day: k, i: dd.days[k].notfall.length - 1 };
    diarySave();
  }
  if (overlay === 'focus') { focusKind = null; }
  overlay = null; openOverlay('sos');
}
function openOverlay(mode, extra = {}) {
  if (!win || win.isDestroyed()) return;
  if (overlay === 'focus' && mode === 'sos') return; // Fokus-Fragen zuerst beantworten
  overlay = mode; layout();
  const e = sosEntry() || {};
  win.webContents.send('overlay', { mode, ...focusInfo(), until: sosUntil(), gedanken: e.gedanken || '', ausloeser: e.ausloeser || [], gefuehle: e.gefuehle || [], drang: e.drang || 0, ...extra });
  win.show(); win.focus();
}
function closeOverlay() { overlay = null; focusKind = null; layout(); if (win && !win.isDestroyed()) win.webContents.send('overlay', { mode: null }); }
if (process.env.LUMEN_TEST) global.__lumenTest = { focus: () => focus, openOverlay, setKind: k => { focusKind = k; } };
if (process.env.LUMEN_TEST) Object.assign(global.__lumenTest, { webAppNeu, webAppsLaden, webAppWeg, openPage: n => openPage(n), seiteOeffnen: a => seiteOeffnen(a), inner: () => inner && { name: inner.name, url: inner.view.webContents.getURL() }, stufe: u => dienste.stufe(u, s), setS: p => { s = { ...s, ...p }; }, newTab: u => newTab(u).id, tabsInfo: () => tabs.map(t => ({ id: t.id, url: t.view.webContents.getURL(), aktiv: t.id === activeId })), tabJs: (id, js) => tabs.find(t => t.id === id).view.webContents.executeJavaScript(js), ui: (c, a) => win.webContents.executeJavaScript(`window.lumen.ui(${JSON.stringify(c)}, ${JSON.stringify(a)})`), barTabs: () => win.webContents.executeJavaScript(`[...document.querySelectorAll('#tabs .tab')].map(e => e.className + ':' + e.textContent)`) });
function focusTick() {
  if (!s.enabled || !s.focusGuard || locked || overlay || !win || win.isDestroyed()) return;
  const t = active();
  const url = t ? t.view.webContents.getURL() : '';
  const focused = win.isFocused() && !win.isMinimized() && /^https?:/.test(url);
  if (!focused) { focus.away += 15; if (focus.away >= 10 * 60) { focus.distract = 0; focus.browse = 0; } return; }
  focus.away = 0;
  focus.browse += 15;
  let host = ''; try { host = new URL(url).hostname; } catch {}
  const title = t.view.webContents.getTitle() || '';
  const church = hostIn(host, CHURCH_SITES) || CHURCH_WORDS.test(title) || CHURCH_WORDS.test(decodeURIComponent(url));
  if (!church && hostIn(host, DISTRACT.concat(s.focusSites || []))) { focus.distract += 15; focus.lastHost = host.replace(/^www\./, ''); }
  if (Date.now() < focus.graceUntil) return;
  const risky = riskNow(0);
  const mins = Math.max(1, risky ? Math.min(5, s.focusMinutes || 15) : (s.focusMinutes || 15));
  if (focus.distract >= mins * 60) { focusKind = 'distract'; openOverlay('focus', { kind: 'distract', minutes: Math.round(focus.distract / 60), host: focus.lastHost }); }
  else if (s.focusLongMinutes > 0 && focus.browse >= (risky ? Math.min(20, s.focusLongMinutes) : s.focusLongMinutes) * 60) { focusKind = 'long'; openOverlay('focus', { kind: 'long', minutes: Math.round(focus.browse / 60) }); }
}

// ---- Suche mit unpassenden Begriffen: sofort sperren (ohne Suchbegriff zu speichern) ----
function suchSperre(wc, art = 'suche') {
  if (!wc || wc.isDestroyed()) return;
  stats.pages++; countDay('pages'); noteBlocked(art, '');
  setImmediate(() => { if (!wc.isDestroyed()) wc.loadURL(BLOCKED + '#' + art); });
}
ipcMain.on('suchsperre', e => { if (s.enabled) suchSperre(e.sender); });
// YouTube-Sperrmodus (Restricted Mode) sperrt auch harmlose Videos (z. B. «Traditio» der FSSPX: «Video nicht verfügbar»).
// Ein einzelnes Video darf dann ohne diesen Modus laden, aber nur wenn Lumens eigene Titelprüfung es durchlässt;
// das Video wird danach streng Bild für Bild geprüft (ein auffälliges Bild sperrt es). Gilt nur für diesen Tab und dieses Video.
const ytFrei = new Map(); // webContents.id -> { v, bis }
const ytVid = u => { try { const x = new URL(u); return /(^|\.)youtube\.com$/.test(x.hostname) && x.pathname === '/watch' ? x.searchParams.get('v') : null; } catch { return null; } };
function ytFreiAktiv(wc, ziel) {
  if (!wc || wc.isDestroyed()) return false;
  const f = ytFrei.get(wc.id);
  if (!f) return false;
  if (Date.now() > f.bis) { ytFrei.delete(wc.id); return false; }
  return ytVid(ziel || wc.getURL()) === f.v;
}
ipcMain.on('ytfrei-ist', e => { e.returnValue = ytFreiAktiv(e.sender); });
ipcMain.handle('ytfrei', (e, a) => {
  const wc = e.sender, v = ytVid(wc.getURL());
  if (!s.enabled || !v || !a || typeof a !== 'object' || a.v !== v) return false;
  if (suchfilter.videoUrteil(a.titel, a.kanal, a.text) === 'bad') return false;
  const neu = !ytFrei.has(wc.id);
  ytFrei.set(wc.id, { v, bis: Date.now() + 3 * 3600e3 });
  if (neu) {
    wc.once('destroyed', () => ytFrei.delete(wc.id));
    // Wechsel zu einem anderen Video (auch innerhalb von YouTube): Freigabe endet, Seite lädt wieder mit Sperrmodus
    const weg = (e, url) => { const f = ytFrei.get(wc.id); if (f && ytVid(url) !== f.v) { ytFrei.delete(wc.id); wc.off('did-navigate-in-page', weg); wc.off('did-navigate', weg); if (ytVid(url)) setImmediate(() => { if (!wc.isDestroyed()) wc.reload(); }); } };
    wc.on('did-navigate-in-page', weg); wc.on('did-navigate', weg);
  }
  setImmediate(() => { if (!wc.isDestroyed()) wc.reload(); });
  return true;
});
ipcMain.on('videosperre', e => { if (s.enabled && /(^|\.)youtube\.com$/.test(pwLib.hostOf(e.sender.getURL() || '') || '')) suchSperre(e.sender, 'video'); });
// Livestreams (Twitch, Kick, YouTube live …): Kategorie und Titel prüfen; anhalten, wenn der Bildfilter wiederholt anschlägt
const LIVE_KAT = /(pools?[\s,&-]*hot[\s-]*tubs?|hot[\s-]*tubs?|bikinis?|beaches|bademode|swimsuits?|lingerie)/i;
const LIVE_KAT_STRENG = /(^|[^a-z])asmr([^a-z]|$)/i;
ipcMain.on('livepruefung', (e, a) => {
  if (!s.enabled || !a || typeof a !== 'object') return (e.returnValue = 'ok');
  const kat = String(a.kategorie || '').slice(0, 300), pfad = String(a.pfad || '').slice(0, 300);
  if (LIVE_KAT.test(kat) || /\/(directory\/category|category)\/[^/]*(pools|hot-tubs|bikini|beaches)/i.test(pfad)) return (e.returnValue = 'bad');
  if (s.strictness === 'strict' && (LIVE_KAT_STRENG.test(kat) || /\/(directory\/category|category)\/asmr/i.test(pfad))) return (e.returnValue = 'bad');
  e.returnValue = suchfilter.videoUrteil(a.titel, a.kanal, a.text);
});
ipcMain.on('livesperre', e => { if (s.enabled && /^https:/.test(e.sender.getURL() || '') && tabs.some(t => t.view.webContents === e.sender)) suchSperre(e.sender, 'live'); });
// Seiten-Suchfelder fragen hier nach (der Begriff wird nur geprüft, nicht gespeichert)
ipcMain.on('videopruefung', (e, a) => { e.returnValue = s.enabled && a && typeof a === 'object' ? suchfilter.videoUrteil(a.titel, a.kanal, a.text) : 'ok'; });
ipcMain.on('suchpruefung', (e, q) => { e.returnValue = !!(s.enabled && typeof q === 'string' && suchfilter.bad(q)); });

// ---- Gesperrte Seiten im Tagebuch vermerken (ohne Adresse, nur Zeit und Art) ----
const lastNote = new Map();
function noteBlocked(art, host) {
  const key = art + ':' + host;
  if (Date.now() - (lastNote.get(key) || 0) < 3 * 60000) return; // dieselbe Seite nicht mehrfach
  lastNote.set(key, Date.now());
  diaryLog(d => { (d.sperren ||= []).push({ zeit: new Date().toTimeString().slice(0, 5), art }); });
  broadcastDiary();
}
const ANFRAGE_ARTEN = { explizit: 'Anstössige Inhalte erkannt', text: 'Text der Seite ist anstössig', kanal: 'Neuer Telegram-Kanal oder neue Gruppe', eigene: 'Steht auf der eigenen Sperrliste', dienst: 'Braucht eine Freigabe (z. B. TikTok)' };
function anfrageErstellen(wc, arg) {
  const url = lastBlocked.get(wc.id);
  if (!url || !s.pinHash) return { ok: false, error: 'Keine gesperrte Seite gefunden.' };
  let host = ''; try { host = new URL(url).hostname.replace(/^www\./, '').toLowerCase(); } catch { return { ok: false }; }
  const kanal = tgKanal(url), ziel = kanal ? 'kanal:' + kanal : host;
  const A = anfragenLoad();
  const a = (A[url] && A[url].a) || crypto.randomBytes(8).toString('hex');
  A[url] = { a, ziel, at: Date.now() }; anfragenSave();
  let zeig = host; try { const u = new URL(url); zeig = (host + u.pathname).replace(/\/$/, ''); } catch {}
  const daten = { a, z: ziel, u: kanal ? 'Telegram ' + kanal : zeig.slice(0, 90), k: ANFRAGE_ARTEN[String(arg.art || '')] || '', g: String(arg.grund || '').trim().slice(0, 200), n: begleiterName(), t: Date.now() };
  const link = begleiter.link('a', begleiter.enc(daten));
  const text = `Hallo, Lumen hat ${kanal ? 'einen Telegram-Kanal' : 'eine Seite'} gesperrt, die ich gerne öffnen möchte.${daten.g ? ' Grund: ' + daten.g : ''}\n\nBitte schau sie dir im Lumen Begleiter an und schick mir den Antwort-Code:\n${link}`;
  if (arg.weg === 'mail') { if (s.reportEmail) shell.openExternal(`mailto:${encodeURIComponent(s.reportEmail)}?subject=${encodeURIComponent(i18n.t('Lumen: Bitte um Freigabe'))}&body=${encodeURIComponent(i18n.t(text))}`); else clipboard.writeText(text); }
  else clipboard.writeText(text);
  return { ok: true, mail: arg.weg === 'mail' && !!s.reportEmail, kopiert: arg.weg !== 'mail' || !s.reportEmail };
}
ipcMain.handle('blockedPage', (e, cmd) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/blocked')) return null;
  if (cmd === 'sos') { startSos(); return true; }
  if (cmd === 'diary') { openDiary(); return true; }
  if (cmd && typeof cmd === 'object' && cmd.release) return releaseBlocked(e.sender, cmd.release);
  if (cmd && typeof cmd === 'object' && cmd.anfrage) return anfrageErstellen(e.sender, cmd.anfrage);
  const c = diaryLoad().config || {};
  let host = ''; try { host = new URL(lastBlocked.get(e.sender.id)).hostname.replace(/^www\./, ''); } catch {}
  const z = fzActive();
  const bu = lastBlocked.get(e.sender.id) || '';
  let zurueck = ''; try { zurueck = new URL(bu).origin + '/'; } catch {}
  return { dienst: bu ? dienste.name(bu) : '', dienstText: bu ? dienste.regelText(bu, s) : '', zurueck, minuten: dienste.FREIGABE_MIN,
    why: c.why || '', plaene: c.plaene || [], contact: c.contact || '', host, canRelease: !!s.pinHash, fokus: z ? { titel: z.titel, bis: z.bis, art: z.art } : null };
});

// ---- Verlauf (lokal, 90 Tage) ----
let histFile = null, hist = null, histT = null, historyWin = null;
function histLoad() {
  if (hist) return hist;
  histFile = path.join(app.getPath('userData'), 'verlauf.json');
  try { hist = JSON.parse(fs.readFileSync(histFile, 'utf8')); } catch { hist = []; }
  const cut = Date.now() - 90 * 86400000; hist = hist.filter(h => h.t > cut).slice(-8000);
  return hist;
}
function histSave() { clearTimeout(histT); histT = setTimeout(() => { try { fs.writeFileSync(histFile, JSON.stringify(hist)); } catch {} }, 1500); }
function recordHistory(wc, url) {
  if (!/^https?:/.test(url)) return;
  const h = histLoad(), last = h[h.length - 1];
  if (last && last.u === url && Date.now() - last.t < 60000) return;
  h.push({ u: url, ti: wc.getTitle() || '', t: Date.now() });
  if (h.length > 8000) h.splice(0, h.length - 8000);
  histSave(); sendHistory();
}
function updateHistoryTitle(url, title) {
  const h = histLoad();
  for (let i = h.length - 1; i >= Math.max(0, h.length - 20); i--) if (h[i].u === url) { h[i].ti = title; histSave(); return; }
}
function forgetHistory(url) {
  const h = histLoad();
  for (let i = h.length - 1; i >= Math.max(0, h.length - 30); i--) if (h[i].u === url) h.splice(i, 1);
  histSave(); sendHistory();
}
function sendHistory() { if (historyWin && !historyWin.isDestroyed()) historyWin.webContents.send('history-changed'); }
function openHistory() { historyWin = innerPage('verlauf'); }
ipcMain.handle('history', (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/')) return null;
  if (cmd === 'list') return histLoad().slice().reverse();
  if (cmd === 'open' && /^https?:/.test(arg)) { if (!locked && !overlay) { win && win.show(); newTab(arg); } return true; }
  // Löschen frei (Wunsch der Person); der Wochenbericht nennt nur, wie oft gelöscht wurde
  if (cmd === 'canDelete') return true;
  if (cmd === 'delete' || cmd === 'clear') {
    if (cmd === 'clear') { if (histLoad().length) countDay('verlaufGeloescht'); histLoad().length = 0; } else { const i = histLoad().findIndex(h => h.t === arg); if (i >= 0) { hist.splice(i, 1); countDay('verlaufEintraege'); } }
    histSave(); return { ok: true };
  }
  return null;
});

// ---- Tagesübersicht für die Startseite ----
const DEFAULT_ROUTINE = [];
// Wochenziel: am Sonntag gesetzt, gilt Montag bis Sonntag danach
const ZIELE = { ave: 'Alle drei Ave Maria', bewegung: 'Bewegung', routine: 'Ganze Morgenroutine', dank: 'Dankbarkeit notiert', tagebuch: 'Abend im Tagebuch', browser: 'Browserzeit unter 1 Std.' };
function wochenziel(dd) {
  const now = new Date(); const sun = new Date(now); sun.setDate(now.getDate() - (now.getDay() || 7)); // letzter Sonntag (heute zählt erst ab Montag)
  if (now.getDay() === 0) { const t = dd.days[todayStr(now)] || {}; const z0 = t.woche && t.woche.ziel; if (z0 && ZIELE[z0.art]) return { art: z0.art, titel: ZIELE[z0.art], n: z0.n, ist: 0, neu: true }; }
  const ws = dd.days[todayStr(sun)] || {}; const z = ws.woche && ws.woche.ziel;
  if (!z || !ZIELE[z.art]) return null;
  const c = dd.config || {}, routine = Array.isArray(c.routine) ? c.routine : DEFAULT_ROUTINE;
  let ist = 0;
  for (let i = 1; i <= 7; i++) {
    const d = new Date(sun); d.setDate(sun.getDate() + i); if (d > now) break;
    const x = dd.days[todayStr(d)] || {};
    if (z.art === 'ave' && ['m', 't', 'a'].every(k => (x.ave || {})[k] >= 3)) ist++;
    if (z.art === 'bewegung') ist += (x.bewegung || []).length;
    if (z.art === 'routine' && routine.length && routine.every(r => (x.routine || {})[r])) ist++;
    if (z.art === 'dank' && (x.dank || []).some(Boolean)) ist++;
    if (z.art === 'tagebuch' && (x.gefuehle || x.minus || x.plus || x.rein != null)) ist++;
    if (z.art === 'browser' && x.zeit && x.zeit.surf < 3600 && todayStr(d) !== todayStr(now)) ist++;
  }
  return { art: z.art, titel: ZIELE[z.art], n: z.n, ist };
}
// Programme (z. B. 90 Tage Reinheit): jeder Tag öffnet sich nur an seinem Kalendertag
let progCache = null;
// Ausrichtung (17.12.): «christlich» ersetzt katholische Tage (Maria, Beichte, Messe, Heilige) durch biblische, «ohne» zusätzlich Gebet durch Stille
let wegeAr = null;
const arJetzt = () => (lookLoad().ausrichtung || 'katholisch');
function arUeberlagern(name, def, ar = arJetzt()) {
  if (!def || ar === 'katholisch') return def;
  if (!wegeAr) { try { wegeAr = JSON.parse(fs.readFileSync(i18n.lokaleDatei(path.join(__dirname, 'ui', 'wege-ausrichtung.json')), 'utf8')); } catch { wegeAr = {}; } }
  const o = wegeAr[name] || {}, c = o.christlich || {}, x = { ...def, ...c, tage: def.tage.map((t, i) => ({ ...t, ...((c.tage || {})[i + 1] || {}) })) };
  delete x.fest;
  if (ar === 'ohne') { Object.assign(x, { ...o.ohne, tage: x.tage }); x.tage = x.tage.map(t => ({ ...t, g: i18n.t('Nimm dir eine Minute Stille. Atme ruhig, lies das Wort von heute noch einmal und denk an deine Frage.'), stille: true })); }
  return x;
}
function progDefs() {
  if (!progCache) { try { progCache = { katholisch: JSON.parse(fs.readFileSync(i18n.lokaleDatei(path.join(__dirname, 'ui', 'programme.json')), 'utf8')) }; } catch { progCache = { katholisch: {} }; } }
  const ar = arJetzt();
  if (!progCache[ar]) progCache[ar] = Object.fromEntries(Object.entries(progCache.katholisch).map(([id, d]) => [id, arUeberlagern(id, d, ar)]));
  return progCache[ar];
}
function dayDiff(a, b) { const p = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((p(b) - p(a)) / 864e5); }
// Mehrere Pläne gleichzeitig: dd.plaene[id] (alter Einzelplan dd.programm wird übernommen; beendete bleiben als Grabstein für den Abgleich)
function plaeneVon(x) { return x.plaene || (x.programm && x.programm.id ? { [x.programm.id]: x.programm } : {}); }
function plaene(dd) { if (!dd.plaene) { dd.plaene = plaeneVon(dd); delete dd.programm; } return dd.plaene; }
function progState(dd, id) {
  const pr = plaene(dd)[id], def = pr && !pr.beendet && progDefs()[id];
  if (!def || !/^\d{4}-\d\d-\d\d$/.test(pr.start || '')) return null;
  const len = def.tage.length, n = dayDiff(pr.start, todayStr()) + 1;
  return { pr, def, len, n };
}
function progInfo(dd, id) {
  const st = progState(dd, id); if (!st) return null;
  const { pr, def, len, n } = st;
  if (n < 1) return { id, titel: def.titel, bald: true };
  if (n > len) return pr.gesehen ? null : { id, titel: def.titel, fertig: true };
  return { id, titel: def.titel, tag: def.tage[n - 1].t, erledigt: !!(pr.done || {})[n], n, len };
}
function zeitwegLaeuft(dd, k) { return !!k && !(dd.zeitwegAus || {})[k.id]; }
function alleProgInfos(dd) {
  const out = Object.keys(plaene(dd)).filter(id => !(glaube() && id === 'reinheit')).map(id => progInfo(dd, id)).filter(Boolean);
  const k = kirchenweg();
  if (zeitwegLaeuft(dd, k)) out.push({ id: k.id, saison: true, titel: k.titel, tag: k.tag.t, erledigt: !!((dd.zeitweg || {})[k.id] || {})[k.n], n: k.n, len: k.len });
  return out;
}
// Wege durchs Kirchenjahr: starten von selbst in ihrer Zeit (Advent; Fastenzeit folgt)
let kwCache = null;
function kirchenweg(d = new Date()) {
  if (!kwCache) { try { kwCache = { katholisch: JSON.parse(fs.readFileSync(i18n.lokaleDatei(path.join(__dirname, 'ui', 'kirchenweg.json')), 'utf8')) }; } catch { kwCache = { katholisch: {} }; } }
  const ar0 = arJetzt(); if (!kwCache[ar0]) kwCache[ar0] = { advent: arUeberlagern('advent', kwCache.katholisch.advent, ar0), fasten: arUeberlagern('fasten', kwCache.katholisch.fasten, ar0) };
  const KW = kwCache[ar0];
  const y = d.getFullYear(), t = new Date(y, d.getMonth(), d.getDate()), w24 = new Date(y, 11, 24).getDay();
  const adv1 = new Date(y, 11, 24 - (w24 || 7) - 21);
  const A = KW.advent;
  if (A && t >= adv1 && t <= new Date(y, 11, 24)) {
    const i = d.getMonth() === 11 && d.getDate() >= 17 ? 20 + d.getDate() - 17 : Math.min(19, Math.round((t - adv1) / 864e5));
    const n = Math.round((t - adv1) / 864e5) + 1, len = Math.round((new Date(y, 11, 24) - adv1) / 864e5) + 1;
    return { id: 'advent-' + y, titel: A.titel, untertitel: A.untertitel, n, len, tag: A.tage[i] };
  }
  const F = KW.fasten;
  if (F) { // Aschermittwoch bis Karsamstag (46 Tage)
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, dd = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - dd - g + 15) % 30, i2 = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i2 - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const ostern = new Date(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1), asche = new Date(ostern.getFullYear(), ostern.getMonth(), ostern.getDate() - 46);
    const o = Math.round((t - asche) / 864e5);
    if (o >= 0 && o < 46) {
      const md = (d.getMonth() + 1) + '-' + d.getDate(), fest = F.fest && F.fest[md] && o < 39 ? F.fest[md] : null; // Josef, Verkündigung (nicht in der Karwoche)
      return { id: 'fasten-' + y, titel: F.titel, untertitel: F.untertitel, n: o + 1, len: 46, tag: fest || F.tage[o] };
    }
  }
  return null;
}
// ---------- Anlaufstellen (2.1): Verzeichnis echter Hilfsangebote, fest eingebaut ----------
ipcMain.handle('anlauf', (e, cmd, arg) => {
  if (!/^lumen:\/\/app\/(anlaufstellen|kurs)\.html/.test(e.sender.getURL() || '')) return null;
  // Anrufen über tel: (iPhone über Continuity oder FaceTime). Notrufnummern gehen auch, wenn Lumen gesperrt ist.
  if (cmd === 'anrufen' && typeof arg === 'string') { const n = arg.replace(/[^\d+]/g, '').slice(0, 20); if (n.length >= 2) shell.openExternal('tel:' + n); return true; }
  if (cmd === 'oeffnen' && typeof arg === 'string' && /^https:\/\/[^\s]{1,500}$/.test(arg) && !locked && !overlay) { closeInner(); newTab(arg); return true; }
  return false;
});
// ---------- Kurs «Gemeinsam unterwegs» (2.1): zwölf Lektionen, eine pro Woche; Stand in dd.kurs (verschlüsselt, Abgleich) ----------
const kursLib = require('./lib/kurs');
function kursStand(dd) {
  const k = dd.kurs && dd.kurs.start ? dd.kurs : null;
  const heute = todayStr();
  if (!k) return { aktiv: false, heute, vp: !!s.reportEmail, ar: arJetzt() };
  return { aktiv: true, heute, start: k.start, tempo: k.tempo || 'woche', lektionen: kursLib.lektionen(k, heute), fertig: Object.keys(k.done || {}).length >= kursLib.N, vp: !!s.reportEmail, ar: arJetzt() };
}
ipcMain.handle('kurs', (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/kurs.html')) return null;
  const dd = diaryLoad();
  const fertig = () => { if (dd.kurs) dd.kurs._t = Date.now(); diarySave(); return kursStand(dd); };
  if (cmd === 'stand') return kursStand(dd);
  if (cmd === 'beginnen') { dd.kurs = { start: todayStr(), done: {}, tempo: arg === 'frei' ? 'frei' : 'woche' }; return fertig(); }
  if (!dd.kurs || !dd.kurs.start) return kursStand(dd);
  if (cmd === 'besprochen' && arg) return kursLib.besprochen(dd.kurs, arg.n, !!arg.wert, todayStr()) ? fertig() : kursStand(dd);
  if (cmd === 'tempo') { dd.kurs.tempo = arg === 'frei' ? 'frei' : 'woche'; return fertig(); }
  if (cmd === 'beenden') { dd.kurs = { _t: Date.now() }; diarySave(); return kursStand(dd); }
  // Fragen an die Vertrauensperson: vorbereitete Mail im eigenen Mail-Programm, Lumen sendet nichts selbst
  if (cmd === 'schicken' && arg && typeof arg.betreff === 'string' && typeof arg.text === 'string') {
    shell.openExternal(`mailto:${s.reportEmail ? encodeURIComponent(s.reportEmail) : ''}?subject=${encodeURIComponent(arg.betreff.slice(0, 120))}&body=${encodeURIComponent(arg.text.slice(0, 4000))}`);
    return true;
  }
  return kursStand(dd);
});
ipcMain.handle('programm', (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/programm')) return null;
  const dd = diaryLoad(), defs = progDefs(), P = plaene(dd), k = kirchenweg();
  const id = arg && typeof arg === 'object' ? String(arg.id || '') : String(arg || '');
  const istSaison = !!k && id === k.id;
  const fertig = () => { diarySave(); broadcastDiary(); return true; };
  const save = pr => { pr._t = Date.now(); return fertig(); };
  const frueher = (pr, ab) => (dd.programmeFrueher ||= []).push({ id: pr.id, start: pr.start, done: Object.keys(pr.done || {}).length, ...(ab ? { abgebrochen: todayStr() } : {}) });
  if (cmd === 'tagebuch') { openDiary(); return true; }
  if (cmd === 'liste') {
    const L = Object.entries(defs).filter(([i]) => !(glaube() && i === 'reinheit')).map(([i, d]) => ({ id: i, titel: d.titel, untertitel: d.untertitel, text: d.text, tage: d.tage.length, laeuft: !!progState(dd, i) }));
    if (k) L.unshift({ id: k.id, saison: true, titel: k.titel, untertitel: k.untertitel, text: arJetzt() === 'ohne' ? 'Ein Weg durch diese Zeit des Jahres: jeden Tag ein Wort aus der Bibel, ein Impuls, eine kleine Aufgabe und ein Moment der Stille. Er läuft neben deinen anderen Plänen.' : 'Ein Weg durch diese Zeit des Kirchenjahres: jeden Tag ein Bibelwort, ein Impuls, eine kleine Aufgabe und ein Gebet. Er läuft neben deinen anderen Plänen.', tage: k.len, laeuft: zeitwegLaeuft(dd, k) });
    return L;
  }
  if (cmd === 'plaene') {
    const out = Object.keys(P).map(i => progInfo(dd, i) || (progState(dd, i) ? { id: i, titel: defs[i].titel, fertig: true } : null)).filter(Boolean);
    if (zeitwegLaeuft(dd, k)) out.push({ id: k.id, saison: true, titel: k.titel, n: k.n, len: k.len, erledigt: !!((dd.zeitweg || {})[k.id] || {})[k.n] });
    return out;
  }
  if (cmd === 'beginnen') {
    if (istSaison) { if (dd.zeitwegAus) delete dd.zeitwegAus[k.id]; return fertig(); }
    if (!defs[id]) return false;
    const t = new Date(); if (arg.morgen) t.setDate(t.getDate() + 1);
    if (progState(dd, id)) frueher(P[id]);
    const tag = Math.max(1, Math.min(defs[id].tage.length, parseInt(arg.tag, 10) || 1));
    if (tag > 1) t.setDate(t.getDate() - (tag - 1));
    P[id] = { id, start: todayStr(t), done: {}, ...(tag > 1 ? { ab: tag } : {}) }; return save(P[id]);
  }
  if (cmd === 'beenden') {
    if (istSaison) { (dd.zeitwegAus ||= {})[k.id] = true; return fertig(); }
    const st = progState(dd, id); if (!st) return false;
    if (st.n <= st.len) frueher(st.pr, true); else if (!st.pr.gesehen) frueher(st.pr);
    P[id] = { id, beendet: true }; return save(P[id]);
  }
  if (cmd === 'stand') {
    if (istSaison) {
      if (!zeitwegLaeuft(dd, k)) return { aktiv: false };
      const z = (dd.zeitweg || {})[k.id] || {}, t0 = new Date(); t0.setDate(t0.getDate() - (k.n - 1));
      const tage = Array.from({ length: k.len }, (_, i) => { const d = new Date(t0.getFullYear(), t0.getMonth(), t0.getDate() + i, 12); const kk = i < k.n ? kirchenweg(d) : null; return { n: i + 1, titel: kk && kk.tag ? kk.tag.t : null, done: !!z[i + 1], vorbei: i + 1 < k.n }; });
      return { aktiv: true, saison: true, id: k.id, titel: k.titel, untertitel: k.untertitel, start: todayStr(t0), len: k.len, n: k.n, abschnitt: '', heute: k.tag, aufgabe: !!((dd.zeitwegAufgabe || {})[k.id] || {})[k.n], tage, fertig: false, erledigt: Object.keys(z).length };
    }
    const st = progState(dd, id);
    if (!st) return { aktiv: false, frueher: dd.programmeFrueher || [] };
    const { pr, def, len, n } = st, heute = n >= 1 && n <= len ? n : null;
    if (n > len && !pr.gesehen) { pr.gesehen = true; save(pr); }
    const tage = def.tage.map((x, i) => ({ n: i + 1, titel: i + 1 <= Math.min(n, len) ? x.t : null, done: !!(pr.done || {})[i + 1], vorbei: i + 1 < n, ausgelassen: i + 1 < (pr.ab || 1) }));
    let abschnitt = ''; for (const [ab, name] of def.abschnitte || []) if ((heute || len) >= ab) abschnitt = name;
    return { aktiv: true, id, titel: def.titel, untertitel: def.untertitel, start: pr.start, len, n, abschnitt, heute: heute ? def.tage[heute - 1] : null, aufgabe: !!((pr.aufgabe || {})[heute]), tage, fertig: n > len || (n === len && !!(pr.done || {})[len]), erledigt: Object.keys(pr.done || {}).length };
  }
  if (istSaison) {
    if (!zeitwegLaeuft(dd, k)) return false;
    if (cmd === 'erledigt') { ((dd.zeitweg ||= {})[k.id] ||= {})[k.n] = Date.now(); return fertig(); }
    if (cmd === 'aufgabe') { ((dd.zeitwegAufgabe ||= {})[k.id] ||= {})[k.n] = !!arg.wert; return fertig(); }
    return false;
  }
  const st = progState(dd, id); if (!st) return false;
  const { pr, len, n } = st;
  if (cmd === 'tagSetzen') { // man steigt nicht immer bei Tag 1 ein
    const tag = Math.max(1, Math.min(len, parseInt(arg.tag, 10) || 1));
    const t = new Date(); t.setDate(t.getDate() - (tag - 1));
    pr.start = todayStr(t); pr.ab = Math.min(pr.ab || tag, tag);
    for (const x of Object.keys(pr.done || {})) if (+x > tag) delete pr.done[x];
    return save(pr);
  }
  if (n < 1 || n > len) return false;
  if (cmd === 'erledigt') { (pr.done ||= {})[n] = Date.now(); return save(pr); }
  if (cmd === 'aufgabe') { (pr.aufgabe ||= {})[n] = !!arg.wert; return save(pr); }
  return false;
});
const SEITEN = ['einstellungen', 'touchid', 'status', 'whatsapp', 'telegram', 'threema', 'zoom', 'patron', 'sicherung', 'abgleich', 'profil', 'werkzeuge', 'heute', 'programm', 'kalender', 'statistik', 'karte', 'mail', 'wetter', 'fokuszeiten', 'passwoerter', 'aufgaben', 'notizen', 'haushalt', 'kontakte', 'anlaufstellen', 'kurs', 'timer', 'rechner', 'qr', 'uebersetzer', 'dokumente', 'dateitresor', 'nachschlagen', 'ki', 'darstellung', 'zuhause', 'sprachassistent'];
const WERKZEUGE = ['karte', 'mail', 'wetter', 'fokuszeiten', 'passwoerter', 'aufgaben', 'notizen', 'haushalt', 'kontakte', 'uebersetzer', 'dokumente', 'dateitresor', 'nachschlagen', 'ki', 'timer', 'rechner', 'qr', 'sprachassistent'];
ipcMain.handle('startInfo', (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/start')) return null;
  if (cmd === 'openDiary') { openDiary(); return true; }
  if (cmd === 'sos') { startSos(); return true; }
  if (cmd === 'ermutigung') return ermutigungAktuell();
  if (cmd === 'meinWort') return kmMeinWort();
  if (cmd === 'nachrichten') return nachrZahlen();
  if (cmd === 'ermutigungWeg') { const l = ermutigungen(); if (l.length) { l[l.length - 1].weg = true; try { fs.writeFileSync(ermFile(), JSON.stringify(l)); } catch {} } return true; }
  if (cmd === 'calendar') { openPage('kalender', 'Lumen – Kalender', 1040, 820); return true; }
  if (cmd === 'look') { openPage('darstellung', 'Lumen – Darstellung', 720, 820); return true; }
  if (cmd === 'heute') { openPage('heute'); return true; }
  if (cmd === 'fokus') { openPage('fokuszeiten'); return true; }
  if (cmd === 'mail') { openPage('mail'); return true; }
  if (cmd === 'statistik') { openPage('statistik'); return true; }
  if (cmd === 'programm') { openPage('programm'); return true; }
  if (cmd === 'karte') { openPage('karte'); return true; }
  if (cmd === 'werkzeug' && WERKZEUGE.includes(arg)) { openPage(arg); return true; }
  if (cmd === 'seite' && (WZ_ALLE.includes(arg) || arg === 'werkzeuge' || arg === 'abgleich' || istWebApp(arg))) { seiteOeffnen(arg); return true; }
  if (cmd === 'symbole') return wzStart();
  const dd = diaryLoad(), c = dd.config || {}, x = dd.days[todayStr()] || {};
  const routine = (Array.isArray(c.routine) ? c.routine : DEFAULT_ROUTINE);
  const rDone = routine.filter(r => (x.routine || {})[r]).length + (x.routineExtra || []).filter(i => i.t && i.d).length;
  const rTotal = routine.length + (x.routineExtra || []).filter(i => i.t).length;
  const tasks = (x.tasks || []).flat().filter(t => t && t.t).concat(agHeute().map(a => ({ t: a.t + (a.zeit ? ' (' + a.zeit + ')' : ''), d: a.erledigt || !!(a.wdh && a.erledigtAm && todayStr(new Date(a.erledigtAm)) === todayStr()) })));
  const p = streakPattern();
  return { streak: p.streak, day: p.day, critical: p.critical, median: p.median, goal: +c.goal || 30,
    routine: [rDone, rTotal], ave: x.ave || {}, tasks: [tasks.filter(t => t.d).length, tasks.length],
    open: tasks.filter(t => !t.d).map(t => t.t).slice(0, 5), leitsatz: x.leitsatz || '', rein: x.rein ?? null, abend: !!(x.gefuehle || x.minus || x.plus), fokus: fzToday(), wochenziel: wochenziel(dd), programme: alleProgInfos(dd), programm: alleProgInfos(dd)[0] || null };
});

// ---- Tagebuch (bleibt nur auf diesem Mac, im Benutzerordner) ----
let diaryWin = null, diaryFile = null, diary = null, diaryVerschl = false, diaryFehler = false;
const tagebuchDatei = require('./lib/tagebuch-datei');
function diaryWrite() { // nie über ein Tagebuch schreiben, das sich nicht öffnen liess
  if (!diary || diaryFehler || !diaryFile) return;
  try { diaryVerschl = tagebuchDatei.schreiben(diaryFile, diary, safeStorage, diaryVerschl) || diaryVerschl; } catch (e) { console.error('Tagebuch', e.message); }
}
function diaryLoad() {
  if (diary) return diary;
  diaryFile = path.join(app.getPath('userData'), 'tagebuch.json');
  // Verschlüsselt (lib/tagebuch-datei.js; am Mac über lib/tresor.js); unter Windows ist safeStorage vor «ready» nicht erreichbar
  const r = tagebuchDatei.lesen(diaryFile, app.isReady() ? safeStorage : null);
  if (r.fehler && r.verschluesselt && !app.isReady()) return { days: {}, config: { v19: true } }; // vorläufig, nicht merken
  diaryVerschl = r.verschluesselt;
  if (r.fehler) {
    diaryFehler = true; diary = { days: {}, config: { v19: true } };
    setTimeout(() => dialog.showMessageBox({ type: 'warning', message: 'Tagebuch gerade nicht lesbar', detail: 'Dein Tagebuch ist verschlüsselt und liess sich gerade nicht öffnen. Lumen hat nichts daran verändert. Bitte Lumen neu starten und, falls der Mac nach dem Schlüsselbund fragt, «Immer erlauben» wählen.' }).catch(() => {}), 1500);
    return diary;
  }
  diary = r.daten && typeof r.daten === 'object' ? r.daten : {};
  if (!diary.days) diary.days = {};
  if (!diaryVerschl && Object.keys(diary.days).length && tagebuchDatei.verfuegbar(safeStorage) && app.isReady()) setTimeout(diarySave, 0); // bisher unverschlüsselt: jetzt verschlüsseln
  // Wer Lumen schon vor 1.9 nutzte, behält die bisherigen Vorgaben als eigene Einträge
  const c0 = diary.config ||= {};
  if (!c0.v19 && !Object.keys(diary.days).length) c0.v19 = true; // neues, leeres Tagebuch
  if (!c0.v19) {
    const c = c0;
    if (!Array.isArray(c.routine) || !c.routine.length) c.routine = ['Zähne putzen, Wasser trinken, Bett machen', 'Sport: 30 Liegestützen', 'Morgengebet', 'Bibelstudium 15 Minuten', 'Motivation'];
    if (!Array.isArray(c.areas) || c.areas.length !== 3) c.areas = ['Ich', 'Erwachsener', 'Katholik'];
    c.v19 = true; diarySave();
  }
  return diary;
}
function diarySave() { if (typeof riskCache !== 'undefined') riskCache.t = 0; if (typeof syncSoon === 'function') syncSoon(); if (typeof abBald === 'function') abBald(); diaryWrite(); }
ipcMain.handle('diary', (e, cmd, arg) => {
  const d = diaryLoad();
  if (cmd === 'get') { flushUsage(); return d; }
  if (cmd === 'saveDay' && arg && /^\d{4}-\d\d-\d\d$/.test(arg.date)) {
    // Nur heute (und kurz nach Mitternacht der Vortag) darf geändert werden; «rein» erst ab der Abschlusszeit
    const now = new Date(), y = new Date(now); y.setDate(y.getDate() - 1);
    const editable = arg.date === todayStr(now) || (arg.date === todayStr(y) && now.getHours() < 4);
    if (!editable) return false;
    const prevRein = (d.days[arg.date] || {}).rein;
    if (arg.day && arg.day.rein !== prevRein && arg.date === todayStr(now)) {
      const per = /^\d{1,2}:\d{2}$/.test(arg.day.ende || '') ? arg.day.ende : null;
      const ab = String(per || (d.config || {}).abschlussAb || '21:00').split(':').map(Number);
      const abMin = Math.min(23 * 60 + 30, Math.max(per ? 17 * 60 : 18 * 60, (ab[0] || 21) * 60 + (ab[1] || 0)));
      if (now.getHours() * 60 + now.getMinutes() < abMin) arg.day = { ...arg.day, rein: prevRein ?? null };
    }
    // Notfall- und Fokus-Einträge schreibt nur Lumen selbst, sie bleiben erhalten
    const prev = d.days[arg.date] || {}, keep = {};
    for (const k of SERVER_KEYS) if (prev[k] != null) keep[k] = prev[k];
    const next = { ...(arg.day || {}), ...keep, _t: Date.now() };
    for (const k of SERVER_KEYS) if (!(k in keep)) delete next[k];
    if (Object.keys(next).length) d.days[arg.date] = next; else delete d.days[arg.date];
    diarySave(); return true;
  }
  if (cmd === 'noteMoment' && arg && d.days[arg.date] && (d.days[arg.date].notfall || [])[arg.i]) {
    d.days[arg.date].notfall[arg.i].gedanken = String(arg.gedanken || '').slice(0, 4000); diarySave(); return true;
  }
  // Bisherige reine Tage vor Lumen nachtragen (einmalig, nur solange kein Fall eingetragen ist)
  if (cmd === 'setPrior' && arg && /^\d{4}-\d\d-\d\d$/.test(arg.from)) {
    if ((d.config || {}).vorher || Object.values(d.days).some(x => x && x.rein === false)) return { ok: false, error: 'Das geht nur einmal am Anfang.' };
    const from = new Date(arg.from + 'T12:00:00'), y = new Date(); y.setHours(12, 0, 0, 0); y.setDate(y.getDate() - 1);
    const n = Math.round((y - from) / 864e5) + 1;
    if (!(n >= 1 && n <= 3650)) return { ok: false, error: 'Bitte ein Datum in der Vergangenheit wählen.' };
    const now = Date.now();
    for (let i = 0; i < n; i++) { const k = todayStr(new Date(y.getTime() - i * 864e5)); const x = d.days[k] || {}; if (x.rein == null) d.days[k] = { ...x, rein: true, vorher: true, _t: now }; }
    d.config = { ...(d.config || {}), vorher: { from: arg.from, n, am: todayStr() }, _t: now };
    diarySave(); broadcastDiary(); return { ok: true, n };
  }
  if (cmd === 'skipPrior') { d.config = { ...(d.config || {}), vorher: { n: 0, am: todayStr() }, _t: Date.now() }; diarySave(); return { ok: true }; }
  if (cmd === 'saveConfig' && arg) { d.config = { ...arg, _t: Date.now() }; diarySave(); scheduleDiaryReminders(); return true; }
  if (cmd === 'sos') { startSos(); broadcastDiary(); const e = sosEntry() || {}; return { until: sosUntil(), gedanken: e.gedanken || '', ausloeser: e.ausloeser || [], gefuehle: e.gefuehle || [], drang: e.drang || 0, alternative: e.alternative || '' }; }
  if (cmd === 'sosNote') return sosNote(arg);
  if (cmd === 'move') return noteMove(arg);
  if (cmd === 'unmove' && Number.isInteger(arg)) { diaryLog(x => { if (x.bewegung) x.bewegung.splice(arg, 1); }); broadcastDiary(); return true; }
  if (cmd === 'risk') { const p = riskProfile(); return { events: p.events, slots: describeSlots(p), learning: !!s.riskLearning }; }
  if (cmd === 'pattern') return streakPattern();
  if (cmd === 'milestone' && Number.isInteger(arg)) { d.milestones ||= []; if (!d.milestones.includes(arg)) d.milestones.push(arg); diarySave(); return true; }
  if (cmd === 'fall') { const k = todayStr(); d.days[k] ||= {}; d.days[k].fallZeit = arg ? new Date().toTimeString().slice(0, 5) : undefined; diarySave(); return true; }
  if (cmd === 'backup') return diaryBackup(e.sender, arg);
  if (cmd === 'syncSetup') return syncSetup(arg);
  if (cmd === 'syncSetupAgain') { syncNow(); const st = syncState(); return st.error ? { ok: false, error: st.error } : { ok: true }; }
  if (cmd === 'syncOff') { syncState({ on: false }); return { ok: true }; }
  if (cmd === 'syncStatus') { const st = syncState(); return { on: !!st.on, last: st.last || 0, error: st.error || '', icloud: fs.existsSync(ICLOUD) }; }
  if (cmd === 'restore') return diaryRestore(e.sender, arg);
  if (cmd === 'openBible') { if (Date.now() < sosUntil()) return false; if (!locked) { win && win.show(); newTab('lumen://app/bibel.html' + (arg || '')); } return true; }
  return null;
});

// ---- Umzug und Sicherung: alles in einer verschlüsselten Datei (Seite «Sicherung») ----
ipcMain.handle('umzug', async (e, cmd, pw) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/sicherung')) return null;
  const w = BrowserWindow.fromWebContents(e.sender) || win, dir = app.getPath('userData');
  if (typeof pw !== 'string' || pw.length < 8) return { ok: false, error: 'Das Passwort braucht mindestens 8 Zeichen.' };
  if (cmd === 'sichern') {
    if (!(await pfBestaetigen(e.sender, 'alle Lumen-Daten mit Passwörtern und Profil sichern'))) return { ok: false, error: 'Nicht bestätigt.' };
    flushUsage(); diarySave();
    const r = await dialog.showSaveDialog(w, { title: 'Lumen sichern', defaultPath: path.join(app.getPath('documents'), 'Lumen-Umzug-' + todayStr() + '.lumenumzug'), filters: [{ name: 'Lumen-Umzug', extensions: ['lumenumzug'] }] });
    if (r.canceled || !r.filePath) return { ok: false };
    try { const out = umzugLib.packen(dir, safeStorage, pw); fs.writeFileSync(r.filePath, JSON.stringify(out), { mode: 0o600 }); return { ok: true, file: path.basename(r.filePath), anzahl: out.anzahl }; }
    catch (err) { return { ok: false, error: 'Konnte nicht speichern: ' + err.message }; }
  }
  if (cmd === 'laden') {
    if (!safeStorage.isEncryptionAvailable()) return { ok: false, error: 'Die Verschlüsselung des Macs ist gerade nicht verfügbar.' };
    const r = await dialog.showOpenDialog(w, { title: 'Lumen-Umzug laden', properties: ['openFile'], filters: [{ name: 'Lumen-Umzug', extensions: ['lumenumzug'] }] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    let inhalt; try { inhalt = umzugLib.oeffnen(JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')), pw); } catch { return { ok: false, error: 'Die Datei liess sich nicht öffnen. Stimmt das Passwort?' }; }
    const q = await dialog.showMessageBox(w, { type: 'question', buttons: ['Übernehmen und neu starten', 'Abbrechen'], defaultId: 0, cancelId: 1, message: 'Daten übernehmen?', detail: 'Tagebuch-Tage werden ergänzt. Profil, Passwörter, Lesezeichen, Aufgaben und Darstellung werden durch die Sicherung ersetzt. Lumen startet danach neu.' });
    if (q.response !== 0) return { ok: false };
    try { umzugLib.einspielen(dir, safeStorage, inhalt); dtObj = null; dtKalenderAlle(); } catch (err) { return { ok: false, error: 'Fehler beim Übernehmen: ' + err.message }; }
    setTimeout(() => { app.relaunch(); app.exit(0); }, 800);
    return { ok: true };
  }
  return null;
});
// ---- Tagebuch-Sicherung: AES-256-GCM, Schlüssel per scrypt aus eigenem Passwort ----
const crypto = require('crypto');
async function diaryBackup(sender, pw) {
  if (typeof pw !== 'string' || pw.length < 6) return { ok: false, error: 'Das Passwort braucht mindestens 6 Zeichen.' };
  flushUsage();
  const w = BrowserWindow.fromWebContents(sender) || win;
  const r = await dialog.showSaveDialog(w, { title: 'Tagebuch sichern', defaultPath: path.join(app.getPath('documents'), 'Lumen-Tagebuch-' + todayStr() + '.lumensicherung'), filters: [{ name: 'Lumen-Sicherung', extensions: ['lumensicherung'] }] });
  if (r.canceled || !r.filePath) return { ok: false };
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.scryptSync(pw, salt, 32, { N: 1 << 15, maxmem: 64 << 20 });
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([c.update(JSON.stringify(diaryLoad())), c.final()]);
  const out = { lumen: 'tagebuch', v: 1, salt: salt.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
  try { fs.writeFileSync(r.filePath, JSON.stringify(out)); } catch (err) { return { ok: false, error: 'Konnte nicht speichern: ' + err.message }; }
  const dd = diaryLoad(); dd.config = { ...(dd.config || {}), lastBackup: todayStr() }; diarySave();
  return { ok: true, file: path.basename(r.filePath) };
}
async function diaryRestore(sender, pw) {
  if (typeof pw !== 'string' || !pw) return { ok: false, error: 'Bitte das Passwort der Sicherung eingeben.' };
  const w = BrowserWindow.fromWebContents(sender) || win;
  const r = await dialog.showOpenDialog(w, { title: 'Sicherung laden', properties: ['openFile'], filters: [{ name: 'Lumen-Sicherung', extensions: ['lumensicherung'] }] });
  if (r.canceled || !r.filePaths[0]) return { ok: false };
  let restored;
  try {
    const f = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
    if (f.lumen !== 'tagebuch') throw new Error();
    const key = crypto.scryptSync(pw, Buffer.from(f.salt, 'base64'), 32, { N: 1 << 15, maxmem: 64 << 20 });
    const dc = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(f.iv, 'base64'));
    dc.setAuthTag(Buffer.from(f.tag, 'base64'));
    restored = JSON.parse(Buffer.concat([dc.update(Buffer.from(f.data, 'base64')), dc.final()]).toString('utf8'));
    if (!restored || typeof restored.days !== 'object') throw new Error();
  } catch { return { ok: false, error: 'Die Sicherung liess sich nicht öffnen. Stimmt das Passwort?' }; }
  const cur = diaryLoad();
  // Zusammenführen: Tage aus der Sicherung ergänzen, vorhandene Tage hier bleiben
  let added = 0;
  for (const [k, v] of Object.entries(restored.days)) if (!cur.days[k]) { cur.days[k] = v; added++; }
  if (!cur.config || !Object.keys(cur.config).length) cur.config = restored.config || {};
  cur.milestones = [...new Set([...(cur.milestones || []), ...(restored.milestones || [])])];
  diarySave(); broadcastDiary();
  return { ok: true, added };
}

// ---- Bildschirmzeit: Zeit im Browser und auf Ablenkungsseiten pro Tag (ohne Adressen) ----
const usage = { surf: 0, abl: 0, day: null };
function usageTick() {
  if (!win || win.isDestroyed() || !win.isFocused() || win.isMinimized() || locked || overlay) return;
  const t = active(); const url = t ? t.view.webContents.getURL() : '';
  if (!/^https?:/.test(url)) return;
  if (usage.day && usage.day !== todayStr()) flushUsage();
  usage.day = todayStr(); usage.surf += 30;
  let host = ''; try { host = new URL(url).hostname; } catch {}
  const title = t.view.webContents.getTitle() || '';
  const church = hostIn(host, CHURCH_SITES) || CHURCH_WORDS.test(title);
  if (!church && hostIn(host, DISTRACT.concat(s.focusSites || []))) usage.abl += 30;
}
function flushUsage() {
  if (!usage.day || (!usage.surf && !usage.abl)) return;
  const dd = diaryLoad(); dd.days[usage.day] ||= {};
  const z = dd.days[usage.day].zeit ||= { surf: 0, ablenkung: 0 };
  z.surf += usage.surf; z.ablenkung += usage.abl; usage.surf = 0; usage.abl = 0;
  diarySave();
}

// ---- Tagebuch-Abgleich Mac <-> iPhone über iCloud Drive (verschlüsselt, gleiches Format wie die Sicherung) ----
// Windows: iCloud für Windows legt iCloud Drive unter %USERPROFILE%\iCloudDrive ab
const ICLOUD = plattform.WIN ? path.join(os.homedir(), 'iCloudDrive') : path.join(os.homedir(), 'Library', 'Mobile Documents', 'com~apple~CloudDocs');
const SYNC_FILE = path.join(ICLOUD, 'Lumen', 'Tagebuch.lumensicherung');
let syncT = null, syncing = false;
function syncState(patch) {
  const f = path.join(app.getPath('userData'), 'abgleich.json');
  let st = {}; try { st = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
  if (patch) { st = { ...st, ...patch }; try { fs.writeFileSync(f, JSON.stringify(st), { mode: 0o600 }); } catch {} }
  return st;
}
const SYNC_KDF = { N: 1 << 15, maxmem: 64 << 20 };
function encryptDiary(obj, salt, key) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([c.update(JSON.stringify(obj)), c.final()]);
  return JSON.stringify({ lumen: 'tagebuch', v: 1, salt: salt.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') });
}
function decryptDiary(f, key) {
  const dc = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(f.iv, 'base64'));
  dc.setAuthTag(Buffer.from(f.tag, 'base64'));
  return JSON.parse(Buffer.concat([dc.update(Buffer.from(f.data, 'base64')), dc.final()]).toString('utf8'));
}
const MERGE_LISTS = ['notfall', 'fokus', 'sperren', 'lernzeit'];
function mergeDiary(a, b) {
  const out = { ...a, days: { ...a.days } };
  for (const [k, rd] of Object.entries(b.days || {})) {
    const ld = out.days[k];
    if (!ld) { out.days[k] = rd; continue; }
    const newer = (rd._t || 0) > (ld._t || 0) ? rd : ld, older = newer === rd ? ld : rd;
    const m = { ...newer };
    for (const key of MERGE_LISTS) {
      const seen = new Map();
      for (const e of [...(newer[key] || []), ...(older[key] || [])]) { const id = (e && (e.zeit + '|' + (e.art || ''))) || JSON.stringify(e); if (!seen.has(id)) seen.set(id, e); }
      if (seen.size) m[key] = [...seen.values()].sort((x, y) => String(x.zeit).localeCompare(String(y.zeit)));
    }
    if (ld.siege != null || rd.siege != null) m.siege = Math.max(+ld.siege || 0, +rd.siege || 0);
    if (ld.zeit || rd.zeit) m.zeit = { surf: Math.max((ld.zeit || {}).surf || 0, (rd.zeit || {}).surf || 0), ablenkung: Math.max((ld.zeit || {}).ablenkung || 0, (rd.zeit || {}).ablenkung || 0) };
    out.days[k] = m;
  }
  if (b.config && ((b.config._t || 0) > ((a.config || {})._t || 0))) out.config = b.config;
  out.milestones = [...new Set([...(a.milestones || []), ...(b.milestones || [])])];
  { const pa = plaeneVon(a), pb = plaeneVon(b); out.plaene = { ...pa }; for (const [i, p] of Object.entries(pb)) if (!pa[i] || (p._t || 0) > (pa[i]._t || 0)) out.plaene[i] = p; delete out.programm; }
  for (const f of ['zeitweg', 'zeitwegAufgabe']) if (a[f] || b[f]) { out[f] = { ...(a[f] || {}) }; for (const [i, m] of Object.entries(b[f] || {})) out[f][i] = { ...(out[f][i] || {}), ...m }; }
  if (a.zeitwegAus || b.zeitwegAus) out.zeitwegAus = { ...(a.zeitwegAus || {}), ...(b.zeitwegAus || {}) };
  if (a.kurs || b.kurs) out.kurs = ((b.kurs || {})._t || 0) > ((a.kurs || {})._t || 0) ? b.kurs : a.kurs;
  return out;
}
function syncSoon() { const st = syncState(); if (!st.on || syncing) return; clearTimeout(syncT); syncT = setTimeout(syncNow, 15000); }
function syncNow() {
  const st = syncState(); if (!st.on || syncing) return;
  diaryLoad(); if (diaryFehler) return; // Tagebuch liess sich nicht öffnen: nichts abgleichen
  syncing = true;
  try {
    const key = Buffer.from(st.key, 'base64'), salt = Buffer.from(st.salt, 'base64');
    let merged = diaryLoad();
    if (fs.existsSync(SYNC_FILE)) {
      const f = JSON.parse(fs.readFileSync(SYNC_FILE, 'utf8'));
      if (f.salt !== st.salt) throw new Error('Die Datei in iCloud wurde mit einem anderen Passwort erstellt. Bitte den Abgleich neu einschalten.');
      merged = mergeDiary(diaryLoad(), decryptDiary(f, key));
      diary.days = merged.days; diary.config = merged.config; diary.milestones = merged.milestones; if (merged.plaene) { diary.plaene = merged.plaene; delete diary.programm; } for (const f of ['zeitweg', 'zeitwegAufgabe', 'zeitwegAus', 'kurs']) if (merged[f]) diary[f] = merged[f];
      diaryWrite();
    }
    fs.mkdirSync(path.dirname(SYNC_FILE), { recursive: true });
    const { sosUntil: _a, sosEntry: _b, ...shareable } = diary;
    fs.writeFileSync(SYNC_FILE + '.tmp', encryptDiary(shareable, salt, key)); fs.renameSync(SYNC_FILE + '.tmp', SYNC_FILE);
    syncState({ last: Date.now(), error: '' });
    if (diaryWin && !diaryWin.isDestroyed()) broadcastDiary();
  } catch (err) { syncState({ error: err.message.includes('authenticate') ? 'Entschlüsseln fehlgeschlagen. Stimmt das Passwort?' : err.message }); }
  finally { syncing = false; }
}
function syncSetup(pw) {
  if (typeof pw !== 'string' || pw.length < 6) return { ok: false, error: 'Das Passwort braucht mindestens 6 Zeichen.' };
  if (!fs.existsSync(ICLOUD)) return { ok: false, error: 'iCloud Drive ist auf diesem Mac nicht eingeschaltet (Systemeinstellungen → Apple-ID → iCloud → iCloud Drive).' };
  let salt = crypto.randomBytes(16);
  if (fs.existsSync(SYNC_FILE)) {
    try {
      const f = JSON.parse(fs.readFileSync(SYNC_FILE, 'utf8')); salt = Buffer.from(f.salt, 'base64');
      decryptDiary(f, crypto.scryptSync(pw, salt, 32, SYNC_KDF));
    } catch { return { ok: false, error: 'In iCloud liegt schon ein Tagebuch mit einem anderen Passwort. Bitte dasselbe Passwort wie auf dem anderen Gerät verwenden.' }; }
  }
  const key = crypto.scryptSync(pw, salt, 32, SYNC_KDF);
  syncState({ on: true, salt: salt.toString('base64'), key: key.toString('base64'), error: '' });
  syncNow();
  const st = syncState();
  return st.error ? { ok: false, error: st.error } : { ok: true, last: st.last };
}

// ---- Abgleich zwischen Geräten (1.82): Tagebuch, Notizen, Passwörter, Aufgaben, Lesezeichen, Web-Apps, Profil, Darstellung ----
// Verschlüsselt in iCloud Drive/Lumen/Abgleich (lib/abgleich.js). Der Schutz (Filter, Passwort, Sperren, Zeiten, Freigabe-Codes)
// und Mail-Konten werden absichtlich nie abgeglichen, damit niemand über ein anderes Gerät den Schutz lockern kann.
const abLib = require('./lib/abgleich');
const AB_ORDNER = path.join(ICLOUD, 'Lumen', 'Abgleich');
const AB_TRESOR = path.join(AB_ORDNER, 'tresor.json');
const AB_STANDARD = { tagebuch: true, notizen: true, passwoerter: true, aufgaben: true, kalender: true, haushalt: false, kontakte: true, lesezeichen: true, webapps: true, profil: false, darstellung: false, dateitresor: false };
const AB_HEIKEL = ['passwoerter', 'profil', 'haushalt', 'dateitresor'];
const AB_HEIKEL_TEXT = { passwoerter: 'deine Passwörter mit deinen anderen Geräten abgleichen', profil: 'Mein Profil mit deinen anderen Geräten abgleichen', haushalt: 'dein Haushaltsbuch mit deinen anderen Geräten abgleichen', dateitresor: 'den Dateitresor mit deinen anderen Geräten abgleichen' };
let abSt = null, abKey = null, abLaeuft = false, abT = null;
const abFile = () => path.join(app.getPath('userData'), 'abgleich-geraete.json');
function abLaden() {
  if (abSt) return abSt;
  try { abSt = JSON.parse(fs.readFileSync(abFile(), 'utf8')); } catch { abSt = {}; }
  abSt.bereiche = { ...AB_STANDARD, ...(abSt.bereiche || {}) }; abSt.basis ||= {}; abSt.stand ||= {}; abSt.fehlerB ||= {};
  return abSt;
}
function abSpeichern() { try { fs.writeFileSync(abFile() + '.tmp', JSON.stringify(abSt), { mode: 0o600 }); fs.renameSync(abFile() + '.tmp', abFile()); } catch {} }
function abSchluessel() {
  if (abKey) return abKey;
  const st = abLaden(); if (!st.schluessel) return null;
  try { abKey = Buffer.from(safeStorage.decryptString(Buffer.from(st.schluessel, 'base64')), 'base64'); } catch { abKey = null; }
  return abKey && abKey.length === 32 ? abKey : null;
}
const abDec = b => { try { return safeStorage.decryptString(Buffer.from(b, 'base64')); } catch { return null; } };
const abEnc = t => safeStorage.encryptString(String(t)).toString('base64');
const abJson = n => { try { return JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), n), 'utf8')); } catch { return null; } };
const abSchreibeJson = (n, j) => { const f = path.join(app.getPath('userData'), n); fs.writeFileSync(f + '.tmp', JSON.stringify(j), { mode: 0o600 }); fs.renameSync(f + '.tmp', f); };
const abUrlOk = u => typeof u === 'string' && /^https?:\/\/[^\s]{1,2000}$/i.test(u);
// Bilder aus Notizen und Profil kommen von einem anderen Gerät: auch hier durch den Bildfilter
async function abBildOk(url) {
  const m = /^data:(image\/(png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(url || '');
  if (!m || url.length > 6e6) return false;
  if (s.enabled === false || s.imageFilter === false) return true;
  try { const r = await classifyBytes(Buffer.from(m[3], 'base64'), m[1]); return !!r.ok && verdictOf(r.scores) !== 'bad'; } catch { return false; }
}
function diaryUebernehmen(m) {
  diaryLoad();
  diary.days = m.days || {}; diary.config = m.config || diary.config; diary.milestones = m.milestones || [];
  if (m.plaene) { diary.plaene = m.plaene; delete diary.programm; }
  for (const f of ['zeitweg', 'zeitwegAufgabe', 'zeitwegAus', 'kurs']) if (m[f]) diary[f] = m[f];
  diarySave(); if (diaryWin && !diaryWin.isDestroyed()) broadcastDiary();
}
const AB = {
  tagebuch: {
    lesen() {
      const d = diaryLoad();
      // Verschlüsseltes Tagebuch (lib/tagebuch-datei.js), das sich nicht öffnen liess: nichts abgleichen
      if (typeof diaryFehler !== 'undefined' && diaryFehler) throw new Error('Das Tagebuch liess sich auf diesem Mac nicht öffnen.');
      const { sosUntil: _a, sosEntry: _b, ...rest } = d; return JSON.parse(JSON.stringify(rest));
    },
    zusammen(key, l, f) { return { obj: mergeDiary(l, f), basis: {} }; },
    schreiben: m => diaryUebernehmen(m)
  },
  notizen: {
    lesen() { if (nz) nzSave(true); const a = nzLoad(); return { ordner: a.ordner, notizen: a.notizen }; },
    zusammen(key, l, f, b = {}, fernZuerst) {
      const o = abLib.dreiWege(key, l.ordner, f.ordner, b.o, x => x && x.id, { fernZuerst });
      const n = abLib.dreiWege(key, l.notizen, f.notizen, b.n, x => x && x.id, { fernZuerst,
        zeit: x => x.geaendert || x.erstellt || 0,
        // Gleiche Kopie auf jedem Gerät (ID aus dem Inhalt), damit sie nicht doppelt entsteht
        kopie: x => x.geloescht ? null : { ...x, id: x.id + '-k' + abLib.pruefwert(key, x).replace(/[^a-z0-9]/gi, '').slice(0, 6).toLowerCase(), titel: ((x.titel || 'Notiz') + ' (Fassung von anderem Gerät)').slice(0, 200), pin: false }
      });
      return { obj: { ordner: o.liste, notizen: n.liste }, basis: { o: o.basis, n: n.basis } };
    },
    async pruefen(m, l) {
      const alt = new Map((l.notizen || []).map(x => [x.id, abLib.stabil(x)]));
      const ordnerIds = new Set((m.ordner || []).map(o => o.id));
      m.ordner = (m.ordner || []).filter(o => o && typeof o.id === 'string' && typeof o.name === 'string').slice(0, 60).map(o => ({ id: o.id.slice(0, 40), name: o.name.slice(0, 40), farbe: NZ_FARBEN.includes(o.farbe) ? o.farbe : NZ_FARBEN[0] }));
      const out = [];
      for (const n of m.notizen || []) {
        if (!n || typeof n.id !== 'string') continue;
        if (alt.get(n.id) === abLib.stabil(n)) { out.push(n); continue; } // unverändert von hier
        let html = String(n.html || '');
        for (const mm of [...html.matchAll(/src="(data:image[^"]+)"/g)]) {
          const u = mm[1]; if (nzBilder.has(nzBildHash(u))) continue;
          if (await abBildOk(u)) nzBilder.add(nzBildHash(u)); // sonst entfernt nzHtml das Bild
        }
        out.push({ id: n.id.slice(0, 60), erstellt: +n.erstellt || Date.now(), geaendert: +n.geaendert || 0, titel: String(n.titel || '').replace(/[\r\n]+/g, ' ').slice(0, 200), html: nzHtml(html), ordner: ordnerIds.has(n.ordner) ? n.ordner : '', pin: !!n.pin, geloescht: +n.geloescht || 0 });
      }
      m.notizen = out;
    },
    schreiben(m) { const a = nzLoad(); a.ordner = m.ordner; a.notizen = m.notizen; nzSave(true); }
  },
  passwoerter: {
    lesen() {
      const d = abJson('passwoerter.json') || {}; const items = [];
      for (const i of d.items || []) { const pw = abDec(i.pw); if (pw == null) throw new Error('Passwörter liessen sich nicht entschlüsseln.'); items.push({ ...i, pw }); }
      return { items, never: d.never || [] };
    },
    zusammen(key, l, f, b = {}, fernZuerst) {
      const id = i => i && typeof i.host === 'string' ? i.host.toLowerCase().replace(/^www\./, '') + '\n' + String(i.user || '') : null;
      const it = abLib.dreiWege(key, l.items, f.items, b.i, id, { zeit: i => i.u || i.t || 0, fernZuerst });
      const nv = abLib.dreiWege(key, l.never, f.never, b.n, x => typeof x === 'string' ? x : null, { fernZuerst });
      return { obj: { items: it.liste, never: nv.liste }, basis: { i: it.basis, n: nv.basis } };
    },
    schreiben(m) {
      const d = abJson('passwoerter.json') || {};
      const items = m.items.filter(i => i && typeof i.pw === 'string' && typeof i.host === 'string').map(i => ({ id: String(i.id || nzId()), host: i.host.slice(0, 200), user: String(i.user || '').slice(0, 200), pw: abEnc(i.pw), notiz: String(i.notiz || '').slice(0, 500), t: +i.t || Date.now(), u: +i.u || +i.t || Date.now() }));
      abSchreibeJson('passwoerter.json', { ...d, items, never: m.never.filter(x => typeof x === 'string').slice(0, 500) }); pwStore = null;
    }
  },
  aufgaben: {
    lesen() { return { liste: agLoad().liste }; },
    zusammen(key, l, f, b, fernZuerst) { const r = abLib.dreiWege(key, l.liste, f.liste, b, x => x && x.id, { fernZuerst }); return { obj: { liste: r.liste }, basis: r.basis }; },
    schreiben(m) { const a = agLoad(); a.liste = m.liste.map(agClean).filter(Boolean); agSave(); }
  },
  kalender: { // eigene Termine des Lumen-Kalenders (nicht der Apple-Kalender, der hat seinen eigenen Abgleich)
    lesen() { return { termine: JSON.parse(JSON.stringify(termine().laden().termine)) }; },
    zusammen: abLib.zusammenTermine,
    // Termine vom anderen Gerät durchlaufen dieselbe Prüfung wie beim Speichern hier
    schreiben(m) { const T = termine(), d = T.laden(); d.termine = (m.termine || []).map(x => termineLib.bereinigen(x, true)).filter(Boolean).slice(0, 5000); T.speichern(); }
  },
  haushalt: {
    lesen() {
      const a = hbLoad();
      if (hbFehler) throw new Error('Das Haushaltsbuch liess sich auf diesem Mac nicht öffnen.');
      return JSON.parse(JSON.stringify(a));
    },
    zusammen: abLib.zusammenHaushalt,
    schreiben(m) { if (hbFehler) return; hb = hbLib.bereinigen(m); hbSave(true); }
  },
  // Kontakte: die Verknüpfung mit Apple-Kontakten gilt je Mac und reist nicht mit (der andere Mac verknüpft gleiche Kontakte selbst)
  kontakte: {
    lesen() {
      if (ktFehler) throw new Error('Die Kontakte liessen sich auf diesem Mac nicht öffnen.');
      if (kt) ktSave(true); const a = ktLoad(); if (ktFehler) throw new Error('Die Kontakte liessen sich auf diesem Mac nicht öffnen.');
      return { kontakte: a.kontakte.map(({ apple, appleT, syncT, ...k }) => k), gruppen: a.gruppen };
    },
    zusammen(key, l, f, b = {}, fernZuerst) {
      const k = abLib.dreiWege(key, l.kontakte, f.kontakte, b.k, x => x && x.id, { fernZuerst, zeit: x => x.geaendert || x.erstellt || 0 });
      const g = abLib.dreiWege(key, l.gruppen, f.gruppen, b.g, x => typeof x === 'string' ? x : null, { fernZuerst });
      return { obj: { kontakte: k.liste, gruppen: g.liste }, basis: { k: k.basis, g: g.basis } };
    },
    async pruefen(m) {
      m.gruppen = (Array.isArray(m.gruppen) ? m.gruppen : []).filter(x => typeof x === 'string').map(x => x.slice(0, 40)).slice(0, 20);
      m.kontakte = (Array.isArray(m.kontakte) ? m.kontakte : []).slice(0, 5000).map(x => ktLib.kontaktSauber({ ...x, apple: undefined }, m.gruppen)).filter(Boolean);
    },
    schreiben(m) {
      const a = ktLoad(); if (ktFehler) return;
      const alt = new Map(a.kontakte.map(k => [k.id, k])), weg = new Set(m.kontakte.map(k => k.id));
      // Auf einem anderen Gerät gelöscht und hier mit Apple verknüpft (in beide Richtungen): auch in Apple-Kontakten löschen
      if (a.apple.an && a.apple.modus === 'beide') for (const k of a.kontakte) if (k.apple && !weg.has(k.id)) a.apple.weg.push(k.apple);
      a.kontakte = m.kontakte.map(k => { const o = alt.get(k.id); return o && o.apple ? { ...k, apple: o.apple, appleT: o.appleT, syncT: o.syncT } : k; });
      a.gruppen = m.gruppen.length ? m.gruppen : a.gruppen;
      ktSave(true); ktSenden();
      if (a.apple.an && a.apple.modus === 'beide') setTimeout(() => ktAppleAbgleich().catch(() => {}), 3000);
    }
  },
  lesezeichen: {
    lesen() { if (!bookmarks) loadBookmarks(); return { liste: bookmarks }; },
    zusammen(key, l, f, b, fernZuerst) { const r = abLib.dreiWege(key, l.liste, f.liste, b, x => x && x.url, { fernZuerst }); return { obj: { liste: r.liste }, basis: r.basis }; },
    schreiben(m) { bookmarks = m.liste.filter(x => x && abUrlOk(x.url)).slice(0, 500).map(x => ({ url: x.url, title: String(x.title || x.url).slice(0, 120) })); saveBookmarks(); sendTabs(); }
  },
  webapps: {
    lesen() { return { liste: webAppsLaden() }; },
    zusammen(key, l, f, b, fernZuerst) { const r = abLib.dreiWege(key, l.liste, f.liste, b, x => x && x.id, { fernZuerst }); return { obj: { liste: r.liste }, basis: r.basis }; },
    schreiben(m, l) {
      const hier = new Set(l.liste.map(w => w.id));
      // Neue Web-Apps vom anderen Gerät durchlaufen dieselbe Prüfung wie beim Hinzufügen hier
      const liste = m.liste.filter(w => w && /^w_[a-z0-9_]{1,60}$/.test(w.id) && typeof w.url === 'string' && /^https:\/\/[^\s]+$/.test(w.url) && typeof w.host === 'string' && (hier.has(w.id) || (waPruefen(w.url).ok && !Object.values(WEBAPPS).some(W => W.ok(w.url)))))
        .slice(0, 30).map(w => ({ ...w, name: waName(w.name), icon: WA_ICON.test(w.icon || '') ? w.icon : '', ton: WA_TOENE.includes(w.ton) ? w.ton : 'navy' }));
      webAppsSpeichern(liste); waGeaendert();
    }
  },
  profil: {
    lesen() {
      const d = abJson('profil.json') || {}, o = {};
      for (const k of ['a', 'z', 'f']) if (d[k]) { const t = abDec(d[k]); if (t == null) throw new Error('Das Profil liess sich nicht entschlüsseln.'); o[k] = JSON.parse(t); }
      return o;
    },
    zusammen(key, l, f, b, fernZuerst) { return abLib.dreiWegeObjekt(key, l, f, b, fernZuerst); },
    async pruefen(m, l) { if (m.f && abLib.stabil(m.f) !== abLib.stabil(l.f) && !(await abBildOk(m.f.url))) m.f = l.f; },
    schreiben(m) {
      const d = abJson('profil.json') || {}, out = { ...d };
      for (const k of ['a', 'z', 'f']) { if (m[k] && typeof m[k] === 'object') out[k] = abEnc(JSON.stringify(m[k])); else delete out[k]; }
      out.u = Date.now(); abSchreibeJson('profil.json', out); pfStore = null;
    }
  },
  // Dateitresor (1.96): Liste wie die anderen Bereiche; die Dateien selbst liegen einzeln verschlüsselt in Abgleich/dateitresor/
  dateitresor: {
    lesen() {
      const a = dt().daten(), docs = a.dokumente.filter(d => !d.nurHier);
      for (const d of docs) { dtFernAblegen(d.fid, 'd'); if (d.vid) dtFernAblegen(d.vid, 'v'); }
      return { kategorien: a.kategorien, dokumente: docs };
    },
    zusammen(key, l, f, b = {}, fernZuerst) {
      const k = abLib.dreiWege(key, l.kategorien, f.kategorien, b.k, x => x && x.id, { fernZuerst });
      const d = abLib.dreiWege(key, l.dokumente, f.dokumente, b.d, x => x && x.id, { fernZuerst, zeit: x => x.geaendert || 0 });
      return { obj: { kategorien: k.liste, dokumente: d.liste }, basis: { k: k.basis, d: d.basis } };
    },
    async pruefen(m) { // Dateien vom anderen Gerät holen; Vorschaubilder durch den Bildfilter (Seiten prüft die Seite beim Zeigen)
      for (const d of m.dokumente || []) {
        if (!d || typeof d.fid !== 'string') continue;
        if (!dt().hatDatei(d.fid)) { const b = dtFernHolen(d.fid, 'd'); if (b) dt().rohSchreiben(d.fid, b, 'd'); }
        if (d.vid && !dt().hatVorschau(d.vid)) { const b = dtFernHolen(d.vid, 'v'); if (b && await dtBildOk(b, 'jpg')) dt().rohSchreiben(d.vid, b, 'v'); }
      }
    },
    schreiben(m) {
      const hier = dt().daten().dokumente.filter(d => d.nurHier);
      dt().uebernehmen({ kategorien: m.kategorien, dokumente: [...m.dokumente.filter(d => !hier.some(h => h.id === d.id)), ...hier] });
      dtKalenderAlle(); dtFernAufraeumen(m);
    }
  },
  darstellung: {
    lesen() { return { ...lookLoad() }; },
    zusammen(key, l, f, b, fernZuerst) { return abLib.dreiWegeObjekt(key, l, f, b, fernZuerst); },
    schreiben(m) { lookCache = lookPruefen({ ...lookLoad() }, m); try { abSchreibeJson('darstellung.json', lookCache); } catch {} lookBroadcast(); }
  }
};
const AB_SEITEN = { dateitresor: 'dateitresor', notizen: 'notizen', passwoerter: 'passwoerter', aufgaben: 'aufgaben', kalender: 'kalender', haushalt: 'haushalt', kontakte: 'kontakte', profil: 'profil', tagebuch: 'programm' };
function abMelden(geaendert) {
  for (const w of require('electron').webContents.getAllWebContents()) {
    if (w.isDestroyed()) continue; const u = w.getURL() || '';
    if (u.startsWith('lumen://app/')) w.send('abgleich', { geaendert });
  }
}
let abLadeVersuch = {};
function abHerunterladen(bereich, datei = path.join(AB_ORDNER, bereich + abLib.ENDUNG)) { // ausgelagerte iCloud-Datei holen (macOS lädt sie dann im Hintergrund)
  if (process.platform !== 'darwin' || Date.now() - (abLadeVersuch[bereich] || 0) < 60000) return;
  abLadeVersuch[bereich] = Date.now();
  try { require('child_process').execFile('/usr/bin/brctl', ['download', datei], { timeout: 20000 }, () => {}); } catch {}
}
// Einzelne Dateien des Dateitresors im Abgleich-Ordner: mit dem Abgleich-Schlüssel verschlüsselt, Name = zufällige Datei-ID
const DT_FERN = path.join(AB_ORDNER, 'dateitresor');
const dtFernDatei = (fid, art) => path.join(DT_FERN, (art === 'v' ? 'v-' : 'd-') + fid + '.bin');
const dtFernAad = (fid, art) => 'lumen-dateitresor:' + abLaden().tresor + ':' + art + ':' + fid;
function dtFernAblegen(fid, art) {
  const f = dtFernDatei(fid, art); if (fs.existsSync(f) || fs.existsSync(path.join(DT_FERN, '.' + path.basename(f) + '.icloud'))) return;
  const key = abSchluessel(); if (!key) return;
  try { abLib.schreibenSicher(f, dtLib.zu(key, dt().rohLesen(fid, art), dtFernAad(fid, art))); } catch (err) { console.error('Dateitresor-Abgleich', err.message); }
}
function dtFernHolen(fid, art) {
  const f = dtFernDatei(fid, art), key = abSchluessel(); if (!key) return null;
  if (!fs.existsSync(f)) { if (fs.existsSync(path.join(DT_FERN, '.' + path.basename(f) + '.icloud'))) abHerunterladen('dt-' + fid, f); return null; }
  try { return dtLib.auf(key, fs.readFileSync(f), dtFernAad(fid, art)); } catch { return null; }
}
function dtFernAufraeumen(m) { // Dateien, die keine Liste mehr braucht, nach einem Tag entfernen (Zeit für andere Geräte, die gerade hochladen)
  try {
    const benutzt = new Set((m.dokumente || []).flatMap(d => ['d-' + d.fid + '.bin', 'v-' + d.vid + '.bin']));
    for (const n of fs.readdirSync(DT_FERN)) if (/^[dv]-[a-f0-9]{24}\.bin$/.test(n) && !benutzt.has(n)) { const f = path.join(DT_FERN, n); if (Date.now() - fs.statSync(f).mtimeMs > 864e5) fs.unlinkSync(f); }
  } catch {}
}
const abBereich = (name, key, st, erzwingen) => abLib.bereichAbgleichen({ ordner: AB_ORDNER, name, A: AB[name], key, st, erzwingen, herunterladen: abHerunterladen });
async function abJetzt(erzwingen) {
  const st = abLaden(); if (!st.an || abLaeuft) return { ok: false };
  const key = abSchluessel();
  if (!key) { st.fehler = 'Der Schlüssel für den Abgleich fehlt auf diesem Mac. Bitte den Abgleich mit deinem Satz neu verbinden.'; abSpeichern(); return { ok: false, error: st.fehler }; }
  if (!fs.existsSync(ICLOUD)) { st.fehler = 'iCloud Drive ist auf diesem Mac nicht erreichbar.'; abSpeichern(); return { ok: false, error: st.fehler }; }
  abLaeuft = true; const geaendert = [];
  try {
    let meta = null; try { meta = JSON.parse(fs.readFileSync(AB_TRESOR, 'utf8')); } catch {}
    if (meta && meta.id !== st.tresor) throw Object.assign(new Error(), { code: 'TRESOR' });
    if (!meta && fs.existsSync(path.join(AB_ORDNER, '.tresor.json.icloud'))) { abHerunterladen('tresor', AB_TRESOR); return { ok: false }; }
    if (!meta && st.zuletzt) { // auf einem anderen Gerät ausgeschaltet und gelöscht: hier nichts wieder hochladen
      abKey = null; abSt = { bereiche: st.bereiche, fehler: 'Der Abgleich wurde auf einem anderen Gerät beendet und in iCloud gelöscht. Deine Daten auf diesem Mac sind noch da.' }; abSpeichern(); return { ok: false, error: abSt.fehler };
    }
    if (!meta) abLib.schreibenSicher(AB_TRESOR, JSON.stringify(st.verpackt));
    st.fehlerB = {};
    for (const name of abLib.BEREICHE) {
      if (!st.bereiche[name]) continue;
      try { if (await abBereich(name, key, st, erzwingen)) geaendert.push(name); }
      catch (err) {
        if (err.code === 'TRESOR') throw err;
        st.fehlerB[name] = /authenticate|Unsupported state/i.test(err.message) ? 'Datei in iCloud liess sich nicht öffnen.' : err.message.slice(0, 160);
      }
    }
    st.fehler = ''; st.zuletzt = Date.now();
  } catch (err) {
    st.fehler = err.code === 'TRESOR' ? 'In iCloud wurde der Abgleich neu eingerichtet. Bitte hier mit dem neuen Satz neu verbinden.' : (err.message || 'Abgleich fehlgeschlagen.');
  } finally { abLaeuft = false; abSpeichern(); }
  if (geaendert.length) abMelden(geaendert);
  return { ok: !st.fehler, geaendert, error: st.fehler };
}
function abBald() { if (!abLaden().an) return; clearTimeout(abT); abT = setTimeout(() => abJetzt(false).catch(() => {}), 20000); }
function abStatus() {
  const st = abLaden(), alt = syncState();
  return { an: !!st.an, icloud: fs.existsSync(ICLOUD), bereiche: st.bereiche, zuletzt: st.zuletzt || 0, fehler: st.fehler || '', fehlerB: st.fehlerB || {}, laeuft: abLaeuft, tresorDa: fs.existsSync(AB_TRESOR), alt: !!alt.on, verschluesselung: safeStorage.isEncryptionAvailable() };
}
async function abBestaetigen(wc, wofuer) {
  try { if (process.platform === 'darwin' && systemPreferences.canPromptTouchID()) { await systemPreferences.promptTouchID(wofuer); return true; } } catch { return false; }
  const w = BrowserWindow.fromWebContents(wc) || win;
  const r = await dialog.showMessageBox(w, { type: 'question', buttons: ['Bestätigen', 'Abbrechen'], defaultId: 0, cancelId: 1, message: 'Bitte bestätigen', detail: 'Lumen möchte ' + wofuer + '.' });
  return r.response === 0;
}
ipcMain.handle('abgleich', async (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/abgleich')) return null;
  const st = abLaden();
  if (cmd === 'status') return abStatus();
  if (cmd === 'einrichten') {
    const satz = String((arg && arg.satz) || '');
    if (!safeStorage.isEncryptionAvailable()) return { ok: false, error: 'Die Verschlüsselung des Macs ist gerade nicht verfügbar.' };
    if (!fs.existsSync(ICLOUD)) return { ok: false, error: 'iCloud Drive ist auf diesem Mac nicht eingeschaltet (Systemeinstellungen → Apple-Account → iCloud → iCloud Drive).' };
    let meta = null; try { meta = JSON.parse(fs.readFileSync(AB_TRESOR, 'utf8')); } catch {}
    if (!meta && fs.existsSync(path.join(AB_ORDNER, '.tresor.json.icloud'))) { try { require('child_process').execFileSync('/usr/bin/brctl', ['download', AB_TRESOR], { timeout: 15000 }); } catch {} try { meta = JSON.parse(fs.readFileSync(AB_TRESOR, 'utf8')); } catch { return { ok: false, error: 'iCloud lädt den Abgleich gerade noch. Bitte in einer Minute nochmals versuchen.' }; } }
    let key, neu = false;
    if (meta) { try { key = abLib.tresorOeffnen(meta, satz); } catch { return { ok: false, error: 'Der Satz passt nicht. Bitte genau denselben Satz wie auf dem anderen Gerät eingeben.' }; } }
    else {
      if (satz.length < 10 || !/[a-zäöü]/i.test(satz)) return { ok: false, error: 'Der Satz braucht mindestens 10 Zeichen mit Buchstaben, z. B. vier Wörter.' };
      if (!arg || arg.wiederholung !== satz) return { ok: false, error: 'Die beiden Eingaben sind nicht gleich.' };
      const t = abLib.tresorNeu(satz); key = t.key; meta = t.meta; neu = true;
      try { abLib.schreibenSicher(AB_TRESOR, JSON.stringify(meta)); } catch (err) { return { ok: false, error: 'Konnte nicht in iCloud schreiben: ' + err.message }; }
    }
    abKey = key; Object.assign(st, { an: true, tresor: meta.id, verpackt: meta, schluessel: abEnc(key.toString('base64')), basis: {}, stand: {}, fehler: '' });
    abSpeichern();
    const r = await abJetzt(true);
    return { ok: r.ok, neu, error: r.error, geaendert: r.geaendert };
  }
  if (cmd === 'jetzt') return abJetzt(true);
  if (cmd === 'bereich' && arg && abLib.BEREICHE.includes(arg.name)) {
    const an = !!arg.an;
    if (an && AB_HEIKEL.includes(arg.name) && !(await abBestaetigen(e.sender, AB_HEIKEL_TEXT[arg.name]))) return abStatus();
    st.bereiche[arg.name] = an; if (an) { delete st.stand[arg.name]; } abSpeichern();
    if (an) abJetzt(false).catch(() => {});
    return abStatus();
  }
  if (cmd === 'satz') {
    const neu = String((arg && arg.neu) || ''), key = abSchluessel();
    if (!st.an || !key) return { ok: false, error: 'Der Abgleich ist nicht eingeschaltet.' };
    if (neu.length < 10 || !/[a-zäöü]/i.test(neu)) return { ok: false, error: 'Der neue Satz braucht mindestens 10 Zeichen mit Buchstaben.' };
    if (arg.wiederholung !== neu) return { ok: false, error: 'Die beiden Eingaben sind nicht gleich.' };
    if (!(await abBestaetigen(e.sender, 'den Satz für den Abgleich ändern'))) return { ok: false, error: 'Nicht bestätigt.' };
    const meta = abLib.tresorVerpacken(key, st.tresor, neu);
    try { abLib.schreibenSicher(AB_TRESOR, JSON.stringify(meta)); } catch (err) { return { ok: false, error: 'Konnte nicht in iCloud schreiben: ' + err.message }; }
    st.verpackt = meta; abSpeichern();
    return { ok: true };
  }
  if (cmd === 'aus') {
    const w = BrowserWindow.fromWebContents(e.sender) || win;
    const q = await dialog.showMessageBox(w, { type: 'question', buttons: ['Nur auf diesem Mac ausschalten', 'Ausschalten und Daten in iCloud löschen', 'Abbrechen'], defaultId: 0, cancelId: 2, message: 'Abgleich ausschalten?', detail: 'Deine Daten auf diesem Mac bleiben in jedem Fall erhalten. Wenn du die Daten in iCloud löschst, hört der Abgleich auch auf deinen anderen Geräten auf.' });
    if (q.response === 2) return abStatus();
    if (q.response === 1) { try { for (const n of fs.readdirSync(AB_ORDNER)) if (n.endsWith(abLib.ENDUNG) || n === 'tresor.json' || n.endsWith('.icloud')) fs.unlinkSync(path.join(AB_ORDNER, n)); } catch {} }
    abKey = null; abSt = { bereiche: st.bereiche }; abSpeichern(); abSt = null;
    return abStatus();
  }
  if (cmd === 'altAus') { syncState({ on: false }); return abStatus(); }
  return null;
});

// ---- Statusseite ----
let latestCache = { t: 0, v: null };
async function latestVersion() {
  if (Date.now() - latestCache.t < 10 * 60000) return latestCache.v;
  try {
    const m = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8')).lumenUpdate.manifest;
    const r = await net.fetch(m, { cache: 'no-store' }); latestCache = { t: Date.now(), v: r.ok ? (await r.json()).version : null };
  } catch { latestCache = { t: Date.now(), v: null }; }
  return latestCache.v;
}
ipcMain.handle('status', async e => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/')) return null;
  const mac = process.platform === 'darwin';
  let hosts = false; try { hosts = fs.readFileSync(plattform.HOSTS, 'utf8').includes('>>> Lumen'); } catch {}
  let listDate = null; try { listDate = fs.statSync(path.join(DATA, 'domains.txt')).mtimeMs; } catch {}
  const st = syncState();
  const u = settings.readUsage();
  return {
    version: START_VERSION || app.getVersion(), latest: await latestVersion(), mac, win: plattform.WIN,
    enabled: !!s.enabled, imageFilter: !!s.imageFilter, textFilter: !!s.textFilter, videoFilter: !!s.videoFilter, safeSearch: !!s.safeSearch,
    blockDomains: !!s.blockDomains, blockExtended: !!s.blockExtended, listDate, hasPin: !!s.pinHash,
    protected: settings.isProtected(), daemon: settings.daemonInstalled(), alive: watcherAlive(), lastBeat: u.updated || 0, hosts,
    defaultBrowser: mac ? app.isDefaultProtocolClient('https') : plattform.WIN ? await istStandardWin() : null,
    zuhause: s.zuhauseSchutz ? { letzte: zuhauseLaden().letzte || null } : null,
    sync: { on: !!st.on, last: st.last || 0, error: st.error || '' }, lastBackup: (diaryLoad().config || {}).lastBackup || ''
  };
});
// ---------- Schutz fürs ganze Zuhause (Familienfilter im Router, gewählt 19.12.) ----------
// Lumen prüft nur, ob das Heimnetz Adressen über einen Familienfilter auflöst, und zeigt die Anleitung.
// Ein- und ausschalten in den Einstellungen (Filter), mit dem Passwort der Vertrauensperson.
const zuhause = require('./lib/zuhause');
const zuhauseFile = () => path.join(app.getPath('userData'), 'zuhause.json');
function zuhauseLaden() { try { return JSON.parse(fs.readFileSync(zuhauseFile(), 'utf8')) || {}; } catch { return {}; } }
function zuhauseSpeichern(z) { try { fs.writeFileSync(zuhauseFile(), JSON.stringify(z)); } catch {} }
function sichtbarAn() { return s.zuhauseSchutz ? [...messengerAn(), 'zuhause'] : messengerAn(); }
let zuhauseLaeuft = null;
async function zuhausePruefen(vonHand) {
  if (zuhauseLaeuft) return zuhauseLaeuft;
  zuhauseLaeuft = (async () => {
    const p = await zuhause.pruefen({ fetchFn: u => net.fetch(u, { redirect: 'follow' }) });
    const u = zuhause.urteil(p), z = zuhauseLaden();
    const kurz = { urteil: u, zeit: p.zeit, gateway: p.gateway, routerTyp: p.routerTyp, safe: !!(p.router && p.router.safe), yt: !!(p.router && p.router.yt), luecken: p.luecken.length };
    // Das Heimnetz merkt sich Lumen am Router, sobald der Filter dort einmal wirkt
    if (u === 'ok' || u === 'teil') z.heim = p.gateway;
    const daheim = p.gateway && z.heim === p.gateway;
    if (!vonHand && daheim && z.letzte && z.letzte.urteil === 'ok' && (u === 'nein' || u === 'teil')) {
      countDay('zuhauseAus');
      if (Notification.isSupported()) { const n = new Notification({ title: 'Filter im WLAN wirkt nicht mehr', body: 'Lumen hat geprüft: Fernseher und andere Geräte im Heimnetz sind gerade nicht geschützt.' }); n.on('click', () => { if (!locked && !overlay) openPage('zuhause'); }); n.show(); }
    }
    if (daheim || vonHand) z.letzte = kurz;
    zuhauseSpeichern(z);
    return { ...p, urteil: u, daheim, heim: z.heim || '' };
  })();
  try { return await zuhauseLaeuft; } finally { zuhauseLaeuft = null; }
}
setInterval(() => { if (s && s.zuhauseSchutz) zuhausePruefen(false).catch(() => {}); }, 3 * 3600000);
setTimeout(() => { if (s && s.zuhauseSchutz) zuhausePruefen(false).catch(() => {}); }, 90000);
ipcMain.handle('zuhause', async (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/zuhause')) return null;
  if (!s.zuhauseSchutz) return { aus: true };
  const z = zuhauseLaden();
  if (cmd === 'info') return { dienste: zuhause.DIENSTE, dienst: z.dienst || 'cleanbrowsing', router: z.router || '', letzte: z.letzte || null, plattform: process.platform };
  if (cmd === 'pruefen') return zuhausePruefen(true);
  if (cmd === 'wahl' && arg && typeof arg === 'object') {
    if (arg.dienst in zuhause.DIENSTE) z.dienst = arg.dienst;
    if (typeof arg.router === 'string' && /^[a-z]{0,12}$/.test(arg.router)) z.router = arg.router;
    zuhauseSpeichern(z); return true;
  }
  if (cmd === 'kopieren' && typeof arg === 'string' && arg.length < 200) { clipboard.writeText(arg); return true; }
  if (cmd === 'router') {
    const gw = (await zuhausePruefen(true).catch(() => ({}))).gateway || '';
    const ziel = z.router === 'fritzbox' ? 'http://fritz.box/' : zuhause.privatIp(gw) ? 'http://' + gw + '/' : '';
    if (!ziel || locked || overlay) return false;
    closeInner(); newTab(ziel); return true;
  }
  if (cmd === 'webseite' && typeof arg === 'string' && zuhause.DIENSTE[arg]) { closeInner(); if (!locked && !overlay) newTab(zuhause.DIENSTE[arg].seite); return true; }
  return null;
});
const pageWins = {};
// Karte: Person wollte Google Maps direkt in der Karten-Seite statt der eigenen Karte (17.12.).
// Messenger (WhatsApp, Telegram, Threema Web) ebenso, damit der Bildfilter auch in Chats wirkt (17.12.).
// Eigene Ansicht wie eine Lumen-Seite, aber als Webseite: gefilterte Sitzung, Inhaltsprüfung, keine Lumen-Rechte.
const MAPS_OK = u => /^https:\/\/(www\.google\.[a-z.]+\/maps|maps\.google\.[a-z.]+\/|consent\.google\.[a-z.]+\/|accounts\.google\.com\/)/i.test(u);
const WEBAPPS = {
  karte: { url: 'https://www.google.com/maps?hl=de', ok: MAPS_OK, titel: 'Karte' },
  whatsapp: { url: 'https://web.whatsapp.com/', ok: u => /^https:\/\/([a-z0-9-]+\.)*whatsapp\.(com|net)\//i.test(u), titel: 'WhatsApp' },
  telegram: { url: 'https://web.telegram.org/k/', ok: u => /^https:\/\/([a-z0-9-]+\.)*(telegram\.org|t\.me)\//i.test(u), titel: 'Telegram' },
  zoom: { url: 'https://app.zoom.us/wc/home', ok: u => /^https:\/\/([a-z0-9-]+\.)*zoom\.(us|com)\//i.test(u), titel: 'Zoom' },
  threema: { url: 'https://web.threema.ch/', ok: u => /^https:\/\/([a-z0-9-]+\.)*threema\.ch\//i.test(u), titel: 'Threema' }
};
const MESSENGER = ['whatsapp', 'telegram', 'threema', 'zoom'];
// ---------- Messenger-Links auf Webseiten (Wunsch 18.12.) ----------
// Ein Link wie wa.me/41…, t.me/kanal oder zoom.us/j/… ersetzt nicht mehr die offene Webseite im selben Tab.
// Lumen wechselt in die Messenger-Ansicht (sie erscheint als eigener Tab oben), die Webseite bleibt offen.
// Ist der Messenger in Lumen nicht eingeschaltet, öffnet der Link in einem neuen Tab.
function messengerZiel(roh) {
  let x; try { x = new URL(String(roh || '')); } catch { return null; }
  const h = x.hostname.toLowerCase(), p = x.pathname, q = x.searchParams;
  const waSend = (phone, text) => { const z = new URLSearchParams(); if (phone) z.set('phone', phone); if (text) z.set('text', text); const qs = z.toString(); return 'https://web.whatsapp.com/' + (qs ? 'send?' + qs : ''); };
  if (x.protocol === 'whatsapp:') return { name: 'whatsapp', ziel: waSend((q.get('phone') || '').replace(/\D/g, ''), q.get('text')) };
  if (x.protocol === 'tg:') { const d = q.get('domain'); return { name: 'telegram', ziel: d && /^[A-Za-z0-9_]{3,}$/.test(d) ? 'https://web.telegram.org/k/#@' + d : WEBAPPS.telegram.url }; }
  if (!/^https?:$/.test(x.protocol)) return null;
  if (h === 'wa.me' || h === 'www.wa.me') { const tel = (/^\/(\d{5,})/.exec(p) || [])[1]; return { name: 'whatsapp', ziel: waSend(tel, q.get('text')) }; }
  if (/^(api\.|www\.)?whatsapp\.com$/.test(h) && /^\/send\/?$/.test(p)) return { name: 'whatsapp', ziel: waSend((q.get('phone') || '').replace(/\D/g, ''), q.get('text')) };
  if (h === 'chat.whatsapp.com') { const c = (/^\/(?:invite\/)?([A-Za-z0-9]{10,})/.exec(p) || [])[1]; return { name: 'whatsapp', ziel: c ? 'https://web.whatsapp.com/accept?code=' + c : WEBAPPS.whatsapp.url }; }
  if (h === 'web.whatsapp.com') return { name: 'whatsapp', ziel: x.toString().replace(/^http:/, 'https:') };
  if (/^(www\.)?(t\.me|telegram\.me|telegram\.dog)$/.test(h)) {
    const inv = (/^\/(?:\+|joinchat\/)([A-Za-z0-9_-]{8,})/.exec(p) || [])[1], u = (/^\/(?:s\/)?([A-Za-z0-9_]{3,})\/?$/.exec(p) || [])[1];
    return { name: 'telegram', ziel: inv ? 'https://web.telegram.org/k/#?tgaddr=' + encodeURIComponent('tg://join?invite=' + inv) : u ? 'https://web.telegram.org/k/#@' + u : WEBAPPS.telegram.url };
  }
  if (h === 'web.telegram.org') return { name: 'telegram', ziel: x.toString().replace(/^http:/, 'https:') };
  if (h === 'threema.id' || h === 'web.threema.ch') return { name: 'threema', ziel: WEBAPPS.threema.url };
  if (/(^|\.)zoom\.(us|com)$/.test(h)) { const id = (/^\/(?:j|my|wc\/join)\/(\d{9,11})/.exec(p) || [])[1]; if (id) return { name: 'zoom', ziel: 'https://app.zoom.us/wc/join/' + id + (q.get('pwd') ? '?pwd=' + encodeURIComponent(q.get('pwd')) : '') }; }
  return null;
}
// true = Lumen hat den Link übernommen (Messenger-Ansicht oder neuer Tab); die Webseite im Tab bleibt, wie sie ist.
function messengerLink(url, wc) {
  const m = messengerZiel(url); if (!m) return false;
  if (wc && !/^https?:/.test(wc.getURL() || '')) return false; // auf der Startseite oder einer leeren Seite: wie bisher
  if (locked || overlay) return true;
  if (messengerAn().includes(m.name)) {
    openPage(m.name);
    if (inner && inner.name === m.name && m.ziel !== WEBAPPS[m.name].url && WEBAPPS[m.name].ok(m.ziel)) { try { inner.view.webContents.loadURL(m.ziel); } catch {} }
    return true;
  }
  if (/^https?:/.test(url)) newTab(url); // Messenger in Lumen nicht eingeschaltet: neuer Tab, die Seite bleibt offen
  return true;
}
// ---------- Eigene Web-Apps (Wunsch 18.12.): jede Seite mit Web-Version als eigene Ansicht, wie WhatsApp ----------
// Liste nur auf diesem Mac (webapps.json). Es gilt der normale Filter plus die Schutzregeln aus lib/dienste.js.
const WA_TOENE = ['gold', 'sonne', 'rot', 'salbei', 'blau', 'lila', 'terra', 'navy'];
const WA_ICON = /^data:image\/(png|x-icon|vnd\.microsoft\.icon|svg\+xml|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
let waCache = null;
const waFile = () => path.join(app.getPath('userData'), 'webapps.json');
function webAppsLaden() {
  if (!waCache) { try { waCache = JSON.parse(fs.readFileSync(waFile(), 'utf8')); } catch {} if (!Array.isArray(waCache)) waCache = []; }
  return waCache.filter(w => w && /^w_[a-z0-9_]{1,60}$/.test(w.id) && /^https:\/\/[^\s]+$/.test(w.url) && typeof w.host === 'string');
}
function webAppsSpeichern(l) { waCache = l; try { fs.writeFileSync(waFile(), JSON.stringify(l)); } catch {} }
const istWebApp = k => typeof k === 'string' && k.startsWith('w_') && webAppsLaden().some(w => w.id === k);
const waName = x => String(x || '').replace(/[<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24);
function eigeneWebApp(name) {
  const w = webAppsLaden().find(x => x.id === name); if (!w) return null;
  const b = dienste.basis(w.host), d = dienste.finde(w.host);
  const ok = u => { let h = ''; try { const x = new URL(u); if (x.protocol !== 'https:') return false; h = x.hostname.toLowerCase(); } catch { return false; } return dienste.passt(h, b) || !!(d && d.hosts.some(z => dienste.passt(h, z))); };
  return { url: w.url, titel: w.name, eigen: true, kamera: !!w.kamera, ok };
}
const webappDef = name => WEBAPPS[name] || eigeneWebApp(name);
function waAdresse(roh) {
  let u = String(roh || '').trim(); if (!u || u.length > 500) return null;
  if (!/^[a-z]+:\/\//i.test(u)) u = 'https://' + u;
  try {
    const x = new URL(u.replace(/^http:/i, 'https:'));
    if (x.protocol !== 'https:' || !/\.[a-z]{2,}$/i.test(x.hostname) || x.username || x.password || x.port) return null;
    x.hash = ''; return x.toString();
  } catch { return null; }
}
function waPruefen(url) {
  if (s.enabled && (filter.check(url, s, DATA) === 'block' || suchfilter.badUrl(url))) return { ok: false, fehler: 'Diese Seite ist in Lumen gesperrt und lässt sich nicht hinzufügen.' };
  const st = dienste.stufe(url, s);
  if (st === 'zu') return { ok: false, fehler: dienste.regelText(url, s) };
  return { ok: true, name: dienste.name(url), stufe: st, text: dienste.regelText(url, s) };
}
// Das echte Symbol der Seite holen (Apple-Touch-Symbol oder Favicon), direkt von der Seite selbst
async function waSymbol(url, extra) {
  const ua = ses.getUserAgent().replace(/ (Electron|Lumen|lumen)\/\S+/g, '');
  const kand = [], vorne = (extra || []).map(u => ({ u, voll: true }));
  let origin = ''; try { origin = new URL(url).origin; } catch { return null; }
  try {
    const r = await ses.fetch(url, { headers: { 'User-Agent': ua, Accept: 'text/html' }, signal: AbortSignal.timeout(8000) });
    const html = (await r.text()).slice(0, 400000), base = r.url || url;
    for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
      const tag = m[0], rel = (/\brel=["']?([^"'>]+)/i.exec(tag) || [])[1] || '', href = (/\bhref=["']?([^"'\s>]+)/i.exec(tag) || [])[1];
      if (!href || !/icon/i.test(rel) || /mask-icon/i.test(rel)) continue;
      let abs; try { abs = new URL(href.replace(/&amp;/g, '&'), base).toString(); } catch { continue; }
      if (!/^https:/.test(abs)) continue;
      const sz = +((/\bsizes=["']?(\d+)/i.exec(tag) || [])[1] || 0), apple = /apple-touch/i.test(rel);
      kand.push({ u: abs, p: (apple ? 1000 : 0) + (sz || (/\.svg(\?|$)/i.test(abs) ? 500 : 16)), voll: apple || sz >= 96 });
    }
    kand.sort((a, b) => b.p - a.p);
    try { origin = new URL(base).origin; } catch {}
  } catch {}
  kand.push({ u: origin + '/apple-touch-icon.png', voll: true }, { u: origin + '/favicon.ico', voll: false });
  for (const k of [...vorne, ...kand.slice(0, 6)]) {
    try {
      const r = await ses.fetch(k.u, { headers: { 'User-Agent': ua }, signal: AbortSignal.timeout(8000) });
      const typ = (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer()); if (!buf.length || buf.length > 300000) continue;
      const icon = `data:${typ};base64,${buf.toString('base64')}`;
      if (WA_ICON.test(icon)) return { icon, voll: k.voll };
    } catch {}
  }
  return null;
}
// arg: { k } aus der Liste der gängigen Web-Apps, oder { url, name, ton } für eine eigene
async function webAppNeu(arg, still) {
  arg = arg || {};
  let bel = arg.k ? dienste.BELIEBT.find(x => x.k === arg.k) : null;
  const url = bel ? bel.url : waAdresse(arg.url); if (!url) return { ok: false, fehler: 'Bitte eine Adresse wie notion.so eingeben.' };
  const pr = waPruefen(url); if (!pr.ok) return pr;
  if (Object.values(WEBAPPS).some(W => W.ok(url))) return { ok: false, fehler: 'Das gibt es in Lumen schon, unter Messenger oder Karte.' };
  const host = new URL(url).hostname.toLowerCase(), b = dienste.basis(host), l = webAppsLaden();
  if (!bel) { const g = dienste.BELIEBT.filter(x => dienste.basis(new URL(x.url).hostname) === b); if (g.length === 1 && new URL(url).pathname.length <= 1) bel = g[0]; } // instagram.com getippt = Instagram aus der Liste
  if (l.length >= 30) return { ok: false, fehler: 'Du hast schon 30 Web-Apps. Entferne zuerst eine.' };
  let id = bel ? 'w_' + bel.k : 'w_' + b.replace(/[^a-z0-9]/g, '_').slice(0, 50);
  if (l.some(w => w.id === id || (!bel && w.url === url))) return { ok: false, fehler: 'Diese Web-App ist schon da.' };
  const sym = await waSymbol(bel ? bel.url : url, bel && bel.icons);
  const w = { id, url: bel ? bel.url : url, host: bel ? new URL(bel.url).hostname : host, name: (!bel || !arg.name ? '' : waName(arg.name)) || (bel ? bel.name : waName(arg.name) || pr.name),
    ton: WA_TOENE.includes(arg.ton) ? arg.ton : 'navy', icon: sym ? sym.icon : '', voll: !!(sym && sym.voll), gruppe: bel && bel.gruppe || '', kamera: !!(bel && bel.kamera), at: Date.now() };
  webAppsSpeichern([...webAppsLaden(), w]);
  if (!still) waGeaendert();
  return { ok: true, id: w.id, icon: !!w.icon };
}
function webAppWeg(id) {
  if (!istWebApp(id)) return false;
  if (inner && inner.name === id) closeInner();
  webAppsSpeichern(webAppsLaden().filter(w => w.id !== id));
  if (Array.isArray(wzCache) && wzCache.includes(id)) { wzCache = wzCache.filter(k => k !== id); try { fs.writeFileSync(path.join(app.getPath('userData'), 'werkzeuge.json'), JSON.stringify({ start: wzCache })); } catch {} }
  waGeaendert(); return true;
}
function waGeaendert() { try { if (sideView && !sideView.webContents.isDestroyed()) sideView.webContents.reload(); } catch {} startNeuLaden(); layout(); }
// Für die Lumen-Seiten (Seitenleiste, Startseite, Alle Werkzeuge, ⌘K): lumen://app/webapps.js
function webAppsSkript() {
  const l = webAppsLaden().map(w => ({ id: w.id, name: waName(w.name), host: w.host, ton: WA_TOENE.includes(w.ton) ? w.ton : 'navy', icon: WA_ICON.test(w.icon || '') ? w.icon : '', voll: !!w.voll, gruppe: w.gruppe === 'Microsoft 365' ? w.gruppe : '' }));
  return 'window.lumenWebApps && window.lumenWebApps(' + JSON.stringify(l).replace(/</g, '\\u003c') + ');';
}
const messengerAn = () => (Array.isArray(s.messenger) ? s.messenger : []).filter(m => MESSENGER.includes(m));
// Telegram: Gruppen und Kanäle haben negative Kennungen in der Adresse (#-100…). Mit «nur Kontakte» sind sie gesperrt.
const tgFreiZeit = new Map(); // Kanal-Kennung -> erlaubt bis (Freigabe für 1 Stunde)
const tgKanal = url => { const m = /^https:\/\/web\.telegram\.org\/[^#]*#(-\d+|@[A-Za-z0-9_]{3,})/.exec(String(url)); return m ? m[1].toLowerCase() : null; }; // -100… = Gruppe/Kanal, @name = öffentlich über Suche oder Link
function telegramPruefen(vwc, url) {
  const k = tgKanal(url);
  if (s.telegramNurKontakte === false || !s.enabled || !k) return;
  if ((s.telegramFrei || []).includes(k) || (tgFreiZeit.get(k) || 0) > Date.now()) return;
  // Kanäle und Gruppen, in denen man schon ist, bleiben offen (Wunsch 17.12.). Nur neue, bei denen Telegram
  // «Beitreten» anbietet, brauchen die Freigabe der Vertrauensperson (Passwort oder Code), wie bei gesperrten Seiten.
  const sperren = () => { if (vwc.isDestroyed() || tgKanal(vwc.getURL()) !== k) return; lastBlocked.set(vwc.id, vwc.getURL()); countDay('pages'); noteBlocked('kanal', ''); vwc.loadURL(BLOCKED + '#kanal'); };
  const pruefen = () => vwc.isDestroyed() || tgKanal(vwc.getURL()) !== k ? Promise.resolve(false) : vwc.executeJavaScript(TG_BEITRETEN).catch(() => false);
  setTimeout(async () => { if (await pruefen()) return sperren(); setTimeout(async () => { if (await pruefen()) sperren(); }, 2500); }, 1500);
}
// Zeigt Telegram Web (K oder A) einen Beitreten-/Abonnieren-Knopf, ist man noch nicht Mitglied
const TG_BEITRETEN = `(() => { const re = /^(join|join group|join channel|subscribe|beitreten|gruppe beitreten|kanal beitreten|abonnieren|rejoindre|s'abonner|unisciti|iscriviti)$/i;
  return [...document.querySelectorAll('button, .btn-primary, [role=button]')].some(b => b.offsetParent && re.test((b.innerText || '').trim())); })()`;
function kartePage(name = 'karte') {
  const W = webappDef(name); if (!W) return null;
  if (!win || win.isDestroyed() || locked || overlay) return null;
  if (inner && inner.name === name && inner.view.webContents && !inner.view.webContents.isDestroyed()) { layout(); inner.view.webContents.focus(); return inner.shim; }
  closeInner(true);
  const bg = msgBg[name];
  if (bg && !bg.view.webContents.isDestroyed()) { // läuft schon im Hintergrund
    bg.unten = false; bg.view.setVisible(true); win.contentView.addChildView(bg.view); inner = { name, view: bg.view, shim: bg.shim };
    layout(); bg.view.webContents.focus(); waInnerMelden(); nachrGesehen(name);
    waWiederbeleben(bg.view.webContents, name); // lief im Hintergrund ins Leere (z. B. noch kein Netz beim Mac-Start): jetzt sofort neu laden
    return bg.shim;
  }
  const { view, shim } = webappView(name);
  win.contentView.addChildView(view);
  inner = { name, view, shim };
  layout(); view.webContents.focus();
  waInnerMelden(); nachrGesehen(name);
  return shim;
}
// Oben im Tab: Name der Web-App, mit Sanduhr solange sie lädt (vorher war nur eine leere Fläche zu sehen)
function waInnerMelden() {
  if (!inner || !win || win.isDestroyed()) return;
  const W = webappDef(inner.name); if (!W) return;
  const wc = inner.view.webContents;
  win.webContents.send('inner', { name: inner.name, title: W.titel, tab: true, laedt: !!(wc && !wc.isDestroyed() && (wc.isLoading() || wc.__waTimer)) });
}
// Web-App lädt nicht (kein Netz, Absturz der Seite): selbst nochmals versuchen, statt leer stehen zu bleiben (Fehler 19.12.)
function waNeuLaden(vwc, name) {
  if (!vwc || vwc.isDestroyed()) return;
  const W = webappDef(name); if (!W) return;
  clearTimeout(vwc.__waTimer); vwc.__waTimer = null;
  const u = vwc.getURL();
  vwc.loadURL(/^https:/.test(u) && W.ok(u) ? u : W.url).catch(() => {});
}
function waWiederbeleben(vwc, name) {
  if (!vwc || vwc.isDestroyed()) return;
  if (vwc.__waTimer || vwc.isCrashed() || !/^https:/.test(vwc.getURL() || '')) { vwc.__waVersuche = 0; waNeuLaden(vwc, name); }
}
function webappView(name) {
  const W = webappDef(name);
  const view = new WebContentsView({ webPreferences: { session: ses, preload: path.join(__dirname, 'ui', 'content-preload.js'), sandbox: true, contextIsolation: true, devTools: false, backgroundThrottling: !NACHR_QUELLEN.includes(name) } });
  view.setBackgroundColor('#fbf4e8');
  const vwc = view.webContents;
  if (!W.eigen) { webappIds.add(vwc.id); const wid = vwc.id; vwc.once('destroyed', () => webappIds.delete(wid)); } // eigene Web-Apps behalten den Werbeblocker
  vwc.setUserAgent(vwc.getUserAgent().replace(/ (Electron|Lumen|lumen)\/\S+/g, '')); // Web-Messenger verlangen einen normalen Browser
  vwc.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) { if (W.ok(url)) vwc.loadURL(url); else { closeInner(); newTab(url); } } return { action: 'deny' }; });
  vwc.on('will-navigate', (ev, url) => { if (W.ok(url)) return; ev.preventDefault(); if (/^https?:/.test(url)) { closeInner(); newTab(url); } });
  if (name === 'telegram') { vwc.on('did-navigate-in-page', (ev, url) => telegramPruefen(vwc, url)); vwc.on('did-navigate', (ev, url) => telegramPruefen(vwc, url)); }
  if (NACHR_QUELLEN.includes(name)) nachrHaken(name, vwc);
  const istInnen = () => !!(inner && inner.view === view);
  vwc.on('did-start-loading', () => { if (istInnen()) waInnerMelden(); });
  vwc.on('did-stop-loading', () => { if (istInnen()) waInnerMelden(); });
  vwc.on('did-finish-load', () => { if (vwc.__waTimer) return; vwc.__waVersuche = 0; if (istInnen()) waInnerMelden(); }); // nach einem Fehler meldet auch die Fehlerseite «fertig»
  vwc.on('did-fail-load', (ev, code, text, url, isMain) => {
    // Nur Netzfehler (kein Netz, Zeitüberschreitung, Verbindung weg) nochmals versuchen; eine Sperre von Lumen (-20) bleibt eine Sperre
    if (!isMain || !((code <= -100 && code > -200) || [-7, -21, -324].includes(code))) return;
    const n = vwc.__waVersuche = (vwc.__waVersuche || 0) + 1;
    clearTimeout(vwc.__waTimer);
    vwc.__waTimer = setTimeout(() => waNeuLaden(vwc, name), Math.min(30000, 1500 * 2 ** Math.min(n - 1, 5))); // 1.5 s, 3 s, 6 s … höchstens alle 30 s
  });
  vwc.on('render-process-gone', (ev, d) => {
    if (d && d.reason === 'clean-exit') return;
    clearTimeout(vwc.__waTimer); vwc.__waTimer = setTimeout(() => waNeuLaden(vwc, name), 1000);
  });
  vwc.once('destroyed', () => clearTimeout(vwc.__waTimer));
  vwc.loadURL(W.url).catch(() => {}); // Fehler fängt did-fail-load ab
  const shim = {
    webContents: vwc,
    isDestroyed: () => !vwc || vwc.isDestroyed() || !inner || inner.view !== view,
    focus: () => { if (vwc && !vwc.isDestroyed()) vwc.focus(); }, show: () => layout(), close: () => { if (inner && inner.view === view) closeInner(); },
    isMinimized: () => false, restore: () => {}, on: () => {}, setMenuBarVisibility: () => {}
  };
  if (NACHR_QUELLEN.includes(name)) msgBg[name] = { view, shim };
  return { view, shim };
}
// ---------- Neue Nachrichten (Wunsch 17.12.): Zahl oben rechts und am Dock-Symbol, Mitteilungen am Mac ----------
// Mail wird alle 2 Minuten geprüft. WhatsApp, Telegram und Threema bleiben unsichtbar im Hintergrund offen;
// ihre Mitteilungen gehen erst an Lumen (lib/nachrichten-hook.js), Lumen prüft den Text und zeigt sie dann selbst.
const NACHR_QUELLEN = ['whatsapp', 'telegram', 'threema'];
const NACHR_NAMEN = { mail: 'Mail', whatsapp: 'WhatsApp', telegram: 'Telegram', threema: 'Threema' };
const msgBg = {}; // name -> { view, shim }
const nachrTitel = {}, nachrMeld = { whatsapp: 0, telegram: 0, threema: 0 };
let nachrMail = 0, nachrEinstCache = null;
function nachrEinst() {
  if (nachrEinstCache) return nachrEinstCache;
  try { nachrEinstCache = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'nachrichten.json'), 'utf8')); } catch { nachrEinstCache = {}; }
  return nachrEinstCache;
}
function nachrEinstSetzen(k, v) {
  nachrEinstCache = { ...nachrEinst(), [k]: v };
  try { fs.writeFileSync(path.join(app.getPath('userData'), 'nachrichten.json'), JSON.stringify(nachrEinstCache)); } catch {}
}
function nachrZahlen() {
  const z = { mail: mailKonten().length ? nachrMail : 0 };
  for (const n of NACHR_QUELLEN) z[n] = messengerAn().includes(n) ? (nachrTitel[n] != null ? nachrTitel[n] : nachrMeld[n]) : 0;
  return z;
}
function nachrSenden() {
  const z = nachrZahlen(), total = Object.values(z).reduce((a, b) => a + b, 0);
  try { if (win && !win.isDestroyed()) win.webContents.send('nachrichten', { total, z }); } catch {}
  try { if (sideView && !sideView.webContents.isDestroyed()) sideView.webContents.send('nachrichten', { total, z }); } catch {}
  try { app.setBadgeCount(nachrEinst().dock === false ? 0 : total); } catch {}
}
const nachrSichtbar = name => !!(inner && inner.name === name && win && !win.isDestroyed() && win.isFocused() && !win.isMinimized());
function nachrGesehen(name) { if (name in nachrMeld) { nachrMeld[name] = 0; nachrSenden(); } }
// Mitteilung am Mac. Unangemessener Text wird nie gezeigt; auf Wunsch ohne Inhalt (für fremde Blicke auf den Bildschirm).
function nachrMitteilung(quelle, titel, text) {
  const e = nachrEinst();
  if (e.mitteilungen === false || locked || !Notification.isSupported()) return;
  const strict = s.strictness === 'strict' || riskNow(0);
  const sauber = s.enabled === false || !textfilter.bad(titel + ' ' + text, strict);
  const mitInhalt = e.inhalt !== false && sauber;
  const n = new Notification({ title: mitInhalt && titel ? `${NACHR_NAMEN[quelle]}: ${titel}`.slice(0, 120) : NACHR_NAMEN[quelle], body: mitInhalt ? String(text || '').slice(0, 240) : (quelle === 'mail' ? 'Neue Mail' : 'Neue Nachricht'), silent: false });
  n.on('click', () => { if (!win || win.isDestroyed()) return; if (win.isMinimized()) win.restore(); win.show(); win.focus(); openPage(quelle); });
  n.show();
}
function nachrHaken(name, vwc) {
  const hook = require('./lib/nachrichten-hook.js');
  vwc.on('dom-ready', () => { vwc.executeJavaScript(hook).catch(() => {}); });
  vwc.on('page-title-updated', (ev, t) => {
    const m = /\((\d{1,4})\)/.exec(String(t || ''));
    if (m) nachrTitel[name] = +m[1]; else if (nachrTitel[name] != null) nachrTitel[name] = 0;
    nachrSenden();
  });
  vwc.on('console-message', (ev, ...alt) => {
    const msg = String((ev && ev.message) || alt[1] || '');
    if (!msg.startsWith('\u0001LUMEN-N')) return;
    let d; try { d = JSON.parse(msg.slice(8)); } catch { return; }
    if (nachrSichtbar(name)) return;
    nachrMeld[name]++; nachrSenden();
    nachrMitteilung(name, String(d.t || ''), String(d.b || ''));
  });
  vwc.once('destroyed', () => { delete nachrTitel[name]; nachrMeld[name] = 0; if (msgBg[name] && msgBg[name].view.webContents === vwc) delete msgBg[name]; nachrSenden(); });
}
// Messenger im Hintergrund starten oder beenden (nach dem Start und wenn sich die Auswahl ändert)
function nachrHintergrund() {
  if (!win || win.isDestroyed()) return;
  for (const n of NACHR_QUELLEN) {
    const soll = s.setupDone && messengerAn().includes(n) && nachrEinst().hintergrund !== false;
    const bg = msgBg[n];
    if (soll && !bg) { const v = webappView(n).view; bgUnterlegen(v); }
    else if (!soll && bg && !(inner && inner.name === n)) { delete msgBg[n]; try { win.contentView.removeChildView(bg.view); } catch {} try { bg.view.webContents.close(); } catch {} }
  }
  layout(); nachrSenden();
}
// Mail: ungelesene im Posteingang zählen (ohne Werbung und ohne Unangemessenes); neue melden
const mailBekannt = new Set(); let mailErsteRunde = true, mailLaeuft = false;
const mailProKonto = {}; // id -> ungelesen (für die Zahlen links in Mail)
async function mailPruefen() {
  const konten = mailKonten();
  if (!konten.length) { nachrMail = 0; return nachrSenden(); }
  if (mailLaeuft) return; mailLaeuft = true;
  const strict = s.strictness === 'strict' || riskNow(0);
  const neuAlle = [];
  try {
    let summe = 0;
    for (const k of konten) {
      try {
        const r = await mailM().ungelesen(k);
        const ok = r.list.filter(m => !m.werbung && !(s.enabled !== false && textfilter.bad((m.subject || '') + ' ' + (m.from.name || ''), strict)));
        mailProKonto[k.id] = ok.length; summe += ok.length;
        for (const m of ok) if (!mailBekannt.has(k.id + ':' + m.uid)) neuAlle.push(m);
        for (const m of r.list) mailBekannt.add(k.id + ':' + m.uid);
      } catch {}
    }
    nachrMail = summe;
    if (!mailErsteRunde && neuAlle.length && !nachrSichtbar('mail')) {
      if (neuAlle.length <= 3) for (const m of neuAlle) nachrMitteilung('mail', m.from.name || m.from.address || '', m.subject || '(ohne Betreff)');
      else nachrMitteilung('mail', '', `${neuAlle.length} neue Mails`);
    }
    mailErsteRunde = false;
  } finally { mailLaeuft = false; }
  nachrSenden();
}
setInterval(() => { if (app.isReady()) mailPruefen(); }, 2 * 60000);
function nachrMenu() {
  const z = nachrZahlen(), e = nachrEinst();
  const zeile = (n, x) => `${NACHR_NAMEN[n]}   ${x ? x + ' neu' : 'nichts Neues'}`;
  const items = [{ label: 'Neue Nachrichten', enabled: false }];
  items.push(mailKonten().length ? { label: zeile('mail', z.mail), click: () => openPage('mail') } : { label: 'Mail einrichten …', click: () => openPage('mail') });
  for (const n of NACHR_QUELLEN) if (messengerAn().includes(n)) items.push({ label: zeile(n, z[n]), click: () => openPage(n) });
  if (!messengerAn().some(n => NACHR_QUELLEN.includes(n))) items.push({ label: 'Messenger: unter Einstellungen auswählen', enabled: false });
  items.push({ type: 'separator' },
    { label: 'Mitteilungen am Mac zeigen', type: 'checkbox', checked: e.mitteilungen !== false, click: m => nachrEinstSetzen('mitteilungen', m.checked) },
    { label: 'Absender und Text in Mitteilungen zeigen', type: 'checkbox', checked: e.inhalt !== false, enabled: e.mitteilungen !== false, click: m => nachrEinstSetzen('inhalt', m.checked) },
    { label: 'Zahl am Dock-Symbol', type: 'checkbox', checked: e.dock !== false, click: m => { nachrEinstSetzen('dock', m.checked); nachrSenden(); } },
    { label: 'Messenger im Hintergrund offen halten', type: 'checkbox', checked: e.hintergrund !== false, click: m => { nachrEinstSetzen('hintergrund', m.checked); nachrHintergrund(); } },
    { type: 'separator' }, { label: 'Unangemessene Nachrichten zeigt Lumen nie an.', enabled: false });
  Menu.buildFromTemplate(items).popup({ window: win });
}
function openPage(name) { wzBenutzt(name); if (MESSENGER.includes(name) && !messengerAn().includes(name)) return; if (name === 'zuhause' && !s.zuhauseSchutz) return openSettings('s-filter'); pageWins[name] = webappDef(name) ? kartePage(name) : innerPage(name); }
// Einführung: «Ausprobieren» öffnet eine Funktion; Zurück (Pfeil oder Wischen) führt dann wieder zu den ersten Schritten
let einfuehrungZurueck = false;
function einfuehrungOeffne(k) {
  if (locked || overlay) return;
  if (k === 'suche') return openPalette();
  einfuehrungZurueck = true;
  if (k === 'hintergrund') innerPage('darstellung', '#bildCard');
  else if (k === 'begleiter') openSettings('s-bericht');
  else if (k === 'status') openPage('status');
  else if (['patron', 'tagebuch', 'mail', 'werkzeuge', 'webapp-neu'].includes(k)) seiteOeffnen(k);
  else einfuehrungZurueck = false;
}
function innerZurueck() {
  const name = inner && inner.name;
  closeInner();
  if (einfuehrungZurueck && name && name !== 'hilfe') { einfuehrungZurueck = false; innerPage('hilfe', '#schritte'); }
  else einfuehrungZurueck = false;
}
function maybeTour() {
  if (!s.setupDone) return;
  const f = path.join(app.getPath('userData'), 'einfuehrung.json');
  if (fs.existsSync(f)) { setTimeout(maybeLeiste, 4000); return; }
  try { fs.writeFileSync(f, JSON.stringify({ shown: Date.now() })); } catch {}
  openPage('hilfe', 'Lumen – Einführung', 760, 720);
}

// ---- Kalender: eigene Termine (termine.json), Kirchenjahr (im Fenster berechnet), Tagebuch-Markierungen, Aufgaben und Apple-Kalender ----
const termineLib = require('./lib/termine');
let termineObj = null;
const termine = () => termineObj || (termineObj = new termineLib.Termine(app.getPath('userData')));
function termineTick() {
  for (const t of termine().faellig()) {
    if (!Notification.isSupported()) break;
    const zeit = t.ganz ? 'Ganztägig' : t.start.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' }) + ' Uhr';
    const vor = t.erin === 1440 ? 'Morgen' : t.erin ? 'In ' + (t.erin === 60 ? '1 Stunde' : t.erin + ' Minuten') : 'Jetzt';
    const n = new Notification({ title: t.t, body: vor + ' · ' + zeit + (t.ort ? ' · ' + t.ort : '') });
    n.on('click', () => { if (!locked && !overlay) openPage('kalender', 'Lumen – Kalender', 1040, 820); }); n.show();
  }
}
const kalDatum = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s);
ipcMain.handle('calendar', async (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/kalender')) return null;
  const d = diaryLoad(), T = termine();
  if (cmd === 'start') { const x = T.laden(); return { ansicht: x.ansicht }; }
  if (cmd === 'range' && arg && kalDatum(arg.von) && kalDatum(arg.bis) && arg.bis > arg.von) {
    const days = {}, aufgaben = {};
    for (const [k, x] of Object.entries(d.days)) if (k >= arg.von && k < arg.bis) {
      const filled = !!(x.leitsatz || x.minus || x.plus || x.gefuehle || x.notizen || x.impuls || (x.dank || []).some(Boolean) || Object.values(x.routine || {}).some(Boolean) || x.woche);
      days[k] = { eintrag: filled, notfall: (x.notfall || []).length, rein: x.rein === true ? 1 : x.rein === false ? 0 : null, woche: !!x.woche };
    }
    for (const x of agLoad().liste) if (x.datum && x.datum >= arg.von && x.datum < arg.bis) (aufgaben[x.datum] ||= []).push({ t: x.t, zeit: x.zeit, erledigt: x.erledigt });
    const x = T.laden();
    return { days, aufgaben, termine: T.vorkommen(arg.von, arg.bis, typeof arg.such === 'string' ? arg.such.slice(0, 100) : ''), apple: !!(d.config || {}).appleCal, ebenen: x.ebenen, appleAus: x.appleAus, ...ktKalender(arg.von, arg.bis) };
  }
  if (cmd === 'speichern' && arg) { const r = T.setzen(arg); abBald(); return r; }
  if (cmd === 'loeschen' && arg) { const r = T.loeschen(String(arg.id || '')); abBald(); return r; }
  if (cmd === 'ebenen' && arg && typeof arg === 'object') { const v = {}; for (const k of ['termine', 'apple', 'kirchenjahr', 'tagebuch', 'aufgaben', 'geburtstage']) v[k] = arg[k] !== false; T.einstellung('ebenen', v); return true; }
  if (cmd === 'appleAus' && Array.isArray(arg)) { T.einstellung('appleAus', arg.filter(s => typeof s === 'string').map(s => s.slice(0, 200)).slice(0, 50)); return true; }
  if (cmd === 'ansicht' && ['tag', 'woche', 'monat', 'liste'].includes(arg)) { T.einstellung('ansicht', arg); return true; }
  if (cmd === 'apple') return (d.config || {}).appleCal && arg && kalDatum(arg.von) && kalDatum(arg.bis) ? termineLib.appleLesen(arg.von, arg.bis) : { ok: false, off: true };
  if (cmd === 'appleSpeichern' && arg && (d.config || {}).appleCal) return termineLib.appleSchreiben('speichern', arg);
  if (cmd === 'appleLoeschen' && arg && (d.config || {}).appleCal) return termineLib.appleSchreiben('loeschen', arg);
  if (cmd === 'appleZeigen' && arg && (d.config || {}).appleCal) return termineLib.appleSchreiben('zeigen', arg);
  if (cmd === 'appleOn') { d.config = { ...(d.config || {}), appleCal: !!arg, _t: Date.now() }; diarySave(); termineLib.cacheLeeren(); return true; }
  if (cmd === 'kontakt' && typeof arg === 'string') { pageQ.kontakte = arg.slice(0, 40); openPage('kontakte'); return true; }
  if (cmd === 'openDay' && kalDatum(arg)) { openDiary(); setTimeout(() => diaryWin && !diaryWin.isDestroyed() && diaryWin.webContents.send('do', 'goto:' + arg), 700); return true; }
  return null;
});

// ---------- Feste Fokuszeiten (z. B. jeden Mittwoch 14–16 Uhr Lernen) ----------
// Eigene Datei, damit das Tagebuch sie nicht überschreibt. Sperrt in der Zeit alles ausser den gewählten Seiten.
let fzFile = null, fz = null;
const fzEnd = {}; // id -> Tag, an dem die Fokuszeit vorzeitig beendet wurde
function fzLoad() {
  if (fz) return fz;
  fzFile = path.join(app.getPath('userData'), 'fokuszeiten.json');
  try { fz = JSON.parse(fs.readFileSync(fzFile, 'utf8')); } catch { fz = { zeiten: [] }; }
  if (!Array.isArray(fz.zeiten)) fz.zeiten = [];
  return fz;
}
function fzClean(z) {
  const hm = v => /^\d\d:\d\d$/.test(v) ? v : null;
  const von = hm(z.von), bis = hm(z.bis);
  if (!von || !bis || von === bis) return null;
  const tage = [...new Set((z.tage || []).map(Number).filter(n => n >= 0 && n <= 6))];
  if (!tage.length) return null;
  return { id: String(z.id || Math.random().toString(36).slice(2, 9)).slice(0, 12), titel: String(z.titel || 'Fokus').slice(0, 40), tage, von, bis,
    art: z.art === 'ablenkung' ? 'ablenkung' : 'nur', suche: z.suche !== false, an: z.an !== false,
    erlaubt: [...new Set((z.erlaubt || []).map(normDomain).filter(Boolean))].slice(0, 60) };
}
const hmMin = v => +v.slice(0, 2) * 60 + +v.slice(3, 5);
function fzActive(now = new Date()) {
  if (!s.enabled) return null;
  if (timerFokus && fzEnd[timerFokus.id] !== now.toDateString() && tmLoad().laeuft) return timerFokus;
  const m = now.getHours() * 60 + now.getMinutes(), wd = now.getDay(), yd = (wd + 6) % 7, today = now.toDateString();
  for (const z of fzLoad().zeiten) {
    if (!z.an || fzEnd[z.id] === today) continue;
    const a = hmMin(z.von), b = hmMin(z.bis);
    const inside = a < b ? z.tage.includes(wd) && m >= a && m < b : (z.tage.includes(wd) && m >= a) || (z.tage.includes(yd) && m < b);
    if (inside) return z;
  }
  return null;
}
// Schlafenszeit: ab der gewählten Zeit nur noch Bibel, Tagebuch, Gebet und kirchliche Seiten
let schlafPlus = { tag: '', bis: 0 };
function schlafCfg() { const z = fzLoad().schlaf || {}; return { an: !!z.an, ab: /^\d\d:\d\d$/.test(z.ab) ? z.ab : '22:30', bis: /^\d\d:\d\d$/.test(z.bis) ? z.bis : '06:30' }; }
function inSchlaf(now = new Date()) {
  const c = schlafCfg(); if (!s.enabled || !c.an) return false;
  if (Date.now() < schlafPlus.bis) return false;
  return inWindow(c.ab, c.bis);
}
const SEARCH_HOSTS = ['google.com', 'google.ch', 'google.de', 'duckduckgo.com', 'bing.com', 'gstatic.com', 'wikipedia.org', 'wikimedia.org', 'deepl.com', 'leo.org', 'duden.de'];
function fzToday() { // aktive oder nächste Fokuszeit heute
  const now = new Date(), m = now.getHours() * 60 + now.getMinutes(), a = fzActive(now);
  if (a) return { titel: a.titel, von: a.von, bis: a.bis, aktiv: true };
  const n = fzLoad().zeiten.filter(z => z.an && z.tage.includes(now.getDay()) && hmMin(z.von) > m).sort((x, y) => hmMin(x.von) - hmMin(y.von))[0];
  return n ? { titel: n.titel, von: n.von, bis: n.bis, aktiv: false } : null;
}
function fzAllowed(z, url) {
  let host = ''; try { host = new URL(url).hostname; } catch { return true; }
  if (hostIn(host, CHURCH_SITES) || hostIn(host, z.erlaubt)) return true;
  if (z.art === 'ablenkung') return !hostIn(host, DISTRACT.concat(s.focusSites || []));
  return z.suche && hostIn(host, SEARCH_HOSTS);
}
ipcMain.handle('fokus', (e, cmd, arg) => {
  const u = e.sender.getURL() || '';
  if (!/^lumen:\/\/app\/(fokuszeiten|blocked|start|browser)/.test(u)) return null;
  const d = fzLoad();
  if (cmd === 'list') return { zeiten: d.zeiten, aktiv: fzActive(), schlaf: schlafCfg(), imSchlaf: inSchlaf() };
  if (cmd === 'save' && /fokuszeiten/.test(u)) {
    const zs = Array.isArray(arg) ? arg : (arg && Array.isArray(arg.zeiten) ? arg.zeiten : []);
    d.zeiten = zs.map(fzClean).filter(Boolean).slice(0, 30);
    if (arg && arg.schlaf) { const c = arg.schlaf, hm = v => /^\d\d:\d\d$/.test(v) ? v : null; d.schlaf = { an: !!c.an, ab: hm(c.ab) || '22:30', bis: hm(c.bis) || '06:30' }; }
    try { fs.writeFileSync(fzFile, JSON.stringify(d, null, 1)); } catch {}
    return { ok: true, zeiten: d.zeiten };
  }
  if (cmd === 'beenden' && /blocked/.test(u)) { // vorzeitig beenden: wird im Tagebuch vermerkt
    const z = fzActive(); if (!z) return { url: lastBlocked.get(e.sender.id) || '' };
    fzEnd[z.id] = new Date().toDateString();
    diaryLog(dd => { (dd.fokus ||= []).push({ zeit: new Date().toTimeString().slice(0, 5), art: 'fokuszeit-beendet', ziel: z.titel, hilft: false, naechster: '' }); });
    fzTick();
    return { url: lastBlocked.get(e.sender.id) || '' };
  }
  if (cmd === 'open') { openPage('fokuszeiten'); return true; }
  if (cmd === 'schlafPlus' && /blocked/.test(u)) { // einmal pro Nacht 30 Minuten verlängern, wird vermerkt
    const tag = new Date(Date.now() - 6 * 3600e3).toDateString();
    if (schlafPlus.tag === tag) return { ok: false, error: 'Heute wurde schon verlängert. Gute Nacht!' };
    schlafPlus = { tag, bis: Date.now() + 30 * 60000 };
    diaryLog(dd => { (dd.fokus ||= []).push({ zeit: new Date().toTimeString().slice(0, 5), art: 'schlaf-verlaengert', ziel: 'Schlafenszeit', hilft: false, naechster: '' }); });
    return { ok: true, url: lastBlocked.get(e.sender.id) || '' };
  }
  return null;
});
let fzLast = null;
let schlafMahn = '';
function fzTick() {
  const sc = schlafCfg();
  if (sc.an && s.enabled) {
    const n = new Date(), m = n.getHours() * 60 + n.getMinutes(), a = hmMin(sc.ab), key = n.toDateString();
    if (((a - m + 1440) % 1440) <= 15 && ((a - m + 1440) % 1440) >= 13 && schlafMahn !== key && Notification.isSupported()) {
      schlafMahn = key; const no = new Notification({ title: 'Bald Schlafenszeit', body: `Um ${sc.ab} Uhr ist Schlafenszeit. Schliess den Tag im Tagebuch ab und leg den Bildschirm weg.` }); no.on('click', openDiary); no.show();
    }
  }
  const z = fzActive(), id = z ? z.id + new Date().toDateString() : null;
  if (id === fzLast) return;
  fzLast = id;
  if (z && Notification.isSupported()) new Notification({ title: 'Fokuszeit: ' + z.titel, body: `Bis ${z.bis} Uhr ist Lumen auf ${z.titel} ausgerichtet. ` + (z.art === 'nur' ? 'Nur deine gewählten Seiten sind offen.' : 'Ablenkungen sind gesperrt.') }).show();
  if (win && !win.isDestroyed()) win.webContents.send('fokuszeit', z ? { titel: z.titel, bis: z.bis } : null);
}

// ---------- Private Bereiche entsperren (Touch ID, eigener Code oder Passwort des Mac-Kontos) ----------
// Nur für die eigenen Daten der Person. Schutz und Filter, Schutz aufheben und Sperren brauchen weiter
// das Passwort oder einen Freigabe-Code der Vertrauensperson; daran ändert nichts hier etwas.
const touchIdDa = () => { try { return process.platform === 'darwin' && systemPreferences.canPromptTouchID(); } catch { return false; } };
let pvTimer = null;
function privatGeoeffnet() {
  pv().oeffnen();
  if (inner && inner.view.webContents && !inner.view.webContents.isDestroyed() && privatLib.seiteVon(inner.view.webContents.getURL()) === 'privat')
    inner.view.webContents.loadURL('lumen://app/' + inner.name + '.html' + (inner.warte || ''));
  clearInterval(pvTimer);
  pvTimer = setInterval(() => { // nach 5 Minuten ohne Benutzung wieder zu
    let idle = 0; try { idle = require('electron').powerMonitor.getSystemIdleTime(); } catch {}
    if (idle >= pv().leerlaufGrenze) privatSperren();
  }, 20000);
}
function privatSperren() {
  clearInterval(pvTimer); pvTimer = null;
  if (!pv().istOffen()) return;
  pv().schliessen();
  // eine offene private Seite sofort zudecken
  if (inner && inner.view.webContents && !inner.view.webContents.isDestroyed() && pv().geschuetzt(inner.name)) { inner.warte = ''; inner.view.webContents.loadURL('lumen://app/privat.html#' + inner.name + '~'); } // ~ = nicht von selbst nach Touch ID fragen
  for (const t of tabs) { try { const sv = privatLib.seiteVon(t.view.webContents.getURL()); if (sv && pv().geschuetzt(sv)) t.view.webContents.loadURL(START); } catch {} }
}
function macPasswortPruefen(pw) { // Passwort des eigenen Mac-Benutzerkontos (für «Code vergessen?» und Macs ohne Touch ID)
  if (process.platform !== 'darwin' || typeof pw !== 'string' || !pw || pw.length > 256) return Promise.resolve(false);
  return new Promise(res => require('child_process').execFile('/usr/bin/dscl', ['/Local/Default', '-authonly', os.userInfo().username, pw], { timeout: 15000 }, err => res(!err)));
}
ipcMain.handle('privat', async (e, cmd, arg) => {
  const seite = privatLib.seiteVon(e.sender.getURL() || '');
  if (seite !== 'privat' && seite !== 'touchid') return null;
  const P = pv();
  if (seite === 'privat') {
    const name = inner && inner.view.webContents === e.sender ? inner.name : '';
    if (!name) return null;
    if (cmd === 'info') return { name, titel: P.titel(name), touchId: touchIdDa(), hatCode: P.hatCode(), pause: P.pausiert(), auto: !(e.sender.getURL() || '').endsWith('~') };
    if (cmd === 'touchid') {
      if (!touchIdDa()) return { ok: false };
      try { await systemPreferences.promptTouchID(P.titel(name) + ' öffnen'); } catch { return { ok: false }; }
      privatGeoeffnet(); return { ok: true };
    }
    if (cmd === 'code') { const r = P.codePruefen(arg); if (r.ok) privatGeoeffnet(); return r; }
    if (cmd === 'macpw') {
      if (P.pausiert()) return { ok: false, pause: 5 };
      if (!(await macPasswortPruefen(arg))) { P.fehlerZaehlen(); return { ok: false }; }
      privatGeoeffnet(); return { ok: true };
    }
    if (cmd === 'zurueck') { closeInner(); return true; }
    return null;
  }
  // Seite «Touch ID und Code»: ist selbst geschützt, solange die Sperre an ist (das prüft der Kanal-Wächter oben)
  if (cmd === 'einst') return { ...P.einst(), touchId: touchIdDa(), offen: P.istOffen() };
  if (cmd === 'setzen') { const war = P.einst().an, r = P.setzen(arg); if (!r.an) privatSperren(); else if (!war) privatGeoeffnet(); return { ...r, touchId: touchIdDa(), offen: P.istOffen() }; }
  if (cmd === 'code') return P.codeSetzen(arg);
  if (cmd === 'codeLoeschen') { P.codeLoeschen(); return true; }
  if (cmd === 'jetztSperren') { privatSperren(); return true; }
  return null;
});

// ---------- Eigener Passwortspeicher (verschlüsselt auf dem Gerät) ----------
let pwStore = null;
const pwS = () => pwStore || (pwStore = pwLib.create(app.getPath('userData'), safeStorage));
const pwPending = new Map(); // webContents-ID -> { token, host, user, pw, state, t }
let pwUnlockedUntil = 0, pwClipT = null;
async function pwUnlock() {
  if (Date.now() < pwUnlockedUntil) return true;
  if (pv().istOffen() && pv().geschuetzt('passwoerter')) return true; // die Seite wurde eben mit Touch ID oder Code geöffnet
  try {
    if (process.platform === 'darwin' && systemPreferences.canPromptTouchID()) await systemPreferences.promptTouchID('deine gespeicherten Passwörter anzeigen');
  } catch { return false; }
  pwUnlockedUntil = Date.now() + 5 * 60000; return true;
}
// Sicherheit: massgebend ist der Rahmen, aus dem die Anfrage kommt (nicht nur die Hauptseite).
// So bekommt z. B. eine fremde Werbung, die in eine Seite eingebettet ist, keine Passwörter dieser Seite.
function rahmenUrl(e) { try { return (e.senderFrame && e.senderFrame.url) || ''; } catch { return ''; } }
ipcMain.handle('pw', (e, cmd, arg) => { // aus Webseiten-Tabs (nur eigene Adresse, nur https)
  const top = e.sender.getURL() || '', frame = rahmenUrl(e);
  const host = pwLib.hostOf(top);
  if (!host || !/^https:/.test(top) || !/^https:/.test(frame) || !tabs.some(t => t.view.webContents === e.sender)) return null;
  if (pwLib.baseDomain(pwLib.hostOf(frame)) !== pwLib.baseDomain(host)) return null;
  const st = pwS();
  if (cmd === 'for') return st.available() ? st.forHost(host) : [];
  if (cmd === 'fill' && arg && typeof arg.id === 'string') return st.getForHost(arg.id, host);
  if (cmd === 'gen') return pwLib.generate();
  if (cmd === 'offer' && arg && typeof arg.pw === 'string' && arg.pw) {
    if (!st.available()) return null;
    const user = String(arg.user || '').slice(0, 200), state = st.state(host, user, arg.pw);
    if (state === 'same' || state === 'never') return { state };
    const token = crypto.randomBytes(8).toString('hex');
    pwPending.set(e.sender.id, { token, host, user, pw: arg.pw, state, t: Date.now() });
    return { state, token, host, user };
  }
  if (cmd === 'pending') {
    const p = pwPending.get(e.sender.id);
    if (!p || Date.now() - p.t > 3 * 60000) return null;
    return { state: p.state, token: p.token, host: p.host, user: p.user };
  }
  if (cmd === 'decide' && arg) {
    const p = pwPending.get(e.sender.id);
    if (!p || p.token !== arg.token) return false;
    pwPending.delete(e.sender.id);
    if (arg.action === 'save') return !!st.put({ host: p.host, user: p.user, pw: p.pw });
    if (arg.action === 'never') return st.never(p.host);
    return true;
  }
  return null;
});
// Mein Profil: Adresse direkt, Zahlungsangaben nur nach Bestätigung (Touch ID oder Rückfrage)
let pfStore = null;
const pfS = () => pfStore || (pfStore = profilLib.create(app.getPath('userData'), safeStorage));
async function pfBestaetigen(wc, wofuer) {
  try {
    if (process.platform === 'darwin' && systemPreferences.canPromptTouchID()) { await systemPreferences.promptTouchID(wofuer); return true; }
  } catch { return false; }
  const w = BrowserWindow.fromWebContents(wc) || win;
  const r = await dialog.showMessageBox(w, { type: 'question', buttons: ['Einfüllen', 'Abbrechen'], defaultId: 0, cancelId: 1, message: 'Zahlungsangaben einfüllen?', detail: wofuer });
  return r.response === 0;
}
let pfOffenBis = 0;
ipcMain.handle('pf', async (e, cmd) => { // aus Webseiten-Tabs, nur https (Hauptseite und Rahmen)
  const url = e.sender.getURL() || '', frame = rahmenUrl(e);
  if (!/^https:/.test(url) || !/^https:/.test(frame) || !tabs.some(t => t.view.webContents === e.sender)) return null;
  const st = pfS(); if (!st.available()) return null;
  if (cmd === 'hat') return st.hat();
  if (cmd === 'adresse') return st.adresse();
  if (cmd === 'zahlung') {
    const host = pwLib.hostOf(url), fh = pwLib.hostOf(frame);
    const wo = fh && pwLib.baseDomain(fh) !== pwLib.baseDomain(host) ? host + ' (Zahlungsfeld von ' + fh + ')' : host;
    if (!(await pfBestaetigen(e.sender, 'deine Zahlungsangaben auf ' + wo + ' einfüllen'))) return null;
    return st.zahlung();
  }
  return null;
});
ipcMain.handle('profil', async (e, cmd, arg) => { // nur die Seite «Mein Profil»
  if (!(e.sender.getURL() || '').startsWith('lumen://app/profil')) return null;
  const st = pfS();
  if (cmd === 'get') return { ok: st.available(), adresse: st.adresse(), zahlung: st.maskiert(), hat: st.hat(), foto: st.foto() };
  if (cmd === 'foto') { // eigenes Profilbild: bleibt auf dem Mac und geht immer durch den Bildfilter
    if (arg === '') { const ok = st.setFoto(''); profilBildSenden(); return ok; }
    const m = typeof arg === 'string' && /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(arg);
    if (!m || arg.length > 1.5e6) return false;
    try { const r = await classifyBytes(Buffer.from(m[1], 'base64'), 'image/jpeg'); if (!r.ok || verdictOf(r.scores) === 'bad') return 'gesperrt'; }
    catch { return 'gesperrt'; }
    const ok = st.setFoto(arg); profilBildSenden(); return ok;
  }
  if (cmd === 'adresse' && arg) { return st.setAdresse(arg); }
  if (cmd === 'zahlungZeigen') {
    if (Date.now() > pfOffenBis && !(pv().istOffen() && pv().geschuetzt('profil'))) { if (!(await pfBestaetigen(e.sender, 'deine Zahlungsangaben anzeigen'))) return null; pfOffenBis = Date.now() + 5 * 60000; }
    return st.zahlung();
  }
  if (cmd === 'zahlung' && arg) { if (Date.now() > pfOffenBis && !(pv().istOffen() && pv().geschuetzt('profil'))) return false; return st.setZahlung(arg); }
  if (cmd === 'loeschen') return st.loeschen(arg === 'zahlung' || arg === 'adresse' ? arg : 'alles');
  return null;
});
ipcMain.handle('passwoerter', async (e, cmd, arg) => { // nur die Seite «Passwörter»
  if (!(e.sender.getURL() || '').startsWith('lumen://app/passwoerter')) return null;
  const st = pwS();
  if (cmd === 'list') { const m = new Set(st.mehrfach()); return { ok: st.available(), geschuetzt: pv().geschuetzt('passwoerter'), items: st.list().map(i => ({ ...i, mehrfach: m.has(i.id) })) }; }
  if (cmd === 'sperren') { privatSperren(); return true; }
  if (cmd === 'kopieren' && typeof arg === 'string' && arg.length < 300) { clipboard.writeText(arg); return true; }
  if (cmd === 'oeffnen' && typeof arg === 'string') { const h = pwLib.hostOf('https://' + arg.replace(/^https?:\/\//, '')); if (h && !locked) { closeInner(); newTab('https://' + h); } return true; }
  if (cmd === 'gen') return pwLib.generate();
  if (cmd === 'reveal' || cmd === 'copy') {
    if (!(await pwUnlock())) return { ok: false };
    const pw = st.get(String(arg)); if (pw == null) return { ok: false };
    if (cmd === 'reveal') return { ok: true, pw };
    clipboard.writeText(pw); clearTimeout(pwClipT);
    pwClipT = setTimeout(() => { if (clipboard.readText() === pw) clipboard.clear(); }, 60000);
    return { ok: true };
  }
  if (cmd === 'save' && arg) return st.put(arg);
  if (cmd === 'edit' && arg && arg.id) { if (arg.pw && !(await pwUnlock())) return null; return st.edit(String(arg.id), arg); }
  if (cmd === 'remove' && arg) return st.remove(String(arg));
  if (cmd === 'import' && typeof arg === 'string' && arg.length < 5e6) return st.importCsv(arg);
  return null;
});

// ---------- Wetter und Karte (Open-Meteo, OpenStreetMap: ohne Konto, Standort bleibt auf dem Mac) ----------
let wx = null, wxFile = null;
const WX_CODES = { 0: ['Klar', '☀️'], 1: ['Meist klar', '🌤️'], 2: ['Teils bewölkt', '⛅'], 3: ['Bedeckt', '☁️'], 45: ['Nebel', '🌫️'], 48: ['Reifnebel', '🌫️'],
  51: ['Leichter Niesel', '🌦️'], 53: ['Niesel', '🌦️'], 55: ['Starker Niesel', '🌧️'], 56: ['Gefrierender Niesel', '🌧️'], 57: ['Gefrierender Niesel', '🌧️'],
  61: ['Leichter Regen', '🌦️'], 63: ['Regen', '🌧️'], 65: ['Starker Regen', '🌧️'], 66: ['Gefrierender Regen', '🌧️'], 67: ['Gefrierender Regen', '🌧️'],
  71: ['Leichter Schneefall', '🌨️'], 73: ['Schneefall', '🌨️'], 75: ['Starker Schneefall', '❄️'], 77: ['Schneegriesel', '🌨️'],
  80: ['Regenschauer', '🌦️'], 81: ['Regenschauer', '🌧️'], 82: ['Heftige Schauer', '⛈️'], 85: ['Schneeschauer', '🌨️'], 86: ['Schneeschauer', '❄️'],
  95: ['Gewitter', '⛈️'], 96: ['Gewitter mit Hagel', '⛈️'], 99: ['Gewitter mit Hagel', '⛈️'] };
function wxLoad() {
  if (wx) return wx;
  wxFile = path.join(app.getPath('userData'), 'wetter.json');
  try { wx = JSON.parse(fs.readFileSync(wxFile, 'utf8')); } catch { wx = {}; }
  return wx;
}
const wxSave = () => { try { fs.writeFileSync(wxFile, JSON.stringify(wx)); } catch {} };
async function wxJson(url) {
  const r = await net.fetch(url, { headers: { 'User-Agent': 'Lumen/' + app.getVersion() + ' (Mac-App)' } });
  if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
}
async function wxRefresh(force) {
  const w = wxLoad();
  if (!w.ort) return w;
  if (!force && w.daten && Date.now() - w.t < 30 * 60000) return w;
  try {
    const lat = (+w.ort.lat).toFixed(2), lon = (+w.ort.lon).toFixed(2); // Datenschutz: nur auf etwa 1 km genau an den Wetterdienst
    const d = await wxJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day&hourly=temperature_2m,weather_code,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=auto&forecast_days=7`);
    w.daten = d; w.t = Date.now(); wxSave();
  } catch (e) { w.fehler = String(e.message || e); }
  return w;
}
function wxShort() {
  const w = wxLoad(), c = w.daten && w.daten.current;
  if (!w.ort) return { ort: null };
  if (!c) return { ort: w.ort.name };
  const k = WX_CODES[c.weather_code] || ['', '🌡️'];
  return { ort: w.ort.name, temp: Math.round(c.temperature_2m), text: k[0], icon: c.is_day === 0 && c.weather_code <= 1 ? '🌙' : k[1] };
}
ipcMain.handle('wetter', async (e, cmd, arg) => {
  const u = e.sender.getURL() || '';
  if (!/^lumen:\/\/app\/(wetter|start)/.test(u)) return null;
  const w = wxLoad();
  if (cmd === 'kurz') { wxRefresh().then(() => {}); return wxShort(); }
  if (cmd === 'open') { openPage('wetter'); return true; }
  if (!u.startsWith('lumen://app/wetter')) return null;
  if (cmd === 'get') { await wxRefresh(); return { ort: w.ort || null, daten: w.daten || null, t: w.t || 0, codes: WX_CODES }; }
  if (cmd === 'suche' && typeof arg === 'string' && arg.trim()) {
    try { const r = await wxJson('https://geocoding-api.open-meteo.com/v1/search?count=6&language=de&name=' + encodeURIComponent(arg.trim().slice(0, 80)));
      return (r.results || []).map(x => ({ name: x.name, region: [x.admin1, x.country].filter(Boolean).join(', '), lat: x.latitude, lon: x.longitude })); } catch { return []; }
  }
  if (cmd === 'setOrt' && arg && isFinite(arg.lat) && isFinite(arg.lon)) {
    let name = String(arg.name || '').slice(0, 80);
    if (!name) { // Ortsname aus der Position (OpenStreetMap)
      try { const r = await wxJson(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=10&accept-language=de&lat=${(+arg.lat).toFixed(2)}&lon=${(+arg.lon).toFixed(2)}`);
        const a = r.address || {}; name = a.city || a.town || a.village || a.municipality || a.county || 'Mein Standort'; } catch { name = 'Mein Standort'; }
    }
    w.ort = { name, lat: Math.round(+arg.lat * 1000) / 1000, lon: Math.round(+arg.lon * 1000) / 1000, auto: !!arg.auto };
    w.daten = null; w.t = 0; await wxRefresh(true); wxSave();
    return { ort: w.ort, daten: w.daten, t: w.t, codes: WX_CODES };
  }
  return null;
});

// ---------- Karte (OpenStreetMap: Suche Nominatim, Routen FOSSGIS-OSRM, ÖV transport.opendata.ch; ohne Konto) ----------
let kaFile = null, ka = null;
const kaLoad = () => { if (ka) return ka; kaFile = path.join(app.getPath('userData'), 'karte.json'); try { ka = JSON.parse(fs.readFileSync(kaFile, 'utf8')); } catch { ka = {}; } return ka; };
const kaSave = () => { try { fs.writeFileSync(kaFile, JSON.stringify(ka)); } catch {} };
const KA_MODE = { fuss: 'routed-foot', velo: 'routed-bike', auto: 'routed-car' };
const KA_BAD = /\b(sex|erotik|erotic|bordell|brothel|laufhaus|nachtclub|night ?club|strip|swinger|escort|cabaret|kontaktbar|sauna ?club|fkk|adult|love ?hotel|porn)/i;
const KA_BAD_TYP = ['brothel', 'stripclub', 'swingerclub', 'erotic', 'love_hotel', 'nightclub'];
const kaBad = x => KA_BAD.test((x.display_name || '') + ' ' + (x.name || '')) || KA_BAD_TYP.includes(x.type) || textfilter.bad(x.display_name || '', true);
const kaOk = x => x && isFinite(x.lat) && isFinite(x.lon) && Math.abs(x.lat) <= 90 && Math.abs(x.lon) <= 180;
function kaName(r) {
  const a = r.address || {};
  const name = r.name || a.road || a.pedestrian || r.display_name.split(',')[0];
  const strasse = [a.road || a.pedestrian, a.house_number].filter(Boolean).join(' ');
  const ort = [a.postcode, a.city || a.town || a.village || a.municipality].filter(Boolean).join(' ');
  return { name, adresse: [strasse !== name ? strasse : '', ort, a.country].filter(Boolean).join(', '), art: r.type || r.category || '' };
}
ipcMain.handle('karte', async (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/karte')) return null;
  const k = kaLoad();
  if (cmd === 'start') { const w = wxLoad(), q = pageQ.karte || ''; pageQ.karte = ''; return { ansicht: k.ansicht || null, ort: w.ort || null, zuletzt: k.zuletzt || [], ebene: k.ebene || 'karte', q }; }
  if (cmd === 'merken' && arg) { if (arg.ansicht && kaOk(arg.ansicht)) k.ansicht = { lat: +arg.ansicht.lat, lon: +arg.ansicht.lon, z: Math.min(19, Math.max(2, +arg.ansicht.z || 12)) }; if (arg.ebene === 'luft' || arg.ebene === 'karte') k.ebene = arg.ebene; kaSave(); return true; }
  if (cmd === 'zuletzt' && arg && kaOk(arg)) { k.zuletzt = [{ name: String(arg.name || '').slice(0, 100), adresse: String(arg.adresse || '').slice(0, 160), lat: +arg.lat, lon: +arg.lon }, ...(k.zuletzt || []).filter(x => x.name !== arg.name)].slice(0, 8); kaSave(); return true; }
  if (cmd === 'vergessen') { k.zuletzt = []; kaSave(); return true; }
  if (cmd === 'suche' && arg && typeof arg.q === 'string' && arg.q.trim()) {
    let u = 'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=8&accept-language=de&q=' + encodeURIComponent(arg.q.trim().slice(0, 120));
    if (kaOk(arg.nahe || {})) { const { lat, lon } = arg.nahe; u += `&viewbox=${lon - 0.6},${lat + 0.4},${lon + 0.6},${lat - 0.4}`; }
    try { const r = await wxJson(u); return r.filter(x => !kaBad(x)).map(x => ({ ...kaName(x), lat: +x.lat, lon: +x.lon, bbox: x.boundingbox })); } catch { return { fehler: true }; }
  }
  if (cmd === 'wo' && kaOk(arg || {})) {
    try { const r = await wxJson(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=de&lat=${(+arg.lat).toFixed(5)}&lon=${(+arg.lon).toFixed(5)}`);
      if (kaBad(r)) return { name: 'Gewählter Ort', adresse: '', lat: +arg.lat, lon: +arg.lon };
      return { ...kaName(r), lat: +arg.lat, lon: +arg.lon }; } catch { return { name: 'Gewählter Ort', adresse: '', lat: +arg.lat, lon: +arg.lon }; }
  }
  if (cmd === 'route' && arg && KA_MODE[arg.art] && kaOk(arg.von || {}) && kaOk(arg.nach || {})) {
    const { von, nach } = arg;
    try { const r = await wxJson(`https://routing.openstreetmap.de/${KA_MODE[arg.art]}/route/v1/driving/${(+von.lon).toFixed(6)},${(+von.lat).toFixed(6)};${(+nach.lon).toFixed(6)},${(+nach.lat).toFixed(6)}?overview=full&geometries=geojson&steps=true&alternatives=false`);
      const rt = r.routes && r.routes[0]; if (!rt) return { fehler: 'Keine Route gefunden.' };
      const schritte = rt.legs[0].steps.map(st => ({ typ: st.maneuver.type, richtung: st.maneuver.modifier || '', name: st.name || '', ref: st.ref || '', m: Math.round(st.distance), s: Math.round(st.duration), exit: st.maneuver.exit || 0, ort: [st.maneuver.location[1], st.maneuver.location[0]] }));
      return { m: Math.round(rt.distance), s: Math.round(rt.duration), linie: rt.geometry.coordinates.map(([x, y]) => [y, x]), schritte };
    } catch { return { fehler: 'Die Route konnte nicht berechnet werden. Bist du mit dem Internet verbunden?' }; }
  }
  if (cmd === 'oev' && arg && kaOk(arg.von || {}) && kaOk(arg.nach || {})) {
    const station = async p => { const r = await wxJson(`https://transport.opendata.ch/v1/locations?type=station&x=${(+p.lat).toFixed(5)}&y=${(+p.lon).toFixed(5)}`); const st = (r.stations || []).find(x => x.id); return st ? { id: st.id, name: st.name } : null; };
    try {
      const [a, b] = await Promise.all([station(arg.von), station(arg.nach)]);
      if (!a || !b) return { fehler: 'Für diese Orte gibt es keine Haltestelle. Der ÖV-Fahrplan gilt für die Schweiz.' };
      let u = `https://transport.opendata.ch/v1/connections?limit=5&from=${encodeURIComponent(a.id)}&to=${encodeURIComponent(b.id)}`;
      if (/^\d{4}-\d\d-\d\d$/.test(arg.datum || '')) u += '&date=' + arg.datum;
      if (/^\d\d:\d\d$/.test(arg.zeit || '')) u += '&time=' + arg.zeit + (arg.ankunft ? '&isArrivalTime=1' : '');
      const r = await wxJson(u);
      const tt = s => s ? s.slice(11, 16) : '';
      return { von: a.name, nach: b.name, verbindungen: (r.connections || []).map(c => ({ ab: tt(c.from.departure), an: tt(c.to.arrival), dauer: c.duration, umst: c.transfers, gleis: c.from.platform || '',
        teile: (c.sections || []).map(x => x.journey ? { linie: [x.journey.category, x.journey.number].filter(Boolean).join(' ').trim() || x.journey.name, richtung: x.journey.to, von: x.departure.station.name, ab: tt(x.departure.departure), gleis: x.departure.platform || '', nach: x.arrival.station.name, an: tt(x.arrival.arrival) } : { fuss: true, min: x.walk && x.walk.duration ? Math.round(x.walk.duration / 60) : null, nach: x.arrival.station.name }) })) };
    } catch { return { fehler: 'Der Fahrplan ist gerade nicht erreichbar.' }; }
  }
  return null;
});
// ---------- Timer und Wecker (läuft im Hintergrund weiter; Lernzeit kann Ablenkungen sperren) ----------
let tmFile = null, tm = null, timerFokus = null, tmT = null;
const tmLoad = () => { if (tm) return tm; tmFile = path.join(app.getPath('userData'), 'timer.json'); try { tm = JSON.parse(fs.readFileSync(tmFile, 'utf8')); } catch { tm = {}; } tm.wecker ||= []; return tm; };
const tmSave = () => { try { fs.writeFileSync(tmFile, JSON.stringify(tm)); } catch {} };
const tmSend = () => { try { if (win && !win.isDestroyed()) win.webContents.send('timer', tmStand()); } catch {} for (const w of Object.values(pageWins)) { try { if (w && w.webContents && !w.webContents.isDestroyed()) w.webContents.send('timer', tmStand()); } catch {} } };
function tmStand() { const t = tmLoad(); return { laeuft: t.laeuft || null, wecker: t.wecker, timerTon: t.timerTon || 'dreiklang', jetzt: Date.now() }; }
// Hörbarer Ton, wenn die Zeit um ist (Wunsch 19.12.): spielt die Leiste oben, egal welcher Tab offen ist; dazu die Mac-Mitteilung
// ton: gewählter Klang (ui/klaenge.js); ohne Wahl der des Timers bzw. der sanfte Dreiklang
function tmKlang(art, ton) { try { if (win && !win.isDestroyed()) win.webContents.send('timerKlang', { art, ton: ton || tmLoad().timerTon || 'dreiklang' }); } catch {} }
function tmNote(title, body) { if (Notification.isSupported()) { const n = new Notification({ title, body, sound: 'Glass' }); n.on('click', () => { tmKlang('stopp'); openPage('timer'); }); n.show(); } }
function tmPhase(l) {
  const min = l.phase === 'pause' ? l.pause : l.arbeit;
  l.start = Date.now(); l.ende = l.start + min * 60000;
  timerFokus = l.sperre && l.phase === 'arbeit' ? { id: 'timer-' + l.start, titel: l.titel, art: 'ablenkung', erlaubt: [], suche: true, von: new Date(l.start).toTimeString().slice(0, 5), bis: new Date(l.ende).toTimeString().slice(0, 5), an: true, tage: [] } : null;
  clearTimeout(tmT); tmT = setTimeout(tmCheck, Math.max(500, l.ende - Date.now() + 200));
}
function tmCheck() {
  const t = tmLoad(), l = t.laeuft;
  if (!l || Date.now() < l.ende) { if (l) { clearTimeout(tmT); tmT = setTimeout(tmCheck, l.ende - Date.now() + 200); } return; }
  timerFokus = null;
  if (l.pause && l.phase === 'arbeit' && l.runde < l.runden) { l.phase = 'pause'; tmKlang('kurz'); tmNote('Pause', `${l.titel}: ${l.pause} Minuten Pause. Steh auf, trink etwas, schau aus dem Fenster.`); tmPhase(l); }
  else if (l.pause && l.phase === 'pause') { l.phase = 'arbeit'; l.runde++; tmKlang('kurz'); tmNote(l.titel, `Runde ${l.runde} von ${l.runden} beginnt.`); tmPhase(l); }
  else { tmKlang('ende'); tmNote(l.titel + ': Zeit ist um', l.runden > 1 ? `Alle ${l.runden} Runden geschafft. Gut gemacht!` : 'Gut gemacht!'); t.laeuft = null; if (l.sperre) diaryLog(x => { (x.lernzeit ||= []).push({ zeit: new Date().toTimeString().slice(0, 5), min: l.arbeit * l.runden, titel: l.titel }); }); }
  tmSave(); tmSend();
}
let weckerZuletzt = '';
function weckerTick() {
  const t = tmLoad(), now = new Date(), hm = now.toTimeString().slice(0, 5), key = now.toDateString() + hm;
  if (weckerZuletzt === key) return;
  for (const w of t.wecker) if (w.an && w.zeit === hm && (!w.tage.length || w.tage.includes(now.getDay()))) { weckerZuletzt = key; tmKlang('wecker', w.ton); tmNote('⏰ ' + (w.titel || 'Wecker'), `Es ist ${hm} Uhr.`); if (!w.tage.length) { w.an = false; tmSave(); tmSend(); } }
}
ipcMain.handle('timer', (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/timer')) return null;
  const t = tmLoad();
  if (cmd === 'stand') return tmStand();
  if (cmd === 'start' && arg && +arg.arbeit > 0) {
    const l = { titel: String(arg.titel || 'Timer').slice(0, 60), arbeit: Math.min(600, +arg.arbeit), pause: Math.min(120, Math.max(0, +arg.pause || 0)), runden: Math.min(12, Math.max(1, +arg.runden || 1)), runde: 1, phase: 'arbeit', sperre: !!arg.sperre };
    t.laeuft = l; tmPhase(l); tmSave(); tmSend(); return tmStand();
  }
  if (cmd === 'stopp') { // eine Lernzeit mit Sperre lässt sich erst nach einer Bedenkzeit beenden (wie bei Fokuszeiten): die Seite wartet 30 s
    const l = t.laeuft; t.laeuft = null; timerFokus = null; clearTimeout(tmT);
    if (l && l.sperre && l.phase === 'arbeit') diaryLog(x => { (x.lernzeit ||= []).push({ zeit: new Date().toTimeString().slice(0, 5), min: Math.round((Date.now() - l.start) / 60000), titel: l.titel, frueher: true }); });
    tmSave(); tmSend(); return tmStand();
  }
  if (cmd === 'plus' && t.laeuft) { t.laeuft.ende += 5 * 60000; tmPhase2(); tmSave(); tmSend(); return tmStand(); }
  if (cmd === 'wecker' && Array.isArray(arg)) {
    t.wecker = arg.slice(0, 20).map(w => ({ id: String(w.id || Date.now() + Math.random()), zeit: /^\d\d:\d\d$/.test(w.zeit) ? w.zeit : '07:00', titel: String(w.titel || '').slice(0, 60), tage: (Array.isArray(w.tage) ? w.tage : []).filter(d => Number.isInteger(d) && d >= 0 && d <= 6), an: !!w.an, ton: /^[a-z]{2,20}$/.test(w.ton || '') ? w.ton : 'dreiklang' }));
    tmSave(); return tmStand();
  }
  if (cmd === 'timerTon' && /^[a-z]{2,20}$/.test(arg || '')) { t.timerTon = arg; tmSave(); return tmStand(); }
  return null;
});
function tmPhase2() { const l = tmLoad().laeuft; if (!l) return; if (timerFokus) timerFokus.bis = new Date(l.ende).toTimeString().slice(0, 5); clearTimeout(tmT); tmT = setTimeout(tmCheck, l.ende - Date.now() + 200); }

// ---------- Aufgaben und Erinnerungen ----------
let agFile = null, ag = null;
const agLoad = () => { if (ag) return ag; agFile = path.join(app.getPath('userData'), 'aufgaben.json'); try { ag = JSON.parse(fs.readFileSync(agFile, 'utf8')); } catch { ag = {}; } ag.liste ||= []; return ag; };
const agSave = () => { try { fs.writeFileSync(agFile, JSON.stringify(ag)); } catch {} };
function agClean(x) {
  if (!x || typeof x.t !== 'string' || !x.t.trim()) return null;
  return { id: String(x.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6)), t: x.t.trim().slice(0, 200), notiz: String(x.notiz || '').slice(0, 1000),
    datum: /^\d{4}-\d\d-\d\d$/.test(x.datum || '') ? x.datum : '', zeit: /^\d\d:\d\d$/.test(x.zeit || '') ? x.zeit : '',
    wdh: ['taeglich', 'woechentlich', 'monatlich'].includes(x.wdh) ? x.wdh : '', erledigt: !!x.erledigt, erledigtAm: x.erledigtAm || 0, erinnert: x.erinnert || '' };
}
function agNext(x) { const [y, m, d] = x.datum.split('-').map(Number), n = new Date(y, m - 1, d); if (x.wdh === 'taeglich') n.setDate(d + 1); else if (x.wdh === 'woechentlich') n.setDate(d + 7); else n.setMonth(m); return todayStr(n); }
function agHeute() { const h = todayStr(); return agLoad().liste.filter(x => x.datum && x.datum <= h && (!x.erledigt || (x.erledigtAm && todayStr(new Date(x.erledigtAm)) === h))); }
function agTick() {
  const a = agLoad(), now = new Date(), h = todayStr(now), hm = now.toTimeString().slice(0, 5); let ch = false;
  for (const x of a.liste) if (!x.erledigt && x.datum && x.zeit && (x.datum < h || (x.datum === h && x.zeit <= hm)) && x.erinnert !== x.datum + x.zeit) {
    x.erinnert = x.datum + x.zeit; ch = true;
    if (Notification.isSupported()) { const n = new Notification({ title: 'Erinnerung', body: x.t, sound: 'Glass' }); n.on('click', () => openPage('aufgaben')); n.show(); }
  }
  if (ch) agSave();
}
ipcMain.handle('aufgaben', (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/aufgaben')) return null;
  const a = agLoad();
  if (cmd === 'liste') { const x = diaryLoad().days[todayStr()] || {}; return { liste: a.liste, tagebuch: (x.tasks || []).flat().filter(t => t && t.t).map(t => ({ t: t.t, d: !!t.d })) }; }
  if (cmd === 'speichern') { const x = agClean(arg); if (!x) return false; const i = a.liste.findIndex(y => y.id === x.id); if (i >= 0) { if (a.liste[i].datum + a.liste[i].zeit !== x.datum + x.zeit) x.erinnert = ''; a.liste[i] = x; } else a.liste.push(x); agSave(); return a.liste; }
  if (cmd === 'erledigt' && arg) { const x = a.liste.find(y => y.id === arg.id); if (!x) return false;
    if (arg.an && x.wdh && x.datum) { x.datum = agNext(x); x.erinnert = ''; x.erledigtAm = Date.now(); } else { x.erledigt = !!arg.an; x.erledigtAm = arg.an ? Date.now() : 0; }
    agSave(); return a.liste; }
  if (cmd === 'loeschen') { a.liste = a.liste.filter(y => y.id !== arg); agSave(); return a.liste; }
  if (cmd === 'aufraeumen') { a.liste = a.liste.filter(y => !y.erledigt); agSave(); return a.liste; }
  if (cmd === 'tagebuch') { openDiary(); return true; }
  return null;
});
// ---------- Notizen (1.79): Ordner, Anheften, Checklisten, Bilder; alles lokal in notizen.json ----------
let nzFile = null, nz = null, nzT = null;
const NZ_FARBEN = ['#c9973a', '#6f8fb8', '#8aa67a', '#b8796f', '#9a86b8', '#6fa3a0', '#c27a9a', '#8a8a8a'];
const nzId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const nzLoad = () => {
  if (nz) return nz; nzFile = path.join(app.getPath('userData'), 'notizen.json');
  try { nz = JSON.parse(fs.readFileSync(nzFile, 'utf8')); } catch { nz = {}; }
  if (!Array.isArray(nz.ordner)) nz.ordner = [{ id: 'persoenlich', name: 'Persönlich', farbe: NZ_FARBEN[0] }, { id: 'ideen', name: 'Ideen', farbe: NZ_FARBEN[3] }];
  if (!Array.isArray(nz.notizen)) nz.notizen = [];
  const grenze = Date.now() - 30 * 864e5; nz.notizen = nz.notizen.filter(n => !n.geloescht || n.geloescht > grenze); // Papierkorb leert sich nach 30 Tagen
  return nz;
};
const nzSave = (sofort) => { clearTimeout(nzT); const w = () => { try { fs.writeFileSync(nzFile, JSON.stringify(nz), { mode: 0o600 }); } catch {} }; if (sofort) w(); else nzT = setTimeout(w, 400); };
// Nur harmlose Formatierung bleibt erhalten (kein Skript, keine fremden Bilder)
function nzHtml(h) {
  h = String(h || '').slice(0, 8e6);
  h = h.replace(/<(script|style|iframe|object|embed|link|meta|svg|math|form|input|button|textarea|select|video|audio|source)\b[\s\S]*?(<\/\1\s*>|$)/gi, '');
  h = h.replace(/<\/?(?!\/?(?:p|div|br|b|strong|i|em|u|s|mark|h2|h3|ul|ol|li|blockquote|a|img|span)\b)[a-z][^>]*>/gi, '');
  return h.replace(/<([a-z0-9]+)\b([^>]*)>/gi, (m, tag, attrs) => {
    tag = tag.toLowerCase(); let out = '';
    const at = n => { const r = new RegExp('\\s' + n + '\\s*=\\s*("([^"]*)"|\'([^\']*)\')', 'i').exec(attrs); return r ? (r[2] ?? r[3]) : null; };
    if (tag === 'a') { const u = at('href'); if (u && /^(https?:|mailto:)/i.test(u.trim())) out = ` href="${u.trim().replace(/"/g, '%22')}"`; }
    if (tag === 'img') { const u = at('src'); if (!u || !/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(u) || !nzBilder.has(nzBildHash(u))) return ''; out = ` src="${u}"`; }
    if (tag === 'ul' && /\bck\b/.test(at('class') || '')) out = ' class="ck"';
    if (tag === 'li') { const c = at('data-c'); if (c === '1' || c === '0') out = ` data-c="${c}"`; }
    return `<${tag}${out}>`;
  });
}
// Bilder kommen nur in eine Notiz, wenn der Bildfilter sie geprüft hat (Fingerabdruck merken)
const nzBilder = new Set();
const nzBildHash = u => require('crypto').createHash('sha256').update(u).digest('hex');
function nzText(h) { return String(h || '').replace(/<(br|\/p|\/div|\/li|\/h2|\/h3|\/blockquote)[^>]*>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim(); }
function nzListe() { const a = nzLoad(); for (const n of a.notizen) for (const m of (n.html || '').matchAll(/src="(data:image[^"]+)"/g)) nzBilder.add(nzBildHash(m[1])); return { ordner: a.ordner, notizen: a.notizen, farben: NZ_FARBEN }; }
function nzExportHtml(n) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${(n.titel || 'Notiz').replace(/</g, '&lt;')}</title><style>body{font:15px/1.6 -apple-system,Helvetica,sans-serif;color:#26304f;max-width:720px;margin:40px auto;padding:0 24px}h1{font:600 30px Georgia,serif;margin:0 0 18px}h2{font:600 22px Georgia,serif}h3{font:600 18px Georgia,serif}blockquote{border-left:3px solid #a8781f;margin:12px 0;padding:4px 14px;background:#fff3d6;font-style:italic}mark{background:#f6dd8f}img{max-width:100%;border-radius:8px}ul.ck{list-style:none;padding-left:4px}ul.ck li:before{content:'☐  '}ul.ck li[data-c="1"]:before{content:'☑  '}ul.ck li[data-c="1"]{text-decoration:line-through;color:#857a6a}</style></head><body><h1>${(n.titel || 'Ohne Titel').replace(/</g, '&lt;')}</h1>${nzHtml(n.html)}</body></html>`;
}
ipcMain.handle('notizen', async (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/notizen')) return null;
  const a = nzLoad();
  if (cmd === 'liste') return nzListe();
  if (cmd === 'speichern' && arg) {
    let n = a.notizen.find(x => x.id === arg.id);
    if (!n) { n = { id: nzId(), erstellt: Date.now() }; a.notizen.push(n); }
    if ('titel' in arg) n.titel = String(arg.titel || '').replace(/[\r\n]+/g, ' ').slice(0, 200);
    if ('html' in arg) n.html = nzHtml(arg.html);
    if ('ordner' in arg) n.ordner = a.ordner.some(o => o.id === arg.ordner) ? arg.ordner : '';
    if ('pin' in arg) n.pin = !!arg.pin;
    if ('geloescht' in arg) n.geloescht = arg.geloescht ? Date.now() : 0;
    if ('titel' in arg || 'html' in arg) n.geaendert = Date.now(); else n.geaendert ||= Date.now();
    nzSave(); return n;
  }
  if (cmd === 'endgueltig') { a.notizen = a.notizen.filter(x => x.id !== arg); nzSave(true); return true; }
  if (cmd === 'papierkorbLeeren') { a.notizen = a.notizen.filter(x => !x.geloescht); nzSave(true); return true; }
  if (cmd === 'ordner' && arg) {
    const name = String(arg.name || '').trim().slice(0, 40);
    let o = a.ordner.find(x => x.id === arg.id);
    if (arg.weg && o) { a.ordner = a.ordner.filter(x => x !== o); for (const n of a.notizen) if (n.ordner === o.id) n.ordner = ''; }
    else if (o) { if (name) o.name = name; if (NZ_FARBEN.includes(arg.farbe)) o.farbe = arg.farbe; }
    else if (name && a.ordner.length < 40) { o = { id: nzId(), name, farbe: NZ_FARBEN.includes(arg.farbe) ? arg.farbe : NZ_FARBEN[a.ordner.length % NZ_FARBEN.length] }; a.ordner.push(o); }
    nzSave(); return nzListe();
  }
  if (cmd === 'bild' && typeof arg === 'string') {
    const m = /^data:(image\/(png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(arg);
    if (!m || arg.length > 6e6) return { ok: false, error: 'Dieses Bild ist zu gross.' };
    if (s.enabled !== false && s.imageFilter !== false) {
      try { const r = await classifyBytes(Buffer.from(m[3], 'base64'), m[1]); if (!r.ok || verdictOf(r.scores) === 'bad') return { ok: false, error: 'Lumen hat dieses Bild nicht eingefügt.' }; }
      catch { return { ok: false, error: 'Das Bild liess sich nicht prüfen.' }; }
    }
    nzBilder.add(nzBildHash(arg)); return { ok: true };
  }
  if (cmd === 'link' && typeof arg === 'string' && /^https?:\/\//i.test(arg)) { if (!locked && Date.now() >= sosUntil()) { closeInner(); newTab(arg); } return true; }
  if (cmd === 'export' && arg) {
    const n = a.notizen.find(x => x.id === arg.id); if (!n) return false;
    const w = BrowserWindow.fromWebContents(e.sender) || win, pdf = arg.art === 'pdf';
    const name = (n.titel || 'Notiz').replace(/[\/\\:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'Notiz';
    const r = await dialog.showSaveDialog(w, { title: pdf ? 'Als PDF sichern' : 'Als Text sichern', defaultPath: path.join(app.getPath('documents'), name + (pdf ? '.pdf' : '.txt')), filters: [pdf ? { name: 'PDF', extensions: ['pdf'] } : { name: 'Text', extensions: ['txt'] }] });
    if (r.canceled || !r.filePath) return false;
    try {
      if (!pdf) { fs.writeFileSync(r.filePath, (n.titel ? n.titel + '\n\n' : '') + nzText(n.html.replace(/<li data-c="1">/g, '<li>☑ ').replace(/<li data-c="0">/g, '<li>☐ ').replace(/<li>/g, '<li>• '))); return true; }
      const pw = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true } });
      await pw.loadURL('data:text/html;charset=utf-8;base64,' + Buffer.from(nzExportHtml(n)).toString('base64'));
      fs.writeFileSync(r.filePath, await pw.webContents.printToPDF({ pageSize: 'A4', margins: { marginType: 'default' } })); pw.destroy(); return true;
    } catch { return false; }
  }
  return null;
});
// ---------- Haushaltsbuch (1.91): Einnahmen, Ausgaben, Budgets, Sparziele; verschlüsselt in haushalt.json ----------
const hbLib = require('./lib/haushalt');
let hbFile = null, hb = null, hbVerschl = false, hbFehler = false, hbT = null, hbImport = null;
const hbLoad = () => {
  if (hb) return hb; hbFile = path.join(app.getPath('userData'), 'haushalt.json');
  const r = tagebuchDatei.lesen(hbFile, safeStorage);
  hbVerschl = r.verschluesselt; hbFehler = r.fehler; // Datei verschlüsselt, aber nicht lesbar: nie überschreiben
  hb = hbLib.bereinigen(r.daten);
  if (r.daten && !r.verschluesselt && tagebuchDatei.verfuegbar(safeStorage)) hbSave(true);
  return hb;
};
const hbSave = (sofort) => {
  clearTimeout(hbT); if (hbFehler) return;
  const w = () => { try { hbVerschl = tagebuchDatei.schreiben(hbFile, hb, safeStorage, hbVerschl) || hbVerschl; } catch (err) { console.error('Haushaltsbuch', err.message); } if (typeof abBald === 'function') abBald(); };
  if (sofort) w(); else hbT = setTimeout(w, 300);
};
const hbKatIds = () => new Set(hb.kategorien.map(k => k.id));
function hbAnsicht(ym) {
  const a = hbLoad(); if (!/^\d{4}-\d{2}$/.test(ym || '')) ym = hbLib.tagKey(new Date()).slice(0, 7);
  const fmt = c => (c / 100).toLocaleString('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return { daten: a, ym, heute: hbLib.tagKey(new Date()), monat: hbLib.monat(a, ym), jahr: hbLib.jahr(a, ym.slice(0, 4)), hinweise: hbLib.hinweise(a, ym, undefined, fmt),
    ziele: hbLib.zielStand(a), feste: hbLib.festeKosten(a), fehler: hbFehler, farben: hbLib.FARBEN, symbole: hbLib.SYMBOLE };
}
ipcMain.handle('haushalt', async (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/haushalt')) return null;
  const a = hbLoad();
  if (hbFehler && cmd !== 'ansicht') return { fehler: 'Das Haushaltsbuch liess sich nicht entschlüsseln. Lumen ändert nichts daran.' };
  const ym = arg && arg.ym;
  if (cmd === 'ansicht') { if (!hbFehler && hbLib.faelligeBuchen(a)) hbSave(); return hbAnsicht(ym); }
  if (cmd === 'rechnen') return hbLib.rechnen(arg);
  if (cmd === 'vorschlag') return hbLib.vorschlag(a, arg && arg.text, arg && arg.art);
  if (cmd === 'buchen' && arg && arg.b) {
    const alt = arg.b.id ? a.buchungen.find(x => x.id === arg.b.id) : null;
    const x = hbLib.buchungSauber({ ...(alt || {}), ...arg.b, id: alt ? alt.id : hbLib.id() }, hbKatIds(), new Set(a.ziele.map(z => z.id)));
    if (!x) return { fehler: 'Bitte einen Betrag und ein gültiges Datum angeben.' };
    if (alt) Object.keys(alt).forEach(k => delete alt[k]), Object.assign(alt, x); else a.buchungen.push(x);
    if (x.text && x.kat !== hbLib.SPAREN) hbLib.lernen(a, x.text, x.kat);
    if (arg.wiederholen && hbLib.RHYTHMEN.includes(arg.wiederholen) && !x.wdh) {
      const w = hbLib.wiederkehrendSauber({ text: x.text, betrag: x.betrag, art: x.art, kat: x.kat, rhythmus: arg.wiederholen, start: x.datum, letzte: x.datum, zahlart: x.zahlart }, hbKatIds());
      if (w) { a.wiederkehrend.push(w); x.wdh = w.id; }
    }
    hbSave(); return hbAnsicht(ym);
  }
  if (cmd === 'loeschen') { a.buchungen = a.buchungen.filter(x => x.id !== arg.id); hbSave(); return hbAnsicht(ym); }
  if (cmd === 'kategorie' && arg && arg.k) {
    const k = arg.k, alt = a.kategorien.find(x => x.id === k.id);
    if (k.weg && alt) {
      if (['uebriges', 'uebriges_ein', hbLib.SPAREN].includes(alt.id)) return { fehler: 'Diese Kategorie braucht Lumen.' };
      const ziel = alt.art === 'ein' ? 'uebriges_ein' : 'uebriges';
      for (const b of a.buchungen) if (b.kat === alt.id) b.kat = ziel;
      for (const w of a.wiederkehrend) if (w.kat === alt.id) w.kat = ziel;
      a.kategorien = a.kategorien.filter(x => x !== alt);
    } else {
      const neu = { ...(alt || { id: hbLib.id(), art: k.art === 'ein' ? 'ein' : 'aus' }), ...(k.name != null ? { name: k.name } : {}), ...(k.sym ? { sym: k.sym } : {}), ...(k.farbe ? { farbe: k.farbe } : {}), ...(k.budget != null ? { budget: k.budget } : {}) };
      const sauber = hbLib.bereinigen({ ...a, kategorien: [...a.kategorien.filter(x => x !== alt), neu] }).kategorien.find(x => x.id === neu.id);
      if (alt) Object.assign(alt, sauber); else if (sauber && a.kategorien.length < 80) a.kategorien.push(sauber);
    }
    hbSave(); return hbAnsicht(ym);
  }
  if (cmd === 'wiederkehrend' && arg && arg.w) {
    const alt = a.wiederkehrend.find(x => x.id === arg.w.id);
    if (arg.w.weg) { a.wiederkehrend = a.wiederkehrend.filter(x => x !== alt); for (const b of a.buchungen) if (b.wdh === arg.w.id) delete b.wdh; }
    else {
      const heute = hbLib.tagKey(new Date());
      const w = hbLib.wiederkehrendSauber({ ...(alt || {}), ...arg.w, id: alt ? alt.id : hbLib.id(), letzte: alt ? alt.letzte : '' }, hbKatIds());
      if (!w) return { fehler: 'Bitte Betrag und Startdatum angeben.' };
      if (!alt && w.start <= heute && arg.w.nurKuenftig) w.letzte = heute; // bereits Bezahltes nicht doppelt
      if (alt) Object.assign(alt, w); else a.wiederkehrend.push(w);
      hbLib.faelligeBuchen(a);
    }
    hbSave(); return hbAnsicht(ym);
  }
  if (cmd === 'ziel' && arg && arg.z) {
    const alt = a.ziele.find(x => x.id === arg.z.id);
    if (arg.z.weg) { a.ziele = a.ziele.filter(x => x !== alt); for (const b of a.buchungen) if (b.ziel === arg.z.id) delete b.ziel; }
    else { const z = hbLib.bereinigen({ ...a, ziele: [{ ...(alt || {}), ...arg.z, id: alt ? alt.id : hbLib.id() }] }).ziele[0]; if (alt) Object.assign(alt, z); else if (a.ziele.length < 30) a.ziele.push(z); }
    hbSave(); return hbAnsicht(ym);
  }
  if (cmd === 'einzahlen' && arg) {
    const z = a.ziele.find(x => x.id === arg.ziel), betrag = Math.round(+arg.betrag);
    if (!z || !(betrag > 0)) return { fehler: 'Bitte einen Betrag angeben.' };
    a.buchungen.push({ id: hbLib.id(), datum: hbLib.tagKey(new Date()), betrag, art: arg.entnehmen ? 'ein' : 'aus', text: (arg.entnehmen ? 'Entnommen: ' : 'Gespart: ') + z.name, kat: hbLib.SPAREN, ziel: z.id });
    const st = hbLib.zielStand(a).find(x => x.id === z.id); if (z.ziel && st.stand >= z.ziel && !z.erreicht) z.erreicht = Date.now(); else if (st.stand < z.ziel) z.erreicht = 0;
    hbSave(); return hbAnsicht(ym);
  }
  if (cmd === 'einstellung' && arg) {
    if (hbLib.WAEHRUNGEN.includes(arg.waehrung)) a.waehrung = arg.waehrung;
    if ('verbergen' in arg) a.verbergen = !!arg.verbergen;
    if ('gesamtBudget' in arg) a.gesamtBudget = Math.max(0, Math.min(1e11, Math.round(+arg.gesamtBudget) || 0));
    hbSave(); return hbAnsicht(ym);
  }
  if (cmd === 'importWaehlen') {
    const w = BrowserWindow.fromWebContents(e.sender) || win;
    const r = await dialog.showOpenDialog(w, { title: 'Kontoauszug als CSV wählen', properties: ['openFile'], filters: [{ name: 'Tabelle (CSV)', extensions: ['csv', 'txt'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    let text; try { const buf = fs.readFileSync(r.filePaths[0]); if (buf.length > 5e6) return { fehler: 'Die Datei ist zu gross.' }; text = buf.toString('utf8'); if (text.includes('\uFFFD')) text = buf.toString('latin1'); } catch { return { fehler: 'Die Datei liess sich nicht lesen.' }; }
    const zeilen = hbLib.csvZerlegen(text), map = hbLib.csvErkennen(zeilen);
    hbImport = { zeilen, name: path.basename(r.filePaths[0]) };
    return { name: hbImport.name, kopf: map.kopf >= 0 ? zeilen[map.kopf] : (zeilen[0] || []).map((_, i) => 'Spalte ' + (i + 1)), beispiel: zeilen.slice(map.kopf + 1, map.kopf + 4), map, vorschau: hbLib.csvVorschau(a, zeilen, map) };
  }
  if (cmd === 'importSpalten' && hbImport && arg && arg.map) {
    const m = arg.map, n = k => Number.isInteger(m[k]) ? m[k] : -1;
    return { vorschau: hbLib.csvVorschau(a, hbImport.zeilen, { kopf: n('kopf'), datum: n('datum'), text: n('text'), betrag: n('betrag'), soll: n('soll'), haben: n('haben') }) };
  }
  if (cmd === 'importUebernehmen' && Array.isArray(arg && arg.liste)) {
    const ids = hbKatIds(); let n = 0;
    for (const r of arg.liste.slice(0, 5000)) { const x = hbLib.buchungSauber({ ...r, id: hbLib.id(), imp: r.imp }, ids); if (x) { a.buchungen.push(x); n++; if (x.text) hbLib.lernen(a, x.text, x.kat); } }
    hbImport = null; hbSave(true); return { ...hbAnsicht(ym), importiert: n };
  }
  if (cmd === 'export' && arg) {
    const w = BrowserWindow.fromWebContents(e.sender) || win;
    const von = /^\d{4}(-\d{2})?$/.test(arg.von || '') ? arg.von : '0000', bis = /^\d{4}(-\d{2})?$/.test(arg.bis || '') ? arg.bis + '-99' : '9999';
    const r = await dialog.showSaveDialog(w, { title: 'Haushaltsbuch als Tabelle sichern', defaultPath: path.join(app.getPath('documents'), 'Haushaltsbuch ' + (arg.name || von).replace(/[\/\\:*?"<>|]+/g, ' ') + '.csv'), filters: [{ name: 'Tabelle (CSV)', extensions: ['csv'] }] });
    if (r.canceled || !r.filePath) return false;
    try { fs.writeFileSync(r.filePath, hbLib.csvExport(a, von, bis), { mode: 0o600 }); return true; } catch { return false; }
  }
  return null;
});
let pageQ = {};
// ---------- Kontakte (1.96): eigenes Adressbuch mit Geburtstagen, verschlüsselt in kontakte.json ----------
// Verknüpfung mit den Apple-Kontakten (lib/kontakte-apple.js), Android/Google über vCard-Dateien. Nichts geht an fremde Dienste.
const ktLib = require('./lib/kontakte'), ktApple = require('./lib/kontakte-apple');
let ktFile = null, kt = null, ktVerschl = false, ktFehler = false, ktT = null, ktLaeuft = null;
const ktLoad = () => {
  if (kt) return kt; ktFile = path.join(app.getPath('userData'), 'kontakte.json');
  const r = tagebuchDatei.lesen(ktFile, safeStorage);
  ktVerschl = r.verschluesselt; ktFehler = r.fehler; // verschlüsselt, aber nicht lesbar: nie überschreiben
  kt = ktLib.bereinigen(r.daten);
  if (r.daten && !r.verschluesselt && tagebuchDatei.verfuegbar(safeStorage)) ktSave(true);
  return kt;
};
const ktSave = (sofort) => {
  clearTimeout(ktT); if (ktFehler) return;
  const w = () => { try { ktVerschl = tagebuchDatei.schreiben(ktFile, kt, safeStorage, ktVerschl) || ktVerschl; } catch (err) { console.error('Kontakte', err.message); } if (typeof abBald === 'function') abBald(); };
  if (sofort) w(); else ktT = setTimeout(w, 300);
};
function ktAnsicht() {
  const a = ktLoad(), { erinnert: _e, ...rest } = a;
  const q = pageQ.kontakte || ''; pageQ.kontakte = '';
  return { daten: rest, bald: ktLib.bald(a, new Date(), 8, 60), fehler: ktFehler, mac: process.platform === 'darwin', laeuft: !!ktLaeuft, oeffne: q, ar: arJetzt() };
}
const ktSenden = () => { for (const w of require('electron').webContents.getAllWebContents()) { if (!w.isDestroyed() && /^lumen:\/\/app\/(kontakte|kalender)/.test(w.getURL() || '')) w.send('kontakte-neu'); } };
// Mit den Apple-Kontakten abgleichen: lesen, zusammenführen, Änderungen aus Lumen zurückschreiben
function ktAppleAbgleich() {
  if (ktLaeuft) return ktLaeuft;
  const a = ktLoad(); if (!a.apple.an || ktFehler) return Promise.resolve({ ok: false });
  ktLaeuft = (async () => {
    const r = await ktApple.lesen();
    if (!r.ok) { a.apple.fehler = r.error; ktSave(); return r; }
    const { raus, stat } = ktLib.appleZusammen(a, r.kontakte);
    if (a.apple.modus === 'beide' && stat.nachApple) {
      const w = await ktApple.schreiben(raus);
      if (!w.ok) { a.apple.fehler = w.error; a.apple.weg = raus.loeschen; ktSave(true); return w; }
      const jetzt = Date.now();
      for (const k of raus.neu.concat(raus.aendern)) { if (w.neu && w.neu[k.id]) k.apple = w.neu[k.id]; if (k.apple) { k.syncT = Math.max(jetzt, k.geaendert); k.appleT = (w.t && w.t[k.id]) || k.appleT || 0; } }
      if (w.fehler) a.apple.fehler = w.fehler + ' Änderungen liessen sich nicht in Apple-Kontakte schreiben.';
      else a.apple.fehler = '';
    } else a.apple.fehler = '';
    a.apple.zuletzt = Date.now(); ktSave(true);
    return { ok: true, stat };
  })().finally(() => { ktLaeuft = null; ktSenden(); });
  return ktLaeuft;
}
function ktTick() {
  if (!kt && !fs.existsSync(path.join(app.getPath('userData'), 'kontakte.json'))) return;
  const a = ktLoad(); if (ktFehler) return;
  if (a.apple.an && Date.now() - a.apple.zuletzt > 30 * 60000 && !ktLaeuft) ktAppleAbgleich().catch(() => {});
  const f = ktLib.faellig(a); if (!f.length) return; ktSave();
  if (!Notification.isSupported()) return;
  const beten = a.erin.beten && arJetzt() !== 'ohne';
  for (const x of f.slice(0, 5)) {
    const title = x.art === 't' ? 'Heute hat ' + x.name + ' Geburtstag' : x.tage === 1 ? 'Morgen hat ' + x.name + ' Geburtstag' : 'In ' + x.tage + ' Tagen hat ' + x.name + ' Geburtstag';
    const wird = x.alter ? x.vn + ' wird ' + x.alter + '. ' : '';
    const body = x.art === 't' ? (beten ? (wird ? wird + 'Denk heute im Gebet an ' + x.vn + ' und schreib ein paar Zeilen.' : 'Denk heute im Gebet an ' + x.vn + ' und schreib ein paar Zeilen.') : (wird ? wird + 'Schreib ein paar Zeilen.' : 'Schreib ' + x.vn + ' ein paar Zeilen.')) : wird + 'Vielleicht eine Karte oder ein kleines Geschenk?';
    const n = new Notification({ title, body }); n.on('click', () => { if (!locked && !overlay) { pageQ.kontakte = x.id; openPage('kontakte'); } }); n.show();
  }
}
ipcMain.handle('kontakte', async (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/kontakte')) return null;
  const a = ktLoad();
  if (ktFehler && cmd !== 'ansicht') return { fehler: 'Die Kontakte liessen sich nicht entschlüsseln. Lumen ändert nichts daran.' };
  if (cmd === 'ansicht') { if (a.apple.an && Date.now() - a.apple.zuletzt > 5 * 60000) ktAppleAbgleich().catch(() => {}); return ktAnsicht(); }
  if (cmd === 'speichern' && arg && arg.k) {
    const alt = arg.k.id ? a.kontakte.find(x => x.id === arg.k.id) : null;
    const x = ktLib.kontaktSauber({ ...(alt || {}), ...arg.k, id: alt ? alt.id : undefined, apple: alt && alt.apple, appleT: alt && alt.appleT, syncT: alt && alt.syncT, erstellt: alt ? alt.erstellt : Date.now(), geaendert: Date.now() }, a.gruppen);
    if (!x) return { fehler: 'Bitte mindestens einen Namen oder eine Firma eingeben.' };
    // Alte Apple-Bezeichnungen behalten, wenn die Nummer gleich blieb
    if (alt) for (const f of ['tel', 'mail', 'adr']) for (const y of x[f]) { const z = alt[f].find(o => o.al && (f === 'adr' ? o.strasse === y.strasse : o.w === y.w) && o.a === y.a); if (z) y.al = z.al; else delete y.al; }
    if (alt) Object.keys(alt).forEach(k => delete alt[k]), Object.assign(alt, x); else { if (a.kontakte.length >= 5000) return { fehler: 'Lumen speichert höchstens 5000 Kontakte.' }; a.kontakte.push(x); }
    ktSave(); if (a.apple.an && a.apple.modus === 'beide') setTimeout(() => ktAppleAbgleich().catch(() => {}), 1500);
    return { ...ktAnsicht(), id: x.id };
  }
  if (cmd === 'loeschen' && arg) {
    const k = a.kontakte.find(x => x.id === arg.id); if (!k) return ktAnsicht();
    if (k.apple && a.apple.an && a.apple.modus === 'beide') a.apple.weg.push(k.apple);
    a.kontakte = a.kontakte.filter(x => x !== k); ktSave(true);
    if (k.apple && a.apple.an && a.apple.modus === 'beide') setTimeout(() => ktAppleAbgleich().catch(() => {}), 500);
    return ktAnsicht();
  }
  if (cmd === 'gruppen' && Array.isArray(arg)) {
    const neu = [...new Set(arg.map(g => String(g || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 40)).filter(Boolean))].slice(0, 20);
    for (const k of a.kontakte) if (k.gruppe && !neu.includes(k.gruppe)) k.gruppe = '';
    a.gruppen = neu; ktSave(); return ktAnsicht();
  }
  if (cmd === 'einstellung' && arg) {
    if (arg.erin) { const e2 = arg.erin; if (typeof e2.an === 'boolean') a.erin.an = e2.an; if (ktLib.ERIN_TAGE.includes(e2.tage)) a.erin.tage = e2.tage; if (/^([01]\d|2[0-3]):[0-5]\d$/.test(e2.zeit || '')) a.erin.zeit = e2.zeit; if (typeof e2.amTag === 'boolean') a.erin.amTag = e2.amTag; if (typeof e2.beten === 'boolean') a.erin.beten = e2.beten; }
    if (typeof arg.namenstage === 'boolean') a.namenstage = arg.namenstage;
    ktSave(); ktSenden(); return ktAnsicht();
  }
  if (cmd === 'apple' && arg) {
    if (process.platform !== 'darwin') return { fehler: 'Die Apple-Kontakte gehen nur auf dem Mac.' };
    if (arg.modus === 'holen' || arg.modus === 'beide') a.apple.modus = arg.modus;
    if (typeof arg.an === 'boolean') {
      a.apple.an = arg.an; a.apple.fehler = '';
      // Verknüpfung lösen: die Kontakte bleiben in Lumen, aber ohne Bezug zu Apple
      if (!arg.an) { for (const k of a.kontakte) { delete k.apple; delete k.appleT; delete k.syncT; } a.apple.zuletzt = 0; a.apple.weg = []; }
    }
    ktSave(true);
    if (a.apple.an) { const r = await ktAppleAbgleich(); return { ...ktAnsicht(), ergebnis: r }; }
    return ktAnsicht();
  }
  if (cmd === 'appleJetzt') { const r = await ktAppleAbgleich(); return { ...ktAnsicht(), ergebnis: r }; }
  if (cmd === 'import') {
    const w = BrowserWindow.fromWebContents(e.sender) || win;
    let datei = null, text = typeof (arg && arg.text) === 'string' && arg.text.length <= 30e6 ? arg.text : null;
    if (!text) { const r = await dialog.showOpenDialog(w, { title: 'Kontakte-Datei (.vcf) wählen', properties: ['openFile'], filters: [{ name: 'Kontakte (vCard)', extensions: ['vcf', 'vcard'] }] }); if (r.canceled || !r.filePaths[0]) return null; datei = r.filePaths[0]; }
    if (!text) try { const buf = fs.readFileSync(datei); if (buf.length > 30e6) return { fehler: 'Die Datei ist zu gross.' }; text = buf.toString('utf8'); if (text.includes('\uFFFD')) text = buf.toString('latin1'); } catch { return { fehler: 'Die Datei liess sich nicht lesen.' }; }
    const liste = ktLib.vcardLesen(text); if (!liste.length) return { fehler: 'In der Datei sind keine Kontakte.' };
    const st = ktLib.hinzufuegen(a, liste); ktSave(true);
    if (a.apple.an && a.apple.modus === 'beide' && st.neu + st.ergaenzt) setTimeout(() => ktAppleAbgleich().catch(() => {}), 1000);
    return { ...ktAnsicht(), importiert: st };
  }
  if (cmd === 'export') {
    const w = BrowserWindow.fromWebContents(e.sender) || win, ids = Array.isArray(arg && arg.ids) ? new Set(arg.ids) : null;
    const liste = a.kontakte.filter(k => !ids || ids.has(k.id)); if (!liste.length) return false;
    const r = await dialog.showSaveDialog(w, { title: 'Kontakte als Datei sichern', defaultPath: path.join(app.getPath('documents'), (liste.length === 1 ? ktLib.name(liste[0]) : 'Kontakte aus Lumen').replace(/[\/\\:*?"<>|]+/g, ' ') + '.vcf'), filters: [{ name: 'Kontakte (vCard)', extensions: ['vcf'] }] });
    if (r.canceled || !r.filePath) return false;
    try { fs.writeFileSync(r.filePath, ktLib.vcardSchreiben(liste), { mode: 0o600 }); return true; } catch { return false; }
  }
  if (cmd === 'mail' && arg && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(arg.adresse || '')) { openPageQ('mail', arg.adresse); return true; }
  if (cmd === 'anrufen' && arg && typeof arg.nummer === 'string') { const n = arg.nummer.replace(/[^\d+]/g, '').slice(0, 30); if (n.length >= 3) shell.openExternal('tel:' + n); return true; }
  if (cmd === 'karte' && arg && typeof arg.adresse === 'string' && arg.adresse.trim()) { openPageQ('karte', arg.adresse.replace(/\s+/g, ' ').trim().slice(0, 160)); return true; }
  if (cmd === 'kalender') { openPage('kalender'); return true; }
  return null;
});
// Für Mail (Adressvorschläge) und Kalender: nur lesen, nur was nötig ist
const ktDa = () => !ktFehler && (kt || fs.existsSync(path.join(app.getPath('userData'), 'kontakte.json')));
function ktKalender(von, bis) { if (!ktDa()) return { geburtstage: [], namenstage: [] }; const a = ktLoad(); if (ktFehler) return { geburtstage: [], namenstage: [] }; return { geburtstage: ktLib.vorkommen(a, von, bis), namenstage: ktLib.namenstagListe(a) }; }
const ktAdressen = () => { if (!ktDa()) return []; const out = []; for (const k of ktLoad().kontakte) for (const m of k.mail) out.push({ n: ktLib.name(k), m: m.w }); return out.slice(0, 10000); };
// ---------- Nachschlagen und Übersetzen ----------
function openPageQ(name, q) { if (locked || overlay) return; pageQ[name] = String(q || '').slice(0, 4000); openPage(name); }
const TX_SPRACHEN = { de: 'Deutsch', en: 'Englisch', fr: 'Französisch', it: 'Italienisch', es: 'Spanisch', pt: 'Portugiesisch', nl: 'Niederländisch', pl: 'Polnisch', la: 'Latein', hr: 'Kroatisch', uk: 'Ukrainisch' };
async function txStueck(text, ziel, quelle = 'auto') {
  const u = `https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=${quelle}&tl=${ziel}&q=` + encodeURIComponent(text);
  const r = await net.fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json();
  return { text: (j[0] || []).map(x => x[0] || '').join(''), von: j[2] || quelle };
}
async function txListe(texte, ziel) { // viele kurze Texte (Webseite) in Paketen übersetzen, Zeilen bleiben zugeordnet
  const out = new Array(texte.length); let i = 0;
  while (i < texte.length) {
    const pack = []; let len = 0;
    while (i < texte.length && len + texte[i].length < 3500 && pack.length < 80) { pack.push(i); len += texte[i].length + 1; i++; }
    if (!pack.length) { pack.push(i); i++; }
    const r = await txStueck(pack.map(k => texte[k].replace(/\n/g, ' ').slice(0, 3500)).join('\n'), ziel);
    const zeilen = r.text.split('\n');
    pack.forEach((k, n) => { out[k] = zeilen.length === pack.length ? zeilen[n] : null; });
  }
  return out;
}
async function seiteUebersetzen(wc, ziel) {
  const SAMMLE = `(() => { const out = [], nodes = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: n => { const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|CODE|PRE)$/.test(p.tagName) || p.isContentEditable) return 2; return n.nodeValue.trim().length > 1 ? 1 : 2; } });
    let n; while ((n = w.nextNode()) && nodes.length < 2500) { nodes.push(n); out.push(n.nodeValue.trim()); } window.__lumenTx = nodes; return out; })()`;
  try {
    const texte = await wc.executeJavaScript(SAMMLE);
    if (!texte.length) return;
    const tr = await txListe(texte, ziel);
    await wc.executeJavaScript(`(() => { const t = ${JSON.stringify(tr)}; (window.__lumenTx || []).forEach((n, i) => { if (t[i]) n.nodeValue = n.nodeValue.replace(n.nodeValue.trim(), t[i]); });
      const b = document.createElement('div'); b.textContent = 'Von Lumen übersetzt · Neu laden zeigt das Original'; b.style.cssText = 'position:fixed;bottom:14px;right:14px;z-index:2147483647;background:#26304f;color:#fff;font:600 12px -apple-system,sans-serif;padding:8px 12px;border-radius:12px;opacity:.92'; document.body.append(b); setTimeout(() => b.remove(), 6000); })()`);
  } catch (e) { if (Notification.isSupported()) new Notification({ title: 'Übersetzen nicht möglich', body: 'Der Übersetzungsdienst ist gerade nicht erreichbar.' }).show(); }
}
ipcMain.handle('uebersetzer', async (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/uebersetzer')) return null;
  if (cmd === 'start') { const q = pageQ.uebersetzer || ''; pageQ.uebersetzer = ''; return { q, sprachen: TX_SPRACHEN }; }
  if (cmd === 'text' && arg && typeof arg.text === 'string' && TX_SPRACHEN[arg.ziel]) {
    try { const r = await txStueck(arg.text.slice(0, 5000), arg.ziel, TX_SPRACHEN[arg.von] ? arg.von : 'auto'); return { text: textfilter.bad(r.text, true) ? '(Der übersetzte Text wurde vom Filter ausgeblendet.)' : r.text, von: r.von }; }
    catch { return { fehler: 'Der Übersetzungsdienst ist gerade nicht erreichbar.' }; }
  }
  if (cmd === 'seite' && TX_SPRACHEN[arg]) { const t = active(); if (!t || !/^https?:/.test(t.view.webContents.getURL())) return { fehler: 'Öffne zuerst die Webseite, die du übersetzen willst, in einem Tab.' }; closeInner(); seiteUebersetzen(t.view.webContents, arg); return { ok: true }; }
  return null;
});
// ---------- Rechner (1.9x): Wechselkurse der Europäischen Zentralbank, einmal täglich, ohne persönliche Daten ----------
let kursCache = null;
const kursDatei = () => path.join(app.getPath('userData'), 'kurse.json');
async function kurseHolen(neu) {
  if (!kursCache) { try { kursCache = JSON.parse(fs.readFileSync(kursDatei(), 'utf8')); } catch {} }
  const frisch = kursCache && Date.now() - (kursCache.geholt || 0) < 6 * 3600e3;
  if (kursCache && frisch && !neu) return kursCache;
  try {
    const r = await net.fetch('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml', { cache: 'no-store' });
    if (!r.ok) throw new Error('http ' + r.status);
    const xml = await r.text(), datum = (/time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml) || [])[1], kurse = {};
    for (const m of xml.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) kurse[m[1]] = parseFloat(m[2]);
    if (!datum || !kurse.CHF || !kurse.USD) throw new Error('Format');
    kursCache = { datum, kurse, geholt: Date.now() };
    try { fs.writeFileSync(kursDatei(), JSON.stringify(kursCache)); } catch {}
    return kursCache;
  } catch {
    if (kursCache) return { ...kursCache, alt: true };
    return { fehler: 'Die Wechselkurse konnten nicht geholt werden. Prüfe die Internetverbindung. Rechnen, Prozent und Einheiten gehen auch ohne Internet.' };
  }
}
ipcMain.handle('rechner', async (e, cmd) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/rechner')) return null;
  if (cmd === 'start') { const q = pageQ.rechner || ''; pageQ.rechner = ''; return { q }; }
  if (cmd === 'kurse' || cmd === 'kurseNeu') return kurseHolen(cmd === 'kurseNeu');
  return null;
});
// ---------- QR-Codes (1.9x): lesen und erstellen, alles lokal ----------
ipcMain.handle('qr', async (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/qr')) return null;
  if (cmd === 'start') { const q = pageQ.qr || ''; pageQ.qr = ''; return { q }; }
  if (cmd === 'pruefen') {
    const text = String((arg && arg.text) || '').slice(0, 4000), url = String((arg && arg.url) || '');
    let gesperrt = textfilter.bad(text, true);
    if (!gesperrt && s.enabled && /^https?:\/\//.test(url)) { try { gesperrt = filter.check(url, effS(), DATA) === 'block' || suchfilter.badUrl(url); } catch {} }
    return { gesperrt: !!gesperrt };
  }
  if (cmd === 'kamera') { if (process.platform !== 'darwin') return true; try { return await systemPreferences.askForMediaAccess('camera'); } catch { return true; } }
  if (cmd === 'seite') {
    const t = active(); if (!t || !/^https?:/.test(t.view.webContents.getURL())) return { fehler: 'Öffne zuerst die Webseite mit dem QR-Code in einem Tab und komm dann hierher zurück.' };
    try { const img = await t.view.webContents.capturePage(); return { bild: img.toDataURL(), titel: t.view.webContents.getTitle() }; } catch { return { fehler: 'Die Webseite konnte nicht gelesen werden.' }; }
  }
  if (cmd === 'sichern' && arg && /^data:image\/png;base64,/.test(arg.bild)) {
    const name = String(arg.name || 'QR-Code.png').replace(/[\\/:*?"<>|]/g, '').slice(0, 80) || 'QR-Code.png';
    const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), name), filters: [{ name: 'Bild', extensions: ['png'] }] });
    if (r.canceled || !r.filePath) return false;
    fs.writeFileSync(r.filePath, Buffer.from(arg.bild.split(',')[1], 'base64')); return true;
  }
  if (cmd === 'bildKopieren' && /^data:image\/png;base64,/.test(arg || '')) { clipboard.writeImage(require('electron').nativeImage.createFromDataURL(arg)); return true; }
  if (cmd === 'vcf' && typeof arg === 'string' && /^BEGIN:VCARD/i.test(arg) && arg.length < 20000) {
    const f = uniquePath(app.getPath('downloads'), 'Kontakt aus QR-Code.vcf'); fs.writeFileSync(f, arg); shell.openPath(f); return true;
  }
  return null;
});
// ---------- Diktieren (1.9x): Spracherkennung läuft in der Seite selbst (eingebautes Whisper-Modell), Ton verlässt den Mac nie ----------
ipcMain.handle('diktat', async (e, cmd) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/')) return null;
  if (cmd === 'mikrofon') { if (process.platform !== 'darwin') return true; try { return await systemPreferences.askForMediaAccess('microphone'); } catch { return true; } }
  return null;
});
// ---------- KI-Hilfe (1.98): eigenes KI-Modell, läuft ganz auf dem Mac (lib/ki.js, ki-motor/) ----------
let kiObj = null, kiQuelle = null;
function ki() {
  if (kiObj) return kiObj;
  kiObj = require('./lib/ki').erstellen({
    app, net, utilityProcess, textfilter, motorDir: path.join(__dirname, 'ki-motor'),
    urlOk: u => { try { return !(s.enabled !== false && (filter.check(u, effS(), DATA) === 'block' || suchfilter.badUrl(u))); } catch { return false; } },
    sprache: () => i18n.sprache(), ausrichtung: () => arJetzt()
  });
  kiObj.hoeren(m => kiAnSeiten({ ...m, art: m.typ, typ: 'download' }));
  return kiObj;
}
const kiBereit = () => { try { return ki().bereit(); } catch { return false; } };
function kiAnSeiten(m) { for (const w of webContents.getAllWebContents()) if ((w.getURL() || '').startsWith('lumen://app/ki.html') && !w.isDestroyed()) w.send('ki', m); }
function kiOeffnen(modus, text, optionen, quelle) {
  if (locked || overlay) return;
  pageQ.ki = JSON.stringify({ modus, text: String(text || '').slice(0, 24000), optionen: optionen || {}, ersetzen: !!quelle });
  kiQuelle = quelle && !quelle.isDestroyed() ? quelle : null;
  openPage('ki');
}
// Bibelstelle aus der eingebauten Bibel holen, damit die KI den echten Wortlaut erklärt und keine Verse erfindet
function kiBibel(stelle) {
  const r = kmBibelRef(String(stelle || '').replace(/^\s*psalm(en)?\b/i, 'Ps').replace(/\s*[-–]\s*(\d{1,3})\s*$/, '')); if (!r) return null;
  const [buch, kap, vers] = decodeURIComponent(r.ref).split('/');
  const b = (kmBibel || []).find(x => x[2] === buch); if (!b) return null;
  const bis = +((/[-–]\s*(\d{1,3})\s*$/.exec(stelle) || [])[1] || 0);
  const L = i18n.sprache(), datei = d => path.join(__dirname, 'ui', 'bibel', ...(d ? [d] : []), b[0] + '.json');
  let buchDaten = null; for (const d of [L !== 'de' ? L : '', '']) { try { buchDaten = JSON.parse(fs.readFileSync(datei(d), 'utf8')); break; } catch {} }
  const kd = (buchDaten || []).find(k => k[0] === +kap); if (!kd) return null;
  const von = +vers || 1, ende = +vers ? Math.max(bis, von) : Math.min(kd[1].length, 40);
  const verse = kd[1].filter(v => v[0] >= von && v[0] <= ende).map(v => v[0] + ' ' + v[1]);
  return verse.length ? { text: verse.join('\n').slice(0, 6000), quelle: (({ de: 'Allioli', fr: 'Crampon', it: 'Martini', en: 'Douay-Rheims' })[L] || 'Allioli') + ', ' + r.titel + (bis && +vers ? '–' + bis : '') + (b[2] === 'Ps' && L === 'de' ? ' (Psalmen nach der Zählung der Vulgata, oft eins tiefer als in heutigen Bibeln)' : '') } : null;
}
ipcMain.handle('ki', async (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/ki.html')) return null;
  const K = ki();
  if (cmd === 'start') { let q = null; try { q = pageQ.ki ? JSON.parse(pageQ.ki) : null; } catch {} pageQ.ki = ''; try { K.vorwaermen(); } catch {} return { q, stand: K.stand() }; }
  if (cmd === 'stand') return K.stand();
  if (cmd === 'laden' && typeof arg === 'string') return K.herunterladen(arg);
  if (cmd === 'abbrechen') return K.abbrechen();
  if (cmd === 'loeschen' && typeof arg === 'string') return K.loeschen(arg);
  if (cmd === 'waehlen' && typeof arg === 'string') return K.waehlen(arg);
  if (cmd === 'setzen' && arg && typeof arg === 'object') return K.setzen(arg);
  if (cmd === 'fragen' && arg && typeof arg.id === 'string') {
    const wc = e.sender, verlauf = Array.isArray(arg.verlauf) ? arg.verlauf.slice(-20) : [];
    const optionen = { ...(arg.optionen && typeof arg.optionen === 'object' ? arg.optionen : {}), bibelHolen: kiBibel };
    K.fragen({ id: arg.id.slice(0, 40), modus: String(arg.modus || 'gespraech'), verlauf, text: String(arg.text || ''), optionen, web: typeof arg.web === 'boolean' ? arg.web : undefined },
      m => { if (!wc.isDestroyed()) wc.send('ki', { ...m, id: arg.id }); });
    return true;
  }
  if (cmd === 'stoppen' && typeof arg === 'string') return K.stoppen(arg);
  if (cmd === 'link' && typeof arg === 'string' && /^https?:\/\//.test(arg)) { closeInner(); newTab(arg); return true; }
  if (cmd === 'kopieren' && typeof arg === 'string') { clipboard.writeText(arg.slice(0, 100000)); return true; }
  if (cmd === 'ersetzen' && typeof arg === 'string') {
    const q = kiQuelle; kiQuelle = null;
    if (!q || q.isDestroyed()) { clipboard.writeText(arg); return { kopiert: true }; }
    closeInner(); q.focus(); setTimeout(() => { if (!q.isDestroyed()) q.insertText(arg.slice(0, 100000)); }, 150); return true;
  }
  if (cmd === 'notiz' && typeof arg === 'string' && arg.trim()) {
    const a = nzLoad(), esc = x => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const titel = i18n.t('Von Lumi') + ' · ' + new Date().toLocaleDateString(i18n.sprache() + '-CH');
    a.notizen.push({ id: nzId(), erstellt: Date.now(), geaendert: Date.now(), titel, html: arg.slice(0, 50000).split(/\n{2,}/).map(p => '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>').join(''), ordner: '', pin: false });
    nzSave(true); return true;
  }
  return null;
});
ipcMain.handle('nachschlagen', async (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/nachschlagen')) return null;
  if (cmd === 'start') { const q = pageQ.nachschlagen || ''; pageQ.nachschlagen = ''; return { q }; }
  if (cmd === 'lexikon' && typeof arg === 'string' && arg.trim()) { shell.openExternal('dict://' + encodeURIComponent(arg.trim().slice(0, 80))); return true; }
  if (cmd === 'suche' && typeof arg === 'string' && arg.trim()) {
    const w = arg.trim().slice(0, 80);
    if (textfilter.bad(w, true)) return { gesperrt: true };
    const res = { wort: w, eintraege: [] };
    const hol = async (lang) => {
      try { const r = await wxJson(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(w.replace(/ /g, '_'))}?redirect=true`);
        if (r && r.extract && r.type !== 'disambiguation' && !textfilter.bad(r.extract, true)) res.eintraege.push({ quelle: 'Wikipedia (' + lang + ')', titel: r.title, text: r.extract, beschreibung: r.description || '', url: r.content_urls && r.content_urls.desktop && r.content_urls.desktop.page });
        else if (r && r.type === 'disambiguation') res.mehrdeutig = true;
      } catch {}
    };
    await hol(i18n.sprache()); if (!res.eintraege.length && i18n.sprache() !== 'en') await hol('en');
    if (i18n.sprache() === 'de') try { const r = await wxJson(`https://de.wiktionary.org/w/api.php?action=query&format=json&prop=extracts&explaintext=1&exsectionformat=plain&redirects=1&titles=${encodeURIComponent(w)}`);
      const pg = Object.values((r.query || {}).pages || {})[0];
      if (pg && pg.extract) { const m = /Bedeutungen:\s*\n([\s\S]*?)\n\s*(Abkürzungen|Herkunft|Synonyme|Sinnverwandte|Gegenwörter|Beispiele):/.exec(pg.extract); const bed = (m ? m[1] : '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 6).join('\n');
        if (bed && !textfilter.bad(bed, true)) res.eintraege.unshift({ quelle: 'Wiktionary', titel: pg.title, text: bed, url: 'https://de.wiktionary.org/wiki/' + encodeURIComponent(pg.title) }); }
    } catch {}
    return res;
  }
  return null;
});
// ---------- Dokumente (PDF und Text) lesen, markieren, Notizen ----------
let dkFile = null, dk = null; const dkErlaubt = new Set();
const dkLoad = () => { if (dk) return dk; dkFile = path.join(app.getPath('userData'), 'dokumente.json'); try { dk = JSON.parse(fs.readFileSync(dkFile, 'utf8')); } catch { dk = {}; } dk.zuletzt ||= []; dk.notizen ||= {}; dk.entwurf ||= {}; for (const z of dk.zuletzt) dkErlaubt.add(z.pfad); return dk; };
const dkSave = () => { try { fs.writeFileSync(dkFile, JSON.stringify(dk)); } catch {} };
const DK_EXT = /\.(pdf|txt|md)$/i;
function dkKey(p) { try { const st = fs.statSync(p); return path.basename(p) + '|' + st.size; } catch { return path.basename(p); } }
function dkDownloads() {
  const dir = app.getPath('downloads'); let out = [];
  try { for (const n of fs.readdirSync(dir)) if (DK_EXT.test(n)) { const p = path.join(dir, n); try { const st = fs.statSync(p); if (st.isFile()) out.push({ pfad: p, name: n, zeit: st.mtimeMs, groesse: st.size }); } catch {} } } catch {}
  out = out.sort((a, b) => b.zeit - a.zeit).slice(0, 40); for (const x of out) dkErlaubt.add(x.pfad); return out;
}
let dkSchriften = null;
ipcMain.handle('dokumente', async (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/dokumente')) return null;
  const d = dkLoad();
  if (cmd === 'liste') { const q = pageQ.dokumente; pageQ.dokumente = ''; return { zuletzt: d.zuletzt.filter(z => fs.existsSync(z.pfad)), downloads: dkDownloads(), oeffne: q || null }; }
  if (cmd === 'waehlen') { const r = await dialog.showOpenDialog(win, { title: 'Dokument öffnen', properties: ['openFile'], filters: [{ name: 'Dokumente', extensions: ['pdf', 'txt', 'md'] }] }); if (r.canceled || !r.filePaths[0]) return null; dkErlaubt.add(r.filePaths[0]); return r.filePaths[0]; }
  if (cmd === 'lesen' && typeof arg === 'string' && dkErlaubt.has(arg) && DK_EXT.test(arg)) {
    try { const st = fs.statSync(arg); if (st.size > 200 * 1024 * 1024) return { fehler: 'Die Datei ist zu gross.' };
      const buf = fs.readFileSync(arg), k = dkKey(arg);
      d.zuletzt = [{ pfad: arg, name: path.basename(arg), zeit: Date.now(), seite: (d.zuletzt.find(z => z.pfad === arg) || {}).seite || 1 }, ...d.zuletzt.filter(z => z.pfad !== arg)].slice(0, 30); dkSave();
      return { name: path.basename(arg), art: /\.pdf$/i.test(arg) ? 'pdf' : 'text', daten: /\.pdf$/i.test(arg) ? new Uint8Array(buf) : buf.toString('utf8'), key: k, notizen: d.notizen[k] || [], entwurf: d.entwurf[k] || null, seite: d.zuletzt[0].seite };
    } catch { return { fehler: 'Die Datei konnte nicht gelesen werden.' }; }
  }
  if (cmd === 'notizen' && arg && typeof arg.key === 'string' && Array.isArray(arg.liste)) { d.notizen[arg.key] = arg.liste.slice(0, 2000).map(n => ({ id: String(n.id), seite: +n.seite || 1, rects: (n.rects || []).slice(0, 60).map(r => r.map(Number)), text: String(n.text || '').slice(0, 2000), notiz: String(n.notiz || '').slice(0, 4000), farbe: ['gelb', 'gruen', 'blau', 'rosa'].includes(n.farbe) ? n.farbe : 'gelb', zeit: +n.zeit || Date.now() })); dkSave(); return true; }
  if (cmd === 'seite' && arg && typeof arg.pfad === 'string') { const z = d.zuletzt.find(x => x.pfad === arg.pfad); if (z) { z.seite = +arg.seite || 1; dkSave(); } return true; }
  if (cmd === 'pruefen' && typeof arg === 'string') return textfilter.bad(arg.slice(0, 20000), true);
  if (cmd === 'kamera') { if (process.platform !== 'darwin') return true; try { return await systemPreferences.askForMediaAccess('camera'); } catch { return true; } } // Scannen (1.96)
  if (cmd === 'finder' && typeof arg === 'string' && dkErlaubt.has(arg)) { shell.showItemInFolder(arg); return true; }
  // ---------- Text bearbeiten (ab 1.98): Schriften des Macs als Ersatz für fehlende Zeichen ----------
  // Nur Dateinamen aus den Schriftordnern des Macs; gelesen wird nur, was dort liegt. Nichts verlässt den Mac.
  if (cmd === 'schriften') {
    if (!dkSchriften) {
      const ordner = process.platform === 'win32' ? [path.join(process.env.WINDIR || 'C:\\Windows', 'Fonts'), path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Windows', 'Fonts')] : ['/System/Library/Fonts', '/System/Library/Fonts/Supplemental', '/Library/Fonts', path.join(app.getPath('home'), 'Library', 'Fonts')];
      dkSchriften = [];
      for (const o of ordner) { try { for (const f of fs.readdirSync(o)) if (/\.(ttf|otf|ttc)$/i.test(f)) dkSchriften.push(path.join(o, f)); } catch {} }
    }
    return dkSchriften.map(f => ({ pfad: f, name: path.basename(f) }));
  }
  if (cmd === 'schriftLesen' && typeof arg === 'string' && dkSchriften && dkSchriften.includes(arg)) {
    try { const st = fs.statSync(arg); if (st.size > 60 * 1024 * 1024) return null; return new Uint8Array(fs.readFileSync(arg)); } catch { return null; }
  }
  // ---------- PDF-Bearbeiter (ab 1.89): Speichern, Dateien holen, Umwandeln, Unterschrift ----------
  const dkWin = BrowserWindow.fromWebContents(e.sender) || win;
  const dkName = n => String(n || 'Dokument').replace(/[\/\\:*?"<>|\x00-\x1f]+/g, ' ').trim().slice(0, 120) || 'Dokument';
  const dkBytes = x => (x instanceof Uint8Array ? Buffer.from(x) : (Array.isArray(x) ? Buffer.from(x) : null));
  const dkBildOk = async (buf, type) => {
    if (!s || s.enabled === false || s.imageFilter === false) return true;
    try { const r = await classifyBytes(buf, type); return !!(r.ok && verdictOf(r.scores) !== 'bad'); } catch { return false; }
  };
  if (cmd === 'speichern' && arg) {
    const buf = dkBytes(arg.daten); if (!buf || buf.length > 400 * 1024 * 1024) return { fehler: 'Die Datei ist zu gross.' };
    const endung = ['pdf', 'docx', 'txt', 'png', 'jpg'].includes(arg.endung) ? arg.endung : 'pdf';
    let ziel = null;
    if (!arg.alsKopie && typeof arg.pfad === 'string' && dkErlaubt.has(arg.pfad) && arg.pfad.toLowerCase().endsWith('.' + endung)) ziel = arg.pfad;
    else {
      const basis = typeof arg.pfad === 'string' && dkErlaubt.has(arg.pfad) ? path.dirname(arg.pfad) : app.getPath('documents');
      const r = await dialog.showSaveDialog(dkWin, { title: arg.titel || 'Sichern', defaultPath: path.join(basis, dkName(arg.name) + '.' + endung), filters: [{ name: endung.toUpperCase(), extensions: [endung] }] });
      if (r.canceled || !r.filePath) return null; ziel = r.filePath;
    }
    try {
      // Vor dem Überschreiben eine Sicherung des alten Stands behalten (die letzten 20)
      if (fs.existsSync(ziel)) { const dir = path.join(app.getPath('userData'), 'dokumente-sicherung'); fs.mkdirSync(dir, { recursive: true }); fs.copyFileSync(ziel, path.join(dir, Date.now() + '-' + path.basename(ziel)));
        const alt = fs.readdirSync(dir).sort(); for (const f of alt.slice(0, Math.max(0, alt.length - 20))) try { fs.unlinkSync(path.join(dir, f)); } catch {} }
      const tmp = ziel + '.lumen-tmp'; fs.writeFileSync(tmp, buf); fs.renameSync(tmp, ziel);
      if (endung === 'pdf') { dkErlaubt.add(ziel); if (typeof arg.altKey === 'string') delete d.entwurf[arg.altKey]; dkSave(); }
      return { pfad: ziel, name: path.basename(ziel), key: dkKey(ziel) };
    } catch { return { fehler: 'Die Datei konnte nicht gesichert werden.' }; }
  }
  if (cmd === 'ordnerSpeichern' && arg && Array.isArray(arg.dateien)) {
    const r = await dialog.showOpenDialog(dkWin, { title: 'Ordner für die Bilder wählen', buttonLabel: 'Hier sichern', defaultPath: app.getPath('documents'), properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    try { const dir = path.join(r.filePaths[0], dkName(arg.name)); fs.mkdirSync(dir, { recursive: true });
      for (const f of arg.dateien.slice(0, 2000)) { const b = dkBytes(f.daten); if (b) fs.writeFileSync(path.join(dir, dkName(f.name)), b); }
      shell.showItemInFolder(dir); return { pfad: dir };
    } catch { return { fehler: 'Die Bilder konnten nicht gesichert werden.' }; }
  }
  if (cmd === 'holen' && arg) {
    // Mehrere Dateien wählen: PDFs, Bilder, Word/Text. Bilder gehen durch den Bildfilter, Text durch den Textfilter.
    const arten = Array.isArray(arg.arten) ? arg.arten : ['pdf'];
    const ext = [...(arten.includes('pdf') ? ['pdf'] : []), ...(arten.includes('bild') ? ['png', 'jpg', 'jpeg'] : []), ...(arten.includes('word') ? ['docx', 'doc', 'rtf', 'odt', 'txt', 'md', 'html'] : [])];
    const r = await dialog.showOpenDialog(dkWin, { title: arg.titel || 'Dateien wählen', properties: ['openFile', ...(arg.mehrere === false ? [] : ['multiSelections'])], filters: [{ name: 'Dateien', extensions: ext }] });
    if (r.canceled) return null;
    const out = [];
    for (const p of r.filePaths.slice(0, 60)) {
      const e2 = path.extname(p).slice(1).toLowerCase(); if (!ext.includes(e2)) continue;
      try { const st = fs.statSync(p); if (st.size > 200 * 1024 * 1024) { out.push({ name: path.basename(p), fehler: 'zu gross' }); continue; }
        if (e2 === 'pdf') { const b = fs.readFileSync(p); out.push({ name: path.basename(p), art: 'pdf', daten: new Uint8Array(b) }); dkErlaubt.add(p); continue; }
        if (['png', 'jpg', 'jpeg'].includes(e2)) { const b = fs.readFileSync(p); const ok = await dkBildOk(b, e2 === 'png' ? 'image/png' : 'image/jpeg'); out.push(ok ? { name: path.basename(p), art: e2 === 'png' ? 'png' : 'jpg', daten: new Uint8Array(b) } : { name: path.basename(p), fehler: 'Lumen hat dieses Bild nicht übernommen.' }); continue; }
        const z = await dkZuPdf(p); out.push(z.fehler ? { name: path.basename(p), fehler: z.fehler } : { name: path.basename(p), art: 'pdf', daten: new Uint8Array(z.pdf) });
      } catch { out.push({ name: path.basename(p), fehler: 'nicht lesbar' }); }
    }
    return out;
  }
  if (cmd === 'bildPruefen' && typeof arg === 'string') {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(arg); if (!m || arg.length > 4e6) return false;
    return !(await dkBildOk(Buffer.from(m[1], 'base64'), 'image/jpeg'));
  }
  if (cmd === 'entwurf' && arg && typeof arg.key === 'string') {
    // Ungesicherte Änderungen (Markierungen, Text, Unterschrift …) bleiben in Lumen, bis sie in die PDF geschrieben werden
    let j = ''; try { j = JSON.stringify(arg.objekte || []); } catch {}
    if (j.length > 12e6) return { fehler: 'Zu viele Änderungen für einen Entwurf.' };
    if (j === '[]') delete d.entwurf[arg.key]; else d.entwurf[arg.key] = JSON.parse(j);
    if (arg.altWeg) delete d.notizen[arg.key];
    dkSave(); return true;
  }
  if (cmd === 'unterschriften') {
    if (Array.isArray(arg)) d.unterschriften = arg.filter(u => typeof u === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(u) && u.length < 2e6).slice(0, 4);
    dkSave(); return d.unterschriften || [];
  }
  if (cmd === 'bildLaden') {
    // Foto einer Unterschrift oder ein Bild für die Seite
    const r = await dialog.showOpenDialog(dkWin, { title: 'Bild wählen', properties: ['openFile'], filters: [{ name: 'Bilder', extensions: ['png', 'jpg', 'jpeg'] }] });
    if (r.canceled || !r.filePaths[0]) return null;
    try { const p = r.filePaths[0], b = fs.readFileSync(p); if (b.length > 25 * 1024 * 1024) return { fehler: 'Das Bild ist zu gross.' };
      const type = /\.png$/i.test(p) ? 'image/png' : 'image/jpeg';
      if (!(await dkBildOk(b, type))) return { fehler: 'Lumen hat dieses Bild nicht übernommen.' };
      return { url: `data:${type};base64,` + b.toString('base64') };
    } catch { return { fehler: 'Das Bild konnte nicht gelesen werden.' }; }
  }
  return null;
});
// ---------- Dateitresor (1.96): wichtige Dokumente verschlüsselt, mit Ablaufdaten und durchsuchbarem Text ----------
// Daten: userData/dateitresor (lib/dateitresor.js), Schlüssel über den Lumen-Tresor. Privater Bereich (Touch ID / Code).
// Die Seite spricht nur über lumen.dateitresor(cmd, arg); Dateien kommen über kurzlebige Adressen lumen://app/__dt/<token>,
// damit dieselbe Seite auch am iPhone läuft (dort bedient die App dieselben Befehle).
const dtLib = require('./lib/dateitresor');
let dtObj = null; const dtTokens = new Map(); // token → { buf, typ, bis }
const dt = () => dtObj || (dtObj = dtLib.create(app.getPath('userData'), { safeStorage }));
const DT_MIME = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg' };
function serveDt(token) {
  const t = dtTokens.get(token); dtTokens.delete(token);
  if (!t || t.bis < Date.now() || pv().gesperrt('dateitresor')) return new Response('', { status: 404 });
  return new Response(t.buf, { headers: { 'Content-Type': DT_MIME[t.typ] || 'application/octet-stream', 'Cache-Control': 'no-store' } });
}
function dtToken(buf, typ) {
  for (const [k, v] of dtTokens) if (v.bis < Date.now()) dtTokens.delete(k);
  const token = require('crypto').randomBytes(16).toString('hex'); dtTokens.set(token, { buf, typ, bis: Date.now() + 120000 });
  return 'lumen://app/__dt/' + token;
}
// Daten von der Seite: Uint8Array (Mac) oder data-URL (iPhone)
function dtBytes(x, max = dtLib.MAX_DATEI) {
  let b = null;
  if (x instanceof Uint8Array) b = Buffer.from(x);
  else if (typeof x === 'string') { const m = /^data:[a-z\/+.-]+;base64,([A-Za-z0-9+/=]+)$/.exec(x); if (m) b = Buffer.from(m[1], 'base64'); }
  return b && b.length && b.length <= max ? b : null;
}
const dtTypVon = buf => buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46 ? 'pdf' : buf[0] === 0x89 && buf[1] === 0x50 ? 'png' : buf[0] === 0xff && buf[1] === 0xd8 ? 'jpg' : '';
async function dtBildOk(buf, typ) {
  if (!s || s.enabled === false || s.imageFilter === false) return true;
  try { const r = await classifyBytes(buf, DT_MIME[typ] || 'image/jpeg'); return !!(r.ok && verdictOf(r.scores) !== 'bad'); } catch { return false; }
}
// Ablaufdatum auch im Lumen-Kalender (eigener ganztägiger Termin, nur auf diesem Gerät)
function dtKalender(d, weg) {
  try {
    const l = dt().lokal(), alt = l.termine[d.id];
    if (!weg && d.kalender && d.ablauf) {
      const r = termine().setzen({ id: alt, t: i18n.t(d.titel + ' läuft ab'), datum: d.ablauf, ganz: true, erin: null, farbe: 'wein', notiz: 'Dateitresor' });
      if (r.ok && r.id !== alt) { l.termine[d.id] = r.id; dt().lokalSpeichern(); }
    } else if (alt) { termine().loeschen(alt); delete l.termine[d.id]; dt().lokalSpeichern(); }
  } catch {}
}
function dtKalenderAlle() { try { const a = dt().daten(); const ids = new Set(a.dokumente.map(d => d.id)); for (const d of a.dokumente) dtKalender(d); for (const id of Object.keys(a.lokal.termine)) if (!ids.has(id)) dtKalender({ id }, true); } catch {} }
// Erinnerungen an ablaufende Dokumente (stündlich geprüft)
let dtTickZuletzt = 0;
function dtTick() {
  if (Date.now() - dtTickZuletzt < 3600000) return; dtTickZuletzt = Date.now();
  if (!fs.existsSync(path.join(app.getPath('userData'), 'dateitresor', 'index.bin')) || dt().fehler()) return;
  for (const m of dt().meldungen()) {
    if (!Notification.isSupported()) break;
    const body = m.tage === 0 ? 'Läuft heute ab.' : m.tage === 1 ? 'Läuft morgen ab.' : 'Läuft in ' + m.tage + ' Tagen ab.';
    const n = new Notification({ title: m.titel, body });
    n.on('click', () => { if (!locked && !overlay) openPageQ('dateitresor', m.id); }); n.show();
  }
}
ipcMain.handle('dateitresor', async (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/dateitresor')) return null;
  const T = dt(), f = T.fehler();
  const w = BrowserWindow.fromWebContents(e.sender) || win;
  if (cmd === 'faehig') return { scanner: 'web', ocr: 'web', export: true, kalender: true, plattform: process.platform === 'darwin' ? 'mac' : 'win' };
  if (cmd === 'kamera') { if (process.platform !== 'darwin') return true; try { return await systemPreferences.askForMediaAccess('camera'); } catch { return true; } }
  if (f) return { fehler: f };
  const geaendert = () => { if (abLaden().an && abLaden().bereiche.dateitresor) abBald(); };
  if (cmd === 'ansicht') { const q = pageQ.dateitresor; pageQ.dateitresor = ''; return { ...T.ansicht(), oeffne: q || null, abgleich: !!(abLaden().an && abLaden().bereiche.dateitresor) }; }
  if (cmd === 'suchen' && arg) return T.suchen(String(arg.q || '').slice(0, 200), arg.katNamen && typeof arg.katNamen === 'object' ? arg.katNamen : {});
  if (cmd === 'vorschauen' && Array.isArray(arg)) {
    const out = {};
    for (const id of arg.slice(0, 200)) { if (typeof id !== 'string') continue; const b = T.vorschau(id); if (b) out[id] = 'data:image/jpeg;base64,' + b.toString('base64'); }
    return out;
  }
  if (cmd === 'datei' && typeof arg === 'string') {
    const doc = T.daten().dokumente.find(x => x.id === arg); if (!doc) return null;
    if (!T.hatDatei(doc.fid)) { // kam per Abgleich, Datei noch nicht hier: aus dem Abgleich-Ordner holen
      const b = abLaden().an ? dtFernHolen(doc.fid, 'd') : null;
      if (!b) return { fehler: 'Diese Datei wird noch von deinem anderen Gerät geladen. Bitte später nochmals versuchen.' };
      T.rohSchreiben(doc.fid, b, 'd');
    }
    try { const r = T.datei(arg); if (!r) return null; return { url: dtToken(r.buf, r.doc.typ), typ: r.doc.typ, name: r.doc.name || r.doc.titel, text: r.doc.text }; }
    catch { return { fehler: 'Diese Datei liess sich nicht öffnen.' }; }
  }
  if (cmd === 'waehlen') {
    const r = await dialog.showOpenDialog(w, { title: 'Dateien für den Dateitresor wählen', properties: ['openFile', 'multiSelections'], filters: [{ name: 'PDF und Bilder', extensions: ['pdf', 'png', 'jpg', 'jpeg'] }] });
    if (r.canceled) return [];
    const out = [];
    for (const p of r.filePaths.slice(0, 40)) out.push(await dtDateiLesen(p));
    return out;
  }
  if (cmd === 'hereinlegen' && Array.isArray(arg)) { // Dateien, die auf die Seite gezogen wurden (Pfade über webUtils im Preload)
    const out = [];
    for (const p of arg.slice(0, 40)) if (typeof p === 'string' && path.isAbsolute(p)) out.push(await dtDateiLesen(p));
    return out;
  }
  if (cmd === 'bildPruefen' && typeof arg === 'string') { // true = Bild ist nicht in Ordnung
    const b = dtBytes(arg, 8e6); if (!b) return true;
    return !(await dtBildOk(b, dtTypVon(b) || 'jpg'));
  }
  if (cmd === 'hinzufuegen' && arg) {
    const buf = dtBytes(arg.daten); if (!buf) return { fehler: 'Die Datei ist leer oder zu gross.' };
    const typ = dtTypVon(buf); if (!typ) return { fehler: 'Der Tresor nimmt PDFs und Bilder (PNG, JPEG).' };
    if (typ !== 'pdf' && !arg.geprueft && !(await dtBildOk(buf, typ))) return { fehler: 'Lumen hat dieses Bild nicht übernommen.' };
    const vorschau = dtBytes(arg.vorschau, 2e6);
    if (vorschau && !(await dtBildOk(vorschau, 'jpg'))) return { fehler: 'Lumen hat diese Datei nicht übernommen.' };
    try {
      const d = T.hinzufuegen({ ...arg, typ, daten: buf, vorschau });
      dtKalender(d); geaendert(); return { ok: true, id: d.id, ansicht: T.ansicht() };
    } catch (err) { return { fehler: err.message }; }
  }
  if (cmd === 'aendern' && arg && typeof arg.id === 'string') {
    const d = T.aendern(arg.id, arg.felder || {}); if (!d) return { fehler: 'Das Dokument gibt es nicht mehr.' };
    dtKalender(d); geaendert(); return { ok: true, ansicht: T.ansicht() };
  }
  if (cmd === 'inhalt' && arg && typeof arg.id === 'string') {
    const buf = dtBytes(arg.daten), typ = buf && dtTypVon(buf); if (!typ) return { fehler: 'Die Datei ist leer oder zu gross.' };
    if (typ !== 'pdf' && !(await dtBildOk(buf, typ))) return { fehler: 'Lumen hat dieses Bild nicht übernommen.' };
    try { const d = T.inhaltErsetzen(arg.id, buf, dtBytes(arg.vorschau, 2e6), typ); if (!d) return { fehler: 'Das Dokument gibt es nicht mehr.' }; if (arg.felder) T.aendern(arg.id, arg.felder); geaendert(); return { ok: true, ansicht: T.ansicht() }; }
    catch (err) { return { fehler: err.message }; }
  }
  if (cmd === 'loeschen' && typeof arg === 'string') {
    const d = T.daten().dokumente.find(x => x.id === arg); if (!d) return { ok: true, ansicht: T.ansicht() };
    const r = await dialog.showMessageBox(w, { type: 'warning', buttons: ['Löschen', 'Abbrechen'], defaultId: 1, cancelId: 1, message: '«' + d.titel + '» aus dem Dateitresor löschen?', detail: 'Die verschlüsselte Datei wird von diesem Mac entfernt' + (abLaden().an && abLaden().bereiche.dateitresor && !d.nurHier ? ' und beim nächsten Abgleich auch von deinen anderen Geräten.' : '.') });
    if (r.response !== 0) return { ok: false };
    dtKalender(d, true); T.loeschen(arg); geaendert(); return { ok: true, ansicht: T.ansicht() };
  }
  if (cmd === 'kategorie' && arg) { const ok = T.kategorie(arg); if (ok) geaendert(); return { ok, ansicht: T.ansicht() }; }
  if (cmd === 'erledigt' && typeof arg === 'string') { T.erledigt(arg); return { ok: true, ansicht: T.ansicht() }; }
  if (cmd === 'exportieren' && typeof arg === 'string') {
    let r0; try { r0 = T.datei(arg); } catch { return { fehler: 'Diese Datei liess sich nicht öffnen.' }; } if (!r0) return null;
    const name = (r0.doc.titel || 'Dokument').replace(/[\/\\:*?"<>|\x00-\x1f]+/g, ' ').trim().slice(0, 120) + '.' + r0.doc.typ;
    const r = await dialog.showSaveDialog(w, { title: 'Unverschlüsselte Kopie sichern', defaultPath: path.join(app.getPath('documents'), name), filters: [{ name: r0.doc.typ.toUpperCase(), extensions: [r0.doc.typ] }] });
    if (r.canceled || !r.filePath) return null;
    try { fs.writeFileSync(r.filePath, r0.buf, { mode: 0o600 }); return { ok: true, pfad: r.filePath }; } catch { return { fehler: 'Die Datei konnte nicht gesichert werden.' }; }
  }
  if (cmd === 'inDokumente' && arg) { // Scan als normales PDF in einem Ordner nach Wahl sichern und in «Dokumente» öffnen
    const buf = dtBytes(arg.daten); if (!buf || dtTypVon(buf) !== 'pdf') return { fehler: 'Die Datei ist leer oder zu gross.' };
    const name = String(arg.name || 'Scan').replace(/[\/\\:*?"<>|\x00-\x1f]+/g, ' ').trim().slice(0, 120) || 'Scan';
    const r = await dialog.showSaveDialog(w, { title: 'Scan als PDF sichern', defaultPath: path.join(app.getPath('documents'), name + '.pdf'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled || !r.filePath) return null;
    try { fs.writeFileSync(r.filePath, buf); dkLoad(); dkErlaubt.add(r.filePath); if (arg.oeffnen) setTimeout(() => openPageQ('dokumente', r.filePath), 50); return { ok: true, pfad: r.filePath }; }
    catch { return { fehler: 'Die Datei konnte nicht gesichert werden.' }; }
  }
  return null;
});
async function dtDateiLesen(p) {
  const name = path.basename(p);
  try {
    const st = fs.statSync(p); if (!st.isFile()) return { name, fehler: 'Keine Datei.' };
    if (st.size > dtLib.MAX_DATEI) return { name, fehler: 'Die Datei ist zu gross.' };
    const buf = fs.readFileSync(p), typ = dtTypVon(buf);
    if (!typ) return { name, fehler: 'Der Tresor nimmt PDFs und Bilder (PNG, JPEG).' };
    if (typ !== 'pdf' && !(await dtBildOk(buf, typ))) return { name, fehler: 'Lumen hat dieses Bild nicht übernommen.' };
    return { name, typ, daten: new Uint8Array(buf), geprueft: typ !== 'pdf' };
  } catch { return { name, fehler: 'Die Datei liess sich nicht lesen.' }; }
}
// Word, RTF, ODT, Text, Markdown, HTML -> PDF, ganz auf dem Mac (macOS-Werkzeug textutil + Electron-Druck, ohne Internet)
async function dkZuPdf(p) {
  const ext = path.extname(p).slice(1).toLowerCase(); let html = '';
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  if (ext === 'txt' || ext === 'md') { const t = fs.readFileSync(p, 'utf8'); html = `<pre style="white-space:pre-wrap;font:12pt/1.5 -apple-system,Helvetica,sans-serif">${esc(t)}</pre>`; }
  else if (process.platform !== 'darwin') return { fehler: 'Word-Dateien lassen sich nur auf dem Mac umwandeln.' };
  else { const out = await new Promise(res => require('child_process').execFile('/usr/bin/textutil', ['-convert', 'html', '-stdout', '-noload', '-nostore', p], { timeout: 60000, maxBuffer: 1 << 27 }, (er, o) => res(er ? null : o)));
    if (!out) return { fehler: 'Diese Datei konnte nicht umgewandelt werden.' }; html = String(out); }
  // Nichts von aussen nachladen: Skripte, eingebettete Objekte und fremde Adressen entfernen
  html = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<(iframe|object|embed|link|meta)[^>]*>/gi, '').replace(/\s(src|href)\s*=\s*("|')(?!data:image\/(png|jpeg);base64,)[^"']*\2/gi, '');
  const text = html.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ');
  if (textfilter.bad(text.slice(0, 200000), true)) return { fehler: 'Diese Datei enthält Inhalte, die Lumen nicht umwandelt.' };
  const pw = new BrowserWindow({ show: false, webPreferences: { javascript: false, sandbox: true, partition: 'lumen-pdfdruck' } });
  pw.webContents.session.webRequest.onBeforeRequest((det, cb) => cb({ cancel: !/^(data|about):/.test(det.url) }));
  try { await pw.loadURL('data:text/html;charset=utf-8;base64,' + Buffer.from(/<html/i.test(html) ? html : `<!doctype html><meta charset="utf-8"><body>${html}</body>`).toString('base64'));
    const pdf = await pw.webContents.printToPDF({ pageSize: 'A4', margins: { marginType: 'default' }, printBackground: true }); return { pdf };
  } catch { return { fehler: 'Diese Datei konnte nicht umgewandelt werden.' }; } finally { pw.destroy(); }
}
// ---------- Mail in Lumen (IMAP/SMTP, Passwort verschlüsselt, Bilder geprüft, Werbung getrennt) ----------
let mailLib = null; const mailM = () => mailLib || (mailLib = require('./lib/mail-bundle.js'));
const textfilter = require('./lib/textfilter');
const suchfilter = require('./lib/suchfilter');
const MAIL_PRESETS = {
  'icloud.com': ['imap.mail.me.com', 993, 'smtp.mail.me.com', 587], 'me.com': ['imap.mail.me.com', 993, 'smtp.mail.me.com', 587], 'mac.com': ['imap.mail.me.com', 993, 'smtp.mail.me.com', 587],
  'gmail.com': ['imap.gmail.com', 993, 'smtp.gmail.com', 465], 'googlemail.com': ['imap.gmail.com', 993, 'smtp.gmail.com', 465],
  'outlook.com': ['outlook.office365.com', 993, 'smtp.office365.com', 587], 'hotmail.com': ['outlook.office365.com', 993, 'smtp.office365.com', 587], 'live.com': ['outlook.office365.com', 993, 'smtp.office365.com', 587],
  'gmx.ch': ['imap.gmx.net', 993, 'mail.gmx.net', 587], 'gmx.net': ['imap.gmx.net', 993, 'mail.gmx.net', 587], 'gmx.de': ['imap.gmx.net', 993, 'mail.gmx.net', 587],
  'bluewin.ch': ['imaps.bluewin.ch', 993, 'smtpauths.bluewin.ch', 465], 'yahoo.com': ['imap.mail.yahoo.com', 993, 'smtp.mail.yahoo.com', 465] };
// Mehrere Konten (Wunsch 18.12.): mail.json = { konten: [{ id, name, user, imapUser, imapHost, imapPort, smtpHost, smtpPort, farbe, pass (verschlüsselt) }] }
let mailFile = null, mailAcc = null;
const MAIL_FARBEN = ['#3f6690', '#4f7a4a', '#b0602e', '#6c4f8e', '#a9503f', '#a8781f', '#2f7f86', '#c0567e'];
const MAIL_SYMBOLE = ['buchstaben', 'brief', 'haus', 'arbeit', 'familie', 'kirche', 'verein', 'stern'];
function mailLoad() {
  if (mailAcc !== null) return mailAcc;
  mailFile = path.join(app.getPath('userData'), 'mail.json');
  let d = {}; try { d = JSON.parse(fs.readFileSync(mailFile, 'utf8')); } catch {}
  if (!Array.isArray(d.konten)) d = { konten: d.user && d.pass ? [{ ...d, id: 'k1', farbe: MAIL_FARBEN[0] }] : [] }; // altes Einzelkonto übernehmen
  mailAcc = d; return mailAcc;
}
function mailSpeichern() { fs.writeFileSync(mailFile, JSON.stringify(mailAcc), { mode: 0o600 }); }
function mailKonten() {
  return mailLoad().konten.map(a => { let pass = null; try { pass = safeStorage.decryptString(Buffer.from(a.pass, 'base64')); } catch {} return pass ? { ...a, pass } : null; }).filter(Boolean);
}
const mailKonto = id => mailKonten().find(k => k.id === id) || null;
const mailKurz = k => (k.titel || '').trim() || (({ 'icloud.com': 'iCloud', 'me.com': 'iCloud', 'mac.com': 'iCloud', 'gmail.com': 'Gmail', 'googlemail.com': 'Gmail', 'bluewin.ch': 'Bluewin', 'gmx.ch': 'GMX', 'gmx.net': 'GMX', 'gmx.de': 'GMX', 'yahoo.com': 'Yahoo' })[(k.user.split('@')[1] || '').toLowerCase()] || k.user);
// Verständliche Fehler, je nach Anbieter mit dem passenden Hinweis (iCloud braucht ein App-Passwort)
function mailErr(e, user) {
  const m = String((e && (e.responseText || e.response || e.message)) || e);
  const d = (String(user || '').split('@')[1] || '').toLowerCase();
  const auth = (e && e.authenticationFailed) || /AUTHENTICATIONFAILED|authentication failed|invalid credentials|login failed|\b535\b|\b534\b|Invalid login|Username and Password not accepted/i.test(m);
  if (auth) {
    if (/^(icloud|me|mac)\.com$/.test(d)) return 'Apple hat die Anmeldung abgelehnt. Gib das App-Passwort ein (sieht so aus: abcd-efgh-ijkl-mnop), nicht dein normales Apple-Passwort. Erstelle sonst ein neues.';
    if (/^(gmail|googlemail)\.com$/.test(d)) return 'Google hat die Anmeldung abgelehnt. Gib das App-Passwort von Google ein (16 Buchstaben), nicht dein normales Passwort.';
    if (/^gmx\./.test(d)) return 'GMX hat die Anmeldung abgelehnt. Prüfe das Passwort und ob bei GMX «POP3/IMAP-Abruf» erlaubt ist.';
    return 'Anmeldung abgelehnt. Prüfe E-Mail-Adresse und Passwort.' + (user ? ` (${user})` : '');
  }
  if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT|ECONNRESET|timeout|Greeting never received/i.test(m)) return 'Der Mail-Server ist nicht erreichbar. Bist du online?' + (e && e.stufe === 'smtp' ? ' (Ausgang)' : '');
  if (e && e.stufe === 'smtp') return 'Empfangen geht, aber Senden nicht: ' + m.slice(0, 140);
  return 'Fehler: ' + m.slice(0, 160);
}
// Zuletzt geladene Listen merken, damit Mail beim Öffnen sofort etwas zeigt (nur auf diesem Mac)
let mailCache = null; const mailCacheFile = () => path.join(app.getPath('userData'), 'mail-liste.json');
function mailCacheLesen() { if (!mailCache) { try { mailCache = JSON.parse(fs.readFileSync(mailCacheFile(), 'utf8')); } catch { mailCache = {}; } } return mailCache; }
let mailCacheT = null;
function mailCacheSchreiben(key, list) { mailCacheLesen()[key] = list.slice(0, 80); clearTimeout(mailCacheT); mailCacheT = setTimeout(() => { try { fs.writeFileSync(mailCacheFile(), JSON.stringify(mailCache), { mode: 0o600 }); } catch {} }, 1500); }
const MAIL_TRACKER = /\/(open|opened|track|tracking|pixel|beacon|wf\/open|e\/o|o\.gif|t\.gif|spacer\.gif)(\b|\/|\?|\.)|[?&](open_id|trk|tracking_id)=|(^https?:\/\/)([^/]*\.)?(list-manage\.com\/track|mailtrack\.io|mailstat\.us|mandrillapp\.com\/track|sendgrid\.net\/wf\/open|hubspotemail\.net|t\.sidekickopen|emltrk\.com|pixel\.)/i;
async function mailCleanHtml(msg) { // Bilder prüfen: nur unbedenkliche Bilder werden eingebettet, alles andere bleibt weg
  let html = msg.html || '', shown = 0, hidden = 0;
  const strict = s.strictness === 'strict' || riskNow(0);
  html = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<(iframe|object|embed|form|link|meta|base)[^>]*>/gi, '').replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  const cid = new Map(msg.attachments.filter(a => a.cid && a.data).map(a => [a.cid, a]));
  const srcs = [...new Set([...html.matchAll(/<img[^>]+src\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]))].slice(0, 40);
  // Datenschutz: Zählpixel (unsichtbare Mini-Bilder, die dem Absender das Öffnen melden) werden gar nicht erst geladen
  const pixel = new Set();
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0], src = (tag.match(/src\s*=\s*["']([^"']+)["']/i) || [])[1]; if (!src || !/^https?:/i.test(src)) continue;
    const dim = k => { const x = tag.match(new RegExp('\\b' + k + '\\s*=\\s*["\']?\\s*(\\d+)', 'i')) || tag.match(new RegExp('[\\s;"\']' + k + '\\s*:\\s*(\\d+)\\s*px', 'i')); return x ? +x[1] : null; };
    const w = dim('width'), h = dim('height');
    if ((w !== null && w <= 3) || (h !== null && h <= 3) || /display\s*:\s*none|visibility\s*:\s*hidden/i.test(tag) || MAIL_TRACKER.test(src)) pixel.add(src);
  }
  const repl = new Map();
  for (const src of srcs) {
    let bytes = null, type = '';
    if (pixel.has(src)) { repl.set(src, ''); continue; }
    try {
      if (/^cid:/i.test(src)) { const a = cid.get(src.slice(4).replace(/^<|>$/g, '')); if (a) { bytes = Buffer.from(a.data, 'base64'); type = a.type; } }
      else if (/^https?:/i.test(src) && s.enabled !== false) {
        const r = await net.fetch(src, { headers: { 'User-Agent': 'Mozilla/5.0' }, credentials: 'omit', referrerPolicy: 'no-referrer' }); if (r.ok) { type = r.headers.get('content-type') || ''; bytes = Buffer.from(await r.arrayBuffer()); }
      }
    } catch {}
    if (!bytes || bytes.length > 5e6) { repl.set(src, ''); continue; }
    let ok = bytes.length < 2500; // Zähl-Pixel und winzige Symbole
    if (!ok) { try { const r = await classifyBytes(bytes, type); ok = r.ok && verdictOf(r.scores) !== 'bad'; if (!ok && !r.ok) ok = !strict; } catch { ok = false; } }
    if (ok) { shown++; repl.set(src, `data:${/^image\//.test(type) ? type.split(';')[0] : 'image/png'};base64,${bytes.toString('base64')}`); }
    else { hidden++; repl.set(src, ''); }
  }
  const PH = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="40"><rect width="160" height="40" rx="8" fill="#f6ead2"/><text x="80" y="25" font-family="sans-serif" font-size="12" fill="#8a7a5f" text-anchor="middle">Bild ausgeblendet</text></svg>').toString('base64');
  html = html.replace(/(<img[^>]+src\s*=\s*["'])([^"']+)(["'])/gi, (m, a, src, b) => a + (repl.get(src) || PH) + b);
  html = html.replace(/url\(\s*["']?https?:[^)]*\)/gi, 'none');
  return { html, shown, hidden };
}
ipcMain.handle('mail', async (e, cmd, arg) => {
  if (!(e.sender.getURL() || '').startsWith('lumen://app/mail')) return null;
  mailLoad(); arg = arg || {};
  const strict = s.strictness === 'strict' || riskNow(0);
  const sauber = m => !(s.enabled !== false && textfilter.bad((m.subject || '') + ' ' + (m.from.name || '') + ' ' + (m.vorschau || ''), strict));
  try {
    if (cmd === 'adressen') return ktAdressen();
    if (cmd === 'vorlage') { const q = pageQ.mail || ''; pageQ.mail = ''; return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(q) ? q : ''; }
    if (cmd === 'konten') return mailLoad().konten.map(k => ({ id: k.id, user: k.user, aliase: k.aliase || [], name: k.name || '', titel: mailKurz(k), farbe: k.farbe, sym: MAIL_SYMBOLE.includes(k.sym) ? k.sym : 'buchstaben', ok: !!mailKonto(k.id), ungelesen: mailProKonto[k.id] || 0 }));
    if (cmd === 'preset') { const d = String(arg.user || arg || '').split('@')[1] || ''; const p = MAIL_PRESETS[d.toLowerCase()]; return p ? { imapHost: p[0], imapPort: p[1], smtpHost: p[2], smtpPort: p[3] } : null; }
    if (cmd === 'setKonto' && arg.user && arg.pass) {
      if (!safeStorage.isEncryptionAvailable()) return { ok: false, error: 'Verschlüsselung nicht verfügbar.' };
      const k = { name: String(arg.name || '').slice(0, 80), user: String(arg.user).trim(), imapHost: String(arg.imapHost || '').trim(), imapPort: +arg.imapPort || 993, smtpHost: String(arg.smtpHost || '').trim(), smtpPort: +arg.smtpPort || 587 };
      if (!k.user.includes('@')) return { ok: false, error: 'Bitte die ganze E-Mail-Adresse eingeben.' };
      const alt = mailAcc.konten.find(x => x.user.toLowerCase() === k.user.toLowerCase());
      const pass = String(arg.pass).trim();
      let t; try { t = await mailM().test({ ...k, pass }); } catch (err) { return { ok: false, error: mailErr(err, k.user) }; }
      const id = alt ? alt.id : 'k' + Date.now().toString(36);
      const neu = { ...(alt || {}), ...k, id, farbe: (alt && alt.farbe) || MAIL_FARBEN.find(f => !mailAcc.konten.some(x => x.farbe === f)) || MAIL_FARBEN[mailAcc.konten.length % MAIL_FARBEN.length], imapUser: t && t.imapUser && t.imapUser !== k.user ? t.imapUser : undefined, pass: safeStorage.encryptString(pass).toString('base64') };
      mailAcc.konten = alt ? mailAcc.konten.map(x => x.id === id ? neu : x) : [...mailAcc.konten, neu];
      mailSpeichern(); mailM().schliessen(id); setTimeout(mailPruefen, 500);
      return { ok: true, id };
    }
    // Weitere Adressen desselben Kontos (z. B. iCloud-Aliase): gleiche Anmeldung, kein Passwort nötig (Wunsch 18.12.)
    if (cmd === 'alias' && arg.id) {
      const a = String(arg.adresse || '').trim().toLowerCase();
      if (!arg.weg && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a)) return { ok: false, error: 'Bitte eine ganze E-Mail-Adresse eingeben.' };
      mailAcc.konten = mailAcc.konten.map(x => { if (x.id !== arg.id) return x; const l = (x.aliase || []).filter(y => y !== a); return { ...x, aliase: arg.weg ? l : (a === x.user.toLowerCase() ? l : [...l, a]) }; });
      mailSpeichern(); return { ok: true };
    }
    // Farbe und Symbol je Konto, damit man die Konten klar unterscheidet (Wunsch 19.12.)
    if (cmd === 'aussehen' && arg.id) { mailAcc.konten = mailAcc.konten.map(x => x.id === arg.id ? { ...x, ...(MAIL_FARBEN.includes(arg.farbe) ? { farbe: arg.farbe } : {}), ...(MAIL_SYMBOLE.includes(arg.sym) ? { sym: arg.sym } : {}) } : x); mailSpeichern(); return true; }
    // Eigene Ordner je Konto (für «Weitere Ordner»): { kontoId: [{ path, name }] }
    if (cmd === 'ordner') { const out = {}; await Promise.all(mailKonten().map(async k => { try { out[k.id] = await mailM().eigeneOrdner(k); } catch { out[k.id] = []; } })); return out; }
    if (cmd === 'umbenennen' && arg.id) { mailAcc.konten = mailAcc.konten.map(x => x.id === arg.id ? { ...x, titel: String(arg.titel || '').slice(0, 40) } : x); mailSpeichern(); return true; }
    if (cmd === 'abmelden' && arg.id) {
      mailAcc.konten = mailAcc.konten.filter(x => x.id !== arg.id); mailSpeichern(); mailM().schliessen(arg.id);
      const c = mailCacheLesen(); for (const key of Object.keys(c)) if (key.startsWith(arg.id + '|')) delete c[key]; mailCacheSchreiben('_', []);
      delete mailProKonto[arg.id]; setTimeout(mailPruefen, 300); return true;
    }
    if (cmd === 'liste') {
      // konto: id oder 'alle'; fach: 'INBOX' | 'drafts' | 'sent' | 'trash' | 'o:<Ordnerpfad>'. cache: true = sofort die gemerkte Liste
      const konten = arg.konto === 'alle' || !arg.konto ? mailKonten() : [mailKonto(arg.konto)].filter(Boolean);
      if (!konten.length) return { ok: false, error: 'Kein Mail-Konto eingerichtet.' };
      const fach = ['sent', 'trash', 'drafts'].includes(arg.fach) || (typeof arg.fach === 'string' && arg.fach.startsWith('o:') && arg.konto !== 'alle' && arg.fach.length < 300) ? arg.fach : 'INBOX';
      const key = (arg.konto || 'alle') + '|' + fach;
      if (arg.cache) return { ok: true, list: (mailCacheLesen()[key] || []), cache: true };
      let gefiltert = 0; const fehler = []; let out = [];
      await Promise.all(konten.map(async k => {
        try {
          const ordner = await mailM().ordnerFuer(k, fach); if (!ordner) return;
          const l = await mailM().list(k, ordner, 60);
          for (const m of l) { if (!sauber(m)) { gefiltert++; continue; }
            out.push({ konto: k.id, ordner, uid: m.uid, subject: m.subject, von: m.from.name || m.from.address || '', adresse: m.from.address || '', an: m.to, date: m.date, seen: m.seen, werbung: m.werbung || m.spam, vorschau: m.vorschau || '' }); }
        } catch (err) { fehler.push(mailErr(err, k.user)); }
      }));
      out.sort((x, y) => new Date(y.date) - new Date(x.date));
      if (!fehler.length || out.length) mailCacheSchreiben(key, out);
      return { ok: true, list: out, gefiltert, fehler };
    }
    const k = mailKonto(arg.konto) || mailKonten()[0];
    if (!k) return { ok: false, error: 'Kein Mail-Konto eingerichtet.' };
    if (cmd === 'lesen' && arg.uid) {
      // Erst beim Öffnen prüft Lumen Text und Bilder genau (Wunsch 18.12.: die Liste soll schnell da sein)
      const m = await mailM().get(k, arg.ordner || 'INBOX', arg.uid); if (!m) return { ok: false, error: 'Nicht gefunden.' };
      setTimeout(mailPruefen, 1500); // Zähler nachführen
      if (s.enabled !== false && textfilter.bad(m.subject + ' ' + (m.text || '').slice(0, 20000), strict)) { stats.pages++; countDay('pages'); noteBlocked('text', ''); return { ok: true, gesperrt: true, subject: '' }; }
      const c = m.html ? await mailCleanHtml(m) : { html: '', shown: 0, hidden: 0 };
      if (c.hidden) { stats.images += c.hidden; countDay('images'); }
      const links = []; const seen = new Set();
      for (const x of (m.html || '').matchAll(/<a\b[^>]*href\s*=\s*["'](https?:[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
        const t = x[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 80); if (seen.has(x[1]) || links.length >= 25) continue; seen.add(x[1]);
        let h = ''; try { h = new URL(x[1]).hostname.replace(/^www\./, ''); } catch { continue; } links.push({ url: x[1], text: t || h, host: h });
      }
      for (const x of (m.html ? [] : (m.text || '').matchAll(/https?:\/\/[^\s<>"']+/g))) { if (links.length < 25 && !seen.has(x[0])) { seen.add(x[0]); let h = ''; try { h = new URL(x[0]).hostname; } catch { continue; } links.push({ url: x[0], text: h, host: h }); } }
      return { ok: true, links, subject: m.subject, from: m.from, fromAddr: m.fromAddr, to: m.to, toAddr: m.toAddr || '', date: m.date, html: c.html, text: m.text || '', hidden: c.hidden, shown: c.shown, messageId: m.messageId, references: m.references, konto: k.id, kontoUser: k.user };
    }
    if (cmd === 'loeschen' && arg.uid) { await mailM().loeschen(k, arg.ordner || 'INBOX', arg.uid); setTimeout(mailPruefen, 1500); return { ok: true }; }
    if (cmd === 'senden' && arg.to) {
      const von = [k.user, ...(k.aliase || [])].find(x => x.toLowerCase() === String(arg.von || '').toLowerCase()) || k.user;
      await mailM().send(k, { von, to: String(arg.to).slice(0, 500), subject: String(arg.subject || '').slice(0, 300), text: String(arg.text || '').slice(0, 200000), inReplyTo: arg.inReplyTo, references: arg.references });
      if (arg.entwurf && arg.entwurf.uid) mailM().entwurfWeg(k, String(arg.entwurf.ordner || ''), +arg.entwurf.uid).catch(() => {});
      return { ok: true };
    }
    if (cmd === 'entwurf') {
      const von = [k.user, ...(k.aliase || [])].find(x => x.toLowerCase() === String(arg.von || '').toLowerCase()) || k.user;
      try { await mailM().entwurfSichern(k, { von, to: String(arg.to || '').slice(0, 500), subject: String(arg.subject || '').slice(0, 300), text: String(arg.text || '').slice(0, 200000), alt: arg.alt && arg.alt.uid ? { ordner: String(arg.alt.ordner || ''), uid: +arg.alt.uid } : null }); }
      catch (err) { if (err && err.keinOrdner) return { ok: false, error: err.message }; throw err; }
      return { ok: true };
    }
  } catch (err) { return { ok: false, error: mailErr(err, arg && mailKonto(arg.konto) ? mailKonto(arg.konto).user : '') }; }
  return null;
});

function openDiary() { diaryWin = innerPage('tagebuch'); }
let diaryTimer = null;
function scheduleDiaryReminders() {
  clearInterval(diaryTimer);
  const cfg = (diaryLoad().config || {});
  const fired = {};
  diaryTimer = setInterval(() => {
    const now = new Date(), hm = now.toTimeString().slice(0, 5), day = now.toDateString();
    for (const [key, time, title, body] of [
      ['m', cfg.morning ?? '07:00', 'Guten Morgen', 'Zeit für deine Morgenroutine und die Ziele für heute.'],
      ['a', cfg.evening ?? '21:30', 'Abendreflexion', 'Wie war dein Tag? Nimm dir ein paar Minuten für dein Tagebuch.'],
      ['e', '15:00', 'Wann endet dein Tag heute?', 'Kurz festlegen, ab wann du den Tag im Tagebuch abschliesst. Standard: ' + (cfg.abschlussAb || '21:00') + ' Uhr.'],
      ['w', now.getDay() === 0 ? (cfg.weekReview ?? '18:00') : '', 'Wochenrückblick', 'Nimm dir fünf Minuten: Was war gut, wofür bist du dankbar, was nimmst du dir vor?']]) {
      if (time && hm === time && fired[key] !== day) {
        fired[key] = day;
        if (Notification.isSupported()) { const n = new Notification({ title, body }); n.on('click', openDiary); n.show(); }
      }
    }
  }, 20000);
}

function openSettings(abschnitt) { settingsWin = innerPage('settings', typeof abschnitt === 'string' && /^s-[a-z]+$/.test(abschnitt) ? '#' + abschnitt : ''); }

const LIST_KEYS = ['allowlist', 'blocklist', 'focusSites'];
const BOOL_KEYS = ['zuhauseSchutz', 'vpnSperren', 'fremdeBrowserSperren', 'youtubeRuhig', 'shopMode', 'riskLearning', 'enabled', 'blockDomains', 'blockExtended', 'blockKeywords', 'safeSearch', 'imageFilter', 'videoFilter', 'textFilter', 'systemWide', 'focusGuard'];
function normDomain(d) {
  d = String(d || '').trim().toLowerCase();
  try { if (d.includes('://')) d = new URL(d).hostname; } catch { return ''; }
  d = d.replace(/^\*\./, '').replace(/^www\./, '').replace(/\/.*$/, '');
  return /^[a-z0-9.-]+\.[a-z0-9-]+$/.test(d) ? d : '';
}

ipcMain.handle('settings', async (e, cmd, arg) => {
  const wc = e.sender;
  switch (cmd) {
    case 'get': return { ...publicSettings(), unlocked: isUnlocked(wc), usage: usageInfo(), erkannt: (settings.readUsage().erkannt || []).slice(0, 8), festplatte: festplatteVerschluesselt() };
    case 'openFileVault': // harmlos: öffnet nur die Systemeinstellungen (auch im Einrichtungs-Assistenten)
      if (process.platform === 'darwin') shell.openExternal('x-apple.systempreferences:com.apple.preference.security?FileVault');
      else if (plattform.WIN) shell.openExternal('ms-settings:deviceencryption');
      return { ok: true };
    case 'unlock': {
      const r = await settings.checkPinAsync(s, arg);
      const ok = r === true;
      if (ok) unlockedUntil.set(wc.id, Date.now() + 10 * 60000);
      else await new Promise(r => setTimeout(r, 1500));
      return pinFehler(r) ? { ok, error: pinFehler(r) } : { ok };
    }
    case 'lock': unlockedUntil.delete(wc.id); return { ok: true };
    case 'report': { if (!isUnlocked(wc)) return { ok: false }; const r = weekReport(); const p = riskProfile(); return { ok: true, report: r, text: i18n.t(reportText(r)), risk: describeSlots(p) }; }
    case 'apps': {
      if (!isUnlocked(wc)) return { ok: false };
      return { ok: true, apps: plattform.WIN ? await listWinApps() : await listMacApps() };
    }
    case 'remoteSetup': {
      if (!isUnlocked(wc)) return { ok: false, error: 'Gesperrt' };
      if (!plattform.SCHUTZ || !settings.isProtected() || !settings.daemonInstalled()) return { ok: false, error: 'Dafür muss zuerst der geschützte Modus eingerichtet sein.' };
      const key = crypto.randomBytes(20);
      try { await settings.saveRemoteKey(key.toString('hex')); } catch (err) { return { ok: false, error: 'Nicht eingerichtet: ' + err.message }; }
      const b32 = totp.base32(key);
      return { ok: true, begleiter: `${begleiter.BASE}#k=${b32}&n=${encodeURIComponent(begleiterName())}`, uri: `otpauth://totp/Lumen:Freigabe?secret=${b32}&issuer=Lumen&algorithm=SHA1&digits=6&period=30`, key: b32.match(/.{1,4}/g).join(' ') };
    }
    case 'begleiterLink': { // bestehenden Schlüssel nochmals als Begleiter-QR zeigen (Code-App bleibt gültig)
      if (!isUnlocked(wc)) return { ok: false, error: 'Gesperrt' };
      if (!fs.existsSync(settings.REMOTE_KEY)) return { ok: false, error: 'Zuerst die Freigabe-Codes einrichten.' };
      try { const key = await settings.readRemoteKey(); const b32 = totp.base32(key); return { ok: true, begleiter: `${begleiter.BASE}#k=${b32}&n=${encodeURIComponent(begleiterName())}`, key: b32.match(/.{1,4}/g).join(' ') }; }
      catch (err) { return { ok: false, error: /abgebrochen/.test(err.message) ? 'Abgebrochen.' : 'Nicht möglich: ' + err.message }; }
    }
    case 'remoteRemove': {
      if (!isUnlocked(wc)) return { ok: false, error: 'Gesperrt' };
      try { await settings.removeRemoteKey(); } catch (err) { return { ok: false, error: err.message }; }
      return { ok: true };
    }
    case 'removalGet': return removalInfo();
    case 'removalStart': case 'removalCancel': case 'removalSend': case 'removalCode': {
      const info = removalInfo();
      if (!info.protected || !info.inbox) return { ok: false, error: 'Der Schutz vor dem Entfernen ist auf diesem Mac nicht eingerichtet.' };
      if (!info.watcher) return { ok: false, error: 'Der Lumen-Wächter antwortet gerade nicht. Bitte in einer Minute nochmals versuchen.' };
      try {
        if (cmd === 'removalStart') { removalJob({ cmd: 'start' }); await removalWait(st => st && st.status); }
        if (cmd === 'removalCancel') { removalJob({ cmd: 'abbrechen' }); await removalWait(st => !st); }
        if (cmd === 'removalSend') {
          const st = info.state; if (!st || st.status !== 'wartet' && st.status !== 'gesendet') return { ok: false, error: 'Kein Antrag offen.' };
          if (st.status === 'wartet' && Date.now() < st.readyAt) return { ok: false, error: 'Die Bedenkzeit ist noch nicht vorbei.' };
          if (st.status === 'wartet') { removalJob({ cmd: 'senden' }); await removalWait(x => x && x.status === 'gesendet'); }
          const text = removalText(info.codes);
          if (arg === 'copy') clipboard.writeText(text);
          else if (info.email) shell.openExternal(`mailto:${encodeURIComponent(info.email)}?subject=${encodeURIComponent(i18n.t('Lumen: Antrag zum Entfernen'))}&body=${encodeURIComponent(i18n.t(text))}`);
          else clipboard.writeText(text);
        }
        if (cmd === 'removalCode') {
          const before = (info.state && info.state.antwort && info.state.antwort.at) || 0;
          removalJob({ cmd: 'code', code: String(arg || '').replace(/\D/g, '').slice(0, 6) });
          const st = await removalWait(x => !x || x.status === 'bestaetigt' || (x.antwort && x.antwort.at > before));
          if (st && st.antwort && st.antwort.ergebnis === 'falsch') return { ok: false, error: 'Dieser Code stimmt nicht oder ist abgelaufen.' };
          if (st && st.antwort && st.antwort.ergebnis === 'zuviele') return { ok: false, error: 'Zu viele falsche Codes. Bitte in einer Stunde nochmals.' };
        }
      } catch (err) { return { ok: false, error: 'Nicht möglich: ' + err.message }; }
      return { ok: true, ...removalInfo() };
    }
    case 'openScreenTime': if (!isUnlocked(wc)) return { ok: false }; shell.openExternal('x-apple.systempreferences:com.apple.Screen-Time-Settings.extension'); return { ok: true };
    case 'sendReport': if (!isUnlocked(wc)) return { ok: false }; return { ok: await sendReport(true) };
    case 'webapps': { // Vertrauensperson: gängige Web-Apps hinzufügen oder entfernen (Wunsch 18.12.)
      if (!isUnlocked(wc) || !arg) return { ok: false };
      const fehler = [];
      for (const k of (Array.isArray(arg.an) ? arg.an : []).slice(0, 30)) { const r = await webAppNeu({ k: String(k) }, true); if (!r.ok && !/schon da/.test(r.fehler || '')) fehler.push(r.fehler); }
      for (const id of (Array.isArray(arg.weg) ? arg.weg : [])) webAppWeg(String(id));
      waGeaendert(); broadcast('settings-changed', publicSettings());
      return { ok: !fehler.length, fehler: fehler[0] || '' };
    }
    case 'save': {
      if (!isUnlocked(wc)) return { ok: false, error: 'Gesperrt' };
      const next = { ...s };
      const p = arg.patch || {};
      for (const k of BOOL_KEYS) if (k in p) next[k] = !!p[k];
      if (p.strictness === 'strict' || p.strictness === 'normal') next.strictness = p.strictness;
      for (const k of LIST_KEYS) if (Array.isArray(p[k])) next[k] = [...new Set(p[k].map(normDomain).filter(Boolean))];
      if (Array.isArray(p.blockedApps)) next.blockedApps = [...new Set(p.blockedApps.map(a => String(a).trim().replace(/\.app$/i, '')).filter(Boolean))];
      if (Array.isArray(p.appAusnahmen)) next.appAusnahmen = [...new Set(p.appAusnahmen.map(a => String(a).trim().replace(/\.(app|exe)$/i, '').slice(0, 80)).filter(Boolean))].slice(0, 50);
      if (Array.isArray(p.appLimits)) next.appLimits = p.appLimits.filter(l => l && l.app).map(l => ({ app: String(l.app).trim().replace(/\.app$/i, ''), minutes: Math.max(0, Math.round(+l.minutes || 0)) }));
      for (const k of ['focusMinutes', 'focusLongMinutes']) if (k in p) next[k] = Math.max(0, Math.min(600, Math.round(+p[k] || 0)));
      if ('browserMinutes' in p) next.browserMinutes = Math.max(0, Math.round(+p.browserMinutes || 0));
      for (const k of ['quietFrom', 'quietTo', 'eveningFrom', 'eveningTo']) if (k in p) next[k] = /^\d{1,2}:\d{2}$/.test(p[k]) ? p[k] : '';
      if ('reportEmail' in p) next.reportEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(p.reportEmail).trim()) ? String(p.reportEmail).trim() : '';
      if ('reportDay' in p) next.reportDay = Math.max(0, Math.min(6, Math.round(+p.reportDay || 0)));
      if (Array.isArray(p.messenger)) next.messenger = [...new Set(p.messenger.filter(m => MESSENGER.includes(m)))];
      if ('telegramNurKontakte' in p) next.telegramNurKontakte = !!p.telegramNurKontakte;
      if (p.dienstRegeln && typeof p.dienstRegeln === 'object') next.dienstRegeln = dienste.regelnSaeubern(p.dienstRegeln);
      if (p.modus === 'glaube' || p.modus === 'kampf') next.modus = p.modus;
      if (p.setupDone) next.setupDone = true;
      let final = next;
      if (typeof arg.newPin === 'string') {
        if (arg.newPin && arg.newPin.length < 4) return { ok: false, error: 'Das Passwort braucht mindestens 4 Zeichen.' };
        final = settings.withPin(next, arg.newPin);
      }
      try { await settings.save(final); } catch (err) { return { ok: false, error: 'Nicht gespeichert: ' + err.message }; }
      noteSettingsChange(s, final);
      s = settings.load();
      if (typeof arg.newPin === 'string' && arg.newPin) unlockedUntil.set(wc.id, Date.now() + 10 * 60000);
      cache.clear();
      broadcast('settings-changed', publicSettings());
      checkTime(); try { layout(); } catch {}
      lookBroadcast(); try { nachrHintergrund(); } catch {}
      return { ok: true };
    }
    case 'protect': {
      if (!isUnlocked(wc)) return { ok: false, error: 'Gesperrt' };
      if (!plattform.SCHUTZ) return { ok: false, error: 'Nur auf dem Mac und unter Windows möglich.' };
      if (!s.pinHash) return { ok: false, error: 'Bitte zuerst ein Passwort festlegen.' };
      const appPath = plattform.appAusExe(process.execPath);
      if (!plattform.amRichtigenOrt(appPath)) return { ok: false, error: plattform.WIN ? 'Bitte Lumen zuerst mit dem Installationsprogramm (Lumen-Windows-Setup.exe) installieren.' : 'Bitte Lumen zuerst in den Ordner „Programme" verschieben.' };
      try { await settings.protect(s, appPath); } catch (err) { return { ok: false, error: 'Nicht eingerichtet: ' + err.message }; }
      s = settings.load();
      return { ok: true };
    }
    case 'unprotect': {
      if (!isUnlocked(wc)) return { ok: false, error: 'Gesperrt' };
      try { await settings.unprotect(); } catch (err) { return { ok: false, error: err.message }; }
      s = settings.load();
      return { ok: true };
    }
  }
});

// ---------- Darstellung (persönlich, ohne Passwort): Abendmodus, Schrift, Animationen, Startbild, Sprache ----------
const LOOK_DEFAULT = { ausrichtung: 'katholisch', thema: 'creme', stil: 'warm', startklang: true, farbe: 'gold', dichte: 'normal', glas: false, illu: true, uhr: 'digital', abend: 'auto', abendAb: '20:00', schrift: 'normal', kontrast: false, anim: true, bild: '', sprache: 'de', wischen: true };
const LOOK_BILDER = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'ui', 'bilder', 'liste.json'), 'utf8')); } catch { return []; } })();
let lookCache = null;
// Vorname für den Gruss: selbst eingetragen, sonst aus dem Mac-Benutzerkonto (vollständiger Name)
let nameAuto = null;
function macVorname() {
  if (nameAuto !== null) return nameAuto;
  nameAuto = '';
  try { if (process.platform === 'darwin') nameAuto = String(require('child_process').execFileSync('/usr/bin/id', ['-F'], { timeout: 2000 })).trim().split(/\s+/)[0] || ''; } catch {}
  // Windows: Kontoname, wenn er wie ein Vorname aussieht (z. B. «Anna», nicht «anna.m» oder «PC-Nutzer»)
  if (plattform.WIN) { const u = (() => { try { return os.userInfo().username; } catch { return ''; } })(); nameAuto = /^[A-ZÄÖÜ][a-zäöüéèàç]{1,20}$/.test(u) ? u : ''; }
  if (/^(root|admin|administrator|user|benutzer)$/i.test(nameAuto)) nameAuto = '';
  return nameAuto.slice(0, 30);
}
function lookOut() { const l = lookLoad(); return { ...l, modus: (s && s.modus) || 'kampf', anzeigeName: l.name != null ? l.name : (pfS().available() && pfS().vorname()) || macVorname(), bilder: LOOK_BILDER }; }
function lookBroadcast() { const out = lookOut(); for (const w of require('electron').webContents.getAllWebContents()) if (!w.isDestroyed() && w.getURL().startsWith('lumen://app/')) w.send('look-changed', out); return out; }
function lookLoad() {
  if (!lookCache) {
    let gespeichert = {};
    try { gespeichert = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'darstellung.json'), 'utf8')); } catch {}
    lookCache = { ...LOOK_DEFAULT, ...gespeichert };
    // Sprache: beim ersten Start die des Systems (bestehende Installationen bleiben Deutsch)
    if (!gespeichert.sprache) lookCache.sprache = Object.keys(gespeichert).length ? 'de' : i18n.systemSprache(app);
  }
  return lookCache;
}
// Übernimmt nur gültige Werte aus arg (Darstellungsseite, Assistent, Abgleich zwischen Geräten)
function lookPruefen(l, arg) {
  if (['auto', 'immer', 'aus'].includes(arg.abend)) l.abend = arg.abend;
  if (/^\d{1,2}:\d{2}$/.test(arg.abendAb || '')) l.abendAb = arg.abendAb;
  if (['normal', 'gross', 'sehrgross', 'riesig', 'maximal'].includes(arg.schrift)) l.schrift = arg.schrift;
  if ('kontrast' in arg) l.kontrast = arg.kontrast === true || arg.kontrast === 'an';
  if (['digital', 'analog', 'aus'].includes(arg.uhr)) l.uhr = arg.uhr;
  if (typeof arg.name === 'string') l.name = arg.name.replace(/[<>\n\r]/g, '').trim().slice(0, 30);
  if ('anim' in arg) l.anim = !!arg.anim;
  if ('wischen' in arg) l.wischen = !!arg.wischen;
  if (arg.bild === '' || LOOK_BILDER.includes(arg.bild)) l.bild = arg.bild;
  if (['de', 'fr', 'it', 'en'].includes(arg.sprache)) l.sprache = arg.sprache;
  if (['gold', 'salbei', 'himmelblau', 'weinrot', 'kirchenjahr'].includes(arg.farbe)) l.farbe = arg.farbe;
  if (['normal', 'kompakt', 'luftig'].includes(arg.dichte)) l.dichte = arg.dichte;
  if ('glas' in arg) l.glas = !!arg.glas;
  if (Number.isFinite(+arg.glasStaerke) && arg.glasStaerke !== null && arg.glasStaerke !== '') l.glasStaerke = Math.max(0, Math.min(100, Math.round(+arg.glasStaerke)));
  if ('illu' in arg) l.illu = !!arg.illu;
  if ('bildKlar' in arg) l.bildKlar = !!arg.bildKlar;
  if ('startklang' in arg) l.startklang = !!arg.startklang;
  if ('sekunden' in arg) l.sekunden = !!arg.sekunden;
  if (['warm', 'ruhig'].includes(arg.stil)) l.stil = arg.stil;
  if (['creme', 'weiss', 'dunkel', 'system'].includes(arg.thema)) l.thema = arg.thema;
  if (['katholisch', 'christlich', 'ohne'].includes(arg.ausrichtung)) l.ausrichtung = arg.ausrichtung;
  if (arg.jahresheiliger && /^\d{4}$/.test(String(arg.jahresheiliger.jahr)) && /^[a-z0-9]{2,20}$/.test(arg.jahresheiliger.id || '')) l.jahresheiliger = { jahr: +arg.jahresheiliger.jahr, id: arg.jahresheiliger.id };
  if (arg.novene && /^[a-z0-9]{2,20}$/.test(arg.novene.id || '') && /^\d{4}$/.test(String(arg.novene.jahr)) && Array.isArray(arg.novene.tage)) l.novene = { id: arg.novene.id, jahr: +arg.novene.jahr, tage: arg.novene.tage.filter(n => Number.isInteger(n) && n >= 1 && n <= 9).slice(0, 9) };
  if (arg.patron === '' || /^[a-z0-9]{2,20}$/.test(arg.patron || '')) l.patron = arg.patron;
  return l;
}
ipcMain.handle('look', (e, cmd, arg) => {
  const url = e.sender.getURL() || '';
  if (!url.startsWith('lumen://app/')) return null;
  if (cmd === 'get') return lookOut();
  if (cmd === 'set' && arg && url.startsWith('lumen://app/wizard')) arg = { ...(typeof arg.name === 'string' ? { name: arg.name } : {}), ...(arg.ausrichtung ? { ausrichtung: arg.ausrichtung } : {}), ...(arg.sprache ? { sprache: arg.sprache } : {}) };
  if (cmd === 'set' && arg && url.startsWith('lumen://app/patron')) arg = { patron: arg.patron, ...(arg.jahresheiliger ? { jahresheiliger: arg.jahresheiliger } : {}), ...(arg.novene ? { novene: arg.novene } : {}) };
  if (cmd === 'set' && arg && (url.startsWith('lumen://app/darstellung') || url.startsWith('lumen://app/wizard') || url.startsWith('lumen://app/patron'))) {
    const l = lookPruefen({ ...lookLoad() }, arg);
    const neueSprache = l.sprache !== i18n.sprache();
    lookCache = l;
    try { fs.writeFileSync(path.join(app.getPath('userData'), 'darstellung.json'), JSON.stringify(l)); } catch {}
    if (neueSprache) { spracheWechseln(l.sprache); return lookOut(); }
    return lookBroadcast();
  }
  return null;
});

// Sprache wechseln: Wörterbuch laden, Menü neu bauen, alle Lumen-Seiten neu laden
function spracheWechseln(l) {
  i18n.setzen(l);
  progCache = null; wegeAr = null; kwCache = null;
  try { buildMenu(); } catch {}
  for (const w of require('electron').webContents.getAllWebContents()) {
    if (w.isDestroyed()) continue;
    const u = w.getURL();
    if (u.startsWith('lumen://app/') && !u.startsWith('lumen://app/classifier')) w.reloadIgnoringCache();
    else if (/^https?:/.test(u)) w.send('lumen-sprache', l);
  }
}

function broadcast(ch, data) {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(ch, data);
}

// ---------- Zeitlimit und Sperrzeit ----------
function usageInfo() {
  const u = settings.readUsage();
  const used = u.date === new Date().toLocaleDateString('sv-SE') ? Math.round((u.browser || 0) / 60) : 0;
  return { used, limit: s.browserMinutes || 0 };
}
function hm(x) { const r = /^(\d{1,2}):(\d{2})$/.exec(x || ''); return r ? (+r[1]) * 60 + (+r[2]) : null; }
function inWindow(from, to, d = new Date()) {
  const f = hm(from), t = hm(to);
  if (f === null || t === null || f === t) return false;
  const c = d.getHours() * 60 + d.getMinutes();
  return f < t ? c >= f && c < t : c >= f || c < t;
}
// Abend-Abschaltung: abends nur noch Tagebuch, Bibel und kirchliche Seiten
const inEvening = () => !!s.eveningFrom && inWindow(s.eveningFrom, s.eveningTo || '06:00');
function eveningAllowed(url) {
  let host = ''; try { host = new URL(url).hostname; } catch { return true; }
  if (hostIn(host, CHURCH_SITES) || hostIn(host, s.allowlist || [])) return true;
  return false;
}

// ---------- Wochenbericht (nur Zahlen, das Tagebuch bleibt privat) ----------
let berichtFile = null, bericht = null;
function berichtLoad() {
  if (bericht) return bericht;
  berichtFile = path.join(app.getPath('userData'), 'bericht.json');
  try { bericht = JSON.parse(fs.readFileSync(berichtFile, 'utf8')); } catch { bericht = {}; }
  bericht.days ||= {}; return bericht;
}
let berichtT = null;
function berichtSave() { clearTimeout(berichtT); berichtT = setTimeout(() => { try { fs.writeFileSync(berichtFile, JSON.stringify(bericht)); } catch {} }, 2000); }
function countDay(key, n = 1) {
  const b = berichtLoad(), k = todayStr(); b.days[k] ||= {}; b.days[k][key] = (b.days[k][key] || 0) + n; berichtSave();
  if (key === 'pages') meldungAuftrag({ cmd: 'sperre' }); // der Wächter zählt und meldet erst mehrere Sperren in kurzer Zeit
}
// Für den Wochenbericht: wurde der Schutz gelockert? (nur Zahlen, keine Inhalte)
function noteSettingsChange(a, b) {
  const looser = ['zuhauseSchutz', 'vpnSperren', 'fremdeBrowserSperren', 'enabled', 'imageFilter', 'textFilter', 'videoFilter', 'safeSearch', 'blockDomains', 'focusGuard', 'riskLearning', 'youtubeRuhig'].some(k => a[k] && !b[k]) || (a.shopMode === false && b.shopMode !== false) ||
    (b.allowlist || []).length > (a.allowlist || []).length || (b.appAusnahmen || []).length > (a.appAusnahmen || []).length || (b.blockedApps || []).length < (a.blockedApps || []).length ||
    (a.browserMinutes > 0 && (!b.browserMinutes || b.browserMinutes > a.browserMinutes)) || (a.strictness === 'strict' && b.strictness !== 'strict') ||
    (a.telegramNurKontakte !== false && b.telegramNurKontakte === false) || dienste.lockerer(a, b) || (a.modus !== 'glaube' && b.modus === 'glaube') || (b.appLimits || []).some(l => { const o = (a.appLimits || []).find(x => x.app === l.app); return o && l.minutes > o.minutes; });
  countDay('aenderungen'); if (looser) countDay('gelockert');
}
// Ist die Festplatte verschlüsselt (FileVault bzw. BitLocker)? true, false oder null (unbekannt). Das Tagebuch ist zusätzlich
// verschlüsselt (lib/tresor.js); FileVault schützt alle übrigen Daten, falls der Mac verloren geht.
let fvCache = { t: 0, an: null };
function festplatteVerschluesselt() {
  if (Date.now() - fvCache.t < 60000) return fvCache.an;
  fvCache.t = Date.now();
  if (process.platform === 'darwin') {
    try { const out = String(require('child_process').execFileSync('/usr/bin/fdesetup', ['status'], { timeout: 3000 })); fvCache.an = /FileVault is On/i.test(out) ? true : /FileVault is Off/i.test(out) ? false : null; } catch { fvCache.an = null; }
  } else if (plattform.WIN) { const u = settings.readUsage(); fvCache.an = typeof u.bitlocker === 'boolean' ? u.bitlocker : null; } // vom Wächter (braucht Adminrechte)
  else fvCache.an = null;
  return fvCache.an;
}
// Wächter-Herzschlag: der Dienst schreibt alle 5 s usage.json; bleibt das aus, ist er nicht aktiv
function watcherAlive() { const u = settings.readUsage(); return !!u.updated && Date.now() - u.updated < 3 * 60000; }
function watcherTick() {
  if (!plattform.SCHUTZ || !settings.isProtected()) return;
  if (!settings.daemonInstalled() || !watcherAlive()) countDay('waechterAus');
}
// ---------- Antrag zum Entfernen (die Prüfung macht allein der Wächter) ----------
const REMOVAL_DIR = settings.SYSTEM_DIR;
function removalEvents() { try { return JSON.parse(fs.readFileSync(path.join(REMOVAL_DIR, 'ereignisse.json'), 'utf8')) || {}; } catch { return {}; } }
function removalState() { try { return JSON.parse(fs.readFileSync(path.join(REMOVAL_DIR, 'entfernen.json'), 'utf8')); } catch { return null; } }
function removalJob(job) {
  const dir = path.join(REMOVAL_DIR, 'antrag');
  fs.writeFileSync(path.join(dir, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}.json`), JSON.stringify(job));
}
const REMOVAL_WAIT = 24 * 3600 * 1000;
// ---------- Sofort-Meldungen an die Vertrauensperson (Abo, Schlüssel und Versand liegen allein beim Wächter) ----------
const MELDUNG_STATUS = path.join(REMOVAL_DIR, 'meldung-status.json');
function meldungBereit() { return plattform.SCHUTZ && !plattform.WIN && settings.isProtected() && settings.daemonInstalled() && fs.existsSync(path.join(REMOVAL_DIR, 'antrag')); }
function meldungStatus() { try { return JSON.parse(fs.readFileSync(MELDUNG_STATUS, 'utf8')) || null; } catch { return null; } }
function meldungAuftrag(job) { if (!meldungBereit()) return; try { removalJob(job); } catch {} }
function meldungBlobAus(text) {
  const t = String(text || '').trim();
  const m = /#(?:.*&)?m=([A-Za-z0-9_-]{60,4000})/.exec(t);
  if (m && (t.startsWith(begleiter.BASE) || t.startsWith('#'))) return m[1];
  return /^[A-Za-z0-9_-]{60,4000}$/.test(t) ? t : null;
}
const MELDUNG_FEHLER = { falsch: 'Dieser Link passt nicht zu diesem Mac. Bitte im Begleiter neu erstellen, der mit diesem Mac verbunden ist.', keinSchluessel: 'Zuerst die Freigabe-Codes einrichten und den Begleiter damit verbinden.', keinWaechter: 'Der Lumen-Wächter antwortet gerade nicht. Bitte in einer Minute nochmals versuchen.', zuviele: 'Zu viele falsche Versuche. Bitte später nochmals.' };
async function meldungKoppeln(blob) {
  if (!meldungBereit()) return { ok: false, error: 'Dafür muss zuerst der geschützte Modus eingerichtet sein.' };
  const a = await settings.waechterFrage({ cmd: 'meldung-abo', blob });
  return a.ergebnis === 'ok' ? { ok: true, geraet: a.g || '' } : { ok: false, error: MELDUNG_FEHLER[a.ergebnis] || 'Nicht möglich.' };
}
let meldungZuletzt = '';
function meldungLinkPruefen(url) { // Link aus dem Begleiter in Lumen geöffnet → Handy der Vertrauensperson verbinden
  if (!String(url).startsWith(begleiter.BASE)) return;
  const blob = meldungBlobAus(url); if (!blob || blob === meldungZuletzt) return; meldungZuletzt = blob;
  meldungKoppeln(blob).then(r => {
    if (!Notification.isSupported()) return;
    new Notification(r.ok ? { title: i18n.t('Sofort-Meldungen verbunden'), body: i18n.t('Das Handy der Vertrauensperson bekommt jetzt Sofort-Meldungen. Eine erste Meldung ist unterwegs.') }
      : { title: i18n.t('Sofort-Meldungen nicht verbunden'), body: i18n.t(r.error) }).show();
  });
}
function meldungInfo() {
  const st = meldungStatus();
  return { bereit: meldungBereit(), waechter: meldungBereit() && watcherAlive(), codes: fs.existsSync(settings.REMOTE_KEY), abos: (st && st.abos) || [], letzte: (st && st.letzte) || 0, schlange: (st && st.schlange) || 0, entfernt: (st && st.entfernt) || 0 };
}
ipcMain.handle('meldung', async (e, cmd, arg) => {
  const wc = e.sender;
  switch (cmd) {
    case 'get': return meldungInfo();
    case 'hilfe': { // Hilfe-Knopf: darf die Person selbst drücken
      if (!meldungBereit()) return { ok: false, error: 'Sofort-Meldungen sind auf diesem Mac nicht eingerichtet.' };
      const a = await settings.waechterFrage({ cmd: 'hilfe' });
      return a.ergebnis === 'ok' ? { ok: true } : a.ergebnis === 'gerade' ? { ok: true, schon: true } : { ok: false, error: a.ergebnis === 'keinAbo' ? 'Die Vertrauensperson hat Sofort-Meldungen noch nicht eingeschaltet.' : MELDUNG_FEHLER[a.ergebnis] || 'Nicht möglich.' };
    }
    case 'test': {
      if (!isUnlocked(wc)) return { ok: false, error: 'Gesperrt' };
      const a = await settings.waechterFrage({ cmd: 'meldung-test' });
      return a.ergebnis === 'ok' || a.ergebnis === 'gerade' ? { ok: true } : { ok: false, error: a.ergebnis === 'keinAbo' ? 'Noch kein Handy verbunden.' : MELDUNG_FEHLER[a.ergebnis] || 'Nicht möglich.' };
    }
    case 'link': {
      if (!isUnlocked(wc)) return { ok: false, error: 'Gesperrt' };
      const blob = meldungBlobAus(arg); if (!blob) return { ok: false, error: 'Das ist kein Link aus dem Lumen Begleiter.' };
      return meldungKoppeln(blob);
    }
    case 'loeschen': {
      if (!isUnlocked(wc) || !arg) return { ok: false, error: 'Gesperrt' };
      const a = await settings.waechterFrage({ cmd: 'meldung-loeschen', abo: String(arg.abo || '').slice(0, 20), pin: String(arg.pin || '').slice(0, 200) });
      if (a.ergebnis !== 'ok') await new Promise(r => setTimeout(r, 1500));
      return a.ergebnis === 'ok' ? { ok: true } : { ok: false, error: a.ergebnis === 'falsch' ? 'Das Passwort stimmt nicht.' : MELDUNG_FEHLER[a.ergebnis] || 'Nicht möglich.' };
    }
  }
  return { ok: false };
});
function removalInfo() {
  const prot = plattform.SCHUTZ && settings.isProtected() && settings.daemonInstalled();
  const st = removalState();
  return { protected: prot, watcher: prot && watcherAlive(), inbox: fs.existsSync(path.join(REMOVAL_DIR, 'antrag')), codes: !!settings.readRemoteCodes(), email: s.reportEmail || '',
    state: st && { status: st.status, seit: st.seit, readyAt: st.seit + REMOVAL_WAIT, gesendetAm: st.gesendetAm || 0, antwort: st.antwort || null }, now: Date.now() };
}
function removalText(codes) {
  return 'Hallo\n\nVor mehr als 24 Stunden habe ich beantragt, Lumen von meinem Mac zu entfernen. Ich habe es mir überlegt und bestätige den Antrag jetzt nochmals.\n\n' +
    (codes ? 'Wenn du einverstanden bist, ruf mich bitte an und nenn mir den aktuellen 6-stelligen Lumen-Code aus deiner Code-App. Er gilt nur etwa eine Minute. '
           : 'Wenn du einverstanden bist, komm bitte vorbei und gib in Lumen unter Einstellungen dein Passwort ein, um den Schutz aufzuheben. ') +
    'Wenn du nicht einverstanden bist, schick einfach nichts. Dann bleibt Lumen, und der Antrag verfällt nach 7 Tagen.\n\nDanke, dass du mich begleitest.' +
    (codes ? `\n\nIm Lumen Begleiter ansehen:\n${begleiter.link('x', begleiter.enc({ n: begleiterName(), t: Date.now() }))}` : '');
}
async function removalWait(test, ms = 9000) { const end = Date.now() + ms; while (Date.now() < end) { await new Promise(r => setTimeout(r, 500)); const st = removalState(); if (test(st)) return st; } return removalState(); }

function weekReport(endKey = todayStr()) {
  const b = berichtLoad(), dd = diaryLoad();
  const r = { from: '', to: endKey, rein: 0, gefallen: 0, offen: 0, notfall: 0, widerstanden: 0, fokus: 0, pages: 0, images: 0, minutes: 0, freigaben: 0, aenderungen: 0, gelockert: 0, waechterAus: 0 };
  const end = new Date(endKey + 'T12:00:00');
  for (let i = 6; i >= 0; i--) {
    const d = new Date(end); d.setDate(d.getDate() - i); const k = todayStr(d);
    if (i === 6) r.from = k;
    const x = dd.days[k] || {}, y = b.days[k] || {};
    if (x.rein === true) { r.rein++; if (x.vorher) r.vorher = (r.vorher || 0) + 1; } else if (x.rein === false) r.gefallen++; else r.offen++;
    r.notfall += (x.notfall || []).length; r.widerstanden += (x.notfall || []).filter(e => e.widerstanden).length;
    r.fokus += (x.fokus || []).length; r.pages += y.pages || 0; r.images += y.images || 0; r.minutes += y.minutes || 0;
    for (const k of ['freigaben', 'aenderungen', 'gelockert', 'waechterAus', 'zuhauseAus', 'verlaufGeloescht', 'verlaufEintraege']) r[k] = (r[k] || 0) + (y[k] || 0);
    r.bewegung = (r.bewegung || 0) + (x.bewegung || []).length; const ev = removalEvents(); r.geloescht = (r.geloescht || 0) + ((ev.geloescht || {})[k] || 0); r.antraege = (r.antraege || 0) + ((ev.antrag || {})[k] || 0);
  }
  r.antrag = removalState();
  r.streak = (() => { let n = 0; const d = new Date(); if (!(dd.days[todayStr(d)] || {}).rein) d.setDate(d.getDate() - 1); while ((dd.days[todayStr(d)] || {}).rein === true) { n++; d.setDate(d.getDate() - 1); } return n; })();
  return r;
}
function reportText(r) {
  const f = k => new Date(k + 'T12:00:00').toLocaleDateString(i18n.locale(), { day: 'numeric', month: 'long' });
  return `Lumen-Wochenbericht vom ${f(r.from)} bis ${f(r.to)}\n\n` +
    (glaube() ? '' : `Tage in Reinheit: ${r.rein} von 7${r.vorher ? ` (davon ${r.vorher} vor Lumen nachgetragen)` : ''} (aktueller Lauf: ${r.streak} Tage)\n` +
    `Gefallen: ${r.gefallen}, nicht eingetragen: ${r.offen}\n` +
    `Notfall-Knopf gedrückt: ${r.notfall}, davon widerstanden: ${r.widerstanden}\n`) +
    `Fokus-Unterbrechungen: ${r.fokus}\n` +
    `Bewegung statt Bildschirm: ${r.bewegung || 0}-mal\n` +
    `Gesperrte Seiten: ${r.pages}, verwischte Bilder: ${r.images}\n` +
    `Surfzeit im Lumen-Browser: ${Math.floor(r.minutes / 60)} Std. ${r.minutes % 60} Min.\n` +
    `Seiten freigegeben (mit deinem Passwort): ${r.freigaben || 0}\n` +
    ((r.verlaufGeloescht || r.verlaufEintraege) ? `Verlauf gelöscht: ${r.verlaufGeloescht || 0}-mal ganz${r.verlaufEintraege ? `, ${r.verlaufEintraege} einzelne Einträge` : ''}\n` : '') +
    `Einstellungen geändert: ${r.aenderungen || 0}${r.gelockert ? `, davon Schutz gelockert: ${r.gelockert}` : ''}\n` +
    (r.geloescht ? `ACHTUNG: Lumen wurde ${r.geloescht}-mal gelöscht und vom Wächter sofort wiederhergestellt.\n` : '') +
    (r.antraege ? `Antrag zum Entfernen von Lumen gestellt: ${r.antraege}-mal\n` : '') +
    (r.antrag && r.antrag.status === 'gesendet' ? `Offener Antrag zum Entfernen: wartet auf deine Antwort\n` : '') +
    (r.zuhauseAus ? `Hinweis: Der Filter im Heim-WLAN wirkte bei ${r.zuhauseAus} Prüfung${r.zuhauseAus > 1 ? 'en' : ''} nicht.\n` : '') +
    (r.waechterAus ? `ACHTUNG: Der Lumen-Wächter war ${r.waechterAus} Min. nicht aktiv.\n` : settings.isProtected() ? `Lumen-Wächter: lief die ganze Zeit\n` : `Geschützter Modus: nicht eingerichtet\n`) + `\n` +
    `Der Bericht enthält nur Zahlen. Das Tagebuch selbst bleibt privat.`;
}
// Bericht für den Lumen Begleiter: dieselben Zahlen, kompakt im Link; der Wächter versiegelt ihn
function begleiterDaten(r) {
  const dd = diaryLoad(), end = new Date(r.to + 'T12:00:00'), tage = [];
  for (let i = 6; i >= 0; i--) { const d = new Date(end); d.setDate(d.getDate() - i); const x = dd.days[todayStr(d)] || {}; tage.push(x.rein === true ? 'g' : x.rein === false ? 'f' : 'o'); }
  const w = [];
  if (!glaube()) for (let k = 5; k >= 1; k--) { const d = new Date(end); d.setDate(d.getDate() - 7 * k); w.push(weekReport(todayStr(d)).rein); }
  const z = n => +n || 0;
  return { v: 1, n: begleiterName(), von: r.from, bis: r.to, md: glaube() ? 'g' : 'k', tg: glaube() ? '' : tage.join(''), r: z(r.rein), f: z(r.gefallen), o: z(r.offen), st: z(r.streak),
    nf: z(r.notfall), nw: z(r.widerstanden), fo: z(r.fokus), be: z(r.bewegung), p: z(r.pages), i: z(r.images), min: z(r.minutes), fr: z(r.freigaben), ae: z(r.aenderungen), gl: z(r.gelockert),
    wa: z(r.waechterAus), vg: z(r.verlaufGeloescht), ve: z(r.verlaufEintraege), g: z(r.geloescht), an: z(r.antraege), ao: r.antrag && r.antrag.status === 'gesendet' ? 1 : 0, gs: settings.isProtected() ? 1 : 0, w };
}
async function begleiterBerichtLink(r) {
  const p = begleiter.enc(begleiterDaten(r));
  if (plattform.SCHUTZ && settings.isProtected() && settings.daemonInstalled() && settings.readRemoteCodes() && p.length < 1700) {
    const a = await settings.waechterFrage({ cmd: 'siegel', p }, 24);
    if (a.ergebnis === 'ok' && a.p && a.s) return begleiter.link('b', a.p + '.' + a.s);
  }
  return begleiter.link('b', p);
}
async function sendReport(manual = false) {
  if (!s.reportEmail) return false;
  const b = berichtLoad(); b.lastReport = todayStr(); berichtSave();
  const r = weekReport();
  let link = ''; try { link = await begleiterBerichtLink(r); } catch {}
  const body = i18n.t(reportText(r)) + (link ? '\n\n' + i18n.t('Übersichtlich im Lumen Begleiter ansehen:') + `\n${link}` : '');
  const url = `mailto:${encodeURIComponent(s.reportEmail)}?subject=${encodeURIComponent(i18n.t('Lumen-Wochenbericht'))}&body=${encodeURIComponent(body)}`;
  shell.openExternal(url);
  if (!manual && Notification.isSupported()) new Notification({ title: 'Wochenbericht bereit', body: 'Die E-Mail an deine Vertrauensperson ist vorbereitet. Bitte abschicken.' }).show();
  return true;
}
function reportTick() {
  const now = new Date(), b = berichtLoad();
  // Surfzeit des Tages festhalten
  const u = usageInfo(); b.days[todayStr()] ||= {};
  if (u.used > (b.days[todayStr()].minutes || 0)) { b.days[todayStr()].minutes = u.used; berichtSave(); }
  if (!s.reportEmail || now.getDay() !== (s.reportDay ?? 1) || now.getHours() < 9) return;
  if (b.lastReport === todayStr()) return;
  sendReport();
}

// ---------- Schwierige Zeiten lernen ----------
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
function riskProfile() {
  const dd = diaryLoad(), events = [];
  const since = new Date(); since.setDate(since.getDate() - 60);
  for (const [k, x] of Object.entries(dd.days)) {
    const d = new Date(k + 'T12:00:00'); if (d < since) continue;
    for (const e of x.notfall || []) events.push([d.getDay(), +String(e.zeit).slice(0, 2)]);
    for (const e of x.sperren || []) if (e.art !== 'abend') events.push([d.getDay(), +String(e.zeit).slice(0, 2)]);
    if (x.rein === false && x.fallZeit) events.push([d.getDay(), +String(x.fallZeit).slice(0, 2)]);
  }
  const slots = [], byHour = {}, byWdHour = {};
  for (const [wd, h] of events) { const b = Math.floor(h / 2) * 2; byHour[b] = (byHour[b] || 0) + 1; byWdHour[wd + ':' + b] = (byWdHour[wd + ':' + b] || 0) + 1; }
  // jeden Tag: mindestens 3 Momente im selben 2-Stunden-Fenster
  for (const [b, n] of Object.entries(byHour)) if (n >= 3) slots.push({ days: [0, 1, 2, 3, 4, 5, 6], from: +b, to: +b + 2, n });
  // bestimmte Wochentage: mindestens 2 Momente
  for (const [key, n] of Object.entries(byWdHour)) {
    const [wd, b] = key.split(':').map(Number);
    if (n >= 2 && !slots.some(x => x.from === b && x.days.length === 7)) {
      const ex = slots.find(x => x.from === b && x.days.length < 7); if (ex) ex.days.push(wd); else slots.push({ days: [wd], from: b, to: b + 2, n });
    }
  }
  return { events: events.length, slots };
}
function describeSlots(p) {
  return p.slots.map(x => (x.days.length === 7 ? 'täglich' : x.days.sort().map(d => WD[d]).join(', ')) + ` ${String(x.from).padStart(2, '0')}–${String(x.to % 24).padStart(2, '0')} Uhr`);
}
let riskCache = { t: 0, p: { events: 0, slots: [] }, pat: null };
function riskNow(leadMin = 20) {
  if (!s.riskLearning || glaube()) return null;
  if (Date.now() - riskCache.t > 60000) riskCache = { t: Date.now(), p: riskProfile(), pat: streakPattern() };
  const pat = riskCache.pat;
  if (pat && pat.critical) return { slot: { from: -1, days: [] }, active: true, pattern: pat };
  const now = new Date(), soon = new Date(Date.now() + leadMin * 60000);
  for (const x of riskCache.p.slots) {
    for (const d of [now, soon]) if (x.days.includes(d.getDay()) && d.getHours() >= x.from && d.getHours() < x.to) return { slot: x, active: d === now };
  }
  return null;
}
// ---------- Eigenes Muster: nach wie vielen Tagen wurde es bisher schwer? ----------
function streakPattern() {
  const dd = diaryLoad(), keys = Object.keys(dd.days).sort();
  const lens = [];
  for (const k of keys) {
    if (dd.days[k].rein !== false) continue;
    let n = 0; const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() - 1);
    while ((dd.days[todayStr(d)] || {}).rein === true) { n++; d.setDate(d.getDate() - 1); }
    if (n >= 1) lens.push(n);
  }
  // aktueller Lauf
  let cur = 0; const d = new Date(); if ((dd.days[todayStr(d)] || {}).rein !== true) d.setDate(d.getDate() - 1);
  while ((dd.days[todayStr(d)] || {}).rein === true) { cur++; d.setDate(d.getDate() - 1); }
  const day = cur + 1; // heute ist Tag cur+1, falls heute noch offen
  const sorted = lens.slice().sort((a, b) => a - b);
  const median = sorted.length ? sorted[Math.floor((sorted.length - 1) / 2)] : null;
  let critical = false;
  if (sorted.length >= 2) {
    // kritisch: zwei Tage vor bis einen Tag nach der üblichen Länge, oder innerhalb der bisherigen Spanne bei engem Muster
    critical = day >= median - 2 && day <= median + 1;
  }
  return { falls: lens.length, lens: lens.slice(-8), median, min: sorted[0] ?? null, max: sorted[sorted.length - 1] ?? null, day, streak: cur, critical };
}
const riskWarned = {};
function riskTick() {
  const r = riskNow();
  if (win && !win.isDestroyed()) win.webContents.send('risk', r ? { active: r.active } : null);
  if (!r) return;
  const key = todayStr() + ':' + r.slot.from;
  if (riskWarned[key]) return;
  riskWarned[key] = true;
  const why = (diaryLoad().config || {}).why;
  if (r.pattern) {
    if (Notification.isSupported()) {
      const n = new Notification({ title: `Tag ${r.pattern.day}: eine kritische Phase für dich`,
        body: `Bisher wurde es meist nach etwa ${r.pattern.median} Tagen schwer. Lumen ist heute strenger. ` + (why ? 'Dein Warum: ' + why : '') });
      n.on('click', openDiary); n.show();
    }
    return;
  }
  if (Notification.isSupported()) {
    const n = new Notification({ title: r.active ? 'Jetzt ist oft eine schwierige Zeit' : 'Gleich beginnt oft eine schwierige Zeit',
      body: (why ? 'Denk an dein Warum: ' + why + ' ' : '') + 'Lumen ist jetzt strenger. Steh kurz auf und beweg dich: ein Spaziergang, 20 Liegestützen oder die Treppe.' });
    n.on('click', openDiary); n.show();
  }
}

// ---------- Apps auf diesem Mac auflisten (für Schalter in den Einstellungen) ----------
const APP_NAMES_DE = { TV: 'Apple TV', Books: 'Bücher', Music: 'Musik', Photos: 'Fotos', Messages: 'Nachrichten', Mail: 'Mail', Maps: 'Karten',
  Podcasts: 'Podcasts', News: 'News', Notes: 'Notizen', Reminders: 'Erinnerungen', Calendar: 'Kalender', Contacts: 'Kontakte', 'Photo Booth': 'Photo Booth',
  'App Store': 'App Store', 'System Settings': 'Systemeinstellungen', Preview: 'Vorschau', Calculator: 'Rechner', Clock: 'Uhr', Weather: 'Wetter',
  Stocks: 'Aktien', Freeform: 'Freeform', 'Image Playground': 'Image Playground', 'QuickTime Player': 'QuickTime Player', Chess: 'Schach', 'Home': 'Home',
  'Find My': 'Wo ist?', Shortcuts: 'Kurzbefehle', 'Voice Memos': 'Sprachmemos', Games: 'Spiele', Journal: 'Journal', Passwords: 'Passwörter', Phone: 'Telefon',
  'iPhone Mirroring': 'iPhone-Synchronisierung', Tips: 'Tipps', 'Font Book': 'Schriftsammlung', Dictionary: 'Lexikon', TextEdit: 'TextEdit', Stickies: 'Notizzettel' };
// Diese Apps braucht der Mac oder Lumen selbst, sie lassen sich nicht sperren
const APP_PROTECTED = new Set(['lumen', 'finder', 'system settings', 'systemeinstellungen', 'terminal', 'activity monitor']);
async function appIcon(appPath, name) {
  try {
    const dir = path.join(app.getPath('userData'), 'app-symbole'); fs.mkdirSync(dir, { recursive: true });
    const out = path.join(dir, name.replace(/[^\w.-]/g, '_') + '.png');
    const plist = path.join(appPath, 'Contents', 'Info.plist');
    const mt = fs.statSync(plist).mtimeMs;
    if (!(fs.existsSync(out) && fs.statSync(out).mtimeMs >= mt)) {
      let icon = ((await sh('/usr/bin/plutil', ['-extract', 'CFBundleIconFile', 'raw', '-o', '-', plist])) || '').trim();
      if (!icon) return '';
      if (!icon.endsWith('.icns')) icon += '.icns';
      const src = path.join(appPath, 'Contents', 'Resources', icon);
      if (!fs.existsSync(src)) return '';
      await sh('/usr/bin/sips', ['-s', 'format', 'png', '-Z', '64', src, '--out', out]);
      if (!fs.existsSync(out)) return '';
    }
    return 'data:image/png;base64,' + fs.readFileSync(out).toString('base64');
  } catch { return ''; }
}
async function listMacApps() {
  const dirs = (process.env.LUMEN_APP_DIRS || '/Applications:/System/Applications:/Applications/Utilities:/System/Applications/Utilities:' + path.join(app.getPath('home'), 'Applications')).split(':');
  const blocked = new Set((s.blockedApps || []).map(a => a.toLowerCase()));
  const found = new Map();
  for (const dir of dirs) {
    let names = []; try { names = fs.readdirSync(dir); } catch { continue; }
    for (const n of names) {
      if (!n.endsWith('.app')) continue;
      const name = n.slice(0, -4), key = name.toLowerCase();
      if (found.has(key)) continue;
      found.set(key, { name, label: APP_NAMES_DE[name] || name, path: path.join(dir, n), system: dir.startsWith('/System'), locked: APP_PROTECTED.has(key) });
    }
  }
  const list = [...found.values()].sort((a, b) => a.label.localeCompare(b.label, 'de'));
  // Symbole nacheinander über sips aus der .icns-Datei holen (app.getFileIcon liess Lumen auf manchen Macs abstürzen)
  for (const a of list) {
    a.icon = process.platform === 'darwin' ? await appIcon(a.path, a.name) : '';
    a.blocked = blocked.has(a.name.toLowerCase());
    delete a.path;
  }
  // auch gesperrte Apps zeigen, die (noch) nicht installiert sind
  for (const b of s.blockedApps || []) if (!found.has(b.toLowerCase())) list.push({ name: b, label: APP_NAMES_DE[b] || b, icon: '', blocked: true, missing: true });
  return list;
}
// Windows: Programme aus dem Startmenü (lib/win/apps.js)
async function listWinApps() { return require('./lib/win/apps').liste({ app, shell }, s.blockedApps || []); }

function inQuiet() {
  const m = x => { const r = /^(\d{1,2}):(\d{2})$/.exec(x || ''); return r ? (+r[1]) * 60 + (+r[2]) : null; };
  const f = m(s.quietFrom), t = m(s.quietTo);
  if (f === null || t === null || f === t) return false;
  const d = new Date(), c = d.getHours() * 60 + d.getMinutes();
  return f < t ? c >= f && c < t : c >= f || c < t;
}
// Hat der Wächter-Dienst eine neue Version installiert? Dann Neustart anbieten.
const START_VERSION = (() => { try { return JSON.parse(require('fs').readFileSync(path.join(__dirname, 'package.json'), 'utf8')).version; } catch { return null; } })();
function checkUpdateReady() {
  try {
    const v = JSON.parse(require('fs').readFileSync(path.join(__dirname, 'package.json'), 'utf8')).version;
    if (v && START_VERSION && v !== START_VERSION && win && !win.isDestroyed()) win.webContents.send('update-ready', v);
  } catch {}
}
// Der Wächter kündigt ein Update an: Countdown zeigen, Tabs merken, sauber beenden
let updateQuitAt = 0;
function sessionFile() { return path.join(app.getPath('userData'), 'sitzung.json'); }
function quitForUpdate() {
  try { fs.writeFileSync(sessionFile(), JSON.stringify({ at: Date.now(), urls: tabs.map(t => t.view.webContents.getURL()).filter(u => /^https?:|^lumen:\/\/app\/bibel/.test(u)).slice(0, 20) })); } catch {}
  app.quit();
}
function checkUpdateComing() {
  if (updateQuitAt) return;
  let p = null; try { p = JSON.parse(fs.readFileSync(path.join(settings.SYSTEM_DIR, 'update.json'), 'utf8')); } catch { return; }
  if (!p || Date.now() - p.at > 5 * 60000) return;
  updateQuitAt = Date.now() + 30000;
  if (win && !win.isDestroyed()) win.webContents.send('update-coming', { version: p.version, seconds: 30 });
  if (Notification.isSupported()) new Notification({ title: 'Lumen wird aktualisiert', body: `Version ${p.version}: Lumen schliesst sich in 30 Sekunden und öffnet sich danach wieder mit deinen Tabs.` }).show();
  setTimeout(quitForUpdate, 30000);
}
function restoreSession() {
  try {
    const f = JSON.parse(fs.readFileSync(sessionFile(), 'utf8')); fs.unlinkSync(sessionFile());
    if (Date.now() - f.at < 15 * 60000) pendingUrls.push(...(f.urls || []));
  } catch {}
}
function checkTime() {
  checkUpdateReady();
  if (settings.isProtected()) reloadSettings();
  const u = usageInfo();
  let next = null;
  if (s.enabled && inQuiet()) next = 'quiet';
  else if (s.enabled && u.limit > 0 && u.used >= u.limit) next = 'limit';
  if (next !== locked) {
    locked = next;
    layout();
    if (win && !win.isDestroyed()) win.webContents.send('locked', { locked, usage: u, quietTo: s.quietTo });
  } else if (win && !win.isDestroyed()) win.webContents.send('usage', u);
}

// ---------- Bedienung nur mit Tastatur (Barrierefreiheit, 19.12.) ----------
// F6 springt wie in Safari und Chrome zwischen Leiste (Adresse), Seitenleiste und Seite.
function bereichWechseln(r) {
  if (!win || win.isDestroyed()) return;
  const at = active(), seite = inner ? inner.view.webContents : (at && !locked && !overlay ? at.view.webContents : null);
  const ziele = [['leiste', win.webContents], ...(sideView && !sideView.webContents.isDestroyed() ? [['seite-l', sideView.webContents]] : []), ...(seite ? [['seite', seite]] : [])];
  const jetzt = ziele.findIndex(([, w]) => w.isFocused());
  const [art, wc] = ziele[((jetzt < 0 ? (r > 0 ? -1 : 0) : jetzt) + r + ziele.length) % ziele.length];
  wc.focus();
  if (art === 'leiste') win.webContents.send('focus-address');
  else if (art === 'seite-l') wc.executeJavaScript("(document.querySelector('button,a[href],[tabindex=\"0\"]')||document.body).focus()").catch(() => {});
}
function tabWechseln(r) { if (locked || overlay || !tabs.length) return; if (inner) closeInner(); const i = tabs.findIndex(x => x.id === activeId); activate(tabs[(i + r + tabs.length) % tabs.length].id); }
function tabNummer(n) { if (locked || overlay || !tabs.length) return; if (inner) closeInner(); const t = n === 9 ? tabs[tabs.length - 1] : tabs[n - 1]; if (t) activate(t.id); }

// ---------- Menü ----------
function buildMenu() {
  const t = () => active();
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Lumen', submenu: [
      { label: 'Über Lumen', role: 'about' },
      { label: 'Einstellungen …', accelerator: 'CmdOrCtrl+,', click: () => seiteOeffnen('einstellungen') },
      { label: 'Schutz und Filter (Vertrauensperson) …', click: openSettings },
      { label: 'Status …', click: () => openPage('status', 'Lumen – Status', 640, 760) },
      { label: 'Darstellung …', click: () => openPage('darstellung', 'Lumen – Darstellung', 720, 820) },
      { label: 'Mein Plan …', click: () => openPage('programm') },
      { label: 'Mein Patron …', click: () => openPage('patron') },
      { label: 'Karte …', accelerator: 'Alt+CmdOrCtrl+L', click: () => openPage('karte') },
      { label: 'Fokuszeiten …', click: () => openPage('fokuszeiten') },
      { label: 'Passwörter …', accelerator: 'Alt+CmdOrCtrl+P', click: () => openPage('passwoerter') },
      { label: 'Mein Profil …', click: () => openPage('profil') },
      { label: 'Umzug und Sicherung …', click: () => openPage('sicherung') },
      { label: 'Abgleich zwischen Geräten …', click: () => openPage('abgleich') },
      { label: 'Sprachassistent «Hey Lumen» …', click: () => openPage('sprachassistent') },
      { label: 'Mail …', accelerator: 'Alt+CmdOrCtrl+M', click: () => openPage('mail') },
      { label: 'Lumen als Standardbrowser festlegen', click: makeDefaultBrowser },
      { type: 'separator' }, { role: 'hide', label: 'Lumen ausblenden' }, { type: 'separator' },
      { role: 'quit', label: 'Lumen beenden' }] },
    { label: 'Ablage', submenu: [
      { label: 'Neuer Tab', accelerator: 'CmdOrCtrl+T', click: () => !locked && newTab() },
      { label: 'Tab schliessen', accelerator: 'CmdOrCtrl+W', click: () => { if (inner) return closeInner(); t() && closeTab(t().id); } },
      { label: 'Adresse eingeben', accelerator: 'CmdOrCtrl+L', click: () => win.webContents.send('focus-address') },
      { label: 'Schnellsuche …', accelerator: 'CmdOrCtrl+K', click: openPalette },
      { label: 'Sprachassistent: jetzt zuhören', accelerator: plattform.WIN ? 'Ctrl+Alt+Space' : 'Alt+Space', click: () => asZuhoeren(true) }] },
    { label: 'Bearbeiten', submenu: [
      { role: 'undo', label: 'Widerrufen' }, { role: 'redo', label: 'Wiederholen' }, { type: 'separator' },
      { role: 'cut', label: 'Ausschneiden' }, { role: 'copy', label: 'Kopieren' }, { role: 'paste', label: 'Einsetzen' }, { role: 'selectAll', label: 'Alles auswählen' }] },
    { label: 'Darstellung', submenu: [
      { label: 'Neu laden', accelerator: 'CmdOrCtrl+R', click: () => t() && t().view.webContents.reload() },
      { label: 'Zurück', accelerator: 'CmdOrCtrl+[', click: () => t() && t().view.webContents.navigationHistory.goBack() },
      { label: 'Vorwärts', accelerator: 'CmdOrCtrl+]', click: () => t() && t().view.webContents.navigationHistory.goForward() },
      { type: 'separator' },
      { label: 'Vergrössern', accelerator: 'CmdOrCtrl+Plus', click: () => seiteZoom(1) },
      { label: 'Vergrössern', accelerator: 'CmdOrCtrl+=', visible: false, acceleratorWorksWhenHidden: true, click: () => seiteZoom(1) },
      { label: 'Vergrössern', accelerator: 'CmdOrCtrl+Shift+=', visible: false, acceleratorWorksWhenHidden: true, click: () => seiteZoom(1) },
      { label: 'Verkleinern', accelerator: 'CmdOrCtrl+-', click: () => seiteZoom(-1) },
      { label: 'Originalgrösse', accelerator: 'CmdOrCtrl+0', click: () => seiteZoom(0) },
      { type: 'separator' },
      { label: 'Nächster Bereich (Leiste, Seitenleiste, Seite)', accelerator: 'F6', click: () => bereichWechseln(1) },
      { label: 'Vorheriger Bereich', accelerator: 'Shift+F6', click: () => bereichWechseln(-1) },
      { label: 'Nächster Tab', accelerator: 'Ctrl+Tab', click: () => tabWechseln(1) },
      { label: 'Vorheriger Tab', accelerator: 'Ctrl+Shift+Tab', click: () => tabWechseln(-1) },
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => ({ label: 'Tab ' + n, accelerator: 'CmdOrCtrl+' + n, visible: false, acceleratorWorksWhenHidden: true, click: () => tabNummer(n) })),
      { type: 'separator' }, { role: 'togglefullscreen', label: 'Vollbild' }] },
    { label: 'Tagebuch', submenu: [
      { label: 'Tagebuch öffnen', accelerator: 'CmdOrCtrl+Alt+T', click: openDiary },
      { label: 'Kalender', accelerator: 'CmdOrCtrl+Alt+K', click: () => openPage('kalender', 'Lumen – Kalender', 1040, 820) },
      { label: 'Notfall-Hilfe', accelerator: 'CmdOrCtrl+Alt+H', click: () => openOverlay('sos') }] },
    { label: 'Lesezeichen', submenu: [
      { label: 'Lesezeichen setzen oder entfernen', accelerator: 'CmdOrCtrl+D', click: () => win && win.webContents.send('do', 'toggleBookmark') },
      { label: 'Verlauf', accelerator: 'CmdOrCtrl+Y', click: openHistory },
      { label: 'Lesemodus', accelerator: 'CmdOrCtrl+Shift+R', click: () => { const at = active(); if (at && /^https?:/.test(at.view.webContents.getURL()) && !locked && !overlay) at.view.webContents.executeJavaScript(readerJs()).catch(() => {}); } },
      { label: 'Downloads', accelerator: 'CmdOrCtrl+Shift+J', click: openDownloads },
      { label: 'Drucken …', accelerator: 'CmdOrCtrl+P', click: () => t() && t().view.webContents.print() }] },
    { role: 'help', label: 'Hilfe', submenu: [{ label: 'Einführung und häufige Fragen', click: () => openPage('hilfe', 'Lumen – Einführung', 760, 720) }, { label: 'Tastenkürzel und Bedienung ohne Maus', accelerator: 'CmdOrCtrl+/', click: () => { if (!locked && !overlay) pageWins.hilfe = innerPage('hilfe', '#tasten'); } }, { label: 'Datenschutz und Impressum', click: () => openPage('datenschutz') }] },
    { role: 'window', label: 'Fenster', submenu: [{ role: 'minimize', label: 'Im Dock ablegen' }, { role: 'zoom', label: 'Zoomen' }] }
  ]));
}

// Windows: Farben der Fensterknöpfe passend zur Kopfzeile (hell oder dunkel)
function titelLeiste() {
  let dunkel = false;
  try { const l = lookLoad(); dunkel = l.thema === 'dunkel' || (l.thema === 'system' && require('electron').nativeTheme.shouldUseDarkColors); } catch {}
  return dunkel ? { color: '#1d2233', symbolColor: '#e8e2d6', height: 36 } : { color: '#f7f1e8', symbolColor: '#26304f', height: 36 };
}
function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 600, minHeight: 400, title: 'Lumen',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : plattform.WIN ? 'hidden' : 'default',
    // Windows: eigene Kopfzeile wie am Mac; Minimieren/Maximieren/Schliessen oben rechts in der Tab-Zeile
    ...(plattform.WIN ? { titleBarOverlay: titelLeiste(), icon: path.join(UI, 'icon-gross.png') } : {}),
    webPreferences: { preload: path.join(__dirname, 'ui', 'ui-preload.js'), sandbox: true, devTools: false, autoplayPolicy: 'no-user-gesture-required' }
  });
  try { win.setBounds(screen.getPrimaryDisplay().workArea); } catch {}
  win.maximize(); // Wunsch: gleich bildschirmfüllend öffnen (macOS-Menüleiste und Dock bleiben sichtbar)
  win.loadURL('lumen://app/browser.html');
  createSide();
  // Startbild: das App-Symbol, bis die Startseite bereit ist
  // Startanimation (17.12., Person wählte): Logo, Kreuz aus Licht, Streicher-Klang (abschaltbar unter Darstellung), am Ende durchsichtig
  // Nur beim echten Programmstart (Wunsch 17.12.): Fenster schliessen und wieder öffnen zeigt sie nicht nochmals
  const mitSplash = !splashSchonGezeigt; splashSchonGezeigt = true;
  splash = mitSplash ? new WebContentsView({ webPreferences: { sandbox: true, devTools: false, autoplayPolicy: 'no-user-gesture-required' } }) : null;
  let splashFertig = false, splashBereit = false;
  if (splash) {
  splash.setBackgroundColor('#00000000');
  win.contentView.addChildView(splash);
  splash.webContents.loadURL('lumen://app/splash.html' + (lookLoad().startklang === false ? '?stumm' : ''));
  splash.webContents.on('page-title-updated', (ev, t) => { if (t === 'fertig') { splashFertig = true; if (splashBereit) endSplash(); } });
  const fitSplash = () => { if (splash && win) { const [w, h] = win.getContentSize(); splash.setBounds({ x: 0, y: 0, width: w, height: h }); } };
  fitSplash(); win.on('resize', fitSplash);
  }
  const t0 = Date.now();
  const endSplash = (sofort) => {
    if (!splash) return;
    splashBereit = true;
    if (!splashFertig && sofort !== true) return; // die Animation endet selbst durchsichtig und meldet «fertig»
    const sp = splash;
    if (splash === sp) splash = null; try { win && win.contentView.removeChildView(sp); sp.webContents.close(); } catch {} layout();
  };
  setTimeout(() => endSplash(true), 7000); // spätestens nach 7 Sekunden
  win.on('resize', layout);
  win.on('closed', () => { win = null; tabs.length = 0; });
  win.webContents.once('did-finish-load', () => {
    restoreSession();
    newTab(process.env.LUMEN_START_URL || START);
    for (const u of pendingUrls.splice(0)) newTab(u);
    const act = tabs.find(t => t.id === activeId);
    if (act && !act.view.webContents.isDestroyed()) act.view.webContents.once('did-finish-load', () => setTimeout(endSplash, 150)); else endSplash();
    checkTime();
    if (!s.setupDone || process.env.LUMEN_WIZARD) openWizard();
    setTimeout(nachrHintergrund, 8000); setTimeout(mailPruefen, 15000);
  });
}

app.whenReady().then(() => {
  i18n.setzen(lookLoad().sprache);
  { const pm = require('electron').powerMonitor; for (const ev of ['lock-screen', 'suspend', 'user-did-resign-active']) pm.on(ev, () => privatSperren()); } // Bildschirm gesperrt, Ruhezustand, Benutzer gewechselt
  settings.init(app.getPath('userData'));
  s = settings.load();
  ses = session.fromPartition('persist:lumen');
  ses.setUserAgent(ses.getUserAgent().replace(/ (Electron|Lumen|lumen)\/\S+/g, '')); // wie ein normaler Chrome: YouTube und Google liefern sonst teils abgespeckte oder kaputte Seiten
  serveUi(session.defaultSession);
  // Standort nur für die Lumen-Seite «Wetter und Karte»
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, d) => cb(perm !== 'geolocation' || String((d && d.requestingUrl) || wc.getURL()).startsWith('lumen://app/wetter') || String((d && d.requestingUrl) || wc.getURL()).startsWith('lumen://app/karte')));
  session.defaultSession.setPermissionCheckHandler((wc, perm, origin, d) => perm !== 'geolocation' || String((d && d.requestingUrl) || (wc && wc.getURL()) || '').startsWith('lumen://app/wetter') || String((d && d.requestingUrl) || (wc && wc.getURL()) || '').startsWith('lumen://app/karte'));
  serveUi(ses);
  werbe.setup({ app, ipcMain, aus: wc => webappIds.has(wc.id) });
  setupFilter();
  loadBookmarks();
  setupDownloads();
  buildMenu();
  createClassifier();
  createWindow();
  setInterval(checkTime, 15000);
  setInterval(checkUpdateComing, 4000);
  scheduleDiaryReminders();
  setInterval(focusTick, 15000);
  setInterval(fzTick, 20000); setTimeout(fzTick, 4000);
  setInterval(() => { try { weckerTick(); agTick(); } catch {} try { termineTick(); } catch {} try { ktTick(); } catch (err) { console.error('Kontakte', err.message); } try { dtTick(); } catch {} }, 15000); setTimeout(() => { try { const l = tmLoad().laeuft; if (l) { if (l.sperre && l.phase === 'arbeit' && Date.now() < l.ende) timerFokus = { id: 'timer-' + l.start, titel: l.titel, art: 'ablenkung', erlaubt: [], suche: true, von: '', bis: new Date(l.ende).toTimeString().slice(0, 5), an: true, tage: [] }; tmCheck(); } agTick(); } catch {} }, 3000);
  setInterval(usageTick, 30000);
  setInterval(watcherTick, 60000);
  setInterval(syncNow, 5 * 60000); setTimeout(syncNow, 8000);
  setInterval(() => abJetzt(false).catch(() => {}), 60000); setTimeout(() => abJetzt(false).catch(() => {}), 10000);
  setTimeout(maybeTour, 2500);
  setInterval(() => { flushUsage(); }, 5 * 60000);
  app.on('before-quit', flushUsage);
  setInterval(() => { reportTick(); riskTick(); }, 30000); setTimeout(() => { reportTick(); riskTick(); }, 5000);
  setTimeout(() => { if (sosUntil() > Date.now()) openOverlay('sos'); }, 1500);
  app.on('activate', () => { if (!win) createWindow(); });
  setTimeout(askDefaultBrowser, 4000);
  // Sprachassistent: hört nicht bei gesperrtem Bildschirm oder im Ruhezustand; Pause in Schlafens- und Fokuszeiten (wenn gewählt)
  { const pm = require('electron').powerMonitor; for (const ev of ['lock-screen', 'suspend']) pm.on(ev, () => { asGesperrt = true; asAktualisieren(); }); for (const ev of ['unlock-screen', 'resume']) pm.on(ev, () => { asGesperrt = false; asAktualisieren(); }); }
  setTimeout(asAktualisieren, 6000);
  setInterval(() => { if (!asLoad().an) return; const p = asPause(); if (p !== asPauseAlt) { asPauseAlt = p; asAktualisieren(); } }, 30000);
});
// Als Standardbrowser: Links aus anderen Apps im Lumen-Browser öffnen
let pendingUrls = [];
// Windows: Links aus anderen Programmen kommen als Startargument; ein zweites Lumen gibt sie an das laufende weiter
if (plattform.WIN) {
  if (!app.requestSingleInstanceLock()) app.exit(0);
  const urlAus = argv => (argv || []).slice(1).find(a => /^https?:\/\//i.test(a));
  const u0 = urlAus(process.argv); if (u0) pendingUrls.push(u0);
  app.on('second-instance', (e, argv) => {
    const u = urlAus(argv);
    if (win && !win.isDestroyed()) { if (win.isMinimized()) win.restore(); win.focus(); if (u && tabs.length) newTab(u); else if (u) pendingUrls.push(u); }
    else if (u) pendingUrls.push(u);
  });
}
function makeDefaultBrowser() {
  // Windows: Lumen ist vom Installationsprogramm als Browser angemeldet; wählen muss man es in den Windows-Einstellungen
  if (plattform.WIN) { shell.openExternal('ms-settings:defaultapps?registeredAppMachine=Lumen').catch(() => {}); return; }
  if (process.platform !== 'darwin') return;
  // macOS fragt dann selbst nach, ob Lumen der Standardbrowser sein soll
  app.setAsDefaultProtocolClient('http'); app.setAsDefaultProtocolClient('https');
}
function askDefaultBrowser() {
  if (plattform.WIN) return askDefaultBrowserWin();
  if (process.platform !== 'darwin' || !app.isPackaged || app.isDefaultProtocolClient('https')) return;
  const f = path.join(app.getPath('userData'), 'standardbrowser.json');
  let last = ''; try { last = JSON.parse(fs.readFileSync(f, 'utf8')).asked; } catch {}
  if (last === todayStr()) return; // höchstens einmal am Tag fragen
  try { fs.writeFileSync(f, JSON.stringify({ asked: todayStr() })); } catch {}
  makeDefaultBrowser();
}
function istStandardWin() {
  return new Promise(res => require('child_process').execFile('reg.exe', ['query', 'HKCU\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\https\\UserChoice', '/v', 'ProgId'], { windowsHide: true, timeout: 5000 }, (e, out) => res(!e && /Lumen/i.test(String(out)))));
}
// Windows: Ist Lumen nicht Standardbrowser, einmal pro Woche freundlich fragen (öffnet die Windows-Einstellungen)
async function askDefaultBrowserWin() {
  if (!app.isPackaged) return;
  if (await istStandardWin()) return;
  const f = path.join(app.getPath('userData'), 'standardbrowser.json');
  let last = 0; try { last = JSON.parse(fs.readFileSync(f, 'utf8')).am || 0; } catch {}
  if (Date.now() - last < 7 * 24 * 3600 * 1000) return;
  try { fs.writeFileSync(f, JSON.stringify({ am: Date.now() })); } catch {}
  if (!win || win.isDestroyed()) return;
  const r = await dialog.showMessageBox(win, { type: 'question', buttons: ['Einstellungen öffnen', 'Später'], defaultId: 0, cancelId: 1, message: 'Lumen als Standardbrowser verwenden?', detail: 'Dann öffnen sich Links aus anderen Programmen (Mail, Word …) geschützt in Lumen. In den Windows-Einstellungen bei «Lumen» auf «Als Standard festlegen» klicken.' });
  if (r.response === 0) makeDefaultBrowser();
}
app.on('open-file', (e, file) => { e.preventDefault(); });
app.on('open-url', (e, url) => {
  e.preventDefault();
  if (win && tabs.length) { newTab(url); win.focus(); } else pendingUrls.push(url);
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('web-contents-created', (e, wc) => {
  if (ses && wc.session === ses) dienstHaken(wc);
  // Sicherheit: Lumen-eigene Seiten (Tagebuch, Einstellungen, Mail …) haben Zugriff auf Lumen-Funktionen.
  // Sie dürfen deshalb nie zu einer fremden Webseite wechseln (Link, hineingezogene Adresse, Weiterleitung).
  // Webadressen öffnen stattdessen in einem normalen, gefilterten Tab.
  if (!(ses && wc.session === ses)) { // Webseiten-Tabs haben eigene Regeln
    const nurLumen = (ev, url) => {
      if (String(url).startsWith('lumen://app/')) return;
      ev.preventDefault();
      if (/^https?:/i.test(url) && win && !win.isDestroyed() && !locked && !overlay) { closeInner(); newTab(url); }
    };
    wc.on('will-navigate', nurLumen);
    wc.on('will-redirect', nurLumen);
    wc.setWindowOpenHandler(({ url }) => { nurLumen({ preventDefault() {} }, url); return { action: 'deny' }; });
  }
  wc.on('before-input-event', (ev, input) => {
    // Entwicklerwerkzeuge sperren
    if ((input.meta || input.control) && input.alt && /^[ijc]$/i.test(input.key)) ev.preventDefault();
    if (input.key === 'F12') ev.preventDefault();
  });
});

module.exports = { toUrl };
