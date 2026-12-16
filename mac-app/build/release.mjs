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

// Schlüssel tolerant lesen: Zeilenumbrüche oder Leerzeichen gehen beim Einfügen ins GitHub-Secret oft verloren.
function readKey(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const body = raw.replace(/-----(BEGIN|END)[^-]*-----/g, '').replace(/[^A-Za-z0-9+/=]/g, '');
  if (/PUBLIC/.test(raw)) throw new Error('Im Secret steht der öffentliche Schlüssel. Bitte den privaten Schlüssel einfügen.');
  return crypto.createPrivateKey({ key: Buffer.from(body, 'base64'), format: 'der', type: 'pkcs8' });
}
