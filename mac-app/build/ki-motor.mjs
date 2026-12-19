// KI-Hilfe: richtet ki-motor/node_modules ein (node-llama-cpp ohne Werkzeuge zum Selbstbauen,
// dazu die fertigen llama.cpp-Bibliotheken für Apple-Chip mit Metal). Fest auf die Versionen und Prüfsummen
// aus ki-motor/package-lock.json gebunden. Das KI-Modell selbst ist NICHT in der App: es wird erst geladen,
// wenn jemand die KI-Hilfe einschaltet (lib/ki.js).
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process';
export async function kiMotorVorbereiten(APP, plattformen = ['mac-arm64-metal']) {
  const M = path.join(APP, 'ki-motor'), NM = path.join(M, 'node_modules');
  const lock = JSON.parse(fs.readFileSync(path.join(M, 'package-lock.json'), 'utf8'));
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  if (!fs.existsSync(path.join(NM, 'node-llama-cpp', 'package.json'))) {
    execFileSync(npm, ['ci', '--omit=optional', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: M, stdio: 'inherit', shell: process.platform === 'win32' });
  }
  for (const p of plattformen) {
    const ziel = path.join(NM, '@node-llama-cpp', p), info = lock.packages['node_modules/@node-llama-cpp/' + p];
    if (!info) throw new Error('KI-Motor: ' + p + ' fehlt in package-lock.json');
    if (fs.existsSync(path.join(ziel, 'package.json')) && JSON.parse(fs.readFileSync(path.join(ziel, 'package.json'), 'utf8')).version === info.version) continue;
    let buf = null;
    for (let v = 1; v <= 4 && !buf; v++) {
      try { const r = await fetch(info.resolved); if (!r.ok) throw new Error('HTTP ' + r.status); buf = Buffer.from(await r.arrayBuffer()); }
      catch (e) { console.warn('KI-Motor', p, 'Versuch', v, e.message); await new Promise(r => setTimeout(r, 2000 * v)); }
    }
    if (!buf) throw new Error('KI-Motor konnte nicht geholt werden: ' + p);
    const [alg, soll] = info.integrity.split('-');
    if (crypto.createHash(alg).update(buf).digest('base64') !== soll) throw new Error('KI-Motor: Prüfsumme stimmt nicht (' + p + ')');
    const tgz = path.join(M, p + '.tgz'); fs.writeFileSync(tgz, buf);
    fs.rmSync(ziel, { recursive: true, force: true }); fs.mkdirSync(ziel, { recursive: true });
    execFileSync('tar', ['xzf', tgz, '-C', ziel, '--strip-components=1']); fs.rmSync(tgz);
  }
  // Was nur zum Selbstbauen von llama.cpp dient, kommt nicht in die App (spart ~40 MB)
  const L = path.join(NM, 'node-llama-cpp');
  for (const x of ['llama/gitRelease.bundle', 'llama/addon', 'llama/cmake', 'llama/toolchains', 'llama/xpack', 'llama/patches', 'llama/CMakeLists.txt', 'llama/llama.cpp', 'templates'])
    fs.rmSync(path.join(L, x), { recursive: true, force: true });
  const weg = d => { for (const n of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, n.name); if (n.isDirectory()) weg(f); else if (/\.(map|d\.ts|md)$/.test(n.name) && !/LICENSE/i.test(n.name)) fs.rmSync(f); } };
  weg(NM);
  fs.rmSync(path.join(NM, '.bin'), { recursive: true, force: true });
}
