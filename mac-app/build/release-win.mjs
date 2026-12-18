// Erstellt latest-win.json für ein Windows-Update: node build/release-win.mjs <version> <github-owner> <privater-schluessel.pem> <ordner-mit-zip>
// Signiert wird «Version, win, Prüfsumme»; so lässt sich das Windows-Manifest nie mit dem Mac-Manifest vertauschen.
import fs from 'node:fs'; import crypto from 'node:crypto';
const [version, owner, keyFile, dir] = process.argv.slice(2);
const base = `https://github.com/${owner}/Lumen/releases/download/v${version}`;
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const m = { version, win: { url: `${base}/Lumen-Windows.zip`, sha256: sha(dir + '/Lumen-Windows.zip') } };
m.signature = crypto.sign(null, Buffer.from([m.version, 'win', m.win.sha256].join('\n')), readKey(keyFile)).toString('base64');
fs.writeFileSync(dir + '/latest-win.json', JSON.stringify(m, null, 2));
console.log(JSON.stringify(m, null, 2));

function readKey(file) {
  const flat = fs.readFileSync(file, 'utf8').replace(/\s+/g, '');
  const k = flat.match(/MC4CAQAwBQYDK2VwBCIEI[A-Za-z0-9+/]{43}=?/);
  if (!k) throw new Error('Secret LUMEN_SIGNING_KEY: kein privater Ed25519-Schlüssel erkannt.');
  return crypto.createPrivateKey({ key: Buffer.from(k[0], 'base64'), format: 'der', type: 'pkcs8' });
}
