// Tests für den Abgleich zwischen Geräten (node --test test/abgleich.test.js)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ab = require('../lib/abgleich');

const ordnerNeu = () => fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-abgleich-'));
// Einfaches Gerät mit einer Liste { liste: [{ id, t, u }] }
function geraet(liste, key, tresor) {
  const d = { daten: { liste: liste.map(x => ({ ...x })) }, st: { tresor, basis: {}, stand: {} } };
  d.A = {
    lesen: () => JSON.parse(JSON.stringify(d.daten)),
    zusammen: (k, l, f, b, fz) => { const r = ab.dreiWege(k, l.liste, f.liste, b, x => x.id, { zeit: x => x.u || 0, fernZuerst: fz, kopie: x => ({ ...x, id: x.id + '-k' }) }); return { obj: { liste: r.liste }, basis: r.basis }; },
    schreiben: m => { d.daten = JSON.parse(JSON.stringify(m)); }
  };
  d.sync = (ordner, erzwingen = true) => ab.bereichAbgleichen({ ordner, name: 'notizen', A: d.A, key, st: d.st, erzwingen });
  return d;
}
const texte = d => d.daten.liste.map(x => x.id + ':' + x.t).sort();

test('Tresor: Satz verpackt den Schlüssel, falscher Satz scheitert, Satz ändern behält den Schlüssel', () => {
  const { key, meta } = ab.tresorNeu('vier wörter nur für mich');
  assert.deepStrictEqual(ab.tresorOeffnen(meta, 'vier wörter nur für mich'), key);
  assert.throws(() => ab.tresorOeffnen(meta, 'falscher satz hier'));
  const meta2 = ab.tresorVerpacken(key, meta.id, 'ein ganz neuer satz');
  assert.deepStrictEqual(ab.tresorOeffnen(meta2, 'ein ganz neuer satz'), key);
  assert.throws(() => ab.tresorOeffnen(meta2, 'vier wörter nur für mich'));
  assert.ok(!JSON.stringify(meta).includes(key.toString('base64')));
});

test('Bereichsdateien: verschlüsselt, nicht zwischen Bereichen oder Tresoren vertauschbar', () => {
  const { key } = ab.tresorNeu('vier wörter nur für mich');
  const text = ab.verschluesseln(key, 'T1', 'notizen', { geheim: 'Tagebuchtext' });
  assert.ok(!text.includes('Tagebuchtext'));
  assert.deepStrictEqual(ab.entschluesseln(key, 'T1', 'notizen', text), { geheim: 'Tagebuchtext' });
  assert.throws(() => ab.entschluesseln(key, 'T1', 'passwoerter', text.replace('"bereich":"notizen"', '"bereich":"passwoerter"')));
  assert.throws(() => ab.entschluesseln(key, 'T2', 'notizen', text), e => e.code === 'TRESOR');
});

test('Zwei Geräte: erstes Verbinden nimmt beide Seiten zusammen, Löschen und Ändern gehen durch', async () => {
  const o = ordnerNeu(), { key, meta } = ab.tresorNeu('vier wörter nur für mich');
  const a = geraet([{ id: '1', t: 'A eins', u: 1 }, { id: '2', t: 'A zwei', u: 1 }], key, meta.id);
  const b = geraet([{ id: '3', t: 'B drei', u: 1 }], key, meta.id);
  await a.sync(o); await b.sync(o); await a.sync(o);
  assert.deepStrictEqual(texte(a), ['1:A eins', '2:A zwei', '3:B drei']);
  assert.deepStrictEqual(texte(b), texte(a));
  // B löscht 2 und ändert 1
  b.daten.liste = b.daten.liste.filter(x => x.id !== '2'); b.daten.liste.find(x => x.id === '1').t = 'B geändert';
  await b.sync(o); await a.sync(o);
  assert.deepStrictEqual(texte(a), ['1:B geändert', '3:B drei']);
  // A löscht 3, B hat 3 nicht angefasst
  a.daten.liste = a.daten.liste.filter(x => x.id !== '3');
  await a.sync(o); await b.sync(o);
  assert.deepStrictEqual(texte(b), ['1:B geändert']);
});

