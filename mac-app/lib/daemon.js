// Lumen-Wächter: läuft als Systemdienst (root) und setzt App-Sperren, Zeitlimits und Sperrzeiten durch.
// Gestartet von launchd mit ELECTRON_RUN_AS_NODE=1.
const fs = require('fs');
const { execFile } = require('child_process');

const DIR = '/Library/Application Support/Lumen';
const SETTINGS = DIR + '/settings.json';
const USAGE = DIR + '/usage.json';
const TICK = 5; // Sekunden
const GRACE = 120; // Sekunden Nachfrist, bevor der Lumen-Browser hart beendet wird

const path = require('path');
const dns = require('dns').promises;
const crypto = require('crypto');
const HOSTS = '/etc/hosts';
const BEGIN = '# >>> Lumen (automatisch, nicht bearbeiten)';
const END = '# <<< Lumen';
const DATA = path.join(__dirname, '..', 'data');
const netz = require('./netzschutz');

const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const today = () => new Date().toLocaleDateString('sv-SE');
const log = (...a) => console.error(new Date().toISOString(), ...a);

function minutesOf(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  return m ? (+m[1]) * 60 + (+m[2]) : null;
}
function inQuietHours(s, now = new Date()) {
  const from = minutesOf(s.quietFrom), to = minutesOf(s.quietTo);
  if (from === null || to === null || from === to) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  return from < to ? cur >= from && cur < to : cur >= from || cur < to;
}

function processes() {
  return new Promise(resolve => {
    execFile('/bin/ps', ['-axo', 'pid=,args='], { maxBuffer: 8 * 1024 * 1024 }, (err, out) => {
      if (err) return resolve([]);
      resolve(out.split('\n').map(l => {
        const m = /^\s*(\d+)\s+(.*)$/.exec(l);
        return m ? { pid: +m[1], args: m[2] } : null;
      }).filter(Boolean));
    });
  });
}

// Hauptprozess einer App erkennen: …/Name.app/Contents/MacOS/…
function appOf(args) {
  const m = /\/([^/]+)\.app\/Contents\/MacOS\/[^/]+(\s|$)/.exec(args);
  return m ? m[1] : null;
}

