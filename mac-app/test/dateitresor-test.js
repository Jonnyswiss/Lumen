// Dateitresor: Verschlüsselung, Ablaufdaten, Suche, Abgleich-Übernahme, Umzug
const assert = require('assert'), os = require('os'), fs = require('fs'), path = require('path');
const L = require(path.join(__dirname, '..', 'lib', 'dateitresor.js'));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dt-'));
// Ersatz für safeStorage (umkehrbar, aber nicht Klartext)
const ss = { isEncryptionAvailable: () => true, encryptString: s => Buffer.from('X' + Buffer.from(s).toString('base64')), decryptString: b => Buffer.from(b.toString().slice(1), 'base64').toString() };
const T = L.create(dir, { safeStorage: ss });
assert.equal(T.fehler(), '');
const pdf = Buffer.from('%PDF-1.4 Geheime Police Nummer 4711');
const d = T.hinzufuegen({ titel: 'Krankenkasse Police', kat: 'versicherungen', typ: 'pdf', daten: pdf, vorschau: Buffer.from([0xff, 0xd8, 1, 2]), text: 'Sehr geehrter Herr, Prämie für das Jahr 2027 Krankenversicherung', seiten: 3 });
const id = T.hinzufuegen({ titel: 'Identitätskarte', kat: 'ausweise', typ: 'jpg', daten: Buffer.from([0xff, 0xd8, 9]), ablauf: '2027-02-14', erinnern: 60 }).id;
// Nichts im Klartext auf der Platte
const alle = []; (function walk(p) { for (const n of fs.readdirSync(p)) { const f = path.join(p, n); fs.statSync(f).isDirectory() ? walk(f) : alle.push(f); } })(path.join(dir, 'dateitresor'));
for (const f of alle) { const b = fs.readFileSync(f).toString('latin1'); assert.ok(!/Police|Identit|4711|Krankenvers|PDF-1/.test(b), 'Klartext in ' + f); }
assert.equal((fs.statSync(path.join(dir, 'dateitresor', 'index.bin')).mode & 0o777), 0o600);
// Wieder öffnen mit neuem Objekt
const T2 = L.create(dir, { safeStorage: ss });
assert.equal(T2.datei(d.id).buf.toString(), pdf.toString());
assert.equal(T2.vorschau(d.id).length, 4);
const v = T2.ansicht(new Date('2026-12-19T10:00'));
assert.equal(v.dokumente.length, 2); assert.ok(!('text' in v.dokumente[0])); assert.ok(v.dokumente.find(x => x.id === d.id).hatText);
assert.equal(v.bald.length, 1); assert.equal(v.bald[0].tage, 57);
// Suche: Umlaute, mehrere Wörter, Kategorie-Namen, erkannter Text
assert.deepEqual(T2.suchen('pramie 2027'), [d.id]);
assert.deepEqual(T2.suchen('identitatskarte'), [id]);
assert.deepEqual(T2.suchen('Ausweise', { ausweise: 'Ausweise' }), [id]);
assert.equal(T2.suchen('').length, 2);
// Meldungen: einmal pro Stufe
const m1 = T2.meldungen(new Date('2026-12-19T10:00')); assert.equal(m1.length, 1); assert.equal(m1[0].stufe, 'frist');
assert.equal(T2.meldungen(new Date('2026-12-20T10:00')).length, 0);
assert.equal(T2.meldungen(new Date('2027-02-08T10:00'))[0].stufe, 'woche');
assert.equal(T2.meldungen(new Date('2027-02-14T10:00'))[0].stufe, 'heute');
assert.equal(T2.meldungen(new Date('2027-02-15T10:00')).length, 0);
// Ablauf ändern setzt Meldungen zurück; Erledigt blendet aus
T2.aendern(id, { ablauf: '2027-01-30', titel: 'ID' });
assert.equal(T2.meldungen(new Date('2026-12-19T10:00')).length, 1);
T2.erledigt(id); assert.equal(T2.ansicht(new Date('2026-12-19')).bald[0].erledigt, true);
assert.equal(T2.meldungen(new Date('2027-01-30T10:00')).length, 0);
// Unsaubere Eingaben
assert.equal(T2.aendern(id, { kat: '../x', erinnern: 7, ablauf: 'morgen' }).kat, 'sonstiges');
assert.equal(T2.daten().dokumente.find(x => x.id === id).erinnern, 60);
assert.throws(() => T2.hinzufuegen({ titel: 'x', typ: 'exe', daten: Buffer.from('x') }));
// Kategorien
assert.ok(T2.kategorie({ name: 'Haustiere', sym: 'tier' }));
const kid = T2.daten().kategorien[0].id; T2.aendern(d.id, { kat: kid }); assert.equal(T2.daten().dokumente.find(x => x.id === d.id).kat, kid);
assert.equal(T2.kategorie({ id: 'ausweise', weg: true }), false);
T2.kategorie({ id: kid, weg: true }); assert.equal(T2.daten().dokumente.find(x => x.id === d.id).kat, 'sonstiges');
// Inhalt ersetzen entfernt alte Datei
const altF = T2.daten().dokumente.find(x => x.id === d.id).fid;
T2.inhaltErsetzen(d.id, Buffer.from('%PDF neu'), null, 'pdf'); assert.equal(T2.hatDatei(altF), false); assert.equal(T2.datei(d.id).buf.toString(), '%PDF neu');
// Abgleich-Übernahme: entfernte Dokumente verlieren ihre Dateien
const fid2 = T2.daten().dokumente.find(x => x.id === id).fid;
T2.uebernehmen({ kategorien: [], dokumente: T2.daten().dokumente.filter(x => x.id !== id) });
assert.equal(T2.hatDatei(fid2), false); assert.equal(T2.daten().dokumente.length, 1);
// Umzug: Paket auf neues Gerät
const p = JSON.parse(JSON.stringify(T2.paket()));
const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'dt2-')); const N = L.create(dir2, { safeStorage: ss });
N.paketEinspielen(p); assert.equal(N.datei(d.id).buf.toString(), '%PDF neu');
// Falscher Schlüssel: Fehler, nichts überschreiben
fs.writeFileSync(path.join(dir2, 'dateitresor', 'schluessel'), ss.encryptString(Buffer.alloc(32, 1).toString('base64')));
const N2 = L.create(dir2, { safeStorage: ss }); assert.ok(N2.fehler()); assert.throws(() => N2.hinzufuegen({ titel: 'x', typ: 'pdf', daten: Buffer.from('x') }));
// Ohne Verschlüsselung kein Tresor
const N3 = L.create(fs.mkdtempSync(path.join(os.tmpdir(), 'dt3-')), { safeStorage: { isEncryptionAvailable: () => false } }); assert.ok(N3.fehler());
console.log('Dateitresor: bestanden');
// Umzug-Datei nimmt den Tresor mit
{
  const U = require(path.join(__dirname, '..', 'lib', 'umzug.js'));
  const f = U.packen(dir, ss, 'geheim-passwort-123');
  const inhalt = U.oeffnen(JSON.parse(JSON.stringify(f)), 'geheim-passwort-123');
  assert.ok(inhalt.files.dateitresor && inhalt.files.dateitresor.dokumente.length === 1);
  const dir3 = fs.mkdtempSync(path.join(os.tmpdir(), 'dt4-')); U.einspielen(dir3, ss, inhalt);
  assert.equal(L.create(dir3, { safeStorage: ss }).datei(d.id).buf.toString(), '%PDF neu');
  console.log('Dateitresor im Umzug: bestanden');
}
