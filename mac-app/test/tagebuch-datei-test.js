// Prüft das verschlüsselte Speichern des Tagebuchs mit einem nachgebauten Schlüsselbund
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const T = require('../lib/tagebuch-datei');
const umzug = require('../lib/umzug');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-tb-')), f = path.join(dir, 'tagebuch.json');
const ss = { isEncryptionAvailable: () => true, encryptString: t => Buffer.from('X' + Buffer.from(t).toString('base64')), decryptString: b => { const s = b.toString(); if (s[0] !== 'X') throw new Error('falsch'); return Buffer.from(s.slice(1), 'base64').toString(); } };
const kaputt = { ...ss, decryptString: () => { throw new Error('verweigert'); } };
const aus = { isEncryptionAvailable: () => false };
// alt: Klartext lesen
fs.writeFileSync(f, JSON.stringify({ days: { '2026-12-18': { plus: 'geheim' } } }));
let r = T.lesen(f, ss); assert.strictEqual(r.verschluesselt, false); assert.strictEqual(r.daten.days['2026-12-18'].plus, 'geheim');
// verschlüsselt schreiben, Klartext nicht mehr in der Datei
assert.strictEqual(T.schreiben(f, r.daten, ss), true);
assert.ok(!fs.readFileSync(f, 'utf8').includes('geheim'));
r = T.lesen(f, ss); assert.strictEqual(r.verschluesselt, true); assert.strictEqual(r.daten.days['2026-12-18'].plus, 'geheim');
// Schlüsselbund verweigert: Fehler, nicht leer
r = T.lesen(f, kaputt); assert.strictEqual(r.fehler, true); assert.strictEqual(r.daten, null);
// nie zurück in Klartext
assert.throws(() => T.schreiben(f, { days: {} }, aus, true));
assert.ok(T.lesen(f, ss).daten.days['2026-12-18']);
// ohne Verschlüsselung und vorher Klartext: Klartext erlaubt
const f2 = path.join(dir, 'b.json'); assert.strictEqual(T.schreiben(f2, { days: {} }, aus, false), false);
if (process.platform !== 'win32') assert.strictEqual(fs.statSync(f).mode & 0o777, 0o600);
// Umzug: packt entschlüsselt, spielt verschlüsselt ein und führt zusammen
const paket = umzug.packen(dir, ss, 'passwort123');
const inhalt = umzug.oeffnen(paket, 'passwort123');
assert.strictEqual(inhalt.files['tagebuch.json'].days['2026-12-18'].plus, 'geheim');
inhalt.files['tagebuch.json'].days['2026-12-17'] = { plus: 'neu' };
umzug.einspielen(dir, ss, inhalt);
r = T.lesen(f, ss); assert.strictEqual(r.verschluesselt, true); assert.ok(r.daten.days['2026-12-17'] && r.daten.days['2026-12-18']);
assert.throws(() => umzug.packen(dir, kaputt, 'passwort123'));
console.log('Tagebuch-Datei: alle Prüfungen bestanden');
