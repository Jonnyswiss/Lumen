// Prüft die Logik der Kontakte: Bereinigen, Geburtstage, Erinnerungen, vCard, Doppelte, Abgleich mit Apple-Kontakten, Umzug
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const K = require('../lib/kontakte');
const umzug = require('../lib/umzug');

// Bereinigen
let d = K.bereinigen(null);
assert.deepStrictEqual(d.gruppen, K.GRUPPEN);
assert.strictEqual(d.erin.an, true); assert.strictEqual(d.erin.tage, 1); assert.strictEqual(d.erin.zeit, '09:00');
assert.strictEqual(K.kontaktSauber({ vn: '', nn: '' }), null);
const k1 = K.kontaktSauber({ vn: ' Maria ', nn: 'Schweizer', gruppe: 'Familie', geb: '1968-12-22', tel: [{ a: 'mobil', w: '+41 79 123 45 67' }, { a: 'x', w: '' }], mail: [{ a: 'privat', w: 'maria@beispiel.ch' }, { a: 'privat', w: 'kaputt' }] });
assert.strictEqual(k1.vn, 'Maria'); assert.strictEqual(k1.tel.length, 1); assert.strictEqual(k1.mail.length, 1); assert.strictEqual(k1.gruppe, 'Familie');
assert.strictEqual(K.gebSauber('2023-02-29'), ''); assert.strictEqual(K.gebSauber('--02-29'), '--02-29'); assert.strictEqual(K.gebSauber('1604-03-01'), '--03-01');
assert.strictEqual(K.gebSauber('2999-01-01'), '');
assert.strictEqual(K.kontaktSauber({ vn: 'X', gruppe: 'Gibtsnicht' }).gruppe, '');

// Nächster Geburtstag, Alter, Schaltjahr
const heute = new Date(2026, 11, 19);
let x = K.naechster({ geb: '1968-12-22' }, heute); assert.strictEqual(x.tage, 3); assert.strictEqual(x.alter, 58);
x = K.naechster({ geb: '--12-19' }, heute); assert.strictEqual(x.tage, 0); assert.strictEqual(x.alter, 0);
x = K.naechster({ geb: '2000-01-05' }, heute); assert.strictEqual(x.datum.getFullYear(), 2027); assert.strictEqual(x.alter, 27);
x = K.naechster({ geb: '2004-02-29' }, heute); assert.strictEqual(x.datum.getMonth(), 1); assert.strictEqual(x.datum.getDate(), 28); // 2027 kein Schaltjahr
d = K.bereinigen({ kontakte: [k1, { vn: 'Theresa', nn: 'Wyss', geb: '1999-12-31' }, { vn: 'Ohne', nn: 'Geburtstag' }] });
const b = K.bald(d, heute); assert.deepStrictEqual(b.map(y => y.name), ['Maria Schweizer', 'Theresa Wyss']); assert.strictEqual(b[1].alter, 27);
// Kalender: Vorkommen, nicht vor der Geburt
const v = K.vorkommen(d, '2026-12-01', '2027-01-01'); assert.strictEqual(v.length, 2); assert.strictEqual(v[0].datum, '2026-12-22');
assert.strictEqual(K.vorkommen(d, '1960-12-01', '1961-01-01').length, 0);
assert.strictEqual(K.namenstagListe(d).length, 3);

// Erinnerungen: 1 Tag vorher 9:00 und am Tag; nicht doppelt
let f = K.faellig(d, new Date(2026, 11, 21, 8, 59)); assert.strictEqual(f.length, 0);
f = K.faellig(d, new Date(2026, 11, 21, 9, 1)); assert.strictEqual(f.length, 1); assert.strictEqual(f[0].art, 'v'); assert.strictEqual(f[0].alter, 58);
f = K.faellig(d, new Date(2026, 11, 21, 9, 30)); assert.strictEqual(f.length, 0);
f = K.faellig(d, new Date(2026, 11, 22, 10, 0)); assert.strictEqual(f.length, 1); assert.strictEqual(f[0].art, 't');
f = K.faellig(d, new Date(2026, 11, 22, 23, 0)); assert.strictEqual(f.length, 0); // schon gemeldet
d.erin.an = false; assert.strictEqual(K.faellig(d, new Date(2026, 11, 30, 9, 5)).length, 0); d.erin.an = true;
f = K.faellig(d, new Date(2026, 11, 31, 22, 0)); assert.strictEqual(f.length, 0); // mehr als 12 Stunden zu spät
d = K.bereinigen(d);