test('Gleichzeitig geändert: neuere gewinnt, ältere bleibt als Kopie, keine doppelten Kopien', async () => {
  const o = ordnerNeu(), { key, meta } = ab.tresorNeu('vier wörter nur für mich');
  const a = geraet([{ id: '1', t: 'alt', u: 1 }], key, meta.id), b = geraet([], key, meta.id);
  await a.sync(o); await b.sync(o);
  a.daten.liste[0] = { id: '1', t: 'von A', u: 5 }; b.daten.liste[0] = { id: '1', t: 'von B', u: 9 };
  await a.sync(o); await b.sync(o); await a.sync(o); await b.sync(o);
  assert.deepStrictEqual(texte(a), ['1-k:von A', '1:von B']);
  assert.deepStrictEqual(texte(b), texte(a));
});

test('Hier gelöscht, dort geändert: die Änderung bleibt', async () => {
  const o = ordnerNeu(), { key, meta } = ab.tresorNeu('vier wörter nur für mich');
  const a = geraet([{ id: '1', t: 'x', u: 1 }], key, meta.id), b = geraet([], key, meta.id);
  await a.sync(o); await b.sync(o);
  a.daten.liste = []; b.daten.liste[0].t = 'wichtig'; b.daten.liste[0].u = 2;
  await a.sync(o); await b.sync(o); await a.sync(o);
  assert.deepStrictEqual(texte(a), ['1:wichtig']);
});

test('Unterschiedliche Reihenfolge pendelt sich ein (kein endloses Hin und Her)', async () => {
  const o = ordnerNeu(), { key, meta } = ab.tresorNeu('vier wörter nur für mich');
  const a = geraet([{ id: '1', t: 'a' }, { id: '2', t: 'b' }], key, meta.id), b = geraet([{ id: '2', t: 'b' }, { id: '1', t: 'a' }], key, meta.id);
  await a.sync(o); await b.sync(o);
  const f = path.join(o, 'notizen.lumen'); const stand = () => fs.readFileSync(f, 'utf8');
  await a.sync(o); await b.sync(o); const s1 = stand();
  await a.sync(o); await b.sync(o); await a.sync(o);
  assert.strictEqual(stand(), s1);
  assert.deepStrictEqual(a.daten.liste.map(x => x.id), b.daten.liste.map(x => x.id));
});

test('Ausgelagerte iCloud-Datei: nichts überschreiben, Herunterladen anstossen', async () => {
  const o = ordnerNeu(), { key, meta } = ab.tresorNeu('vier wörter nur für mich');
  fs.writeFileSync(path.join(o, '.notizen.lumen.icloud'), 'x');
  const a = geraet([{ id: '1', t: 'a' }], key, meta.id); let geholt = null;
  const r = await ab.bereichAbgleichen({ ordner: o, name: 'notizen', A: a.A, key, st: a.st, erzwingen: true, herunterladen: n => { geholt = n; } });
  assert.strictEqual(r, false); assert.strictEqual(geholt, 'notizen');
  assert.ok(!fs.existsSync(path.join(o, 'notizen.lumen')));
});

test('iCloud-Konfliktkopie wird dazugenommen und entfernt', async () => {
  const o = ordnerNeu(), { key, meta } = ab.tresorNeu('vier wörter nur für mich');
  const a = geraet([{ id: '1', t: 'a' }], key, meta.id);
  await a.sync(o);
  fs.writeFileSync(path.join(o, 'notizen 2.lumen'), ab.verschluesseln(key, meta.id, 'notizen', { liste: [{ id: '9', t: 'aus Kopie' }] }));
  await a.sync(o);
  assert.deepStrictEqual(texte(a), ['1:a', '9:aus Kopie']);
  assert.ok(!fs.existsSync(path.join(o, 'notizen 2.lumen')));
});

