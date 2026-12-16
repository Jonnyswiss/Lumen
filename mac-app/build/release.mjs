// Erstellt latest.json für ein Update: node build/release.mjs <version> <github-owner> <privater-schluessel.pem> [ordner-mit-zips]
import fs from 'node:fs'; import crypto from 'node:crypto';
const [version, owner, keyFile, dir = '/tmp/work/release'] = process.argv.slice(2);
const base = `https://github.com/${owner}/Lumen/releases/download/v${version}`;
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const m = { version,
  arm64: { url: `${base}/Lumen-mac-AppleSilicon.zip`, sha256: sha(dir + '/Lumen-mac-AppleSilicon.zip') },
  x64: { url: `${base}/Lumen-mac-Intel.zip`, sha256: sha(dir + '/Lumen-mac-Intel.zip') } };
const text = [m.version, m.arm64.sha256, m.x64.sha256].join('\n');
m.signature = crypto.sign(null, Buffer.from(text), fs.readFileSync(keyFile, 'utf8')).toString('base64');
fs.writeFileSync(dir + '/latest.json', JSON.stringify(m, null, 2));
console.log(JSON.stringify(m, null, 2));
