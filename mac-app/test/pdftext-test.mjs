// Prüft «Text bearbeiten» im PDF-Bearbeiter (build/pdftext.js): Absätze finden, alten Text wirklich entfernen,
// alles andere an Ort und Stelle lassen, neuen Text in der Originalschrift oder mit Ersatzschrift setzen.
// Aufruf: node test/pdftext-test.mjs  (braucht node_modules)
import assert from 'node:assert';
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, PDFName } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import * as PT from '../build/pdftext.js';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const texte = page => PT.absaetzeBilden(PT.auswerten(page)).map(a => a.text);

// 1) Standardschrift Helvetica (ohne Breitenliste) und eine TJ-Zeile mit grossem Abstand in einer Anweisung
{
  const d = await PDFDocument.create(); const p = d.addPage([595, 842]); const f = await d.embedFont(StandardFonts.Helvetica);
  p.drawText('Betrag: 240.00 Franken, zahlbar innert 30 Tagen.', { x: 72, y: 720, size: 12, font: f });
  const fk = p.node.Resources().lookup(PDFName.of('Font')).keys()[0].asString();
  p.node.addContentStream(d.context.register(d.context.flateStream(`BT ${fk} 12 Tf 72 690 Td [(Konzert) -28000 (17:00 Uhr)] TJ ET`)));
  const d2 = await PDFDocument.load(await d.save()), p2 = d2.getPage(0);
  const an = PT.auswerten(p2), abs = PT.absaetzeBilden(an);
  assert.deepStrictEqual(abs.map(a => a.text), ['Betrag: 240.00 Franken, zahlbar innert 30 Tagen.', 'Konzert', '17:00 Uhr']);
  const uhrVorher = an.glyphen.filter(g => g.uni === '1')[3] || an.glyphen.find(g => g.uni === '1' && g.y0 < 700);
  const r = await PT.seiteBearbeiten(d2, 0, [{ absatz: abs[0], text: 'Betrag: 260.00 Franken, zahlbar innert 20 Tagen.' }, { absatz: abs[1], text: 'Probe' }], async () => { throw new Error('keine Ersatzschrift nötig'); });
  assert.strictEqual(r.art, 'entfernt');
  const d3 = await PDFDocument.load(await d2.save()), an3 = PT.auswerten(d3.getPage(0));
  const t3 = PT.absaetzeBilden(an3).map(a => a.text);
  assert.ok(t3.includes('Betrag: 260.00 Franken, zahlbar innert 20 Tagen.'), t3.join(' | '));
  assert.ok(t3.includes('Probe') && t3.includes('17:00 Uhr'), t3.join(' | '));
  assert.ok(!t3.some(t => /240\.00|Konzert/.test(t)), 'alter Text ist weg');
  const uhrNachher = an3.glyphen.find(g => g.uni === '1' && Math.abs(g.y0 - uhrVorher.y0) < 0.01 && Math.abs(g.x0 - uhrVorher.x0) < 0.01);
  assert.ok(uhrNachher, '«17:00 Uhr» steht noch genau am selben Ort');
}

// 2) Eingebettete Teilschrift (Type0, Identity-H) wie aus Word oder Chrome, mehrzeiliger Absatz
{
  const d = await PDFDocument.create(); d.registerFontkit(fontkit);
  const f = await d.embedFont(fs.readFileSync(path.join(APP, 'node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf')), { subset: true });
  const p = d.addPage([595, 842]);
  ['Wir laden Sie herzlich zum Konzert am', 'Sonntag, 20. Dezember, um 17 Uhr ein.', 'Danach gibt es Punsch.'].forEach((z, i) => p.drawText(z, { x: 60, y: 700 - i * 15, size: 12, font: f }));
  p.drawText('Unterschrift', { x: 60, y: 600, size: 12, font: f });
  const d2 = await PDFDocument.load(await d.save()); d2.registerFontkit(fontkit);
  const abs = PT.absaetzeBilden(PT.auswerten(d2.getPage(0)));
  assert.strictEqual(abs[0].zeilen.length, 3); assert.strictEqual(abs[0].text, 'Wir laden Sie herzlich zum Konzert am Sonntag, 20. Dezember, um 17 Uhr ein. Danach gibt es Punsch.');
  let ersatzFuer = null;
  const ersatz = async (font, fehlt) => { ersatzFuer = fehlt; return d2.embedFont(fs.readFileSync(path.join(APP, 'node_modules/pdfjs-dist/standard_fonts/LiberationSans-Regular.ttf')), { subset: false }); };
  // nur Zeichen, die in der Teilschrift vorkommen: keine Ersatzschrift
  const r = await PT.seiteBearbeiten(d2, 0, [{ absatz: abs[0], text: abs[0].text.replace('20. Dezember, um 17 Uhr', '21. Dezember, um 17 Uhr') }], ersatz);
  assert.strictEqual(r.art, 'entfernt'); assert.strictEqual(ersatzFuer, null); assert.strictEqual(r.bericht[0].fehlend, '');
  const d3 = await PDFDocument.load(await d2.save()); d3.registerFontkit(fontkit);
  const t3 = texte(d3.getPage(0));
  assert.ok(t3[0].includes('21. Dezember') && !t3[0].includes('20. Dezember'), t3[0]);
  assert.ok(t3.includes('Unterschrift'));
  // ein Zeichen fehlt in der Teilschrift (Q): Ersatzschrift nur für dieses Zeichen
  const abs3 = PT.absaetzeBilden(PT.auswerten(d3.getPage(0)));
  const ersatz3 = async (font, fehlt) => { ersatzFuer = fehlt; return d3.embedFont(StandardFonts.Helvetica); };
  const r3 = await PT.seiteBearbeiten(d3, 0, [{ absatz: abs3[1], text: 'Quittung' }], ersatz3);
  assert.strictEqual(ersatzFuer, 'Q'); assert.strictEqual(r3.art, 'entfernt');
  const d4 = await PDFDocument.load(await d3.save());
  assert.ok(texte(d4.getPage(0)).some(t => /Q/.test(t) || /uittung/.test(t)) && !texte(d4.getPage(0)).includes('Unterschrift'));
}

// 3) Trennstriche am Zeilenende
assert.strictEqual(PT.trenner('Kir-', 'che'), ''); assert.strictEqual(PT.trenner('St.-', 'Martin'), ' '); assert.strictEqual(PT.trenner('Haus', 'und'), ' ');
assert.deepStrictEqual(PT.umbrechen('eins zwei drei vier', 9, t => t.length).map(z => z.t), ['eins zwei', 'drei vier']);
console.log('pdftext: alle Prüfungen bestanden');
