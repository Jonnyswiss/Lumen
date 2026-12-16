// Erstellt latest.json für ein Update: node build/release.mjs <version> <github-owner> <privater-schluessel.pem> [ordner-mit-zips]
import fs from 'node:fs'; import crypto from 'node:crypto';
const [version, owner, keyFile, dir = '/tmp/work/release'] = process.argv.slice(2);
const base = `https://github.com/${owner}/Lumen/releases/download/v${version}`;
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const m = { version,
  arm64: { url: `${base}/Lumen-mac-AppleSilicon.zip`, sha256: sha(dir + '/Lumen-mac-AppleSilicon.zip') },
  x64: { url: `${base}/Lumen-mac-Intel.zip`, sha256: sha(dir + '/Lumen-mac-Intel.zip') } };
const text = [m.version, m.arm64.sha256, m.x64.sha256].join('\n');
m.signature = crypto.sign(null, Buffer.from(text), readKey(keyFile)).toString('base64');
fs.writeFileSync(dir + '/latest.json', JSON.stringify(m, null, 2));
console.log(JSON.stringify(m, null, 2));

// Schlüssel tolerant lesen: beim Einfügen ins GitHub-Secret gehen oft Zeilenumbrüche verloren
// oder Bindestriche werden zu Gedankenstrichen. Ein Ed25519-Schlüssel (PKCS#8) beginnt immer gleich.
function readKey(file) {
  const flat = fs.readFileSync(file, 'utf8').replace(/\s+/g, '');
  const m = flat.match(/MC4CAQAwBQYDK2VwBCIEI[A-Za-z0-9+/]{43}=?/);
  if (m) return crypto.createPrivateKey({ key: Buffer.from(m[0], 'base64'), format: 'der', type: 'pkcs8' });
  const hint = /MCowBQYDK2VwAyEA/.test(flat) ? 'Es ist der öffentliche Schlüssel, nicht der private.'
    : `Kein privater Ed25519-Schlüssel erkannt (${flat.length} Zeichen).`;
  throw new Error('Secret LUMEN_SIGNING_KEY: ' + hint + ' Bitte den ganzen Inhalt von update-signaturschluessel.pem einfügen.');
}