// ---------- Apps auch dann erkennen, wenn sie umbenannt oder kopiert wurden (über die Bundle-ID) ----------
// Bekannte Browser: Kennung → Name in der Sperrliste. Varianten (Beta, Canary, Nightly …) beginnen mit derselben Kennung.
const BROWSER_IDS = [
  ['com.apple.Safari', 'safari'], ['com.apple.SafariTechnologyPreview', 'safari'], ['com.google.Chrome', 'google chrome'],
  ['org.mozilla.firefox', 'firefox'], ['org.mozilla.firefoxdeveloperedition', 'firefox'], ['org.mozilla.nightly', 'firefox'],
  ['com.microsoft.edgemac', 'microsoft edge'], ['com.operasoftware.Opera', 'opera'], ['com.operasoftware.OperaGX', 'opera'],
  ['com.brave.Browser', 'brave browser'], ['com.vivaldi.Vivaldi', 'vivaldi'], ['company.thebrowser.Browser', 'arc'],
  ['org.torproject.torbrowser', 'tor browser'], ['com.kagi.kfm', 'orion'], ['com.duckduckgo.macos.browser', 'duckduckgo'],
  ['org.chromium.Chromium', 'chromium'], ['app.zen-browser.zen', 'zen browser']
];
function browserNameOf(id) {
  if (!id) return null;
  for (const [bid, name] of BROWSER_IDS) if (id === bid || id.startsWith(bid + '.')) return name;
  return null;
}
const LUMEN_ID = 'ch.lumen.app';
// Erlaubt ist Lumen nur, wenn es dem System gehört (wie nach dem Einrichten des Schutzes): eine selbst angelegte,
// veränderbare Kopie gehört dem Benutzer und würde den Filter umgehen.
function lumenGeschuetzt(appPath) {
  try {
    for (const f of [appPath, appPath + '/Contents/Resources/app', appPath + '/Contents/Resources/app/main.js']) {
      const st = fs.statSync(f); if (st.uid !== 0 || (st.mode & 0o022)) return false;
    }
    return true;
  } catch { return false; }
}
function bundlePathOf(args) {
  const m = /^(\/.*?\.app)\/Contents\/MacOS\//.exec(args);
  return m ? m[1] : null;
}
const idCache = new Map(); // Pfad → { id, t }
function bundleIdOf(appPath) {
  return new Promise(resolve => {
    const c = idCache.get(appPath);
    if (c && Date.now() - c.t < 10 * 60000) return resolve(c.id);
    execFile('/usr/bin/defaults', ['read', appPath + '/Contents/Info', 'CFBundleIdentifier'], { timeout: 3000 }, (err, out) => {
      const id = err ? '' : String(out).trim();
      if (idCache.size > 500) idCache.clear();
      idCache.set(appPath, { id, t: Date.now() });
      resolve(id);
    });
  });
}
// Entscheidet anhand der Kennung: 'kopie' (Lumen ausserhalb des Programme-Ordners), Browsername (gesperrt) oder null
function urteilNachId(id, args, blocked, geschuetzt = lumenGeschuetzt) {
  if (!id) return null;
  if (id === LUMEN_ID || id.startsWith(LUMEN_ID + '.')) {
    // Hilfsprozesse liegen in …/Lumen.app/Contents/Frameworks/…; massgebend ist die äussere App
    const m = /^(\/.*?\.app)\/Contents\//.exec(args);
    if (m && m[1] === '/Applications/Lumen.app') return geschuetzt(m[1]) ? null : 'nachbessern'; // nie beenden, nur Rechte richten
    return m && geschuetzt(m[1]) ? null : 'kopie';
  }
  const b = browserNameOf(id);
  return b && blocked.has(b) ? b : null;
}

let richtenAm = 0;
function rechteRichten() { // Lumen in Programme gehört wieder dem System (wie nach Einrichtung und Update)
  if (Date.now() - richtenAm < 60000) return; richtenAm = Date.now();
  execFile('/usr/sbin/chown', ['-R', 'root:wheel', '/Applications/Lumen.app'], () =>
    execFile('/bin/chmod', ['-R', 'go-w', '/Applications/Lumen.app'], () => log('Rechte von Lumen wiederhergestellt')));
}
function kill(p, why) {
  try { process.kill(p.pid, 'SIGTERM'); log('beendet', p.pid, appOf(p.args), why); } catch {}
  setTimeout(() => { try { process.kill(p.pid, 0); process.kill(p.pid, 'SIGKILL'); } catch {} }, 3000);
}