// vCard lesen: Apple (gefaltet, item-Gruppen), Android (Quoted-Printable), Geburtstag ohne Jahr
const vcf = [
  'BEGIN:VCARD', 'VERSION:3.0', 'N:Brunner;Matthias;;;', 'FN:Matthias Brunner', 'ORG:Pfarrei St. Anton', 'item1.TEL;type=CELL;type=VOICE;type=pref:+41 79 111 22 33',
  'item2.EMAIL;type=INTERNET;type=HOME:matthias@beispiel.ch', 'item3.ADR;type=HOME:;;Kirchweg 3;Bern;;3000;Schweiz', 'BDAY:1990-05-10', 'NOTE:Zeile eins\\nZeile zwei\\, mit Komma', 'END:VCARD',
  'BEGIN:VCARD', 'VERSION:2.1', 'N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:M=C3=BCller;J=C3=BCrg;;;', 'TEL;CELL:079 444 55 66', 'BDAY:--0315', 'END:VCARD',
  'BEGIN:VCARD', 'VERSION:4.0', 'FN:Anna Meier', 'EMAIL;TYPE=work:anna@firma.ch', 'NOTE:Sehr langer Text der umbricht', '  und weitergeht', 'END:VCARD'
].join('\r\n');
const l = K.vcardLesen(vcf);
assert.strictEqual(l.length, 3);
assert.strictEqual(l[0].vn, 'Matthias'); assert.strictEqual(l[0].firma, 'Pfarrei St. Anton'); assert.strictEqual(l[0].tel[0].a, 'mobil');
assert.strictEqual(l[0].adr[0].ort, 'Bern'); assert.strictEqual(l[0].adr[0].plz, '3000'); assert.strictEqual(l[0].notiz, 'Zeile eins\nZeile zwei, mit Komma');
assert.strictEqual(l[1].nn, 'Müller'); assert.strictEqual(l[1].vn, 'Jürg'); assert.strictEqual(l[1].geb, '--03-15');
assert.strictEqual(l[2].vn, 'Anna'); assert.strictEqual(l[2].nn, 'Meier'); assert.strictEqual(l[2].mail[0].a, 'arbeit'); assert.strictEqual(l[2].notiz, 'Sehr langer Text der umbricht und weitergeht');
// Import mit Doppelten
let st = K.hinzufuegen(d, l); assert.deepStrictEqual(st, { neu: 3, ergaenzt: 0, gleich: 0 });
st = K.hinzufuegen(d, l); assert.deepStrictEqual(st, { neu: 0, ergaenzt: 0, gleich: 3 });
st = K.hinzufuegen(d, [{ vn: 'Anna', nn: 'Meier', tel: [{ a: 'mobil', w: '0791112299' }], mail: [{ a: 'arbeit', w: 'ANNA@firma.ch' }] }]); assert.deepStrictEqual(st, { neu: 0, ergaenzt: 1, gleich: 0 });
assert.strictEqual(d.kontakte.find(k => k.vn === 'Anna').tel.length, 1);
// vCard schreiben und wieder lesen
const raus = K.vcardSchreiben(d.kontakte);
assert.ok(raus.includes('BDAY:--0315')); assert.ok(raus.split('\r\n').every(z => Buffer.byteLength(z) <= 75));
const zurueck = K.vcardLesen(raus); assert.strictEqual(zurueck.length, d.kontakte.length);
const m2 = zurueck.find(k => k.nn === 'Brunner'); assert.strictEqual(m2.notiz, 'Zeile eins\nZeile zwei, mit Komma'); assert.strictEqual(m2.adr[0].strasse, 'Kirchweg 3');

