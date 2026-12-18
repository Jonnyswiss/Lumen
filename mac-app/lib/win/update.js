// Windows: automatische Updates (im Wächter als SYSTEM). Gleicher Ablauf wie am Mac:
// Manifest laden → Signatur prüfen (Ed25519) → ZIP laden → SHA-256 prüfen → App in «Programme» ersetzen.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const P = require('../plattform');

const run = (cmd, args) => new Promise((res, rej) => execFile(cmd, args, { windowsHide: true, maxBuffer: 1 << 24, timeout: 10 * 60000 }, (e, out, err) => e ? rej(new Error(String(err || e.message).trim())) : res(out)));
const SYS32 = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');

async function checkAndInstall(log, hooks, { manifestUrl, installedVersion, verifyManifest, cmpVersion }) {
  const url = manifestUrl();
  if (!url) return 'kein Update-Ort eingestellt';
  const cur = installedVersion();
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) return 'Manifest nicht erreichbar: ' + res.status;
  const m = await res.json();
  if (!verifyManifest(m, true)) { log('Update abgelehnt: Signatur ungültig'); return 'Signatur ungültig'; }
  if (cur && cmpVersion(m.version, cur) <= 0) return 'aktuell (' + cur + ')';
  const entry = m.win;
  if (!entry || !/^https:\/\//.test(entry.url)) return 'keine Datei für Windows';

  // Im Systemordner auspacken (nur Administratoren und SYSTEM dürfen dort schreiben)
  const dir = path.join(P.SYSTEM_DIR, 'update');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const alt = P.APP + '.alt';
  try {
    const zr = await fetch(entry.url, { redirect: 'follow' });
    if (!zr.ok) throw new Error('Download ' + zr.status);
    const buf = Buffer.from(await zr.arrayBuffer());
    const hash = crypto.createHash('sha256').update(buf).digest('hex');
    if (hash !== entry.sha256) throw new Error('Prüfsumme stimmt nicht');
    const zip = path.join(dir, 'lumen.zip');
    fs.writeFileSync(zip, buf);
    const neuDir = path.join(dir, 'neu');
    fs.mkdirSync(neuDir);
    await run(path.join(SYS32, 'tar.exe'), ['-xf', zip, '-C', neuDir]);
    const fresh = path.join(neuDir, 'Lumen');
    const v = JSON.parse(fs.readFileSync(path.join(P.appResources(fresh), 'package.json'), 'utf8')).version;
    if (v !== m.version) throw new Error('Version im Paket passt nicht');
    if (hooks.beforeReplace) await hooks.beforeReplace(m.version);
    fs.rmSync(alt, { recursive: true, force: true });
    // Ordner in Gebrauch? Ein paar Mal versuchen (Lumen schliesst sich gerade)
    for (let i = 0; ; i++) {
      try { fs.renameSync(P.APP, alt); break; } catch (e) { if (i >= 10) throw new Error('Lumen-Ordner in Gebrauch: ' + e.message); await new Promise(r => setTimeout(r, 2000)); }
    }
    try {
      fs.renameSync(fresh, P.APP);
      // Rechte wieder von «Programme» erben (Benutzer dürfen nur lesen)
      await run(path.join(SYS32, 'icacls.exe'), [P.APP, '/reset', '/T', '/C', '/Q']).catch(e => log('Rechte', e.message));
    } catch (e) {
      fs.rmSync(P.APP, { recursive: true, force: true });
      fs.renameSync(alt, P.APP);
      throw e;
    }
    fs.rmSync(alt, { recursive: true, force: true, maxRetries: 3 });
    // Version in «Apps & Features» nachführen
    await run(path.join(SYS32, 'reg.exe'), ['add', 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Lumen', '/v', 'DisplayVersion', '/d', m.version, '/f']).catch(() => {});
    log('Update installiert:', cur, '→', m.version);
    if (hooks.afterReplace) await hooks.afterReplace(true).catch(() => {});
    return 'installiert ' + m.version;
  } catch (e) {
    if (!fs.existsSync(P.APP) && fs.existsSync(alt)) { try { fs.renameSync(alt, P.APP); } catch {} }
    if (hooks.afterReplace) await hooks.afterReplace(false).catch(() => {});
    throw e;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

module.exports = { checkAndInstall };