// ---------- Systemweite Sperre über /etc/hosts (wirkt in allen Apps) ----------
const SAFE = [
  ['forcesafesearch.google.com', ['google.com', 'www.google.com', 'google.ch', 'www.google.ch', 'google.de', 'www.google.de', 'google.at', 'www.google.at', 'google.fr', 'www.google.fr', 'google.it', 'www.google.it', 'google.li', 'www.google.li']],
  ['restrict.youtube.com', ['www.youtube.com', 'm.youtube.com', 'youtubei.googleapis.com', 'youtube.googleapis.com', 'www.youtube-nocookie.com']],
  ['strict.bing.com', ['www.bing.com', 'bing.com']],
  ['safe.duckduckgo.com', ['duckduckgo.com', 'www.duckduckgo.com']]
];
let baseList = null;
let safeIps = {};
let lastHash = '';
async function resolveSafe() {
  for (const [target] of SAFE) {
    try { const r = await dns.lookup(target, { family: 4 }); safeIps[target] = r.address; } catch {}
  }
}
function buildBlock(s) {
  if (!baseList) { try { baseList = fs.readFileSync(path.join(DATA, 'domains.txt'), 'utf8').split('\n').filter(Boolean); } catch { baseList = []; } }
  const allow = new Set((s.allowlist || []).map(d => d.toLowerCase()));
  const lines = [BEGIN];
  if (s.safeSearch !== false) {
    for (const [target, hosts] of SAFE) if (safeIps[target]) for (const h of hosts) lines.push(`${safeIps[target]} ${h}`);
  }
  const doms = [...(s.blockDomains !== false ? baseList : []), ...(s.blocklist || [])];
  for (const d of doms) {
    if (allow.has(d)) continue;
    lines.push(`0.0.0.0 ${d}`, `0.0.0.0 www.${d}`);
  }
  lines.push(END);
  return lines.join('\n') + '\n';
}
function stripBlock(text) {
  const a = text.indexOf(BEGIN), b = text.indexOf(END);
  if (a < 0 || b < 0) return text;
  return (text.slice(0, a) + text.slice(b + END.length).replace(/^\n/, '')).replace(/\n*$/, '\n');
}
function syncHosts(s) {
  const want = s && s.enabled !== false && s.systemWide !== false ? buildBlock(s) : '';
  let cur = '';
  try { cur = fs.readFileSync(HOSTS, 'utf8'); } catch {}
  const base = stripBlock(cur);
  const next = want ? base + want : base;
  const h = crypto.createHash('sha1').update(next).digest('hex');
  if (h === lastHash && cur === next) return;
  if (cur !== next) {
    fs.writeFileSync(HOSTS + '.lumen-tmp', next);
    fs.renameSync(HOSTS + '.lumen-tmp', HOSTS);
    execFile('/usr/bin/dscacheutil', ['-flushcache'], () => {});
    execFile('/usr/bin/killall', ['-HUP', 'mDNSResponder'], () => {});
    log('hosts aktualisiert', want ? 'aktiv' : 'aus');
  }
  lastHash = h;
}

let usage = readJson(USAGE) || {};
function saveUsage() {
  try { fs.writeFileSync(USAGE, JSON.stringify(usage)); fs.chmodSync(USAGE, 0o644); } catch (e) { log('usage', e.message); }
}

// Für die Einstellungen: was zuletzt als unbekannter Browser oder VPN gesperrt wurde (nur App-Namen, keine Inhalte)
function erkannt(n) {
  try { meldung.melden('umgehung', n.art === 'vpn' ? 'vpn' : n.art === 'proxy' ? 'proxy' : 'browser'); } catch (e) { log('meldung', e.message); }
  const l = (usage.erkannt || []).filter(x => x.name !== n.name);
  l.unshift({ name: n.name, art: n.art, grund: n.grund, t: Date.now() });
  usage.erkannt = l.slice(0, 8);
}

