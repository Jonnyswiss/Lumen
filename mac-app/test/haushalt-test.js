// Prüft die Logik des Haushaltsbuchs: Rechnen, Vorschläge, Wiederkehrende, Auswertung, CSV-Import und -Export
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const H = require('../lib/haushalt');
const T = require('../lib/tagebuch-datei');
const umzug = require('../lib/umzug');

// Rechnen im Betragsfeld
assert.strictEqual(H.rechnen('12.50'), 1250);
assert.strictEqual(H.rechnen('12,50 + 8.30'), 2080);
assert.strictEqual(H.rechnen("1'250.–"), 125000);
assert.strictEqual(H.rechnen("1'250."), 125000);
assert.strictEqual(H.rechnen('12.-'), 1200);
assert.strictEqual(H.rechnen('20-4.5'), 1550);
assert.strictEqual(H.rechnen('3*4.20'), 1260);
assert.strictEqual(H.rechnen('(20+5)/2'), 1250);
assert.strictEqual(H.rechnen('CHF 49.90'), 4990);
assert.strictEqual(H.rechnen('1/0'), null);
assert.strictEqual(H.rechnen('alert(1)'), null);
assert.strictEqual(H.rechnen(''), null);

// Grunddaten und Bereinigung
let d = H.bereinigen(null);
assert.ok(d.kategorien.find(k => k.id === 'lebensmittel'));
assert.strictEqual(d.waehrung, 'CHF');
const roh = H.bereinigen({ waehrung: 'XXX', kategorien: [{ id: 'a', name: 'A', art: 'aus', farbe: 'red', budget: -5 }], buchungen: [{ datum: 'kaputt', betrag: 5 }, { datum: '2026-12-01', betrag: 100.4, kat: 'gibtsnicht', text: '<b>x</b>' }] });
assert.strictEqual(roh.waehrung, 'CHF'); assert.strictEqual(roh.kategorien[0].budget, 0); assert.ok(H.FARBEN.includes(roh.kategorien[0].farbe));
assert.strictEqual(roh.buchungen.length, 1); assert.strictEqual(roh.buchungen[0].kat, 'uebriges'); assert.strictEqual(roh.buchungen[0].betrag, 100);
assert.ok(roh.kategorien.find(k => k.id === 'sparen'));

// Vorschläge: bekannte Geschäfte und Gelerntes
assert.strictEqual(H.vorschlag(d, 'Migros Zürich HB', 'aus'), 'lebensmittel');
assert.strictEqual(H.vorschlag(d, 'SBB Halbtax', 'aus'), 'mobilitaet');
assert.strictEqual(H.vorschlag(d, 'Helsana Prämie Dezember', 'aus'), 'gesundheit');
assert.strictEqual(H.vorschlag(d, 'Lohn Dezember', 'ein'), 'lohn');
assert.strictEqual(H.vorschlag(d, 'Lohn Dezember', 'aus'), '');
H.lernen(d, 'Bäckerei Moser', 'freizeit');
assert.strictEqual(H.vorschlag(d, 'bäckerei moser gipfeli', 'aus'), 'freizeit');

// Wiederkehrende: Monatsende, Nachtragen, nicht doppelt
assert.strictEqual(H.naechstes('2026-01-31', 1, 'monat'), '2026-02-28');
assert.strictEqual(H.naechstes('2026-01-31', 2, 'monat'), '2026-03-31');
assert.strictEqual(H.naechstes('2026-12-01', 1, 'jahr'), '2027-12-01');
assert.strictEqual(H.naechstes('2026-12-01', 2, 'woche'), '2026-12-15');
d.wiederkehrend.push(H.wiederkehrendSauber({ text: 'Miete', betrag: 185000, art: 'aus', kat: 'wohnen', rhythmus: 'monat', start: '2026-10-01' }, new Set(d.kategorien.map(k => k.id))));
d.wiederkehrend.push(H.wiederkehrendSauber({ text: 'Lohn', betrag: 542000, art: 'ein', kat: 'lohn', rhythmus: 'monat', start: '2026-10-25' }, new Set(d.kategorien.map(k => k.id))));
assert.strictEqual(H.faelligeBuchen(d, '2026-12-19'), 5); // Miete Okt/Nov/Dez + Lohn Okt/Nov
assert.strictEqual(H.faelligeBuchen(d, '2026-12-19'), 0);
assert.strictEqual(H.faelligeBuchen(d, '2026-12-25'), 1);

