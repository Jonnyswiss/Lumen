// Automatische Updates, ausgeführt vom Wächter-Dienst (root).
// Ablauf: Manifest laden → Signatur prüfen (Ed25519) → ZIP laden → SHA-256 prüfen → App ersetzen.
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFile } = require('child_process');

const P = require('./plattform');
const APP = P.APP;
const PUBKEY = fs.readFileSync(path.join(__dirname, 'update-key.pem'), 'utf8');
const sh = (cmd, args) => new Promise((res, rej) => execFile(cmd, args, { maxBuffer: 1 << 24 }, (e, out, err) => e ? rej(new Error(err || e.message)) : res(out)));

function cmpVersion(a, b) {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0); }
  return 0;
}
function signedText(m) {
  return [m.version, m.arm64 && m.arm64.sha256, m.x64 && m.x64.sha256].join('\n');
}
// Windows hat ein eigenes Manifest (latest-win.json); die Signatur deckt «win» mit ab, damit sich die beiden nie vertauschen lassen
function signedTextWin(m) {
  return [m.version, 'win', m.win && m.win.sha256].join('\n');
}
function verifyManifest(m, win = false) {
  if (!m || !m.version || !m.signature) return false;
  try { return crypto.verify(null, Buffer.from(win ? signedTextWin(m) : signedText(m)), PUBKEY, Buffer.from(m.signature, 'base64')); } catch { return false; }
}
function installedVersion() {
  try { return JSON.parse(fs.readFileSync(path.join(P.appResources(APP), 'package.json'), 'utf8')).version; } catch { return null; }
}
function manifestUrl() {
  try {
    const u = JSON.parse(fs.readFileSync(path.join(P.appResources(APP), 'package.json'), 'utf8')).lumenUpdate.manifest;
    return P.WIN ? u.replace(/latest\.json$/, 'latest-win.json') : u;
  } catch { return ''; }
}

async function checkAndInstall(log, hooks = {}) {
  if (P.WIN) return require('./win/update').checkAndInstall(log, hooks, { manifestUrl, installedVersion, verifyManifest, cmpVersion });
  const url = manifestUrl();
  if (!url) return 'kein Update-Ort eingestellt';
  const cur = installedVersion();
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) return 'Manifest nicht erreichbar: ' + res.status;
  const m = await res.json();
  if (!verifyManifest(m)) { log('Update abgelehnt: Signatur ungültig'); return 'Signatur ungültig'; }
  if (cur && cmpVersion(m.version, cur) <= 0) return 'aktuell (' + cur + ')';
  const entry = m[process.arch];
  if (!entry || !/^https:\/\//.test(entry.url)) return 'keine Datei für ' + process.arch;

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-update-'));
  try {
    const zr = await fetch(entry.url, { redirect: 'follow' });
    if (!zr.ok) throw new Error('Download ' + zr.status);
    const buf = Buffer.from(await zr.arrayBuffer());
    const hash = crypto.createHash('sha256').update(buf).digest('hex');
    if (hash !== entry.sha256) throw new Error('Prüfsumme stimmt nicht');
    const zip = path.join(dir, 'lumen.zip');
    fs.writeFileSync(zip, buf);
    await sh('/usr/bin/ditto', ['-x', '-k', zip, path.join(dir, 'neu')]);
    const fresh = path.join(dir, 'neu', 'Lumen.app');
    const v = JSON.parse(fs.readFileSync(path.join(fresh, 'Contents/Resources/app/package.json'), 'utf8')).version;
    if (v !== m.version) throw new Error('Version im Paket passt nicht');
    // Lumen zuerst sauber schliessen lassen (Hinweis mit Countdown in der App), erst dann ersetzen
    if (hooks.beforeReplace) await hooks.beforeReplace(m.version);
    const backup = path.join(dir, 'alt.app');
    await sh('/bin/mv', [APP, backup]);
    try {
      await sh('/usr/bin/ditto', [fresh, APP]);
      await sh('/usr/sbin/chown', ['-R', 'root:wheel', APP]);
      await sh('/bin/chmod', ['-R', 'go-w', APP]);
    } catch (e) {
      await sh('/bin/rm', ['-rf', APP]).catch(() => {});
      await sh('/bin/mv', [backup, APP]);
      throw e;
    }
    log('Update installiert:', cur, '→', m.version);
    if (hooks.afterReplace) await hooks.afterReplace(true).catch(() => {});
    return 'installiert ' + m.version;
  } catch (e) {
    if (hooks.afterReplace) await hooks.afterReplace(false).catch(() => {});
    throw e;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = { checkAndInstall, verifyManifest, signedText, signedTextWin, cmpVersion };