async function tick() {
  const s = readJson(SETTINGS);
  try { syncHosts(s); } catch (e) { log('hosts', e.message); }
  if (!s || s.enabled === false) return;
  if (usage.date !== today()) usage = { date: today(), apps: {}, browser: 0, erkannt: usage.erkannt || [] };
  netz.netzPruefen(s, log).then(r => { if (r && r.vpn.length) for (const v of r.vpn) erkannt({ name: v, art: 'vpn', grund: 'VPN-Verbindung getrennt' }); if (r && r.proxy) erkannt({ name: 'Proxy', art: 'proxy', grund: 'Proxy ausgeschaltet' }); }).catch(e => log('Netz', e.message));

  const quiet = inQuietHours(s);
  const blocked = new Set((s.blockedApps || []).map(a => a.toLowerCase()));
  const limits = new Map((s.appLimits || []).filter(l => l && l.app).map(l => [l.app.toLowerCase(), +l.minutes || 0]));
  const seen = new Set();

  for (const p of await processes()) {
    if (p.pid === process.pid || p.args.includes('daemon.js')) continue;
    const app = appOf(p.args);
    if (!app) continue;
    const key = app.toLowerCase();

    // Umbenannte oder kopierte Apps: eine Lumen-Kopie ohne Schutz oder ein gesperrter Browser unter anderem Namen
    const bp = bundlePathOf(p.args);
    if (bp) {
      const u = urteilNachId(await bundleIdOf(bp), p.args, blocked);
      if (u === 'nachbessern') rechteRichten();
      else if (u === 'kopie') { kill(p, 'Lumen-Kopie ausserhalb von Programme'); try { meldung.melden('umgehung', 'kopie'); } catch {} continue; }
      else if (u) { kill(p, 'gesperrt (umbenannt: ' + u + ')'); continue; }
      // Unbekannte Browser und VPN-Apps am Aufbau erkennen
      if (key !== 'lumen' && !blocked.has(key)) {
        const n = await netz.urteil(bp, s, { bekannt: id => !!browserNameOf(id), limitiert: new Set(limits.keys()) }).catch(() => null);
        if (n) { kill(p, (n.art === 'vpn' ? 'VPN-App: ' : 'unbekannter Browser: ') + n.name + ' (' + n.grund + ')'); erkannt(n); continue; }
      }
    }

    if (key === 'lumen') {
      if (!seen.has(key)) { usage.browser = (usage.browser || 0) + TICK; seen.add(key); }
      // Lumen nie beenden: Bei Tageslimit oder Sperrzeit sperrt sich Lumen selbst und zeigt einen Hinweis
      // (die App ist root-geschützt). So bleibt auch Tagebuch und Notfall-Hilfe erreichbar.
      continue;
    }
    if (blocked.has(key)) { kill(p, 'gesperrt'); continue; }
    if (limits.has(key)) {
      if (!seen.has(key)) { usage.apps[app] = (usage.apps[app] || 0) + TICK; seen.add(key); }
      if (quiet || usage.apps[app] > limits.get(key) * 60) kill(p, quiet ? 'Sperrzeit' : 'Zeitlimit');
    }
  }
  if (quiet && !usage.quietSince) usage.quietSince = Date.now();
  if (!quiet) usage.quietSince = 0;
  usage.quiet = quiet;
  usage.updated = Date.now();
  saveUsage();
}

// ---------- Freigabe-Codes: nur Hashes der gerade gültigen Codes veröffentlichen ----------
const totp = require('./totp');
let lastCodesW = -1;
function writeCodes() {
  let hex = ''; try { hex = fs.readFileSync(DIR + '/freigabe.key', 'utf8').trim(); } catch { try { fs.unlinkSync(DIR + '/codes.json'); } catch {} lastCodesW = -1; return; }
  const w = totp.windowNow(); if (w === lastCodesW) return;
  const key = Buffer.from(hex, 'hex'), salt = crypto.randomBytes(12).toString('base64');
  const list = [w - 1, w, w + 1].map(x => ({ w: x, h: totp.hashCode(totp.code(key, x), salt, x) }));
  try { fs.writeFileSync(DIR + '/codes.json.tmp', JSON.stringify({ salt, list })); fs.chmodSync(DIR + '/codes.json.tmp', 0o644); fs.renameSync(DIR + '/codes.json.tmp', DIR + '/codes.json'); lastCodesW = w; } catch (e) { log('codes', e.message); }
}