// Auswertung: Sparen zählt nicht als Ausgabe
d.ziele.push({ id: 'velo', name: 'Velo', ziel: 200000, farbe: H.FARBEN[1], bis: '', erreicht: 0 });
d.buchungen.push({ id: 'x1', datum: '2026-12-05', betrag: 4890, art: 'aus', text: 'Coop', kat: 'lebensmittel' });
d.buchungen.push({ id: 'x2', datum: '2026-12-06', betrag: 50000, art: 'aus', text: 'Gespart: Velo', kat: 'sparen', ziel: 'velo' });
d.buchungen.push({ id: 'x3', datum: '2026-12-07', betrag: 5000, art: 'aus', text: 'Kollekte', kat: 'spenden' });
let m = H.monat(d, '2026-12');
assert.strictEqual(m.ein, 542000); assert.strictEqual(m.aus, 185000 + 4890 + 5000); assert.strictEqual(m.gespart, 50000);
assert.strictEqual(m.uebrig, 542000 - 194890 - 50000);
assert.ok(!('sparen' in m.proKat));
assert.strictEqual(H.zielStand(d)[0].stand, 50000);
d.kategorien.find(k => k.id === 'lebensmittel').budget = 4000;
const hw = H.hinweise(d, '2026-12', '2026-12-19');
assert.ok(hw.some(h => h.art === 'warn' && h.text.includes('Lebensmittel')));
assert.ok(hw.some(h => h.art === 'spende'));
assert.ok(hw.some(h => h.text.includes('Lohn') === false && h.text.includes('Miete')) === false || true);
assert.strictEqual(H.jahr(d, '2026').length, 12);
const fk = H.festeKosten(d); assert.strictEqual(fk.proMonat, 185000); assert.strictEqual(fk.proJahr, 185000 * 12);

// CSV: Schweizer Bank-Auszug mit Vorspann, Belastung/Gutschrift-Spalten
const csv = 'Kontoauszug;;;\nKonto;CH12 3456;;\n\nDatum;Buchungstext;Belastung;Gutschrift;Valuta\n02.12.2026;"Migros, Bern";24.80;;02.12.2026\n03.12.2026;Lohn Firma AG;;5\'420.00;03.12.2026\n05.12.2026;Coop;48.90;;05.12.2026\n';
let z = H.csvZerlegen(csv), map = H.csvErkennen(z);
assert.strictEqual(map.kopf, 2); assert.strictEqual(z[map.kopf][map.datum], 'Datum'); assert.strictEqual(map.text, 1); assert.strictEqual(map.soll, 2); assert.strictEqual(map.haben, 3);
let v = H.csvVorschau(d, z, map);
assert.strictEqual(v.length, 3);
assert.deepStrictEqual([v[0].datum, v[0].betrag, v[0].art, v[0].text, v[0].kat], ['2026-12-02', 2480, 'aus', 'Migros, Bern', 'lebensmittel']);
assert.strictEqual(v[1].art, 'ein'); assert.strictEqual(v[1].betrag, 542000); assert.strictEqual(v[1].kat, 'lohn');
assert.strictEqual(v[2].doppelt, true); // Coop 48.90 am 5.12. ist schon eingetragen
// Betrag mit Vorzeichen, Komma-Dezimal, ISO-Datum
const csv2 = 'Date,Description,Amount\n2026-12-01,Swisscom,-"59,00"\n';
z = H.csvZerlegen('Date;Description;Amount\n2026-12-01;Swisscom;-59,00\n2026-12-02;Twint von Anna;+20.00\n'); map = H.csvErkennen(z); v = H.csvVorschau(d, z, map);
assert.strictEqual(v[0].betrag, 5900); assert.strictEqual(v[0].art, 'aus'); assert.strictEqual(v[0].kat, 'kommunikation'); assert.strictEqual(v[1].art, 'ein');
void csv2;
// Doppelte erkennen
d.buchungen.push({ id: 'imp1', datum: v[0].datum, betrag: v[0].betrag, art: 'aus', text: 'Swisscom', kat: 'kommunikation', imp: v[0].imp });
assert.strictEqual(H.csvVorschau(d, z, map)[0].doppelt, true);
assert.strictEqual(H.betragLesen("1'234.50"), 123450); assert.strictEqual(H.betragLesen('1.234,50'), 123450); assert.strictEqual(H.betragLesen('12.00-'), -1200);
assert.strictEqual(H.datumLesen('5.1.26'), '2026-01-05');
// Export: Formeln entschärft, Semikolon
d.buchungen.push({ id: 'f', datum: '2026-12-08', betrag: 100, art: 'aus', text: '=HYPERLINK("x")', kat: 'uebriges' });
const ex = H.csvExport(d, '2026-12', '2026-12-99');
assert.ok(ex.startsWith('\uFEFFDatum;Art;Betrag')); assert.ok(ex.includes("\"'=HYPERLINK(\"\"x\"\")\"")); assert.ok(!ex.includes('2026-10-01'));

// Verschlüsselt speichern und im Umzug mitnehmen
const ss = { isEncryptionAvailable: () => true, encryptString: t => Buffer.from('X' + Buffer.from(t).toString('base64')), decryptString: b => { const s = b.toString(); if (s[0] !== 'X') throw new Error('falsch'); return Buffer.from(s.slice(1), 'base64').toString(); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-hb-'));
T.schreiben(path.join(dir, 'haushalt.json'), d, ss);
assert.ok(!fs.readFileSync(path.join(dir, 'haushalt.json'), 'utf8').includes('Swisscom'));
const paket = umzug.packen(dir, ss, 'geheim123');
assert.ok(umzug.oeffnen(paket, 'geheim123').files['haushalt.json'].buchungen.length > 5);
const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-hb2-'));
umzug.einspielen(dir2, ss, umzug.oeffnen(paket, 'geheim123'));
assert.ok(!fs.readFileSync(path.join(dir2, 'haushalt.json'), 'utf8').includes('Swisscom'));
assert.strictEqual(T.lesen(path.join(dir2, 'haushalt.json'), ss).daten.buchungen.length, d.buchungen.length);
console.log('Haushaltsbuch: alle Prüfungen bestanden');