// Abgleich mit Apple-Kontakten (beide Richtungen)
let a = K.bereinigen({ kontakte: [{ vn: 'Maria', nn: 'Schweizer', mail: [{ a: 'privat', w: 'maria@beispiel.ch' }], rel: 'Mama', gruppe: 'Familie' }, { vn: 'Nur', nn: 'Lumen' }], apple: { an: true, modus: 'beide' } });
const apple = [
  { id: 'A1', vn: 'Maria', nn: 'Schweizer', mail: [{ a: 'privat', w: 'maria@beispiel.ch' }], tel: [{ a: 'mobil', w: '+41791234567' }], adr: [], geb: '1968-12-22', notiz: '', t: 1000 },
  { id: 'A2', vn: 'Peter', nn: 'Apple', mail: [], tel: [], adr: [], geb: '', notiz: '', t: 1000 }
];
let r = K.appleZusammen(a, apple, 5000);
assert.strictEqual(r.stat.neu, 1); // Peter
const maria = a.kontakte.find(k => k.vn === 'Maria');
assert.strictEqual(maria.apple, 'A1'); assert.strictEqual(maria.geb, '1968-12-22'); assert.strictEqual(maria.rel, 'Mama'); assert.strictEqual(maria.tel.length, 1);
assert.deepStrictEqual(r.raus.neu.map(k => k.vn), ['Nur']); // nur in Lumen: nach Apple
a.kontakte.find(k => k.vn === 'Nur').apple = 'A3'; a.kontakte.find(k => k.vn === 'Nur').syncT = 5000; a.kontakte.find(k => k.vn === 'Nur').geaendert = 5000; a.kontakte.find(k => k.vn === 'Nur').appleT = 5000;
// Nichts geändert: nichts zu tun
apple.push({ id: 'A3', vn: 'Nur', nn: 'Lumen', mail: [], tel: [], adr: [], geb: '', notiz: '', t: 5000 });
r = K.appleZusammen(a, apple, 6000); assert.strictEqual(r.stat.nachApple, 0); assert.strictEqual(r.stat.aktualisiert, 0);
// In Apple geändert: Lumen übernimmt, eigene Felder bleiben
apple[0] = { ...apple[0], nn: 'Schweizer-Keller', t: 9000 };
r = K.appleZusammen(a, apple, 10000); assert.strictEqual(maria.nn, 'Schweizer-Keller'); assert.strictEqual(maria.gruppe, 'Familie'); assert.strictEqual(r.stat.nachApple, 0);
// In Lumen geändert: geht nach Apple
maria.notiz = 'Mag Rosen'; maria.geaendert = 11000;
r = K.appleZusammen(a, apple, 12000); assert.deepStrictEqual(r.raus.aendern.map(k => k.id), [maria.id]);
maria.syncT = 12000; maria.appleT = 12000;
// Beide geändert: neuere gewinnt (Apple)
maria.notiz = 'Lumen-Text'; maria.geaendert = 13000; apple[0] = { ...apple[0], notiz: 'Apple-Text', t: 14000 };
r = K.appleZusammen(a, apple, 15000); assert.strictEqual(maria.notiz, 'Apple-Text'); assert.strictEqual(r.raus.aendern.length, 0);
// In Apple gelöscht: in Lumen weg, wenn hier unverändert
const ohnePeter = apple.filter(y => y.id !== 'A2');
r = K.appleZusammen(a, ohnePeter, 16000); assert.strictEqual(r.stat.entfernt, 1); assert.ok(!a.kontakte.some(k => k.vn === 'Peter'));
// In Lumen gelöscht: in Apple löschen
a.apple.weg = ['A3']; a.kontakte = a.kontakte.filter(k => k.apple !== 'A3');
r = K.appleZusammen(a, ohnePeter, 17000); assert.deepStrictEqual(r.raus.loeschen, ['A3']); assert.ok(!a.kontakte.some(k => k.vn === 'Nur'));
assert.deepStrictEqual(a.apple.weg, []);
// Nur holen: nichts nach Apple, Löschungen in Apple lösen nur die Verknüpfung
const h = K.bereinigen({ kontakte: [{ vn: 'Eigen', nn: 'Kontakt' }, { vn: 'Weg', nn: 'Apple', apple: 'B9', appleT: 1, syncT: 1, geaendert: 1 }], apple: { an: true, modus: 'holen' } });
r = K.appleZusammen(h, [{ id: 'B1', vn: 'Neu', nn: 'Apple', mail: [], tel: [], adr: [], t: 1 }], 100);
assert.strictEqual(r.raus.neu.length, 0); assert.strictEqual(h.kontakte.length, 3); assert.ok(!h.kontakte.find(k => k.vn === 'Weg').apple);

// Umzug: verschlüsselt mit, Apple-Verknüpfung fällt weg
const ss = { isEncryptionAvailable: () => true, encryptString: s => Buffer.from('X' + s), decryptString: b => { const s = Buffer.from(b).toString(); if (s[0] !== 'X') throw new Error('x'); return s.slice(1); } };
const T = require('../lib/tagebuch-datei');
const alt = fs.mkdtempSync(path.join(os.tmpdir(), 'kt-')), neuDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kt-'));
T.schreiben(path.join(alt, 'kontakte.json'), a, ss);
assert.ok(!fs.readFileSync(path.join(alt, 'kontakte.json'), 'utf8').includes('Schweizer'));
const pack = umzug.packen(alt, ss, 'geheim123');
umzug.einspielen(neuDir, ss, umzug.oeffnen(pack, 'geheim123'));
const da = T.lesen(path.join(neuDir, 'kontakte.json'), ss);
assert.ok(da.verschluesselt); assert.strictEqual(da.daten.apple.an, false); assert.ok(da.daten.kontakte.every(k => !k.apple)); assert.ok(da.daten.kontakte.some(k => k.nn === 'Schweizer-Keller'));

console.log('kontakte-test: alles gut');
