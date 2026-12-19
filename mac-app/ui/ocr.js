// Texterkennung (OCR) ganz auf dem Gerät: Tesseract (Apache-2.0) als WebAssembly, Sprachdaten liegen in ui/ocr/.
// Es wird nie etwas aus dem Internet geladen. Ergebnis: Text und Wörter mit Position (für das durchsuchbare PDF).
let laden = null, arbeiter = null, arbeiterSprache = '';
const SPRACHEN = { de: 'deu+eng', fr: 'fra+eng', it: 'ita+eng', en: 'eng+deu' };

function skript() {
  if (window.Tesseract) return Promise.resolve();
  return laden || (laden = new Promise((ok, nein) => {
    const s = document.createElement('script'); s.src = './ocr/tesseract.min.js';
    s.onload = () => ok(); s.onerror = () => { laden = null; nein(new Error('Die Texterkennung fehlt in dieser Lumen-Version.')); };
    document.head.appendChild(s);
  }));
}
async function holen(gewuenscht) {
  const sp = /^[a-z]{3}(\+[a-z]{3}){0,3}$/.test(gewuenscht || '') ? gewuenscht : SPRACHEN[window.LUMEN_LANG] || SPRACHEN.de;
  if (arbeiter && arbeiterSprache === sp) return arbeiter;
  await skript();
  if (arbeiter) { try { await arbeiter.terminate(); } catch {} arbeiter = null; }
  const basis = new URL('./ocr/', location.href).href;
  arbeiter = await window.Tesseract.createWorker(sp, 1, {
    workerPath: basis + 'worker.min.js', corePath: basis, langPath: basis + 'lang', gzip: true,
    workerBlobURL: false, cacheMethod: 'none', logger: () => {}
  });
  arbeiterSprache = sp;
  return arbeiter;
}

// Gemeinsames Modul (Dateitresor, Scannen, PDF-Bearbeiter). bild: Canvas, Bild, Blob oder data-URL.
// → { text, woerter: [{ t, x, y, w, h, sicherheit }], zeilen: [{ t, x, y, w, h, woerter: [...] }] } in Pixeln des Bildes.
// opt.sprachen: z. B. 'deu+eng' (sonst nach der Sprache von Lumen); opt.minSicherheit (Standard 35)
export async function erkennen(bild, opt = {}) {
  const w = await holen(opt.sprachen);
  const r = await w.recognize(bild, {}, { text: true, blocks: true });
  const woerter = [], zeilen = [], min = opt.minSicherheit ?? 35;
  const box = b => ({ x: b.x0, y: b.y0, w: b.x1 - b.x0, h: b.y1 - b.y0 });
  for (const b of r.data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) {
    const zw = [];
    for (const x of l.words || []) {
      const t = String(x.text || '').trim(); if (!t || x.confidence < min) continue;
      const wo = { t, ...box(x.bbox), sicherheit: Math.round(x.confidence) }; woerter.push(wo); zw.push(wo);
    }
    if (zw.length) zeilen.push({ t: zw.map(x => x.t).join(' '), ...box(l.bbox), woerter: zw });
  }
  return { text: String(r.data.text || '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(), woerter, zeilen };
}
export async function beenden() { if (arbeiter) { try { await arbeiter.terminate(); } catch {} arbeiter = null; } }
export const verfuegbar = async () => { try { await skript(); return true; } catch { return false; } };
