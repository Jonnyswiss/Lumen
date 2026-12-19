// Prüft den Lumen-Tresor (lib/tresor.js), der am Mac den Schlüsselbund ersetzt.
// Ohne Argument: nachgebauter Schlüsselbund. Mit --echt (nur Mac, z. B. GitHub-Mac): echter Schlüsselbund über /usr/bin/security.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const { execFileSync } = require('child_process');
const t = require('../lib/tresor');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'tresor-'));
const PW = crypto.randomBytes(16).toString('base64');
// So hat Electron (Chromium OSCrypt) am Mac bisher verschlüsselt: v10, AES-128-CBC, PBKDF2-SHA1 1003×, Salz «saltysalt»
const alt = t.encryptMit(t.schluesselAus(PW), 'geheim äöü 🙂');
const fb = { isEncryptionAvailable: () => true, encryptString: () => Buffer.from('FB'), decryptString: () => 'FB' };

// Format wie Electron (unter Linux mit «peanuts» und 1 Durchlauf erzeugt; gleiches Verfahren, andere Durchlaufzahl)
assert.equal(t.decryptMit(crypto.pbkdf2Sync('peanuts', 'saltysalt', 1, 16, 'sha1'), Buffer.from('djEw4mqqtpKwoNBrngPVzB/aHV29al/FwFWtSyQTUQq6YO8=', 'base64')), 'Hallo Welt äöü 🙂');
assert.equal(t.decryptMit(t.schluesselAus(PW), Buffer.alloc(0)), '');

if (process.argv.includes('--echt')) {
  const dienst = 'LumenTest' + process.pid + ' Safe Storage';
  const s0 = t.create(tmp(), { name: 'LumenTest' + process.pid, platform: 'darwin' });
  assert.equal(s0.decryptString(s0.encryptString('neu')), 'neu'); assert.equal(s0._quelle(), 'datei'); // kein Eintrag: neues Geheimnis
  execFileSync('/usr/bin/security', ['add-generic-password', '-s', dienst, '-a', 'LumenTest', '-w', PW]);
  try {
    const d = tmp(); const s = t.create(d, { name: 'LumenTest' + process.pid, fallback: fb, platform: 'darwin' });
    assert.equal(s.decryptString(alt), 'geheim äöü 🙂'); assert.equal(s._quelle(), 'datei');
    assert.equal(fs.statSync(s._datei).mode & 0o777, 0o600);
    execFileSync('/usr/bin/security', ['delete-generic-password', '-s', dienst]);
    const s2 = t.create(d, { name: 'LumenTest' + process.pid, platform: 'darwin' }); // Eintrag weg: Datei reicht
    assert.equal(s2.decryptString(alt), 'geheim äöü 🙂');
    console.log('echter Schlüsselbund: ok');
  } finally { try { execFileSync('/usr/bin/security', ['delete-generic-password', '-s', dienst], { stdio: 'ignore' }); } catch {} }
} else {
  { const d = tmp(), calls = [];
    const sec = a => { calls.push(a); return a.includes('-w') ? { code: 0, out: PW } : { code: 0, out: '' }; };
    const s = t.create(d, { fallback: fb, security: sec, platform: 'darwin' });
    assert.equal(s.decryptString(alt), 'geheim äöü 🙂'); assert.equal(calls.length, 2);
    const s2 = t.create(d, { security: () => { throw new Error('Schlüsselbund darf nicht mehr gefragt werden'); }, platform: 'darwin' });
    assert.equal(s2.decryptString(alt), 'geheim äöü 🙂'); assert.equal(s2.decryptString(s2.encryptString('x')), 'x'); }
  { const d = tmp(); const s = t.create(d, { fallback: fb, security: a => a.includes('-w') ? { code: 51, out: '' } : { code: 0, out: '' }, platform: 'darwin' });
    assert.equal(s.decryptString(alt), 'FB'); assert.ok(!fs.existsSync(s._datei), 'abgelehnt: nichts überschreiben'); }
  { const d = tmp(), calls = []; const s = t.create(d, { fallback: fb, security: a => { calls.push(a); return { code: 44, out: '' }; }, platform: 'darwin' });
    assert.ok(s.isEncryptionAvailable()); assert.equal(calls.length, 1); assert.ok(!calls[0].includes('-w')); }
  console.log('nachgebaut: ok');
}
