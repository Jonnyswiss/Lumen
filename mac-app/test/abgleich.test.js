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