test('Unverändert: kein erneutes Schreiben', async () => {
  const o = ordnerNeu(), { key, meta } = ab.tresorNeu('vier wörter nur für mich');
  const a = geraet([{ id: '1', t: 'a' }], key, meta.id);
  await a.sync(o, false); const t1 = fs.statSync(path.join(o, 'notizen.lumen')).mtimeMs;
  await new Promise(r => setTimeout(r, 20));
  await a.sync(o, false);
  assert.strictEqual(fs.statSync(path.join(o, 'notizen.lumen')).mtimeMs, t1);
});

test('Prüfwerte verraten den Inhalt nicht und hängen vom Schlüssel ab', () => {
  const k1 = ab.tresorNeu('vier wörter nur für mich').key, k2 = ab.tresorNeu('vier wörter nur für mich').key;
  assert.notStrictEqual(ab.pruefwert(k1, { pw: 'geheim' }), ab.pruefwert(k2, { pw: 'geheim' }));
  assert.strictEqual(ab.pruefwert(k1, { a: 1, b: 2 }), ab.pruefwert(k1, { b: 2, a: 1 }));
});

// ---- Haushaltsbuch und Kalender (wie die Adapter in main.js: lesen, zusammenführen, bereinigt schreiben) ----
const hbLib = require('../lib/haushalt');
const tmLib = require('../lib/termine');
function bereichGeraet(name, daten, zusammen, bereinigen, key, tresor) {
  const d = { daten: bereinigen(daten), st: { tresor, basis: {}, stand: {} } };
  d.A = { lesen: () => JSON.parse(JSON.stringify(d.daten)), zusammen, schreiben: m => { d.daten = bereinigen(JSON.parse(JSON.stringify(m))); } };
  d.sync = ordner => ab.bereichAbgleichen({ ordner, name, A: d.A, key, st: d.st, erzwingen: true });
  return d;
}
const hbGeraet = (daten, key, tresor) => bereichGeraet('haushalt', daten, ab.zusammenHaushalt, hbLib.bereinigen, key, tresor);

test('Haushaltsbuch: Buchungen beider Geräte kommen zusammen, Löschen und Budget gehen durch', async () => {
  const o = ordnerNeu(), { key, meta } = ab.tresorNeu('vier wörter nur für mich');
  const basis = hbLib.neu();
  const a = hbGeraet({ ...basis, buchungen: [{ id: 'b1', datum: '2026-12-01', betrag: 2350, art: 'aus', text: 'Migros', kat: 'lebensmittel' }] }, key, meta.id);
  const b = hbGeraet({ ...basis, buchungen: [{ id: 'b2', datum: '2026-12-02', betrag: 500000, art: 'ein', text: 'Lohn', kat: 'lohn' }] }, key, meta.id);
  await a.sync(o); await b.sync(o); await a.sync(o);
  assert.deepStrictEqual(a.daten.buchungen.map(x => x.id).sort(), ['b1', 'b2']);
  assert.deepStrictEqual(b.daten.buchungen.map(x => x.id).sort(), ['b1', 'b2']);
  // B löscht die Migros-Buchung und setzt ein Budget, A ändert die Währung
  b.daten.buchungen = b.daten.buchungen.filter(x => x.id !== 'b1');
  b.daten.kategorien.find(k => k.id === 'lebensmittel').budget = 60000;
  a.daten.waehrung = 'EUR';
  await b.sync(o); await a.sync(o); await b.sync(o);
  for (const g of [a, b]) {
    assert.deepStrictEqual(g.daten.buchungen.map(x => x.id), ['b2']);
    assert.strictEqual(g.daten.kategorien.find(k => k.id === 'lebensmittel').budget, 60000);
    assert.strictEqual(g.daten.waehrung, 'EUR');
  }
});

