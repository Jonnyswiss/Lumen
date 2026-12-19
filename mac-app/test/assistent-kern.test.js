// Prüft den Sprachassistenten «Hey Lumen»: Weckwort und Befehle. Start: node test/assistent-kern.test.js
const assert = require('assert');
const K = require('../ui/assistent-kern.js');
const jetzt = new Date(2026, 11, 19, 9, 41); // Samstag, 19.12.2026, 09:41
const v = t => K.verstehen(t, jetzt);
let n = 0; const ok = (name, f) => { try { f(); n++; } catch (e) { console.error('✗', name, '\n ', e.message); process.exitCode = 1; } };

ok('Weckwort genau', () => { const w = K.weckwort('Hey Lumen, öffne den Kalender.', 'tief'); assert.ok(w.gefunden); assert.strictEqual(w.rest, 'öffne den kalender'); });
ok('Weckwort Varianten', () => { for (const s of ['Hey, Lumen!', 'Hei Lümen', 'Hallo Lumen', 'Hey Lummen', 'Okay Lumen Timer 5 Minuten', 'Hi Lumen, neue Aufgabe', 'Heilummen, neue Aufgabe']) assert.ok(K.weckwort(s, 'mittel').gefunden, s); });
ok('Weckwort nicht mitten im Satz', () => { for (const s of ['Ich habe Lumen heute installiert', 'Die Lumen-App ist gut', 'Hey du', 'Lumen und Licht']) assert.ok(!K.weckwort(s, 'tief').gefunden, s); assert.ok(!K.weckwort('Ich habe gestern mit Hans über Lumen gesprochen', 'mittel').gefunden); });
ok('Weckwort hoch', () => { assert.ok(K.weckwort('also hey Loomen wie spät', 'hoch').gefunden); assert.ok(K.weckwort('Heilungen, stell einen Timer', 'hoch').gefunden); assert.ok(!K.weckwort('Heilungen, stell einen Timer', 'mittel').gefunden); assert.ok(!K.weckwort('Hallo, wie geht es', 'hoch').gefunden); });

ok('Timer', () => { assert.deepStrictEqual(v('Timer 10 Minuten'), { art: 'timer', min: 10, titel: '' }); });
ok('Timer Wörter', () => { assert.strictEqual(v('Stell einen Timer auf zehn Minuten').min, 10); assert.strictEqual(v('Timer eine halbe Stunde').min, 30); assert.strictEqual(v('Timer anderthalb Stunden').min, 90); assert.strictEqual(v('Timer 1 Stunde und 20 Minuten').min, 80); assert.strictEqual(v('Timer 90 Sekunden').min, 1.5); assert.strictEqual(v('Timer fünfundzwanzig Minuten').min, 25); });
ok('Timer ohne Titel', () => { assert.deepStrictEqual(v('stell ein Timer auf 10 Minuten'), { art: 'timer', min: 10, titel: '' }); assert.strictEqual(v('Stelle einen Timer für 3 Minuten').titel, ''); });
ok('Timer mit Titel', () => { const r = v('Timer 8 Minuten für die Nudeln'); assert.strictEqual(r.min, 8); assert.strictEqual(r.titel, 'Nudeln'); });
ok('Erinnere mich in', () => { const r = v('Erinnere mich in 20 Minuten an die Wäsche'); assert.strictEqual(r.art, 'timer'); assert.strictEqual(r.min, 20); assert.strictEqual(r.titel, 'Wäsche'); });
ok('Timer stoppen', () => { assert.strictEqual(v('Stoppe den Timer').art, 'timerStopp'); assert.strictEqual(v('Timer aus').art, 'timerStopp'); assert.strictEqual(v('Wie lange läuft der Timer noch?').art, 'timerStand'); });
ok('Wecker', () => { assert.deepStrictEqual(v('Wecker um 6 Uhr 30'), { art: 'wecker', zeit: '06:30', datum: '2026-12-20' }); assert.strictEqual(v('Weck mich morgen um sieben').zeit, '07:00'); });

