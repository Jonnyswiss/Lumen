// Prüft Gebete und Rosenkranz: Texte, Sätze, Schritte. Start: node test/gebete-kern.test.js
const assert = require('assert');
require('../ui/gebete-texte.js'); // setzt globalThis.LUMEN_GEBETE (window fehlt → über globalThis)
const K = require('../ui/gebete-kern.js');
const G = globalThis.LUMEN_GEBETE;
let n = 0; const ok = (name, f) => { try { f(); n++; } catch (e) { console.error('✗', name, '\n ', e.message); process.exitCode = 1; } };

ok('alle Sprachen haben dieselben Gebete', () => { const ids = Object.keys(G.de.gebete).sort(); for (const s of ['fr', 'it', 'en']) assert.deepStrictEqual(Object.keys(G[s].gebete).sort(), ids, s); });
ok('jede Reihe hat 5 Geheimnisse', () => { for (const s of ['de', 'fr', 'it', 'en']) for (const r of ['freud', 'licht', 'schmerz', 'glorreich']) assert.strictEqual(G[s].rk.reihen[r].g.length, 5, s + r); });
ok('Ausrichtung', () => { assert.strictEqual(K.gebeteFuer(G, 'de', 'ohne').length, 0); const c = K.gebeteFuer(G, 'de', 'christlich').map(g => g.id); assert.ok(c.includes('vater') && !c.includes('ave') && !c.includes('salve')); assert.strictEqual(K.gebeteFuer(G, 'de', 'katholisch').length, Object.keys(G.de.gebete).length); });
ok('Vaterunser christlich mit Lobpreis', () => { assert.ok(K.text(G, 'de', 'vater', 'christlich').a.includes('Denn dein ist das Reich')); assert.ok(!K.text(G, 'de', 'vater', 'katholisch').a.includes('Denn dein')); });
ok('Einschub im Ave Maria', () => { const t = K.text(G, 'de', 'ave', 'katholisch', ', den du, o Jungfrau, geboren hast'); assert.ok(t.v.endsWith('Jesus, den du, o Jungfrau, geboren hast.')); assert.ok(!K.text(G, 'de', 'ave').v.includes('{E}')); });
ok('Sätze', () => { const s = K.saetze(K.text(G, 'de', 'ave').ganz); assert.strictEqual(s.length, 4); assert.strictEqual(s[3], 'Amen.'); assert.deepStrictEqual(K.saetze(''), []); });
ok('Rosenkranz-Schritte', () => { const S = K.rosenkranz(G, 'de', 'freud'); const aves = S.filter(x => x.id === 'ave'); assert.strictEqual(aves.length, 53); assert.strictEqual(S.filter(x => x.art === 'geheimnis').length, 5); assert.strictEqual(S[0].id, 'kreuz'); assert.strictEqual(S[S.length - 1].id, 'kreuz'); assert.ok(aves[3].v.includes('vom Heiligen Geist empfangen')); assert.ok(aves[0].v.includes('Glauben vermehre')); });
ok('Rosenkranz in allen Sprachen', () => { for (const s of ['fr', 'it', 'en']) { const S = K.rosenkranz(G, s, 'glorreich'); assert.strictEqual(S.length, K.rosenkranz(G, 'de', 'glorreich').length); assert.ok(!S.some(x => /\{E\}|undefined/.test(x.v + x.a)), s); } });
ok('Geheimnis des Tages', () => { assert.strictEqual(K.reiheFuerTag(new Date(2026, 11, 19)), 'freud'); assert.strictEqual(K.reiheFuerTag(new Date(2026, 11, 20)), 'glorreich'); assert.strictEqual(K.reiheFuerTag(new Date(2026, 11, 24)), 'licht'); });
ok('Ansage', () => { assert.strictEqual(K.ansage('de', 2, 'Die Heimsuchung'), 'Zweites Geheimnis: Die Heimsuchung.'); assert.strictEqual(K.ansage('en', 1, 'The Annunciation'), 'First Mystery: The Annunciation.'); });

ok('Ton-Schlüssel', () => { const L = K.tonListe(G, 'de'); assert.ok(L['ave.v.freud2'].includes('zu Elisabeth')); assert.ok(L['ave.v.a1'].includes('Glauben')); assert.ok(L['rk.licht3']); assert.ok(L['vater.a.c']); const f = K.tonListe(G, 'fr'); assert.ok(!Object.keys(f).some(k => k.startsWith('ave.v.'))); for (const s of ['de','fr','it','en']) for (const r of ['freud','licht','schmerz','glorreich']) for (const x of K.rosenkranz(G, s, r)) { assert.ok(K.tonListe(G, s)[x.ton.v], s + x.ton.v); if (x.ton.a) assert.ok(K.tonListe(G, s)[x.ton.a]); } });
console.log(process.exitCode ? 'Fehler' : `✓ ${n} Prüfungen bestanden`);