test('Haushaltsbuch: Dauerauftrag auf zwei Geräten gebucht ergibt keine doppelte Buchung', async () => {
  const o = ordnerNeu(), { key, meta } = ab.tresorNeu('vier wörter nur für mich');
  const w = { id: 'miete1', text: 'Miete', betrag: 150000, art: 'aus', kat: 'wohnen', rhythmus: 'monat', start: '2026-10-01' };
  const a = hbGeraet({ ...hbLib.neu(), wiederkehrend: [w] }, key, meta.id);
  await a.sync(o);
  const b = hbGeraet({ ...hbLib.neu() }, key, meta.id);
  await b.sync(o);
  // Beide Geräte buchen fällige Daueraufträge selbst (z. B. beim Öffnen des Haushaltsbuchs)
  hbLib.faelligeBuchen(a.daten, '2026-12-19'); hbLib.faelligeBuchen(b.daten, '2026-12-19');
  assert.strictEqual(a.daten.buchungen.length, 3);
  await a.sync(o); await b.sync(o); await a.sync(o);
  for (const g of [a, b]) assert.deepStrictEqual(g.daten.buchungen.map(x => x.datum).sort(), ['2026-10-01', '2026-11-01', '2026-12-01']);
  // Ältere Buchungen mit zufälliger ID (vor diesem Update) werden beim Zusammenführen ebenfalls nur einmal behalten
  const l = { ...hbLib.neu(), buchungen: [{ id: 'x1', datum: '2026-12-01', betrag: 150000, art: 'aus', kat: 'wohnen', wdh: 'miete1' }] };
  const f = { ...hbLib.neu(), buchungen: [{ id: 'y9', datum: '2026-12-01', betrag: 150000, art: 'aus', kat: 'wohnen', wdh: 'miete1' }] };
  assert.strictEqual(ab.zusammenHaushalt(key, l, f, {}).obj.buchungen.length, 1);
});

test('Kalender: Termine beider Geräte, Änderung und Löschen gehen durch; Laden ändert nichts', async () => {
  const o = ordnerNeu(), { key, meta } = ab.tresorNeu('vier wörter nur für mich');
  const sauber = d => ({ termine: (d.termine || []).map(x => tmLib.bereinigen(x, true)).filter(Boolean) });
  const neuT = (id, t, datum) => tmLib.bereinigen({ id, t, datum, von: '10:00' });
  const a = bereichGeraet('kalender', { termine: [neuT('aaaa1', 'Zahnarzt', '2026-12-22')] }, ab.zusammenTermine, sauber, key, meta.id);
  const b = bereichGeraet('kalender', { termine: [neuT('bbbb1', 'Chorprobe', '2026-12-23')] }, ab.zusammenTermine, sauber, key, meta.id);
  await a.sync(o); await b.sync(o); await a.sync(o);
  assert.deepStrictEqual(a.daten.termine.map(x => x.t).sort(), ['Chorprobe', 'Zahnarzt']);
  // Neu laden (wie nach einem Neustart) darf den Änderungszeitpunkt nicht verschieben
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-tm-'));
  fs.writeFileSync(path.join(dir, 'termine.json'), JSON.stringify({ termine: a.daten.termine }));
  assert.deepStrictEqual(new tmLib.Termine(dir).laden().termine.map(x => x.geaendert), a.daten.termine.map(x => x.geaendert));
  // B verschiebt den Zahnarzt, A löscht die Chorprobe
  const z = b.daten.termine.find(x => x.t === 'Zahnarzt'); b.daten.termine[b.daten.termine.indexOf(z)] = tmLib.bereinigen({ ...z, von: '15:00' });
  a.daten.termine = a.daten.termine.filter(x => x.t !== 'Chorprobe');
  await b.sync(o); await a.sync(o); await b.sync(o);
  for (const g of [a, b]) { assert.deepStrictEqual(g.daten.termine.map(x => x.t), ['Zahnarzt']); assert.strictEqual(g.daten.termine[0].von, '15:00'); }
});