ok('Aufgabe', () => { assert.deepStrictEqual(v('Neue Aufgabe: Milch kaufen'), { art: 'aufgabe', t: 'Milch kaufen', datum: '', zeit: '', termin: false }); });
ok('Aufgabe morgen', () => { const r = v('Neue Aufgabe Milch kaufen, morgen'); assert.strictEqual(r.t, 'Milch kaufen'); assert.strictEqual(r.datum, '2026-12-20'); });
ok('Erinnerung mit Zeit', () => { const r = v('Erinnere mich morgen um 9 an den Arzttermin'); assert.strictEqual(r.art, 'aufgabe'); assert.strictEqual(r.t, 'Arzttermin'); assert.strictEqual(r.datum, '2026-12-20'); assert.strictEqual(r.zeit, '09:00'); });
ok('Erinnerung dass', () => { const r = v('Erinnere mich heute Abend um 8 daran, dass ich Mama anrufe'); assert.strictEqual(r.t, 'Mama anrufe'); assert.strictEqual(r.zeit, '20:00'); assert.strictEqual(r.datum, '2026-12-19'); });
ok('Termin', () => { const r = v('Termin Freitag 10 Uhr Zahnarzt'); assert.strictEqual(r.termin, true); assert.strictEqual(r.t, 'Zahnarzt'); assert.strictEqual(r.datum, '2026-12-25'); assert.strictEqual(r.zeit, '10:00'); });
ok('Termin halb', () => { const r = v('Neuer Termin am 24. Dezember um halb 6 abends Christmette'); assert.strictEqual(r.datum, '2026-12-24'); assert.strictEqual(r.zeit, '17:30'); assert.strictEqual(r.t, 'Christmette'); });
ok('Auf die Liste', () => { const r = v('Setz Brot auf die Liste'); assert.strictEqual(r.art, 'aufgabe'); assert.strictEqual(r.t, 'Brot'); });

ok('Notiz', () => { assert.deepStrictEqual(v('Notiere: Pfarrei anrufen'), { art: 'notiz', text: 'Pfarrei anrufen' }); assert.strictEqual(v('Schreib auf, dass ich Kerzen brauche').text, 'Ich Kerzen brauche'); });
ok('Öffnen', () => { assert.deepStrictEqual(v('Öffne den Kalender'), { art: 'oeffnen', seite: 'kalender' }); assert.strictEqual(v('Zeig mir meine Aufgaben').seite, 'aufgaben'); assert.strictEqual(v('Geh zur Startseite').seite, 'startseite'); assert.strictEqual(v('Bibel').seite, 'bibel'); assert.strictEqual(v('Ich will Tagebuch schreiben').seite, 'tagebuch'); assert.strictEqual(v('Mach die Karte auf').seite, 'karte'); });
ok('Rechnen', () => { assert.strictEqual(v('Wie viel sind 15 Prozent von 80?').ausdruck, '15 % * 80'); assert.strictEqual(v('Was ist 12 mal 7').ausdruck, '12 * 7'); assert.strictEqual(v('Rechne 100 geteilt durch 8').ausdruck, '100 / 8'); assert.strictEqual(v('Was ist drei plus vier').ausdruck, '3 + 4'); });
ok('Uhr und Datum', () => { assert.strictEqual(v('Wie spät ist es?').art, 'uhrzeit'); assert.strictEqual(v('Welcher Tag ist heute?').art, 'datum'); });
ok('Vorlesen', () => { assert.strictEqual(v('Lies mir das Evangelium vor').was, 'evangelium'); assert.strictEqual(v('Lies mir den Tagesvers vor').was, 'vers'); assert.strictEqual(v('Welcher Heilige ist heute?').was, 'heiliger'); assert.strictEqual(v('Lies die erste Lesung').was, 'lesung'); });
ok('Wetter', () => { assert.deepStrictEqual(v('Wie wird das Wetter morgen?'), { art: 'wetter', tag: 1 }); assert.strictEqual(v('Regnet es heute?').tag, 0); });
ok('Suche', () => { assert.deepStrictEqual(v('Suche nach Rezept Zopf'), { art: 'suche', q: 'rezept zopf' }); assert.strictEqual(v('Was ist ein Kolibri?').seite, 'nachschlagen'); });
ok('Übersetzen', () => { const r = v('Übersetze guten Morgen auf Englisch'); assert.strictEqual(r.seite, 'uebersetzer'); assert.strictEqual(r.q, 'guten morgen'); });
ok('Notfall und Stopp', () => { assert.strictEqual(v('Notfall').art, 'notfall'); assert.strictEqual(v('Danke').art, 'stopp'); assert.strictEqual(v('Stopp.').art, 'stopp'); assert.strictEqual(v('Was kannst du?').art, 'hilfe'); assert.strictEqual(v('Hör auf zuzuhören').art, 'aus'); });
ok('Höflich', () => { assert.strictEqual(v('Kannst du bitte einen Timer auf 5 Minuten stellen').min, 5); assert.strictEqual(v('Bitte öffne die Notizen').seite, 'notizen'); });
ok('Unbekannt', () => assert.strictEqual(v('Erzähl mir einen Witz').art, 'unbekannt'));
ok('Texte', () => { assert.strictEqual(K.datumText('2026-12-20', '09:00', jetzt), 'morgen, Sonntag um 09:00 Uhr'); assert.strictEqual(K.dauerText(1.5), '1 Minute und 30 Sekunden'); assert.strictEqual(K.dauerText(80), '1 Stunde und 20 Minuten'); });
console.log(process.exitCode ? 'Fehler gefunden' : `Sprachassistent: alle ${n} Prüfungen bestanden`);