// ---------- Update ohne Absturz: Lumen ankündigen, schliessen lassen, danach wieder öffnen ----------
const PENDING = DIR + '/update.json';
let reopen = false;
const lumenProcs = async () => (await processes()).filter(p => p.pid !== process.pid && !p.args.includes('daemon.js') && (appOf(p.args) || '').toLowerCase() === 'lumen');
// Sofort-Meldungen an die Vertrauensperson (direkt an den Mitteilungsdienst des Handys, ohne eigenen Server)
const meldung = require('./meldung').create({ log, dir: DIR });
const schutz = require('./schutz').create({ log, meldung });
const updateHooks = {
  async beforeReplace(version) {
    schutz.pause(true);
    const running = await lumenProcs();
    reopen = running.length > 0;
    if (!reopen) return;
    try { fs.writeFileSync(PENDING, JSON.stringify({ version, at: Date.now() })); fs.chmodSync(PENDING, 0o644); } catch {}
    // Die App zeigt 30 s Countdown und beendet sich selbst; spätestens nach 75 s wird sie beendet
    for (let i = 0; i < 38; i++) { await new Promise(r => setTimeout(r, 2000)); if (!(await lumenProcs()).length) break; }
    for (const p of await lumenProcs()) kill(p, 'Update');
    await new Promise(r => setTimeout(r, 3500));
  },
  async afterReplace() {
    schutz.pause(false);
    try { fs.unlinkSync(PENDING); } catch {}
    if (!reopen) return;
    reopen = false;
    let uid = 0; try { uid = fs.statSync('/dev/console').uid; } catch {}
    if (uid > 0) execFile('/bin/launchctl', ['asuser', String(uid), '/usr/bin/sudo', '-u', '#' + uid, '/usr/bin/open', '-a', '/Applications/Lumen.app'], () => {});
  }
};

if (require.main === module) {
  try { fs.unlinkSync(PENDING); } catch {}
  log('Lumen-Wächter gestartet');
  resolveSafe().then(() => { lastHash = ''; });
  setInterval(() => resolveSafe(), 6 * 3600 * 1000);
  setInterval(() => tick().catch(e => log('Fehler', e.message)), TICK * 1000);
  setInterval(writeCodes, 3000); writeCodes();
  // Löschschutz: Reserve-Kopie, gelöschte App zurücklegen, Anträge zum Entfernen
  schutz.setupInbox();
  const ownVersion = (() => { try { return require('../package.json').version; } catch { return ''; } })();
  (async () => {
    try {
      await schutz.ensureReserve();
      schutz.pointPlistToReserve();
      // Läuft der Wächter aus einer älteren Reserve, nach dem Auffrischen mit der neuen Version neu starten
      const rv = schutz.versionOf(schutz.RESERVE);
      if (__dirname.startsWith(schutz.RESERVE) && rv && ownVersion && rv !== ownVersion) { log('Neustart mit', rv); setTimeout(() => process.exit(0), 500); }
    } catch (e) { log('Reserve', e.message); }
  })();
  setInterval(() => schutz.guard().catch(e => log('Löschschutz', e.message)), 4000);
  setInterval(() => schutz.inbox().catch(e => log('Antrag', e.message)), 1000); // auch Passwort-Prüfungen, darum jede Sekunde
  // Sofort-Meldungen: Lebenszeichen, Lücken erkennen, Warteschlange nachschicken
  const meldungTick = () => { try { meldung.tick(readJson(SETTINGS)); } catch (e) { log('meldung', e.message); } };
  setTimeout(meldungTick, 15000); setInterval(meldungTick, 60000);
  // Updates: kurz nach dem Start und dann stündlich
  const updater = require('./updater');
  const runUpdate = async () => {
    try {
      const r = await updater.checkAndInstall(log, updateHooks);
      if (String(r).startsWith('installiert')) {
        await schutz.ensureReserve().catch(e => log('Reserve', e.message));
        // Wächter mit der neuen Version neu starten (launchd startet ihn wieder)
        setTimeout(() => process.exit(0), 1000);
      }
    } catch (e) { log('Update-Fehler', e.message); }
  };
  setTimeout(runUpdate, 60 * 1000);
  setInterval(runUpdate, 3600 * 1000); // stündlich
  tick().catch(e => log('Fehler', e.message));
}

module.exports = { inQuietHours, appOf, buildBlock, stripBlock, bundlePathOf, urteilNachId, browserNameOf, resolveSafe };
