// Lumen – Dokumente: PDF lesen, bearbeiten, Seiten ordnen und umwandeln (ab 1.89).
// Alles läuft auf dem Mac. pdf.js (Apache-2.0) zeigt an, pdf-lib (MIT) schreibt PDFs, docx (MIT) schreibt Word-Dateien.
// Änderungen bleiben als Entwurf in Lumen, bis «Sichern» sie in die PDF schreibt.
import * as pdfjs from './pdfjs/pdf.min.mjs';
import * as W from './pdfwerk.js';
pdfjs.GlobalWorkerOptions.workerSrc = './pdfjs/pdf.worker.min.mjs';

const $ = id => document.getElementById(id);
const D = (c, a) => window.lumen.dokumente(c, a);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SVGNS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs) => { const e = document.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

const MARK = { gelb: '#ffd64f', gruen: '#82c878', blau: '#78aae6', rosa: '#f096aa' };
const STIFT = ['#1d3d8f', '#222222', '#a33b2b', '#2e7d4f', '#a8781f', '#ffffff'];
const SCHRIFTEN = { helv: ['Helvetica', 'Helvetica,Arial,sans-serif'], times: ['Times', '"Times New Roman",Times,serif'], cour: ['Courier', '"Courier New",Courier,monospace'] };

// ---------- Zustand ----------
let pfad = null, name = '', key = null, bytes = null, doc = null, zoom = 1.3, aktSeite = 1;
let seitenEl = [], masse = [], gesperrt = new Map(), formFelder = [], textCache = new Map();
let objekte = [], formWerte = {}, rueck = [], vor = [], werkzeug = 'waehlen', auswahl = null;
const opt = { markFarbe: 'gelb', markArt: 'markieren', textFarbe: '#1d3d8f', textGroesse: 12, schrift: 'helv', stiftFarbe: '#1d3d8f', stiftDicke: 2, marker: false, form: 'rechteck', formFarbe: '#a33b2b', fuellung: '', formDicke: 2, platzieren: null };
let unterschriften = [];

// ---------- Kleine Helfer für Hinweise und Fenster ----------
function hinweis(t, ms = 3200) { const h = el('div', 'hinweis', t); h.setAttribute('role', 'status'); document.body.append(h); setTimeout(() => h.remove(), ms); }
async function arbeit(t, fn) { const a = el('div', 'arbeit', t); document.body.append(a); await new Promise(r => setTimeout(r, 30)); try { return await fn(a); } finally { a.remove(); } }
function frage(titel, text, knoepfe) {
  return new Promise(res => {
    const m = el('div', 'modal'), b = el('div', 'box'); b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true');
    b.append(el('h3', '', titel)); if (text) b.append(el('p', '', text));
    const k = el('div', 'knoepfe');
    for (const [wert, label, sek] of knoepfe) { const x = el('button', sek ? 'sec' : '', label); x.onclick = () => { m.remove(); res(wert); }; k.append(x); }
    b.append(k); m.append(b); m.onclick = ev => { if (ev.target === m) { m.remove(); res(null); } };
    document.body.append(m); k.lastChild.focus();
  });
}

// ---------- Dateiliste links ----------
async function liste() {
  const r = await D('liste'), L = $('liste'); L.innerHTML = '';
  const gruppe = (titel, arr) => { if (!arr.length) return; L.append(el('div', 'lab', titel)); for (const x of arr) { const b = el('button', 'd' + (x.pfad === pfad ? ' on' : ''), x.name); b.title = x.pfad; b.onclick = () => oeffnen(x.pfad); L.append(b); } };
  gruppe('Zuletzt geöffnet', r.zuletzt.slice(0, 10)); gruppe('Downloads', r.downloads);
  if (!L.children.length) L.append(el('div', 'leer', 'Noch nichts geöffnet. Öffne oben ein PDF oder eine Textdatei.'));
  return r;
}
for (const b of document.querySelectorAll('#reiter button')) b.onclick = () => {
  for (const x of document.querySelectorAll('#reiter button')) x.classList.toggle('on', x === b);
  $('liste').classList.toggle('hidden', b.dataset.r !== 'dateien'); $('daumen').classList.toggle('hidden', b.dataset.r !== 'seiten');
  if (b.dataset.r === 'seiten') daumenZeichnen();
};

// ---------- Öffnen ----------
function ungesichert() { return objekte.length > 0 || Object.keys(formWerte).length > 0; }
async function oeffnen(p) {
  const r = await D('lesen', p); if (!r || r.fehler) { hinweis((r && r.fehler) || 'Diese Datei ist nicht lesbar.'); return; }
  pfad = p; name = r.name; key = r.key; aktSeite = r.seite || 1; auswahl = null; rueck = []; vor = []; textCache = new Map(); gesperrt = new Map();
  $('start').classList.add('hidden'); $('kopf').classList.remove('hidden'); $('rechts').classList.remove('hidden');
  $('titel').textContent = r.name; liste();
  const S = $('seiten'); S.innerHTML = ''; seitenEl = []; masse = [];
  if (r.art === 'text') {
    doc = null; bytes = null; objekte = []; formWerte = {};
    for (const x of ['leiste', 'reiter', 'umwandeln', 'kopie', 'sichern', 'suche']) $(x).classList.add('hidden');
    const t = el('div', 'txtdok'); t.textContent = await D('pruefen', r.daten) ? 'Dieser Text enthält Inhalte, die Lumen nicht anzeigt.' : r.daten; S.append(t);
    $('seiteNr').textContent = ''; $('panel').innerHTML = ''; $('liste2').innerHTML = ''; statusZeigen(); return;
  }
  for (const x of ['leiste', 'reiter', 'umwandeln', 'kopie', 'sichern', 'suche']) $(x).classList.remove('hidden');
  // Entwurf laden; alte Markierungen (bis 1.88) werden übernommen
  const e = r.entwurf;
  objekte = Array.isArray(e) ? e : (e && Array.isArray(e.objekte) ? e.objekte : []);
  formWerte = (e && !Array.isArray(e) && e.form) || {};
  if (!e && r.notizen && r.notizen.length) { objekte = r.notizen.map(n => ({ id: n.id, typ: 'markup', art: 'markieren', farbe: n.farbe || 'gelb', seite: n.seite, rects: n.rects, text: n.text || '', notiz: n.notiz || '' })); entwurfSichern(true); }
  try { await ladeBytes(r.daten); } catch { S.innerHTML = ''; S.append(el('div', 'start', 'Diese PDF konnte nicht geöffnet werden. Vielleicht ist sie beschädigt oder mit einem Passwort geschützt.')); return; }
  setWerkzeug('waehlen'); listeZeigen(); statusZeigen();
  if (aktSeite > 1 && seitenEl[aktSeite - 1]) setTimeout(() => seitenEl[aktSeite - 1].scrollIntoView(), 300);
}
async function ladeBytes(b) {
  bytes = b instanceof Uint8Array ? b : new Uint8Array(b); ptZuruecksetzen();
  if (doc) { try { doc.destroy(); } catch {} }
  doc = await pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise;
  const S = $('seiten'); S.innerHTML = ''; seitenEl = []; masse = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const pg = await doc.getPage(i), vp = pg.getViewport({ scale: 1 });
    masse[i] = { W: vp.width, H: vp.height };
    const d = el('div', 'pg'); d.dataset.n = i; d.style.width = vp.width * zoom + 'px'; d.style.height = vp.height * zoom + 'px'; S.append(d); seitenEl.push(d);
  }
  $('seiteNr').textContent = `Seite ${clamp(aktSeite, 1, doc.numPages)} von ${doc.numPages}`;
  await formularLesen();
  beobachten();
  if (!$('daumen').classList.contains('hidden')) daumenZeichnen();
}

// ---------- Seiten zeichnen ----------
let io = null;
function beobachten() {
  if (io) io.disconnect();
  io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) seiteZeichnen(e.target, +e.target.dataset.n); }, { root: $('feld'), rootMargin: '700px 0px' });
  for (const s of seitenEl) io.observe(s);
}
// Lumen prüft jede Seite: Text mit dem Textfilter, das Aussehen mit dem Bildfilter
async function seitePruefen(n, canvas) {
  if (gesperrt.has(n)) return gesperrt.get(n);
  const page = await doc.getPage(n), text = await seitenText(n);
  let bad = !!(text && await D('pruefen', text));
  if (!bad) {
    let c = canvas;
    if (!c) { const vp = page.getViewport({ scale: 0.7 }); c = el('canvas'); c.width = vp.width; c.height = vp.height; await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; }
    const k = Math.min(1, 512 / Math.max(c.width, c.height)), m = el('canvas'); m.width = Math.round(c.width * k); m.height = Math.round(c.height * k);
    m.getContext('2d').drawImage(c, 0, 0, m.width, m.height);
    try { bad = !!(await D('bildPruefen', m.toDataURL('image/jpeg', 0.8))); } catch { bad = false; }
  }
  gesperrt.set(n, bad); return bad;
}
async function seitenText(n) {
  if (textCache.has(n)) return textCache.get(n).text;
  const page = await doc.getPage(n), tc = await page.getTextContent();
  const text = tc.items.map(x => x.str).join(' '); textCache.set(n, { tc, text }); return text;
}
async function seiteZeichnen(div, n) {
  if (div.dataset.z === String(zoom)) return; div.dataset.z = String(zoom);
  const page = await doc.getPage(n), vp = page.getViewport({ scale: zoom });
  div.innerHTML = ''; div.style.width = vp.width + 'px'; div.style.height = vp.height + 'px'; div.classList.remove('verdeckt');
  const c = el('canvas'), ratio = window.devicePixelRatio || 1; c.width = vp.width * ratio; c.height = vp.height * ratio; c.style.width = vp.width + 'px'; c.style.height = vp.height + 'px';
  c.style.visibility = 'hidden'; div.append(c); // erst zeigen, wenn Lumen die Seite geprüft hat
  await page.render({ canvasContext: c.getContext('2d'), viewport: vp, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : null, annotationMode: pdfjs.AnnotationMode.ENABLE_FORMS }).promise;
  const bad = await seitePruefen(n, c); c.style.visibility = '';
  if (bad) { div.classList.add('verdeckt'); div.append(el('div', 'vh', 'Diese Seite enthält Inhalte, die Lumen nicht anzeigt.')); return; }
  await seitenText(n);
  const tl = el('div', 'tl'); div.append(tl); tl.style.setProperty('--scale-factor', zoom);
  try { await new pdfjs.TextLayer({ textContentSource: textCache.get(n).tc, container: tl, viewport: vp }).render(); } catch {}
  const fl = el('div', 'fl'); div.append(fl); formularZeichnen(fl, n);
  const ov = el('div', 'ov'); div.append(ov); ovAktiv(ov);
  ov.addEventListener('pointerdown', ev => ovDown(ev, div, n));
  objekteZeichnen(n);
  fremdeKommentare(page, ov);
  if (sucheBegriff) trefferMarkieren(div);
  ptVorschau(n); ptZeichnen(n);
}
function neuZeichnen() { for (const s of seitenEl) s.dataset.z = ''; beobachten(); }

// Kommentare, die schon in der PDF stehen (z. B. von Adobe oder aus Lumen), als Zettel zeigen
async function fremdeKommentare(page, ov) {
  try {
    const an = await page.getAnnotations({ intent: 'display' }), vp = page.getViewport({ scale: 1 });
    for (const a of an) if (a.subtype === 'Text') {
      const t = (a.contentsObj && a.contentsObj.str) || a.contents || ''; if (!t || await D('pruefen', t)) continue;
      const [x1, y1] = vp.convertToViewportPoint(a.rect[0], a.rect[3]);
      const p = el('div', 'o pin fremd', '✎'); p.style.left = (x1 / vp.width * 100) + '%'; p.style.top = (y1 / vp.height * 100) + '%'; p.title = t; p.style.margin = '0';
      p.onclick = () => hinweis(t, 6000); ov.append(p);
    }
  } catch {}
}

// ---------- Formulare ----------
async function formularLesen() {
  formFelder = [];
  for (let n = 1; n <= doc.numPages; n++) {
    try {
      const page = await doc.getPage(n), an = await page.getAnnotations({ intent: 'display' }), vp = page.getViewport({ scale: 1 });
      for (const a of an) {
        if (a.subtype !== 'Widget' || !a.fieldName || a.readOnly || a.hidden) continue;
        let art = null;
        if (a.fieldType === 'Tx') art = a.multiLine ? 'mehrzeilig' : 'text';
        else if (a.fieldType === 'Btn' && a.checkBox) art = 'haken';
        else if (a.fieldType === 'Btn' && a.radioButton) art = 'radio';
        else if (a.fieldType === 'Ch') art = 'auswahl';
        if (!art) continue;
        const [x1, y1, x2, y2] = vp.convertToViewportRectangle(a.rect);
        formFelder.push({ seite: n, name: a.fieldName, art, wert: a.fieldValue, export: a.buttonValue || a.exportValue, optionen: a.options || [], max: a.maxLen || 0,
          x: Math.min(x1, x2) / vp.width, y: Math.min(y1, y2) / vp.height, w: Math.abs(x2 - x1) / vp.width, h: Math.abs(y2 - y1) / vp.height, schrift: a.defaultAppearanceData && a.defaultAppearanceData.fontSize });
      }
    } catch {}
  }
  const namen = new Set(formFelder.map(f => f.name));
  $('wFormular').classList.toggle('hidden', !namen.size); $('formZahl').textContent = namen.size || '';
}
function formularZeichnen(fl, n) {
  for (const f of formFelder.filter(f => f.seite === n)) {
    let i;
    const gespeichert = f.name in formWerte ? formWerte[f.name] : undefined;
    if (f.art === 'text' || f.art === 'mehrzeilig') {
      i = el(f.art === 'text' ? 'input' : 'textarea'); if (f.art === 'text') i.type = 'text';
      i.value = gespeichert != null ? gespeichert : (typeof f.wert === 'string' ? f.wert : '');
      if (f.max) i.maxLength = f.max;
      i.style.fontSize = (f.schrift ? Math.min(f.schrift, 14) : Math.min(11, f.h * masse[n].H * 0.6)) * zoom + 'px';
      i.oninput = () => formSetzen(f.name, i.value, true); i.onchange = () => formSetzen(f.name, i.value);
    } else if (f.art === 'haken') {
      i = el('input'); i.type = 'checkbox'; i.checked = gespeichert != null ? !!gespeichert : (f.wert && f.wert !== 'Off');
      i.onchange = () => formSetzen(f.name, i.checked);
    } else if (f.art === 'radio') {
      i = el('input'); i.type = 'radio'; i.name = 'r-' + f.name; const akt = gespeichert != null ? gespeichert : f.wert; i.checked = akt != null && akt === f.export;
      i.onchange = () => { if (i.checked) formSetzen(f.name, f.export); };
    } else {
      i = el('select'); for (const o of f.optionen) { const op = el('option', '', o.displayValue); op.value = o.exportValue; i.append(op); }
      const akt = gespeichert != null ? gespeichert : (Array.isArray(f.wert) ? f.wert[0] : f.wert); if (akt != null) i.value = akt;
      i.style.fontSize = Math.min(13, f.h * masse[n].H * 0.65) * zoom + 'px';
      i.onchange = () => formSetzen(f.name, i.value);
    }
    i.setAttribute('aria-label', f.name.split('.').pop());
    Object.assign(i.style, { left: f.x * 100 + '%', top: f.y * 100 + '%', width: f.w * 100 + '%', height: f.h * 100 + '%' });
    if (f.art === 'haken' || f.art === 'radio') { const s = Math.min(f.w * masse[n].W, f.h * masse[n].H) * zoom; Object.assign(i.style, { width: s + 'px', height: s + 'px' }); }
    i.dataset.feld = f.name; fl.append(i);
  }
}
let formTimer = null;
function formSetzen(nameFeld, wert, leise) {
  if (!leise) merken();
  formWerte[nameFeld] = wert;
  for (const x of document.querySelectorAll('.fl [data-feld]')) if (x.dataset.feld === nameFeld && x.type === 'text' && x !== document.activeElement) x.value = wert;
  clearTimeout(formTimer); formTimer = setTimeout(() => { entwurfSichern(); statusZeigen(); }, leise ? 600 : 0);
}

// ---------- Objekte (Markierungen, Text, Formen, Bilder …) ----------
const proSeite = n => objekte.filter(o => o.seite === n);
function objekteZeichnen(n) {
  const div = seitenEl[n - 1]; if (!div) return; const ov = div.querySelector('.ov'); if (!ov) return;
  ov.querySelectorAll('.o:not(.fremd),svg,.hl,.wahl').forEach(x => x.remove());
  const { W: Wp, H: Hp } = masse[n];
  const svg = svgEl('svg', { viewBox: `0 0 ${Wp} ${Hp}`, preserveAspectRatio: 'none' }); ov.prepend(svg);
  for (const o of proSeite(n)) {
    if (o.typ === 'markup') {
      for (const [x, y, w, h] of o.rects) {
        if (o.art === 'markieren') { const r = svgEl('rect', { x: x * Wp, y: y * Hp, width: w * Wp, height: h * Hp, fill: MARK[o.farbe] || MARK.gelb, 'fill-opacity': .45, style: 'mix-blend-mode:multiply' }); r.dataset.id = o.id; svg.append(r); }
        else { const yy = (o.art === 'unterstreichen' ? y + h * .95 : y + h * .55) * Hp; const l = svgEl('line', { x1: x * Wp, x2: (x + w) * Wp, y1: yy, y2: yy, stroke: MARK[o.farbe] ? dunkler(MARK[o.farbe]) : '#c0392b', 'stroke-width': Math.max(1, h * Hp * .09) }); l.dataset.id = o.id; svg.append(l); const hit = svgEl('rect', { x: x * Wp, y: y * Hp, width: w * Wp, height: h * Hp, fill: 'transparent' }); hit.dataset.id = o.id; svg.append(hit); }
      }
      if (o.notiz && o.rects[0]) { const p = el('div', 'o pin', '✎'); p.style.left = `calc(${(o.rects[0][0] + o.rects[0][2]) * 100}% + 14px)`; p.style.top = o.rects[0][1] * 100 + '%'; p.title = o.notiz; p.dataset.id = o.id; p.onclick = () => zeigeNotiz(o.id); ov.append(p); }
    } else if (o.typ === 'strich') {
      const d = o.punkte.map((p, i) => (i ? 'L' : 'M') + (p[0] * Wp).toFixed(2) + ' ' + (p[1] * Hp).toFixed(2)).join(' ');
      const pa = svgEl('path', { d, fill: 'none', stroke: o.farbe, 'stroke-width': o.dicke, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-opacity': o.marker ? .4 : 1 }); pa.dataset.id = o.id; svg.append(pa);
    } else if (o.typ === 'form') {
      const pa = svgEl('path', { d: formPfad(o, Wp, Hp), fill: o.fuellung ? (o.fuellung === 'weiss' ? '#ffffff' : o.fuellung) : 'none', stroke: o.fuellung === 'weiss' ? 'none' : o.farbe, 'stroke-width': o.dicke, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
      if (!o.fuellung && (o.form === 'rechteck' || o.form === 'ellipse')) pa.setAttribute('fill', 'transparent');
      pa.dataset.id = o.id; svg.append(pa);
    } else if (o.typ === 'text') {
      const t = el('div', 'o txt'); t.dataset.id = o.id; t.textContent = o.text;
      Object.assign(t.style, { left: o.x * 100 + '%', top: o.y * 100 + '%', color: o.farbe, fontSize: o.groesse * zoom + 'px', fontFamily: SCHRIFTEN[o.schrift || 'helv'][1], fontWeight: o.fett ? 700 : 400 });
      t.ondblclick = () => textBearbeiten(t, o); ov.append(t);
    } else if (o.typ === 'notiz') {
      const p = el('div', 'o pin', '✎'); p.dataset.id = o.id; p.style.left = o.x * 100 + '%'; p.style.top = o.y * 100 + '%'; p.title = o.text || 'Notiz'; p.onclick = () => zeigeNotiz(o.id); ov.append(p);
    } else if (o.typ === 'bild') {
      const b = el('div', 'o bild'); b.dataset.id = o.id; const im = el('img'); im.src = o.url; im.alt = ''; b.append(im);
      Object.assign(b.style, { left: o.x * 100 + '%', top: o.y * 100 + '%', width: o.w * 100 + '%', height: o.h * 100 + '%' }); ov.append(b);
    } else if (o.typ === 'schwarz') {
      const b = el('div', 'o schwarz'); b.dataset.id = o.id; Object.assign(b.style, { left: o.x * 100 + '%', top: o.y * 100 + '%', width: o.w * 100 + '%', height: o.h * 100 + '%' }); b.title = 'Wird beim Sichern endgültig geschwärzt'; ov.append(b);
    }
  }
  for (const x of ov.querySelectorAll('[data-id]')) x.addEventListener('pointerdown', ev => objDown(ev, x.dataset.id, n));
  if (auswahl && auswahl.seite === n) wahlZeigen();
}
function dunkler(hex) { const v = parseInt(hex.slice(1), 16); const f = c => Math.round(((v >> c) & 255) * .7); return `rgb(${f(16)},${f(8)},${f(0)})`; }
function formPfad(o, Wp, Hp) {
  const x = o.x * Wp, y = o.y * Hp, w = o.w * Wp, h = o.h * Hp;
  if (o.form === 'rechteck') return `M${x} ${y} L${x + w} ${y} L${x + w} ${y + h} L${x} ${y + h} Z`;
  if (o.form === 'ellipse') { const rx = Math.abs(w / 2), ry = Math.abs(h / 2), cx = x + w / 2, cy = y + h / 2; return `M${cx - rx} ${cy} A${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`; }
  if (o.form === 'linie') return `M${x} ${y} L${x + w} ${y + h}`;
  if (o.form === 'pfeil') { const a = Math.atan2(h, w), L = Math.max(8, o.dicke * 4), x2 = x + w, y2 = y + h; return `M${x} ${y} L${x2} ${y2} M${x2 - L * Math.cos(a - .45)} ${y2 - L * Math.sin(a - .45)} L${x2} ${y2} L${x2 - L * Math.cos(a + .45)} ${y2 - L * Math.sin(a + .45)}`; }
  if (o.form === 'haken') return `M${x} ${y + h * .55} L${x + w * .38} ${y + h} L${x + w} ${y}`;
  if (o.form === 'kreuz') return `M${x} ${y} L${x + w} ${y + h} M${x + w} ${y} L${x} ${y + h}`;
  return '';
}

// ---------- Rückgängig / Wiederholen und Entwurf ----------
const zustand = () => JSON.stringify({ objekte, formWerte });
function merken() { rueck.push(zustand()); if (rueck.length > 150) rueck.shift(); vor = []; knoepfe(); }
function zurueck(von, nach) { if (!von.length) return; nach.push(zustand()); const z = JSON.parse(von.pop()); objekte = z.objekte; formWerte = z.formWerte; auswahl = null; nachAenderung(true); }
function knoepfe() { $('rueck').disabled = !rueck.length; $('vor').disabled = !vor.length; }
let entwurfTimer = null;
function entwurfSichern(altWeg) { clearTimeout(entwurfTimer); entwurfTimer = setTimeout(() => D('entwurf', { key, objekte: { objekte, form: formWerte }, altWeg: !!altWeg }), altWeg ? 0 : 400); }
function nachAenderung(formNeu) {
  entwurfSichern(); statusZeigen(); knoepfe(); listeZeigen();
  for (let n = 1; n <= seitenEl.length; n++) if (seitenEl[n - 1].querySelector('.ov')) objekteZeichnen(n);
  if (formNeu) for (const s of seitenEl) { const fl = s.querySelector('.fl'); if (fl) { fl.innerHTML = ''; formularZeichnen(fl, +s.dataset.n); } }
  wahlZeigen(); ptAlleVorschauen();
}
function statusZeigen() {
  const s = $('status'), n = objekte.length + Object.keys(formWerte).length;
  s.classList.toggle('hidden', !n); s.textContent = n ? '● Nicht gesichert' : '';
  s.title = 'Deine Änderungen sind in Lumen aufgehoben. «Sichern» schreibt sie in die PDF-Datei.';
}

// ---------- Werkzeuge ----------
function setWerkzeug(w) {
  werkzeug = w; if (w !== 'unterschrift' && w !== 'bild') opt.platzieren = null; ptZu();
  for (const b of document.querySelectorAll('#leiste .w[data-w]')) { b.classList.toggle('on', b.dataset.w === w); b.setAttribute('aria-pressed', b.dataset.w === w); }
  for (const ov of document.querySelectorAll('.pg .ov')) ovAktiv(ov);
  if (w !== 'waehlen' && w !== 'markieren') { auswahl = null; wahlZeigen(); }
  panelZeigen();
  for (let n = 1; n <= seitenEl.length; n++) if (seitenEl[n - 1].querySelector('.ov')) ptZeichnen(n);
  if (w === 'formular') { const f = document.querySelector('.fl [data-feld]'); if (f) { f.scrollIntoView({ block: 'center', behavior: 'smooth' }); f.focus(); } else if (formFelder[0]) { seitenEl[formFelder[0].seite - 1].scrollIntoView({ behavior: 'smooth' }); } }
}
function ovAktiv(ov) {
  const aktiv = ['text', 'notiz', 'zeichnen', 'formen', 'schwaerzen'].includes(werkzeug) || opt.platzieren;
  ov.classList.toggle('aktiv', !!aktiv); ov.classList.toggle('text', werkzeug === 'text'); ov.classList.toggle('pt', werkzeug === 'textbearbeiten');
}
for (const b of document.querySelectorAll('#leiste .w[data-w]')) b.onclick = () => {
  if (b.dataset.w === 'bild') return bildWaehlen();
  setWerkzeug(b.dataset.w);
};

function farbReihe(farben, aktuell, setzen, istMark) {
  const r = el('div', 'reihe');
  for (const f of farben) { const b = el('button', 'farbe' + (f === aktuell ? ' on' : '')); b.style.background = istMark ? MARK[f] : f; b.title = istMark ? f : f; b.setAttribute('aria-label', 'Farbe ' + (istMark ? f : f)); b.onclick = () => { setzen(f); panelZeigen(); }; r.append(b); }
  return r;
}
function chips(liste, aktuell, setzen) {
  const r = el('div', 'reihe');
  for (const [wert, label] of liste) { const b = el('button', 'chip' + (wert === aktuell ? ' on' : ''), label); b.onclick = () => { setzen(wert); panelZeigen(); }; r.append(b); }
  return r;
}
function panelZeigen() {
  const P = $('panel'); P.innerHTML = '';
  const kopf = (t, p) => { P.append(el('h3', '', t)); if (p) P.append(el('p', '', p)); };
  const lab = t => P.append(el('div', 'lab', t));
  if (werkzeug === 'textbearbeiten') {
    kopf('Text bearbeiten', 'Klicke auf einen Absatz oder eine Zeile und schreib einfach. Lumen übernimmt Schrift, Grösse und Farbe aus der PDF und entfernt den alten Text beim Sichern wirklich.');
    const n = objekte.filter(o => o.typ === 'ersatz').length;
    if (n) P.append(el('div', 'ptzahl', n === 1 ? '1 Stelle geändert' : n + ' Stellen geändert'));
    P.append(el('p', '', 'Fehlt ein Buchstabe in der Schrift der PDF, nimmt Lumen ihn aus der ähnlichsten Schrift auf deinem Mac. Gescannte Seiten: «Text erkennen» drücken, dann geht es ebenso, der alte Text wird dort abgedeckt.'));
    P.append(el('p', '', 'Fertig mit ⌘↩, abbrechen mit Esc. Gesichert wird erst mit «Sichern».'));
  }
  else if (werkzeug === 'waehlen') { kopf('Lesen und auswählen', 'Wähle Text mit der Maus aus, dann erscheinen Farben, Notiz, Kopieren und Schwärzen. Eigene Texte, Bilder und Formen kannst du anklicken und verschieben.'); }
  else if (werkzeug === 'markieren') {
    kopf('Markieren', 'Ziehe mit der Maus über Text. Er wird sofort markiert.');
    lab('Art'); P.append(chips([['markieren', 'Markieren'], ['unterstreichen', 'Unterstreichen'], ['durchstreichen', 'Durchstreichen']], opt.markArt, v => opt.markArt = v));
    lab('Farbe'); P.append(farbReihe(Object.keys(MARK), opt.markFarbe, f => opt.markFarbe = f, true));
  } else if (werkzeug === 'text') {
    kopf('Text schreiben', 'Klicke auf die Seite und schreibe los. Doppelklick auf einen Text, um ihn zu ändern. Tipp: Mit «Formen → Abdecken» deckst du alten Text weiss ab und schreibst neuen darüber.');
    lab('Schrift'); P.append(chips(Object.entries(SCHRIFTEN).map(([k, v]) => [k, v[0]]), opt.schrift, v => { opt.schrift = v; aufAuswahl({ schrift: v }); }));
    lab('Grösse'); P.append(chips([[9, '9'], [11, '11'], [12, '12'], [14, '14'], [18, '18'], [24, '24']], opt.textGroesse, v => { opt.textGroesse = v; aufAuswahl({ groesse: v }); }));
    lab('Farbe'); P.append(farbReihe(STIFT.slice(0, 5), opt.textFarbe, f => { opt.textFarbe = f; aufAuswahl({ farbe: f }); }));
  } else if (werkzeug === 'notiz') { kopf('Notiz anheften', 'Klicke auf die Stelle, an die der Zettel soll. Andere PDF-Programme zeigen ihn als Kommentar.'); }
  else if (werkzeug === 'zeichnen') {
    kopf('Zeichnen', 'Zeichne mit Maus oder Trackpad direkt auf die Seite.');
    lab('Stift'); P.append(chips([[false, 'Stift'], [true, 'Textmarker']], opt.marker, v => { opt.marker = v; if (v && opt.stiftDicke < 8) opt.stiftDicke = 12; if (!v && opt.stiftDicke > 6) opt.stiftDicke = 2; }));
    lab('Dicke'); P.append(chips(opt.marker ? [[8, 'Schmal'], [12, 'Mittel'], [18, 'Breit']] : [[1, 'Fein'], [2, 'Mittel'], [4, 'Dick']], opt.stiftDicke, v => opt.stiftDicke = v));
    lab('Farbe'); P.append(farbReihe(opt.marker ? Object.values(MARK) : STIFT.slice(0, 5), opt.stiftFarbe, f => opt.stiftFarbe = f));
  } else if (werkzeug === 'formen') {
    kopf('Formen', 'Ziehe auf der Seite ein Rechteck, einen Kreis, eine Linie oder einen Pfeil auf.');
    lab('Form'); P.append(chips([['rechteck', 'Rechteck'], ['ellipse', 'Kreis'], ['linie', 'Linie'], ['pfeil', 'Pfeil'], ['abdecken', 'Abdecken (weiss)']], opt.form === 'rechteck' && opt.fuellung === 'weiss' ? 'abdecken' : opt.form, v => { if (v === 'abdecken') { opt.form = 'rechteck'; opt.fuellung = 'weiss'; } else { opt.form = v; if (opt.fuellung === 'weiss') opt.fuellung = ''; } }));
    if (opt.fuellung !== 'weiss') {
      lab('Dicke'); P.append(chips([[1, 'Fein'], [2, 'Mittel'], [4, 'Dick']], opt.formDicke, v => opt.formDicke = v));
      lab('Farbe'); P.append(farbReihe(STIFT.slice(0, 5), opt.formFarbe, f => { opt.formFarbe = f; aufAuswahl({ farbe: f }); }));
    } else P.append(el('p', '', 'Deckt Inhalte weiss ab, zum Beispiel um Text zu ersetzen. Wichtig: Darunter bleibt der Text in der Datei. Für Vertrauliches nimm «Schwärzen».'));
  } else if (werkzeug === 'unterschrift') {
    kopf('Unterschreiben', opt.platzieren ? 'Klicke jetzt auf die Stelle in der Seite.' : 'Wähle deine Unterschrift und klicke dann auf die Stelle in der Seite. Danach kannst du sie verschieben und an der Ecke grösser oder kleiner ziehen.');
    for (const [i, u] of unterschriften.entries()) {
      const s = el('div', 'sig'); const im = el('img'); im.src = u; im.alt = 'Unterschrift ' + (i + 1); s.append(im);
      const x = el('button', 'x', '×'); x.title = 'Unterschrift löschen'; x.onclick = async ev => { ev.stopPropagation(); unterschriften.splice(i, 1); unterschriften = await D('unterschriften', unterschriften); panelZeigen(); }; s.append(x);
      s.onclick = () => { opt.platzieren = { typ: 'bild', url: u, breite: 150 }; setWerkzeug('unterschrift'); hinweis('Klicke auf die Stelle, an die die Unterschrift soll.'); };
      s.tabIndex = 0; s.setAttribute('role', 'button'); s.onkeydown = ev => { if (ev.key === 'Enter') s.onclick(); };
      P.append(s);
    }
    if (!unterschriften.length) P.append(el('p', '', 'Noch keine Unterschrift gespeichert. Sie bleibt nur auf diesem Mac.'));
    const neu = el('button', 'breit', 'Unterschrift zeichnen …'); neu.onclick = unterschriftZeichnen; P.append(neu);
    const foto = el('button', 'sec breit', 'Aus Foto oder Scan …'); foto.onclick = unterschriftFoto; P.append(foto);
    lab('Schnell einfügen');
    const r = el('div', 'reihe');
    const heute = new Date().toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { day: '2-digit', month: '2-digit', year: 'numeric' });
    for (const [label, fn] of [['Datum ' + heute, () => ({ typ: 'text', text: heute, groesse: 12 })], ['✓ Häkchen', () => ({ typ: 'form', form: 'haken', w: 14, h: 12 })], ['✗ Kreuz', () => ({ typ: 'form', form: 'kreuz', w: 11, h: 11 })], ['Initialen', null]]) {
      const b = el('button', 'chip', label);
      b.onclick = async () => {
        if (!fn) { const ini = await initialenFragen(); if (!ini) return; opt.platzieren = { typ: 'text', text: ini, groesse: 14 }; }
        else opt.platzieren = fn();
        setWerkzeug('unterschrift'); hinweis('Klicke auf die Stelle in der Seite.');
      };
      r.append(b);
    }
    P.append(r);
  } else if (werkzeug === 'schwaerzen') {
    kopf('Schwärzen', 'Ziehe ein Rechteck über alles, was niemand sehen soll, oder wähle Text aus. Beim Sichern wird die Seite neu aufgebaut: Was darunter lag, ist danach wirklich weg, auch für Kopieren und Suchen.');
    P.append(el('p', '', 'Hinweis: Auf geschwärzten Seiten lässt sich der übrige Text danach nicht mehr auswählen, und Formularfelder dort werden fest eingetragen.'));
  } else if (werkzeug === 'formular') {
    kopf('Formular ausfüllen', `Diese PDF hat ${new Set(formFelder.map(f => f.name)).size} Felder. Klicke hinein und schreibe, mit Tab geht es zum nächsten Feld. «Sichern» schreibt die Antworten in die PDF, sie bleibt ausfüllbar.`);
  }
}
function aufAuswahl(werte) { const o = auswahl && objekte.find(x => x.id === auswahl.id); if (!o) return; merken(); for (const k in werte) if (k in o || o.typ === 'text' || (o.typ === 'form' && k === 'farbe')) o[k] = werte[k]; nachAenderung(); }
async function initialenFragen() {
  return new Promise(res => {
    const m = el('div', 'modal'), b = el('div', 'box'); b.setAttribute('role', 'dialog');
    b.append(el('h3', '', 'Initialen'), el('p', '', 'Zum Beispiel für jede Seite eines Vertrags.'));
    const i = el('input'); i.type = 'text'; i.maxLength = 6; i.placeholder = 'z. B. H. M.'; b.append(i);
    const k = el('div', 'knoepfe'), ab = el('button', 'sec', 'Abbrechen'), ok = el('button', '', 'Einfügen');
    ab.onclick = () => { m.remove(); res(null); }; ok.onclick = () => { m.remove(); res(i.value.trim()); };
    i.onkeydown = ev => { if (ev.key === 'Enter') ok.onclick(); if (ev.key === 'Escape') ab.onclick(); };
    k.append(ab, ok); b.append(k); m.append(b); document.body.append(m); i.focus();
  });
}

// ---------- Maus auf der Seite ----------
function punkt(ev, div) { const r = div.getBoundingClientRect(); return [clamp((ev.clientX - r.left) / r.width, 0, 1), clamp((ev.clientY - r.top) / r.height, 0, 1)]; }
function ovDown(ev, div, n) {
  if (ev.button !== 0 || ev.target.closest('[data-id]')) return;
  const ov = ev.currentTarget, [x0, y0] = punkt(ev, div), { W: Wp, H: Hp } = masse[n];
  if (opt.platzieren) {
    ev.preventDefault(); const p = opt.platzieren; opt.platzieren = null; merken();
    let o;
    if (p.typ === 'bild') { const im = new Image(); im.src = p.url; const ar = (im.naturalHeight || 1) / (im.naturalWidth || 3); const w = p.breite / Wp, h = (p.breite * ar) / Hp; o = { id: uid(), typ: 'bild', seite: n, x: clamp(x0 - w / 2, 0, 1 - w), y: clamp(y0 - h / 2, 0, 1 - h), w, h, url: p.url }; }
    else if (p.typ === 'text') o = { id: uid(), typ: 'text', seite: n, x: x0, y: y0 - p.groesse * .6 / Hp, text: p.text, groesse: p.groesse, farbe: opt.textFarbe, schrift: opt.schrift };
    else o = { id: uid(), typ: 'form', form: p.form, seite: n, x: x0 - p.w / 2 / Wp, y: y0 - p.h / 2 / Hp, w: p.w / Wp, h: p.h / Hp, farbe: opt.textFarbe, dicke: 1.6, fuellung: '' };
    objekte.push(o); auswahl = { id: o.id, seite: n }; nachAenderung(); ovAktiv(ov); panelZeigen(); return;
  }
  if (werkzeug === 'text') {
    ev.preventDefault(); merken();
    const o = { id: uid(), typ: 'text', seite: n, x: x0, y: y0 - opt.textGroesse * .65 / Hp, text: '', groesse: opt.textGroesse, farbe: opt.textFarbe, schrift: opt.schrift };
    objekte.push(o); objekteZeichnen(n); const t = div.querySelector(`.o.txt[data-id="${o.id}"]`); if (t) textBearbeiten(t, o, true); return;
  }
  if (werkzeug === 'notiz') {
    ev.preventDefault(); merken(); const o = { id: uid(), typ: 'notiz', seite: n, x: x0, y: y0, text: '' };
    objekte.push(o); nachAenderung(); zeigeNotiz(o.id); return;
  }
  if (werkzeug === 'zeichnen') {
    ev.preventDefault(); ov.setPointerCapture(ev.pointerId);
    const pts = [[x0, y0]], svg = ov.querySelector('svg');
    const pa = svgEl('path', { fill: 'none', stroke: opt.stiftFarbe, 'stroke-width': opt.stiftDicke, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-opacity': opt.marker ? .4 : 1 }); svg.append(pa);
    const mal = () => pa.setAttribute('d', pts.map((p, i) => (i ? 'L' : 'M') + p[0] * Wp + ' ' + p[1] * Hp).join(' '));
    const move = e => { const q = punkt(e, div), l = pts[pts.length - 1]; if (Math.hypot((q[0] - l[0]) * Wp, (q[1] - l[1]) * Hp) > 1.2) { pts.push(q); mal(); } };
    const up = () => { ov.removeEventListener('pointermove', move); ov.removeEventListener('pointerup', up); if (pts.length < 2) pts.push([x0 + .001, y0]); merken(); objekte.push({ id: uid(), typ: 'strich', seite: n, punkte: pts.map(p => [+p[0].toFixed(5), +p[1].toFixed(5)]), farbe: opt.stiftFarbe, dicke: opt.stiftDicke, marker: opt.marker }); nachAenderung(); };
    ov.addEventListener('pointermove', move); ov.addEventListener('pointerup', up); mal(); return;
  }
  if (werkzeug === 'formen' || werkzeug === 'schwaerzen') {
    ev.preventDefault(); ov.setPointerCapture(ev.pointerId);
    const schwarz = werkzeug === 'schwaerzen', o = schwarz ? { id: uid(), typ: 'schwarz', seite: n, x: x0, y: y0, w: 0, h: 0 } : { id: uid(), typ: 'form', form: opt.form, seite: n, x: x0, y: y0, w: 0, h: 0, farbe: opt.formFarbe, dicke: opt.formDicke, fuellung: opt.fuellung };
    const svg = ov.querySelector('svg'), vorschau = svgEl('path', { fill: schwarz ? '#111' : (o.fuellung === 'weiss' ? '#fff' : 'none'), stroke: schwarz ? 'none' : (o.fuellung === 'weiss' ? '#a8781f' : o.farbe), 'stroke-width': o.dicke || 1, 'stroke-dasharray': o.fuellung === 'weiss' ? '4 3' : '' }); svg.append(vorschau);
    const linie = !schwarz && ['linie', 'pfeil'].includes(o.form);
    const move = e => { const [x, y] = punkt(e, div); o.w = x - x0; o.h = y - y0; const q = linie ? o : norm({ ...o }); vorschau.setAttribute('d', schwarz ? formPfad({ ...q, form: 'rechteck' }, Wp, Hp) : formPfad(q, Wp, Hp)); };
    const up = () => { ov.removeEventListener('pointermove', move); ov.removeEventListener('pointerup', up); vorschau.remove();
      if (Math.abs(o.w * Wp) < 3 && Math.abs(o.h * Hp) < 3) return;
      if (!linie) norm(o); merken(); objekte.push(o); auswahl = schwarz ? null : { id: o.id, seite: n }; nachAenderung(); };
    ov.addEventListener('pointermove', move); ov.addEventListener('pointerup', up);
  }
}
function norm(o) { if (o.w < 0) { o.x += o.w; o.w = -o.w; } if (o.h < 0) { o.y += o.h; o.h = -o.h; } return o; }

// Objekte anklicken, verschieben, Grösse ändern
function objDown(ev, id, n) {
  const o = objekte.find(x => x.id === id); if (!o || ev.button !== 0) return;
  if (o.typ === 'notiz' || (o.typ === 'markup' && werkzeug !== 'waehlen')) return;
  if (!['waehlen', 'markieren', 'text', 'formen', 'unterschrift', 'schwaerzen', 'zeichnen', 'notiz'].includes(werkzeug)) return;
  const t = ev.currentTarget; if (t.isContentEditable) return;
  ev.preventDefault(); ev.stopPropagation();
  auswahl = { id, seite: n }; wahlZeigen();
  if (o.typ === 'markup') return;
  const div = seitenEl[n - 1], start = punkt(ev, div), alt = JSON.stringify(o); let bewegt = false;
  const move = e => { const p = punkt(e, div), dx = p[0] - start[0], dy = p[1] - start[1]; if (!bewegt && Math.hypot(dx * masse[n].W, dy * masse[n].H) < 2) return; bewegt = true; verschieben(o, JSON.parse(alt), dx, dy); objekteZeichnen(n); };
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); if (bewegt) { rueck.push(JSON.stringify({ objekte: objekte.map(x => x.id === o.id ? JSON.parse(alt) : x), formWerte })); vor = []; nachAenderung(); } };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
}
function verschieben(o, a, dx, dy) {
  if (o.typ === 'strich') o.punkte = a.punkte.map(p => [p[0] + dx, p[1] + dy]);
  else { o.x = a.x + dx; o.y = a.y + dy; }
}
function rahmen(o, n) {
  const { W: Wp, H: Hp } = masse[n];
  if (o.typ === 'strich') { const xs = o.punkte.map(p => p[0]), ys = o.punkte.map(p => p[1]); const pad = o.dicke / 2 / Wp; return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + 2 * pad, Math.max(...ys) - Math.min(...ys) + 2 * pad]; }
  if (o.typ === 'markup') { const r = o.rects; const x = Math.min(...r.map(q => q[0])), y = Math.min(...r.map(q => q[1])); return [x, y, Math.max(...r.map(q => q[0] + q[2])) - x, Math.max(...r.map(q => q[1] + q[3])) - y]; }
  if (o.typ === 'text') { const t = seitenEl[n - 1].querySelector(`.o.txt[data-id="${o.id}"]`); const dr = seitenEl[n - 1].getBoundingClientRect(); if (t) { const r = t.getBoundingClientRect(); return [o.x, o.y, r.width / dr.width, r.height / dr.height]; } return [o.x, o.y, .1, .02]; }
  if (o.typ === 'form' && (o.form === 'linie' || o.form === 'pfeil')) return [Math.min(o.x, o.x + o.w), Math.min(o.y, o.y + o.h), Math.abs(o.w), Math.abs(o.h)];
  return [o.x, o.y, o.w, o.h];
}
let leiste = null;
function wahlZeigen() {
  document.querySelectorAll('.wahl').forEach(x => x.remove()); if (leiste) { leiste.remove(); leiste = null; }
  const o = auswahl && objekte.find(x => x.id === auswahl.id); if (!o) { auswahl = null; return; }
  const div = seitenEl[o.seite - 1]; const ov = div && div.querySelector('.ov'); if (!ov) return;
  const [x, y, w, h] = rahmen(o, o.seite), f = el('div', 'wahl');
  Object.assign(f.style, { left: `calc(${x * 100}% - 4px)`, top: `calc(${y * 100}% - 4px)`, width: `calc(${w * 100}% + 8px)`, height: `calc(${h * 100}% + 8px)` });
  if (['bild', 'schwarz'].includes(o.typ) || (o.typ === 'form' && !['linie', 'pfeil'].includes(o.form)) || o.typ === 'text') {
    const g = el('div', 'griff'); g.title = o.typ === 'text' ? 'Schrift grösser oder kleiner ziehen' : 'Grösse ändern'; f.append(g);
    g.addEventListener('pointerdown', ev => {
      ev.preventDefault(); ev.stopPropagation(); const alt = JSON.stringify(o), start = punkt(ev, div), ar = o.h / (o.w || 1);
      const move = e => { const p = punkt(e, div), dx = p[0] - start[0], dy = p[1] - start[1], a = JSON.parse(alt);
        if (o.typ === 'text') { o.groesse = clamp(Math.round(a.groesse * (1 + dy * masse[o.seite].H / (a.groesse * 1.25))), 6, 96); }
        else { o.w = Math.max(.01, a.w + dx); o.h = o.typ === 'bild' ? o.w * ar : Math.max(.005, a.h + dy); }
        objekteZeichnen(o.seite); };
      const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); rueck.push(JSON.stringify({ objekte: objekte.map(x => x.id === o.id ? JSON.parse(alt) : x), formWerte })); vor = []; nachAenderung(); };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    });
  }
  ov.append(f);
  // kleine Leiste über der Auswahl
  leiste = el('div', 'wahlleiste'); leiste.setAttribute('role', 'toolbar');
  const farben = o.typ === 'markup' ? Object.keys(MARK) : (['text', 'form', 'strich'].includes(o.typ) ? STIFT.slice(0, 5) : []);
  for (const fa of farben) { const b = el('button'); const i = el('i'); i.style.background = o.typ === 'markup' ? MARK[fa] : fa; b.append(i); b.title = 'Farbe'; b.setAttribute('aria-label', 'Farbe ' + fa); b.onclick = () => { merken(); o.farbe = fa; nachAenderung(); }; leiste.append(b); }
  if (o.typ === 'text') { const b = el('button', '', 'Ändern'); b.onclick = () => { const t = div.querySelector(`.o.txt[data-id="${o.id}"]`); if (t) textBearbeiten(t, o); }; leiste.append(b); const f2 = el('button', '', 'F'); f2.style.fontWeight = '800'; f2.title = 'Fett'; f2.onclick = () => { merken(); o.fett = !o.fett; nachAenderung(); }; leiste.append(f2); }
  if (o.typ === 'markup') { const b = el('button', '', 'Notiz'); b.onclick = () => zeigeNotiz(o.id); leiste.append(b); }
  const weg = el('button', '', 'Löschen'); weg.onclick = () => objLoeschen(o.id); leiste.append(weg);
  document.body.append(leiste);
  const r = f.getBoundingClientRect(); leiste.style.left = clamp(r.left + r.width / 2 - leiste.offsetWidth / 2, 8, innerWidth - leiste.offsetWidth - 8) + 'px'; leiste.style.top = (r.top > 60 ? r.top - 44 : r.bottom + 8) + 'px';
}
function objLoeschen(id) { merken(); objekte = objekte.filter(x => x.id !== id); auswahl = null; nachAenderung(); }
function textBearbeiten(t, o, neu) {
  if (!neu) merken();
  t.contentEditable = 'true'; t.focus();
  const r = document.createRange(); r.selectNodeContents(t); if (neu) r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  t.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Escape') t.blur(); };
  t.onblur = () => { t.contentEditable = 'false'; o.text = t.innerText.replace(/\n$/, ''); if (!o.text.trim()) { objekte = objekte.filter(x => x !== o); auswahl = null; } else auswahl = { id: o.id, seite: o.seite }; nachAenderung(); };
}

// ---------- Textauswahl: kleine Leiste ----------
function auswahlRects() {
  const sel = getSelection(); if (!sel || sel.isCollapsed || !sel.toString().trim()) return null;
  const r = sel.getRangeAt(0), start = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement, pg = start && start.closest('.pg'); if (!pg) return null;
  const pr = pg.getBoundingClientRect();
  const rects = [...r.getClientRects()].filter(x => x.width > 1 && x.height > 1 && x.left >= pr.left - 2 && x.right <= pr.right + 2 && x.top >= pr.top - 2 && x.bottom <= pr.bottom + 2).map(x => [(x.left - pr.left) / pr.width, (x.top - pr.top) / pr.height, x.width / pr.width, x.height / pr.height]);
  return rects.length ? { pg, n: +pg.dataset.n, rects: zusammenfassen(rects), text: sel.toString().trim(), box: r.getBoundingClientRect() } : null;
}
function zusammenfassen(rects) {
  // Rechtecke derselben Zeile zusammenlegen, damit sich Markierungen nicht doppelt überlagern
  const out = []; for (const r of rects.sort((a, b) => a[1] - b[1] || a[0] - b[0])) {
    const l = out[out.length - 1];
    if (l && Math.abs(l[1] - r[1]) < r[3] * .5 && r[0] <= l[0] + l[2] + .01) { const x2 = Math.max(l[0] + l[2], r[0] + r[2]), y2 = Math.max(l[1] + l[3], r[1] + r[3]); l[1] = Math.min(l[1], r[1]); l[2] = x2 - l[0]; l[3] = y2 - l[1]; }
    else out.push([...r]);
  }
  return out.slice(0, 60);
}
function markupAnlegen(a, art, farbe, notiz) {
  merken(); const o = { id: uid(), typ: 'markup', art, farbe, seite: a.n, rects: a.rects, text: a.text.slice(0, 2000), notiz: '' };
  objekte.push(o); getSelection().removeAllRanges(); $('pop').style.display = 'none'; nachAenderung();
  if (notiz) zeigeNotiz(o.id);
}
document.addEventListener('mouseup', ev => setTimeout(() => {
  const pop = $('pop'); if (pop.contains(ev.target)) return;
  const a = auswahlRects(); if (!a) { pop.style.display = 'none'; return; }
  if (werkzeug === 'markieren') { markupAnlegen(a, opt.markArt, opt.markFarbe); return; }
  if (werkzeug === 'schwaerzen') { merken(); for (const [x, y, w, h] of a.rects) objekte.push({ id: uid(), typ: 'schwarz', seite: a.n, x, y, w, h }); getSelection().removeAllRanges(); nachAenderung(); return; }
  if (werkzeug !== 'waehlen') return;
  pop.innerHTML = '';
  for (const f of Object.keys(MARK)) { const b = el('button'); const i = el('i'); i.style.background = MARK[f]; b.append(i); b.title = 'Markieren'; b.setAttribute('aria-label', 'Markieren ' + f); b.onmousedown = e => { e.preventDefault(); markupAnlegen(a, 'markieren', f); }; pop.append(b); }
  pop.append(el('span', 't'));
  const knopf = (label, titel, fn) => { const b = el('button', '', label); b.title = titel; b.onmousedown = e => { e.preventDefault(); fn(); }; pop.append(b); };
  knopf('U̲', 'Unterstreichen', () => markupAnlegen(a, 'unterstreichen', 'blau'));
  knopf('S̶', 'Durchstreichen', () => markupAnlegen(a, 'durchstreichen', 'rosa'));
  knopf('Notiz', 'Markieren mit Notiz', () => markupAnlegen(a, 'markieren', 'gelb', true));
  knopf('Kopieren', 'Text kopieren', () => { navigator.clipboard.writeText(a.text).catch(() => {}); pop.style.display = 'none'; hinweis('Kopiert'); });
  knopf('Schwärzen', 'Endgültig schwärzen', () => { merken(); for (const [x, y, w, h] of a.rects) objekte.push({ id: uid(), typ: 'schwarz', seite: a.n, x, y, w, h }); getSelection().removeAllRanges(); pop.style.display = 'none'; nachAenderung(); });
  pop.style.display = 'flex';
  pop.style.left = clamp(a.box.left + a.box.width / 2 - pop.offsetWidth / 2, 8, innerWidth - pop.offsetWidth - 8) + 'px'; pop.style.top = Math.max(8, a.box.top - 46) + 'px';
}, 10));
document.addEventListener('pointerdown', ev => {
  if (ev.target.closest('.wahlleiste,.wahl,[data-id],.rechts,.modal,.menue,.pop,.kopf')) return;
  if (auswahl) { auswahl = null; wahlZeigen(); }
});

// ---------- Liste rechts: Markierungen und Notizen ----------
function listeZeigen() {
  const box = $('liste2'); box.innerHTML = '';
  if (sucheErgebnis) { sucheZeigen(box); return; }
  const mit = objekte.filter(o => o.typ === 'markup' || o.typ === 'notiz');
  box.append(el('div', 'lab', 'Markierungen und Notizen'));
  if (!mit.length) { box.append(el('div', 'leer', 'Markiere Text oder hefte eine Notiz an, dann erscheint sie hier.')); return; }
  for (const m of mit.sort((a, b) => a.seite - b.seite || ((a.rects ? a.rects[0][1] : a.y) - (b.rects ? b.rects[0][1] : b.y)))) {
    const c = el('div', 'n'); c.id = 'n-' + m.id;
    const x = el('button', 'x', '×'); x.title = 'Löschen'; x.setAttribute('aria-label', 'Löschen'); x.onclick = ev => { ev.stopPropagation(); objLoeschen(m.id); };
    c.append(x, el('div', 's', 'Seite ' + m.seite + (m.typ === 'notiz' ? ' · Notizzettel' : m.art !== 'markieren' ? ' · ' + (m.art === 'unterstreichen' ? 'Unterstrichen' : 'Durchgestrichen') : '')));
    if (m.typ === 'markup') { const q = el('q', '', m.text.length > 180 ? m.text.slice(0, 180) + '…' : m.text); q.style.borderLeftColor = MARK[m.farbe] || MARK.gelb; c.append(q); }
    const ta = el('textarea'); ta.placeholder = m.typ === 'notiz' ? 'Was soll auf dem Zettel stehen?' : 'Notiz …'; ta.value = (m.typ === 'notiz' ? m.text : m.notiz) || ''; ta.setAttribute('aria-label', 'Notiz zu Seite ' + m.seite);
    ta.onfocus = () => merken();
    ta.oninput = () => { if (m.typ === 'notiz') m.text = ta.value; else m.notiz = ta.value; entwurfSichern(); statusZeigen(); };
    ta.onchange = () => objekteZeichnen(m.seite);
    ta.onclick = ev => ev.stopPropagation(); c.append(ta);
    c.onclick = () => { const s = seitenEl[m.seite - 1]; if (s) s.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    box.append(c);
  }
}
function zeigeNotiz(id) { setTimeout(() => { const n = $('n-' + id); if (n) { n.scrollIntoView({ block: 'center' }); n.querySelector('textarea').focus(); } }, 30); }

// ---------- Unterschrift ----------
D('unterschriften').then(u => { unterschriften = u || []; });
function unterschriftZeichnen() {
  const m = el('div', 'modal'), b = el('div', 'box'); b.setAttribute('role', 'dialog'); b.setAttribute('aria-modal', 'true');
  b.append(el('h3', '', 'Unterschrift zeichnen'), el('p', '', 'Schreibe mit Maus oder Trackpad auf der Linie. Sie wird nur auf diesem Mac gespeichert.'));
  const c = el('canvas', 'zeichenflaeche'); b.append(c);
  let farbe = '#1d3d8f'; const fr = el('div', 'reihe');
  for (const f of ['#1d3d8f', '#222222']) { const x = el('button', 'farbe' + (f === farbe ? ' on' : '')); x.style.background = f; x.setAttribute('aria-label', f === '#222222' ? 'Schwarz' : 'Blau'); x.onclick = () => { farbe = f; fr.querySelectorAll('.farbe').forEach(y => y.classList.toggle('on', y === x)); }; fr.append(x); }
  b.append(fr);
  const k = el('div', 'knoepfe'), loesch = el('button', 'sec', 'Neu anfangen'), ab = el('button', 'sec', 'Abbrechen'), ok = el('button', '', 'Speichern');
  k.append(loesch, ab, ok); b.append(k); m.append(b); document.body.append(m);
  const ratio = 2; c.width = c.clientWidth * ratio; c.height = c.clientHeight * ratio; const g = c.getContext('2d'); g.scale(ratio, ratio); g.lineCap = 'round'; g.lineJoin = 'round';
  const striche = []; let akt = null;
  const p = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, e.pressure || .5]; };
  const mal = () => { g.clearRect(0, 0, c.width, c.height); for (const s of striche) { g.strokeStyle = s.farbe; for (let i = 1; i < s.pts.length; i++) { const [x0, y0] = s.pts[i - 1], [x1, y1, pr] = s.pts[i]; const v = Math.hypot(x1 - x0, y1 - y0); g.lineWidth = clamp(3.2 - v * .08, 1.2, 3.2) * (.7 + pr * .6); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); } } };
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); akt = { farbe, pts: [p(e)] }; striche.push(akt); };
  c.onpointermove = e => { if (!akt) return; akt.pts.push(p(e)); mal(); };
  c.onpointerup = () => { akt = null; };
  loesch.onclick = () => { striche.length = 0; mal(); };
  ab.onclick = () => m.remove();
  ok.onclick = async () => {
    if (!striche.length) { m.remove(); return; }
    const url = zuschneiden(c); m.remove();
    unterschriften = await D('unterschriften', [url, ...unterschriften]); opt.platzieren = { typ: 'bild', url, breite: 150 }; setWerkzeug('unterschrift');
    hinweis('Gespeichert. Klicke jetzt auf die Stelle, an die die Unterschrift soll.');
  };
}
function zuschneiden(c, weissWeg) {
  const g = c.getContext('2d'), d = g.getImageData(0, 0, c.width, c.height), a = d.data; let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const i = (y * c.width + x) * 4;
    if (weissWeg) { const hell = (a[i] + a[i + 1] + a[i + 2]) / 3; if (hell > 170) a[i + 3] = 0; else { a[i + 3] = clamp(Math.round((170 - hell) * 3), 0, 255); } }
    if (a[i + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (weissWeg) g.putImageData(d, 0, 0);
  if (x1 <= x0) return c.toDataURL('image/png');
  const pad = 8, o = el('canvas'); o.width = x1 - x0 + 2 * pad; o.height = y1 - y0 + 2 * pad; o.getContext('2d').drawImage(c, x0 - pad, y0 - pad, o.width, o.height, 0, 0, o.width, o.height);
  if (o.width > 1200) { const k = 1200 / o.width, s = el('canvas'); s.width = 1200; s.height = Math.round(o.height * k); s.getContext('2d').drawImage(o, 0, 0, s.width, s.height); return s.toDataURL('image/png'); }
  return o.toDataURL('image/png');
}
async function unterschriftFoto() {
  const r = await D('bildLaden'); if (!r) return; if (r.fehler) { hinweis(r.fehler); return; }
  const im = new Image(); im.src = r.url; await im.decode();
  const k = Math.min(1, 1600 / im.naturalWidth), c = el('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  const url = zuschneiden(c, true);
  unterschriften = await D('unterschriften', [url, ...unterschriften]); opt.platzieren = { typ: 'bild', url, breite: 150 }; setWerkzeug('unterschrift');
  hinweis('Der helle Hintergrund wurde entfernt. Klicke jetzt auf die Stelle in der Seite.');
}
async function bildWaehlen() {
  const r = await D('bildLaden'); if (!r) return; if (r.fehler) { hinweis(r.fehler); return; }
  let url = r.url;
  if (!/^data:image\/png/.test(url)) { const im = new Image(); im.src = url; await im.decode(); const k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight)), c = el('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); url = c.toDataURL('image/jpeg', .9); }
  opt.platzieren = { typ: 'bild', url, breite: 220 }; setWerkzeug('bild'); hinweis('Klicke auf die Stelle, an die das Bild soll.');
}

// ---------- In die PDF schreiben ----------
const hexRgb = h => { if (!h || h[0] !== '#') return W.rgb(0, 0, 0); const v = parseInt(h.slice(1), 16); return W.rgb(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255); };
function zeichenFilter(font) {
  let set = null; try { set = new Set(font.getCharacterSet()); } catch {}
  const ersatz = { '\u2018': "'", '\u2019': "'", '\u201C': '"', '\u201D': '"', '\u201E': '"', '\u2013': '-', '\u2014': '-', '\u2026': '...', '\u00A0': ' ', '\u2713': 'v', '\u2717': 'x' };
  return t => [...String(t)].map(ch => { if (!set || set.has(ch.codePointAt(0))) return ch; const e = ersatz[ch]; if (e && [...e].every(c => set.has(c.codePointAt(0)))) return e; return '?'; }).join('');
}
function datenAusUrl(url) { const b = atob(url.split(',')[1]); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
async function backen(quelle, quelleDoc, objs, form) {
  const pdf = await W.PDFDocument.load(quelle, { updateMetadata: false });
  const helv = await pdf.embedFont(W.StandardFonts.Helvetica);
  const sani = zeichenFilter(helv);
  // 0) vorhandenen Text umschreiben (vor allem anderen, auf den Originalseiten)
  const ersatzObjs = objs.filter(o => o.typ === 'ersatz');
  for (const n of [...new Set(ersatzObjs.map(o => o.seite))]) {
    if (n < 1 || n > pdf.getPageCount()) continue;
    const vp1 = (await quelleDoc.getPage(n)).getViewport({ scale: 1 });
    await ptAnwenden(pdf, n - 1, ersatzObjs.filter(o => o.seite === n), vp1);
  }
  // 1) Formularfelder
  if (form && Object.keys(form).length) {
    let f = null; try { f = pdf.getForm(); } catch {}
    if (f) for (const [nm, wert] of Object.entries(form)) {
      try {
        const feld = f.getField(nm);
        if (feld instanceof W.PDFTextField) { try { if (/\s0(\.0+)?\s+Tf/.test(feld.acroField.getDefaultAppearance() || '') && !feld.isMultiline()) feld.setFontSize(11); } catch {} feld.setText(sani(wert || '')); }
        else if (feld instanceof W.PDFCheckBox) wert ? feld.check() : feld.uncheck();
        else if (feld instanceof W.PDFRadioGroup) { if (wert != null) feld.select(String(wert)); }
        else if (feld instanceof W.PDFDropdown || feld instanceof W.PDFOptionList) { if (wert != null) feld.select(String(wert)); }
      } catch {}
    }
    try { f.updateFieldAppearances(helv); } catch {}
  }
  // 2) Seiten mit Schwärzungen werden zu Bildern neu aufgebaut, damit darunter nichts übrig bleibt
  const schwarzSeiten = [...new Set(objs.filter(o => o.typ === 'schwarz').map(o => o.seite))];
  const geplaettet = new Set();
  let zd = null;
  if (schwarzSeiten.length) zd = await pdfjs.getDocument({ data: await pdf.save(), isEvalSupported: false }).promise; // mit ausgefüllten Feldern
  for (const n of schwarzSeiten) {
    const page = await zd.getPage(n), vp = page.getViewport({ scale: 2.5 }), c = el('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: g, viewport: vp, annotationMode: pdfjs.AnnotationMode.ENABLE }).promise;
    g.fillStyle = '#000'; for (const o of objs.filter(o => o.typ === 'schwarz' && o.seite === n)) g.fillRect(o.x * c.width - 1, o.y * c.height - 1, o.w * c.width + 2, o.h * c.height + 2);
    const jpg = await pdf.embedJpg(datenAusUrl(c.toDataURL('image/jpeg', .92)));
    const { W: Wp, H: Hp } = masseVon(quelleDoc, n) || { W: vp.width / 2.5, H: vp.height / 2.5 };
    const neu = pdf.insertPage(n - 1, [Wp, Hp]); neu.drawImage(jpg, { x: 0, y: 0, width: Wp, height: Hp }); pdf.removePage(n);
    geplaettet.add(n);
  }
  if (zd) zd.destroy();
  // 3) alle anderen Änderungen zeichnen
  const fonts = {};
  const font = async (s, fett) => { const k = s + (fett ? 'B' : ''); if (!fonts[k]) fonts[k] = await pdf.embedFont({ helv: fett ? W.StandardFonts.HelveticaBold : W.StandardFonts.Helvetica, times: fett ? W.StandardFonts.TimesRomanBold : W.StandardFonts.TimesRoman, cour: fett ? W.StandardFonts.CourierBold : W.StandardFonts.Courier }[s] || W.StandardFonts.Helvetica); return fonts[k]; };
  const bilder = new Map();
  for (const o of objs) {
    if (o.typ === 'schwarz' || o.typ === 'ersatz') continue;
    const page = pdf.getPage(o.seite - 1); if (!page) continue;
    const pg = await quelleDoc.getPage(o.seite), vp = pg.getViewport({ scale: 1 });
    const flach = geplaettet.has(o.seite), Wp = vp.width, Hp = vp.height, R = flach ? 0 : vp.rotation;
    const P = (x, y) => flach ? [x * Wp, Hp - y * Hp] : vp.convertToPdfPoint(x * Wp, y * Hp);
    const [ox, oy] = P(0, 0), dreh = W.degrees(R);
    const svg = (d, extra) => page.drawSvgPath(d, { x: ox, y: oy, rotate: dreh, ...extra });
    if (o.typ === 'markup') {
      for (const [x, y, w, h] of o.rects) {
        const X = x * Wp, Y = y * Hp, Wd = w * Wp, Hd = h * Hp;
        if (o.art === 'markieren') svg(`M${X} ${Y} L${X + Wd} ${Y} L${X + Wd} ${Y + Hd} L${X} ${Y + Hd} Z`, { color: hexRgb(MARK[o.farbe] || MARK.gelb), opacity: .45, borderWidth: 0, blendMode: W.BlendMode.Multiply });
        else { const yy = o.art === 'unterstreichen' ? Y + Hd * .95 : Y + Hd * .55; svg(`M${X} ${yy} L${X + Wd} ${yy}`, { borderColor: hexRgb(o.art === 'unterstreichen' ? '#3a73b8' : '#b83a3a'), borderWidth: Math.max(.8, Hd * .09) }); }
      }
      if (o.notiz && o.rects[0]) kommentar(pdf, page, P(o.rects[0][0] + o.rects[0][2], o.rects[0][1]), o.notiz);
    } else if (o.typ === 'strich') {
      svg(o.punkte.map((p, i) => (i ? 'L' : 'M') + (p[0] * Wp).toFixed(2) + ' ' + (p[1] * Hp).toFixed(2)).join(' '), { borderColor: hexRgb(o.farbe), borderWidth: o.dicke, borderOpacity: o.marker ? .4 : 1, borderLineCap: W.LineCapStyle.Round, ...(o.marker ? { blendMode: W.BlendMode.Multiply } : {}) });
    } else if (o.typ === 'form') {
      const d = formPfad(o, Wp, Hp), weiss = o.fuellung === 'weiss';
      const offen = ['linie', 'pfeil', 'haken', 'kreuz'].includes(o.form);
      svg(d, { ...(weiss ? { color: W.rgb(1, 1, 1), borderWidth: 0 } : { borderColor: hexRgb(o.farbe), borderWidth: o.dicke, borderLineCap: W.LineCapStyle.Round, ...(o.fuellung && !offen ? { color: hexRgb(o.fuellung) } : {}) }) });
    } else if (o.typ === 'text') {
      const f = await font(o.schrift || 'helv', o.fett), san = zeichenFilter(f);
      o.text.split('\n').forEach((zeile, i) => {
        const [x, y] = P(o.x, o.y + (o.groesse * (.9 + 1.25 * i)) / Hp);
        page.drawText(san(zeile), { x, y, size: o.groesse, font: f, color: hexRgb(o.farbe), rotate: dreh });
      });
    } else if (o.typ === 'notiz') {
      if (o.text && o.text.trim()) kommentar(pdf, page, P(o.x, o.y), o.text);
    } else if (o.typ === 'bild') {
      if (!bilder.has(o.url)) bilder.set(o.url, /^data:image\/png/.test(o.url) ? await pdf.embedPng(datenAusUrl(o.url)) : await pdf.embedJpg(datenAusUrl(o.url)));
      const [x, y] = P(o.x, o.y + o.h);
      page.drawImage(bilder.get(o.url), { x, y, width: o.w * Wp, height: o.h * Hp, rotate: dreh });
    }
  }
  return await pdf.save();
}
function masseVon(d, n) { return d === doc ? masse[n] : null; }
function kommentar(pdf, page, [x, y], text) {
  // echter PDF-Kommentar (Notizzettel), den auch Vorschau, Adobe und andere Programme zeigen
  try {
    const ctx = pdf.context;
    const an = ctx.obj({ Type: 'Annot', Subtype: 'Text', Rect: [x, y - 20, x + 20, y], Contents: W.PDFHexString.fromText(text.slice(0, 4000)), Name: 'Comment', C: [0.95, 0.79, 0.3], T: W.PDFHexString.fromText('Lumen'), M: W.PDFString.of('D:' + new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)), F: 4, Open: false });
    const ref = ctx.register(an);
    const alt = page.node.lookup(W.PDFName.of('Annots'));
    if (alt && alt.push) alt.push(ref); else page.node.set(W.PDFName.of('Annots'), ctx.obj([ref]));
  } catch {}
}
function pdfName(zusatz) { return name.replace(/\.pdf$/i, '') + (zusatz ? ' ' + zusatz : ''); }
async function sichern(alsKopie) {
  if (!doc || !bytes) return;
  if (!alsKopie && !ungesichert()) { hinweis('Es gibt nichts Neues zu sichern.'); return; }
  if (objekte.some(o => o.typ === 'schwarz')) {
    const ok = await frage('Endgültig schwärzen?', 'Die geschwärzten Stellen werden beim Sichern für immer entfernt. Die betroffenen Seiten werden dafür neu aufgebaut. Die bisherige Fassung behält Lumen als Sicherung.', [[false, 'Abbrechen', true], [true, 'Schwärzen und sichern']]);
    if (!ok) return;
  }
  let neu;
  try { neu = await arbeit('Wird gesichert …', () => backen(bytes, doc, objekte, formWerte)); }
  catch (e) { hinweis(/encrypt/i.test(String(e && e.message)) ? 'Diese PDF ist geschützt und lässt sich nicht verändern.' : 'Das Sichern hat nicht geklappt.'); return; }
  const r = await D('speichern', { pfad, daten: neu, alsKopie, name: alsKopie ? pdfName('(bearbeitet)') : name, endung: 'pdf', altKey: key, titel: alsKopie ? 'Als Kopie sichern' : 'Sichern' });
  if (!r) return; if (r.fehler) { hinweis(r.fehler); return; }
  if (!alsKopie) { objekte = []; formWerte = {}; rueck = []; vor = []; }
  hinweis(alsKopie ? 'Kopie gesichert: ' + r.name : 'Gesichert ✓');
  if (!alsKopie) { await D('entwurf', { key, objekte: [] }); }
  await oeffnen(r.pfad);
}
$('sichern').onclick = () => sichern(false);
$('kopie').onclick = () => sichern(true);
$('rueck').onclick = () => zurueck(rueck, vor);
$('vor').onclick = () => zurueck(vor, rueck);

// ---------- Suche ----------
let sucheBegriff = '', sucheErgebnis = null;
$('suche').addEventListener('keydown', async ev => {
  if (ev.key === 'Escape') { $('suche').value = ''; sucheBegriff = ''; sucheErgebnis = null; listeZeigen(); document.querySelectorAll('.treffer').forEach(x => x.classList.remove('treffer')); return; }
  if (ev.key !== 'Enter' || !doc) return;
  const q = $('suche').value.trim(); sucheBegriff = q.toLowerCase(); if (!q) { sucheErgebnis = null; listeZeigen(); return; }
  sucheErgebnis = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const t = await seitenText(n); if (gesperrt.get(n)) continue; const tl = t.toLowerCase(); let i = tl.indexOf(sucheBegriff), k = 0;
    while (i >= 0 && k < 20) { sucheErgebnis.push({ n, schnipsel: t.slice(Math.max(0, i - 40), i + q.length + 50), pos: i - Math.max(0, i - 40), len: q.length }); i = tl.indexOf(sucheBegriff, i + 1); k++; }
    if (sucheErgebnis.length > 300) break;
  }
  listeZeigen(); document.querySelectorAll('.pg').forEach(trefferMarkieren);
  if (sucheErgebnis[0]) seitenEl[sucheErgebnis[0].n - 1].scrollIntoView({ behavior: 'smooth', block: 'start' });
});
function sucheZeigen(box) {
  const k = el('div', 'lab', `${sucheErgebnis.length} Treffer für «${$('suche').value.trim()}»`); box.append(k);
  const zu = el('button', 'sec breit', 'Suche schliessen'); zu.onclick = () => { $('suche').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); }; box.append(zu);
  for (const t of sucheErgebnis.slice(0, 200)) {
    const b = el('button', 'treff'); b.append(el('div', 's', 'Seite ' + t.n));
    const s = el('div'); s.append(document.createTextNode('…' + t.schnipsel.slice(0, t.pos)), el('b', '', t.schnipsel.slice(t.pos, t.pos + t.len)), document.createTextNode(t.schnipsel.slice(t.pos + t.len) + '…')); b.append(s);
    b.onclick = () => seitenEl[t.n - 1].scrollIntoView({ behavior: 'smooth', block: 'center' }); box.append(b);
  }
}
function trefferMarkieren(div) {
  div.querySelectorAll('.treffer').forEach(x => x.classList.remove('treffer')); if (!sucheBegriff) return;
  for (const s of div.querySelectorAll('.tl span')) if (s.textContent.toLowerCase().includes(sucheBegriff)) s.classList.add('treffer');
}

// ---------- Vorschaubilder links ----------
async function daumenZeichnen() {
  const L = $('daumen'); L.innerHTML = ''; if (!doc) return;
  for (let n = 1; n <= doc.numPages; n++) {
    const b = el('button', 'th' + (n === aktSeite ? ' on' : '')); b.dataset.n = n; const ph = el('div', 'ph'); b.append(ph, document.createTextNode(String(n)));
    b.onclick = () => seitenEl[n - 1].scrollIntoView({ behavior: 'smooth' }); b.setAttribute('aria-label', 'Seite ' + n); L.append(b);
  }
  const obs = new IntersectionObserver(async es => { for (const e of es) if (e.isIntersecting) { obs.unobserve(e.target); const n = +e.target.dataset.n; const c = await kleinBild(doc, n, 120); if (await seitePruefen(n)) c.style.filter = 'blur(10px)'; e.target.querySelector('.ph').replaceWith(c); } }, { root: L });
  for (const b of L.children) obs.observe(b);
}
async function kleinBild(d, n, breite, drehung = 0) {
  const page = await d.getPage(n), vp1 = page.getViewport({ scale: 1, rotation: (page.rotate + drehung) % 360 }), vp = page.getViewport({ scale: breite / vp1.width * 2, rotation: (page.rotate + drehung) % 360 });
  const c = el('canvas'); c.width = vp.width; c.height = vp.height; c.style.width = vp.width / 2 + 'px'; c.style.height = vp.height / 2 + 'px';
  await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; return c;
}

// ---------- Blättern, Zoom, Tastatur ----------
$('feld').addEventListener('scroll', () => {
  if (!doc) return; const top = $('feld').getBoundingClientRect().top + 120; const s = seitenEl.find(x => x.getBoundingClientRect().bottom > top);
  if (s && +s.dataset.n !== aktSeite) { aktSeite = +s.dataset.n; $('seiteNr').textContent = `Seite ${aktSeite} von ${doc.numPages}`; for (const t of document.querySelectorAll('#daumen .th')) t.classList.toggle('on', +t.dataset.n === aktSeite); clearTimeout(window.__sT); window.__sT = setTimeout(() => D('seite', { pfad, seite: aktSeite }), 800); }
  if (leiste) wahlZeigen();
});
const neuZoom = z => { zoom = clamp(Math.round(z * 10) / 10, .6, 3); $('zoomWert').textContent = Math.round(zoom * 100) + ' %'; const a = aktSeite; for (let i = 0; i < seitenEl.length; i++) { const m = masse[i + 1]; seitenEl[i].style.width = m.W * zoom + 'px'; seitenEl[i].style.height = m.H * zoom + 'px'; } neuZeichnen(); setTimeout(() => seitenEl[a - 1] && seitenEl[a - 1].scrollIntoView(), 60); };
$('plus').onclick = () => neuZoom(zoom + .2); $('minus').onclick = () => neuZoom(zoom - .2);
document.addEventListener('keydown', ev => {
  const imFeld = ev.target.closest('input,textarea,select,[contenteditable=true]');
  const cmd = ev.metaKey || ev.ctrlKey;
  if (cmd && ev.key.toLowerCase() === 's' && doc) { ev.preventDefault(); sichern(ev.shiftKey); return; }
  if (cmd && ev.key.toLowerCase() === 'f' && doc) { ev.preventDefault(); $('suche').focus(); $('suche').select(); return; }
  if (imFeld) return;
  if (cmd && ev.key.toLowerCase() === 'z') { ev.preventDefault(); ev.shiftKey ? zurueck(vor, rueck) : zurueck(rueck, vor); return; }
  if ((ev.key === 'Backspace' || ev.key === 'Delete') && auswahl) { ev.preventDefault(); objLoeschen(auswahl.id); return; }
  if (ev.key === 'Escape') { if (auswahl) { auswahl = null; wahlZeigen(); } else if (werkzeug !== 'waehlen') setWerkzeug('waehlen'); }
});
window.addEventListener('resize', () => { if (leiste) wahlZeigen(); });

// ---------- Text bearbeiten (ab 1.98): vorhandenen Text der PDF umschreiben ----------
// Lumen liest den Inhalt der Seite selbst (W.PT), entfernt beim Sichern den alten Text wirklich und setzt den neuen
// in der Schrift der PDF. Fehlende Zeichen kommen aus einer passenden Schrift des Macs. Gescannte Seiten: Texterkennung (ocr.js).
let ptDoc = null, ptOffen = null;
const ptSeiten = new Map(), ptBilder = new Map(), ptSchriftBytes = new Map();
let ptSchriftListe = null, ocrMod = null;
function ptZuruecksetzen() { ptDoc = null; ptSeiten.clear(); ptBilder.clear(); ptZu(); }
async function ptQuelle() { if (!ptDoc) ptDoc = await W.PDFDocument.load(bytes, { updateMetadata: false, ignoreEncryption: true }); return ptDoc; }
const ptCss = f => `rgb(${f.map(v => Math.round(clamp(v, 0, 1) * 255)).join(',')})`;
function ptName(n) { return String(n || '').replace(/^[A-Z]{6}\+/, '').replace(/(PSMT|PS|MT)$/,'').replace(/[-,](Regular|Roman|Book)$/i, '').replace(/[-_,]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim() || 'Schrift der PDF'; }
function ptBox(vp, x0, y0, x1, y1) {
  const p = [vp.convertToViewportPoint(x0, y0), vp.convertToViewportPoint(x1, y1), vp.convertToViewportPoint(x0, y1), vp.convertToViewportPoint(x1, y0)];
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  return [Math.min(...xs) / vp.width, Math.min(...ys) / vp.height, (Math.max(...xs) - Math.min(...xs)) / vp.width, (Math.max(...ys) - Math.min(...ys)) / vp.height];
}
// Absätze einer Seite (aus dem Inhaltsstrom). Gedrehte Seiten und gedrehter Text werden nicht angeboten.
function ptAbsaetze(n) {
  if (ptSeiten.has(n)) return ptSeiten.get(n);
  const p = (async () => {
    const page = await doc.getPage(n), vp = page.getViewport({ scale: 1 });
    try {
      const pd = await ptQuelle(), an = W.PT.auswerten(pd.getPage(n - 1));
      const fam = await ptFamilien(n);
      const abs = W.PT.absaetzeBilden(an).filter(a => Math.abs(a.trm[1]) < 1e-6 && Math.abs(a.trm[2]) < 1e-6).map((a, i) => {
        const f = an.fonts[a.font] || {}, b = vp.convertToViewportPoint(a.zeilen[0].x0, a.zeilen[0].y);
        const generisch = f.mono ? 'Menlo,Courier,monospace' : f.serif ? '"Times New Roman",Times,serif' : 'Helvetica,Arial,sans-serif';
        return { i, text: a.text, box: ptBox(vp, a.x0, a.y0, a.x1, a.y1), base: [b[0] / vp.width, b[1] / vp.height], gr: a.h, abst: a.abstand, farbe: ptCss(a.fill), fam: (fam(a.zeilen[0].x0, a.zeilen[0].y) ? `"${fam(a.zeilen[0].x0, a.zeilen[0].y)}",` : '') + generisch, fett: !!f.fett, kursiv: !!f.kursiv, ausr: a.ausrichtung, schrift: ptName(f.base), zeilen: a.zeilen.length };
      });
      return { abs, ocr: false, leer: !an.glyphen.length };
    } catch { return { abs: [], ocr: false, leer: true, fehler: true }; }
  })();
  ptSeiten.set(n, p); return p;
}
// Name der Schrift, die pdf.js für die Anzeige geladen hat (für eine möglichst gleiche Vorschau beim Schreiben)
async function ptFamilien(n) {
  await seitenText(n); const tc = textCache.get(n).tc;
  return (x, y) => { let best = null, d = 1e9; for (const it of tc.items) { if (!it.str || !it.transform) continue; const dd = Math.hypot(it.transform[4] - x, it.transform[5] - y); if (dd < d) { d = dd; best = it; } } return best && d < 30 ? best.fontName : null; };
}
// Farbe rund um einen Bereich (Hintergrund) und dunkelste Farbe darin (Schrift) aus dem Bild der Seite
function ptFarben(n, [x, y, w, h]) {
  const c = seitenEl[n - 1] && seitenEl[n - 1].querySelector('canvas'); if (!c) return { hg: [1, 1, 1], fg: [0, 0, 0] };
  const g = c.getContext('2d', { willReadFrequently: true }), X = Math.round(x * c.width), Y = Math.round(y * c.height), Wd = Math.max(1, Math.round(w * c.width)), Hd = Math.max(1, Math.round(h * c.height));
  const pix = []; const rand = Math.max(3, Math.round(c.width / 300));
  const nimm = (a, b, ww, hh) => { a = clamp(a, 0, c.width - 1); b = clamp(b, 0, c.height - 1); ww = clamp(ww, 1, c.width - a); hh = clamp(hh, 1, c.height - b); const d = g.getImageData(a, b, ww, hh).data; for (let i = 0; i < d.length; i += 16) pix.push([d[i], d[i + 1], d[i + 2]]); };
  nimm(X - rand * 2, Y - rand * 2, Wd + rand * 4, rand); nimm(X - rand * 2, Y + Hd + rand, Wd + rand * 4, rand); nimm(X - rand * 2, Y, rand, Hd); nimm(X + Wd + rand, Y, rand, Hd);
  const med = k => pix.map(p => p[k]).sort((a, b) => a - b)[pix.length >> 1] / 255;
  const hg = pix.length ? [med(0), med(1), med(2)] : [1, 1, 1];
  const d = g.getImageData(X, Y, Wd, Hd).data, innen = [];
  for (let i = 0; i < d.length; i += 4) innen.push([d[i], d[i + 1], d[i + 2], d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11]);
  innen.sort((a, b) => a[3] - b[3]); const dunkel = innen.slice(0, Math.max(1, innen.length / 12 | 0));
  const fg = dunkel.length ? [0, 1, 2].map(k => dunkel.reduce((s, p) => s + p[k], 0) / dunkel.length / 255) : [0, 0, 0];
  return { hg, fg };
}
// Gescannte Seite: Text erkennen (offline) und zu Absätzen zusammenfassen
async function ptErkennen(n) {
  if (!ocrMod) ocrMod = await import('./ocr.js');
  if (!(await ocrMod.verfuegbar())) { hinweis('Die Texterkennung fehlt in dieser Lumen-Version.'); return null; }
  const page = await doc.getPage(n), S = 2.5, vp = page.getViewport({ scale: S }), c = el('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: g, viewport: vp }).promise;
  const r = await ocrMod.erkennen(c, { minSicherheit: 40 });
  // Zeilen an grossen Lücken teilen (Tabellenspalten), Grundlinie und Schriftgrösse aus den Wörtern schätzen
  const teile = [];
  for (const l of r.zeilen) {
    let seg = [];
    const fertig = () => { if (!seg.length) return; const x0 = Math.min(...seg.map(w => w.x)), y0 = Math.min(...seg.map(w => w.y)), x1 = Math.max(...seg.map(w => w.x + w.w)), y1 = Math.max(...seg.map(w => w.y + w.h)); const unten = seg.map(w => w.y + w.h).sort((a, b) => a - b)[seg.length >> 1]; teile.push({ t: seg.map(w => w.t).join(' '), x: x0, y: y0, w: x1 - x0, h: y1 - y0, basis: unten }); seg = []; };
    for (const w of l.woerter) { const v = seg[seg.length - 1]; if (v && w.x - (v.x + v.w) > l.h * 2.5) fertig(); seg.push(w); }
    fertig();
  }
  const z = teile.filter(l => l.t.trim()).sort((a, b) => a.y - b.y || a.x - b.x), abs = [];
  for (const l of z) {
    const a = abs.find(a => { const v = a.l[a.l.length - 1], gap = l.y - (v.y + v.h); return gap > -v.h * 0.3 && gap < v.h * 0.9 && Math.abs(l.h - v.h) < v.h * 0.35 && l.x < v.x + v.w && l.x + l.w > v.x; });
    if (a) a.l.push(l); else abs.push({ l: [l] });
  }
  const res = abs.map((a, i) => {
    const x0 = Math.min(...a.l.map(l => l.x)), y0 = Math.min(...a.l.map(l => l.y)), x1 = Math.max(...a.l.map(l => l.x + l.w)), y1 = Math.max(...a.l.map(l => l.y + l.h));
    let t = ''; a.l.forEach((l, k) => { if (!k) t = l.t; else { const s = W.PT.trenner(t, l.t); t = (s ? t : t.slice(0, -1)) + s + l.t; } });
    const ober = a.l.map(l => l.basis - l.y).sort((p, q) => p - q)[a.l.length >> 1]; // Oberlänge bis Grundlinie
    const gr = Math.max(4, ober / S / 0.72), hz = gr * S;
    const abstPx = a.l.length > 1 ? (a.l[a.l.length - 1].basis - a.l[0].basis) / (a.l.length - 1) : hz * 1.2;
    const box = [x0 / c.width, y0 / c.height, (x1 - x0) / c.width, (y1 - y0) / c.height];
    return { i, ocr: true, text: t, box, base: [x0 / c.width, a.l[0].basis / c.height], gr, abst: abstPx / S, ausr: 'links', zeilen: a.l.length, schrift: 'Helvetica', fam: 'Helvetica,Arial,sans-serif' };
  });
  for (const a of res) { const f = ptFarben(n, a.box); a.farbe = ptCss(f.fg); a.fgW = f.fg; a.hgW = f.hg; }
  return res;
}
// Kästchen um die Absätze, wenn «Text bearbeiten» gewählt ist
async function ptZeichnen(n) {
  const div = seitenEl[n - 1]; const ov = div && div.querySelector('.ov'); if (!ov) return;
  ov.querySelectorAll('.ptb,.ptleer').forEach(x => x.remove());
  if (werkzeug !== 'textbearbeiten' || gesperrt.get(n)) return;
  const s = await ptAbsaetze(n); if (werkzeug !== 'textbearbeiten') return;
  ov.querySelectorAll('.ptb,.ptleer').forEach(x => x.remove());
  for (const a of s.abs) {
    const b = el('button', 'ptb' + (objekte.some(o => o.typ === 'ersatz' && o.seite === n && o.ai === a.i && !!o.ocr === !!a.ocr) ? ' geaendert' : ''));
    const [x, y, w, h] = a.box; Object.assign(b.style, { left: `calc(${x * 100}% - 3px)`, top: `calc(${y * 100}% - 2px)`, width: `calc(${w * 100}% + 6px)`, height: `calc(${h * 100}% + 4px)` });
    b.title = 'Klicken und umschreiben'; b.setAttribute('aria-label', 'Text bearbeiten: ' + a.text.slice(0, 80));
    b.onclick = ev => { ev.stopPropagation(); ptEditor(n, a); };
    ov.append(b);
  }
  if (!s.abs.length) {
    const k = el('div', 'ptleer'); k.append(el('p', '', s.fehler ? 'Der Text dieser Seite lässt sich nicht bearbeiten.' : 'Auf dieser Seite ist der Text ein Bild, zum Beispiel ein Scan.'));
    if (!s.fehler || s.leer) { const b = el('button', '', 'Text erkennen'); b.onclick = async ev => { ev.stopPropagation(); const r = await arbeit('Der Text wird erkannt …', () => ptErkennen(n)); if (!r) return; if (!r.length) { hinweis('Auf dieser Seite hat Lumen keinen Text gefunden.'); return; } ptSeiten.set(n, Promise.resolve({ abs: r, ocr: true })); ptZeichnen(n); hinweis('Text erkannt. Klicke auf einen Absatz, um ihn zu ändern.'); }; k.append(b); }
    ov.append(k);
  }
}
function ptZu() { if (ptOffen) { ptOffen.abbrechen(); ptOffen = null; } }
// Der Editor: alter Text verschwindet (nur in der Ansicht), neuer Text erscheint in gleicher Schrift, Grösse und Farbe
function ptEditor(n, a) {
  ptZu();
  const div = seitenEl[n - 1], ov = div.querySelector('.ov'), { W: Wp, H: Hp } = masse[n];
  const alt = objekte.find(o => o.typ === 'ersatz' && o.seite === n && o.ai === a.i && !!o.ocr === !!a.ocr);
  const farben = ptFarben(n, a.box);
  let ausr = alt ? alt.ausrichtung || a.ausr : a.ausr, schrift = alt && alt.schrift || 'helv';
  const [x, y, w, h] = a.box, pad = 3 / zoom;
  const deck = el('div', 'ptdeck'); Object.assign(deck.style, { left: `calc(${x * 100}% - 4px)`, top: `calc(${y * 100}% - 3px)`, width: `calc(${w * 100}% + 8px)`, height: `calc(${h * 100}% + 6px)`, background: ptCss(farben.hg) });
  const ed = el('div', 'ptedit'); ed.contentEditable = 'plaintext-only'; ed.spellcheck = true; ed.textContent = alt ? alt.text : a.text;
  const fs = a.gr * zoom, L = Math.max(fs * 1.05, a.abst * zoom), basePx = a.base[1] * Hp * zoom;
  const stil = () => Object.assign(ed.style, { left: (a.zeilen === 1 && ausr === 'links' ? a.base[0] : x) * 100 + '%', top: (basePx - 0.8 * fs - (L - fs) / 2) + 'px', width: a.zeilen === 1 ? 'auto' : `calc(${w * 100}% + 2px)`, minWidth: `${w * 100}%`, fontSize: fs + 'px', lineHeight: L + 'px', color: a.farbe, fontFamily: a.ocr ? (schrift === 'times' ? '"Times New Roman",Times,serif' : 'Helvetica,Arial,sans-serif') : a.fam, fontWeight: a.fett ? 700 : 400, fontStyle: a.kursiv ? 'italic' : 'normal', textAlign: { links: 'left', mitte: 'center', rechts: 'right', block: 'justify' }[ausr] || 'left' });
  stil();
  ov.append(deck, ed); ov.classList.add('ptoffen');
  const bild = div.querySelector('.ptbild'); if (bild) bild.style.visibility = 'hidden';
  // kleine Leiste über dem Absatz
  const lst = el('div', 'wahlleiste ptleiste'); lst.setAttribute('role', 'toolbar');
  const info = el('span', 'ptinfo'); info.append(el('b', '', a.ocr ? 'Erkannter Text' : a.schrift), document.createTextNode(` · ${Math.round(a.gr * 10) / 10} pt`)); lst.append(info);
  const sep = () => lst.append(el('span', 'ptsep'));
  sep();
  const ausrKn = [];
  for (const [k, sym, t] of [['links', '⇤', 'Linksbündig'], ['mitte', '↔', 'Zentriert'], ['rechts', '⇥', 'Rechtsbündig'], ['block', '☰', 'Blocksatz']]) {
    const b = el('button', ausr === k ? 'on' : '', sym); b.title = t; b.setAttribute('aria-label', t); b.onmousedown = e => e.preventDefault();
    b.onclick = () => { ausr = k; ausrKn.forEach(x => x.classList.toggle('on', x === b)); stil(); ed.focus(); }; ausrKn.push(b); lst.append(b);
  }
  if (a.ocr) {
    sep(); const sk = [];
    for (const [k, t] of [['helv', 'Ohne Serifen'], ['times', 'Mit Serifen']]) { const b = el('button', schrift === k ? 'on' : '', t); b.onmousedown = e => e.preventDefault(); b.onclick = () => { schrift = k; sk.forEach(x => x.classList.toggle('on', x === b)); stil(); ed.focus(); }; sk.push(b); lst.append(b); }
  }
  sep();
  if (alt) { const o = el('button', '', 'Original'); o.title = 'Den ursprünglichen Text zurückholen'; o.onclick = () => { schliessen(); merken(); objekte = objekte.filter(x => x !== alt); nachAenderung(); }; lst.append(o); }
  const ab = el('button', '', 'Abbrechen'); ab.onclick = () => schliessen(); lst.append(ab);
  const ok = el('button', 'ptok', 'Fertig'); ok.onclick = () => fertig(); lst.append(ok);
  document.body.append(lst);
  const platz = () => { const r = deck.getBoundingClientRect(); lst.style.left = clamp(r.left, 8, innerWidth - lst.offsetWidth - 8) + 'px'; lst.style.top = (r.top > 70 ? r.top - 48 : r.bottom + 10) + 'px'; };
  platz();
  const aussen = ev => { if (!ed.contains(ev.target) && !lst.contains(ev.target)) fertig(); };
  setTimeout(() => document.addEventListener('pointerdown', aussen, true), 0);
  const scroll = () => platz(); $('feld').addEventListener('scroll', scroll);
  ed.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Escape') { ev.preventDefault(); schliessen(); } if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); fertig(); } };
  ed.focus(); const sel = getSelection(), rg = document.createRange(); rg.selectNodeContents(ed); rg.collapse(false); sel.removeAllRanges(); sel.addRange(rg);
  function schliessen() { document.removeEventListener('pointerdown', aussen, true); $('feld').removeEventListener('scroll', scroll); deck.remove(); ed.remove(); lst.remove(); ov.classList.remove('ptoffen'); if (bild) bild.style.visibility = ''; if (ptOffen && ptOffen.ed === ed) ptOffen = null; }
  let laeuft = false;
  async function fertig() {
    if (laeuft) return; laeuft = true;
    const text = ed.innerText.replace(/\u00a0/g, ' ').replace(/\n+$/, '').replace(/[ \t]+\n/g, '\n');
    const gleich = text.replace(/\s+/g, ' ').trim() === a.text && ausr === a.ausr && (!a.ocr || schrift === 'helv');
    if (!text.trim() && !a.ocr) { /* leerer Absatz: Text ganz entfernen */ }
    if (!gleich && text.trim() && await D('pruefen', text)) { hinweis('Diesen Text schreibt Lumen nicht in die PDF.'); laeuft = false; ed.focus(); return; }
    schliessen();
    if (gleich) { if (alt) { merken(); objekte = objekte.filter(x => x !== alt); nachAenderung(); } return; }
    merken();
    const o = alt || { id: uid(), typ: 'ersatz', seite: n, ai: a.i, alt: a.text, ocr: !!a.ocr };
    Object.assign(o, { text, ausrichtung: ausr === a.ausr ? null : ausr, box: a.box, hg: farben.hg });
    if (a.ocr) Object.assign(o, { schrift, base: a.base, gr: a.gr, abst: a.abst, zeilen: a.zeilen, fg: a.fgW || farben.fg, hg: a.hgW || farben.hg, ausrichtung: ausr });
    if (!alt) objekte.push(o);
    ptMeldung = o.id; nachAenderung();
  }
  ptOffen = { ed, abbrechen: schliessen };
}
let ptMeldung = null;
// Ersatzschrift: zuerst gleiche Schrift auf dem Mac, dann eine ähnliche, zuletzt eine Standardschrift
function ptSchluessel(s) { return String(s || '').toLowerCase().replace(/\.(ttf|otf|ttc)$/, '').replace(/^[a-z]{6}\+/, '').replace(/(ps)?mt$/, '').replace(/[^a-z]/g, ''); }
async function ptSchriftWaehlen(pdf, f, fehlt, cache) {
  const fett = !!(f && f.fett), kursiv = !!(f && f.kursiv), name = f ? f.name || '' : '';
  const k = name + '|' + fehlt; if (cache.has(k)) return cache.get(k);
  const familie = ptSchluessel(name.split(/[-,]/)[0]);
  if (!ptSchriftListe) { try { ptSchriftListe = (await D('schriften')) || []; } catch { ptSchriftListe = []; } }
  const AEHNLICH = [[/calibri|carlito/, ['helveticaneue', 'arial']], [/liberationserif|timesnewroman|^times|tinos/, ['timesnewroman', 'times']], [/liberationsans|arimo|^arial|helvetica/, ['arial', 'helvetica', 'helveticaneue']], [/cambria|caladea/, ['georgia', 'timesnewroman']], [/liberationmono|cousine|couriernew|^courier/, ['couriernew', 'courier']], [/dejavusans|verdana/, ['verdana']], [/segoe|opensans|roboto|lato|sourcesans|noto ?sans/, ['helveticaneue', 'arial']], [/garamond/, ['garamond', 'georgia']]];
  const wuensche = [familie];
  for (const [re, l] of AEHNLICH) if (re.test(familie)) wuensche.push(...l);
  wuensche.push(...(f && f.mono ? ['couriernew', 'menlo', 'courier'] : f && f.serif ? ['timesnewroman', 'times', 'georgia'] : ['helveticaneue', 'helvetica', 'arial']));
  const stilPunkte = key => (/bold|fett/.test(key) === fett ? 2 : -3) + (/italic|oblique/.test(key) === kursiv ? 2 : -3) + (/(light|thin|black|condensed|narrow|medium|semibold|ultra)/.test(key) ? -2 : 0);
  const kand = [];
  wuensche.filter(Boolean).forEach((wu, rang) => { for (const s of ptSchriftListe) { const key = ptSchluessel(s.name); if (key.startsWith(wu)) kand.push({ s, punkte: 100 - rang * 10 + stilPunkte(key.slice(wu.length) || key) + (/\.ttc$/i.test(s.name) ? 1 : 0) }); } });
  kand.sort((a, b) => b.punkte - a.punkte);
  for (const { s } of kand.slice(0, 8)) {
    try {
      let b = ptSchriftBytes.get(s.pfad); if (!b) { b = await D('schriftLesen', s.pfad); if (!b) continue; b = new Uint8Array(b); ptSchriftBytes.set(s.pfad, b); }
      const x = W.fontkit.create(b); let fo = x;
      if (x.fonts) { const l = x.fonts; fo = l.map(q => ({ q, p: stilPunkte(ptSchluessel(q.postscriptName || '') + ptSchluessel(q.subfamilyName || '')) })).sort((a, b2) => b2.p - a.p)[0].q; }
      if (![...fehlt].every(ch => fo.hasGlyphForCodePoint(ch.codePointAt(0)))) continue;
      const ps = fo.postscriptName, teil = await ptTeilschriftOk(fo, fehlt);
      if (!teil && x.fonts) continue; // Sammlung ohne brauchbare Teilschrift: nächste Schrift versuchen
      pdf.registerFontkit({ create: d => { const y = W.fontkit.create(d); return y.fonts ? (y.getFont(ps) || y.fonts[0]) : y; } });
      const font = await pdf.embedFont(b, { subset: teil }); font.lumenName = ptName(ps || s.name);
      pdf.registerFontkit(W.fontkit);
      cache.set(k, font); return font;
    } catch { pdf.registerFontkit(W.fontkit); }
  }
  const std = f && f.mono ? (fett ? 'CourierBold' : 'Courier') : f && f.serif ? (fett && kursiv ? 'TimesRomanBoldItalic' : fett ? 'TimesRomanBold' : kursiv ? 'TimesRomanItalic' : 'TimesRoman') : (fett && kursiv ? 'HelveticaBoldOblique' : fett ? 'HelveticaBold' : kursiv ? 'HelveticaOblique' : 'Helvetica');
  const font = await pdf.embedFont(W.StandardFonts[std]); font.lumenName = std.replace(/([a-z])([A-Z])/g, '$1 $2');
  const san = zeichenFilter(font), wt = font.widthOfTextAtSize.bind(font), dt = null;
  font.widthOfTextAtSize = (t, sz) => wt(san(t), sz); font.lumenSani = san; void dt;
  cache.set(k, font); return font;
}
// fontkit macht bei manchen Schriften fehlerhafte Teilschriften; vorher prüfen, sonst ganze Schrift einbetten
async function ptTeilschriftOk(fo, text) {
  try {
    const s = fo.createSubset(), ids = [...new Set(text)].map(ch => s.includeGlyph(fo.glyphForCodePoint(ch.codePointAt(0))));
    const b = await new Promise((ok, nein) => { const t = []; const st = s.encodeStream(); st.on('data', d => t.push(d)); st.on('end', () => { const n = t.reduce((a, x) => a + x.length, 0), r = new Uint8Array(n); let p = 0; for (const x of t) { r.set(x, p); p += x.length; } ok(r); }); st.on('error', nein); });
    const t = W.fontkit.create(b); return ids.every(i => t.getGlyph(i).path.commands.length > 0);
  } catch { return false; }
}
// Alle Textänderungen einer Seite in ein pdf-lib-Dokument schreiben. vp: pdf.js-Ansicht der Seite (Massstab 1).
async function ptAnwenden(pdf, index, objs, vp) {
  const page = pdf.getPage(index); const bericht = [], cache = new Map();
  pdf.registerFontkit(W.fontkit);
  const normale = objs.filter(o => !o.ocr), scans = objs.filter(o => o.ocr);
  const P = (x, y) => vp.convertToPdfPoint(x * vp.width, y * vp.height);
  const abdecken = [];
  if (normale.length) {
    const an = W.PT.auswerten(page), abs = W.PT.absaetzeBilden(an);
    const edits = [];
    for (const o of normale) {
      let a = abs[o.ai]; if (!a || a.text !== o.alt) a = abs.find(q => q.text === o.alt);
      if (!a) { abdecken.push(o); continue; } // Absatz nicht mehr zu finden: zur Sicherheit abdecken
      edits.push({ absatz: a, text: o.text, ausrichtung: o.ausrichtung || null, hg: o.hg, id: o.id });
    }
    if (edits.length) {
      const r = await W.PT.seiteBearbeiten(pdf, index, edits, (f, fehlt) => ptSchriftWaehlen(pdf, f, fehlt, cache), a => (edits.find(e => e.absatz === a) || {}).hg || [1, 1, 1]);
      r.bericht.forEach((b, i) => bericht.push({ ...b, id: edits[i] && edits[i].id, art: r.art }));
    }
  }
  for (const o of [...scans, ...abdecken]) {
    const [x, y, w, h] = o.box;
    const ecken = [P(x, y), P(x + w, y + h)], X0 = Math.min(ecken[0][0], ecken[1][0]), X1 = Math.max(ecken[0][0], ecken[1][0]), Y0 = Math.min(ecken[0][1], ecken[1][1]), Y1 = Math.max(ecken[0][1], ecken[1][1]);
    page.drawRectangle({ x: X0 - 1.5, y: Y0 - 1.5, width: X1 - X0 + 3, height: Y1 - Y0 + 3, color: W.rgb(...(o.hg || [1, 1, 1])), borderWidth: 0 });
    const font = await pdf.embedFont(o.schrift === 'times' ? W.StandardFonts.TimesRoman : W.StandardFonts.Helvetica), san = zeichenFilter(font);
    const gr = o.gr || 11, abst = o.abst || gr * 1.25, rechts = Math.max(...[P(0, 0)[0], P(1, 1)[0]]), breite = (o.zeilen === 1 ? Math.max(X1, rechts - Math.max(36, X0 - Math.min(P(0, 0)[0], P(1, 1)[0]))) : X1) - X0;
    const zeilen = W.PT.umbrechen(san(o.text), o.ocr ? breite / gr + 0.01 : Infinity, t => font.widthOfTextAtSize(t, 1));
    const b0 = P(o.base ? o.base[0] : x, o.base ? o.base[1] : y + h * 0.8);
    zeilen.forEach((z, j) => {
      const tw = font.widthOfTextAtSize(z.t, gr), aus = o.ausrichtung || 'links';
      let xx = o.base ? b0[0] : X0, ws = 0;
      if (aus === 'mitte') xx = (X0 + X1) / 2 - tw / 2; else if (aus === 'rechts') xx = X1 - tw;
      else if (aus === 'block' && z.weich) { const l = (z.t.match(/ /g) || []).length; if (l) ws = (breite - tw) / l; }
      page.drawText(z.t, { x: xx, y: b0[1] - j * abst, size: gr, font, color: W.rgb(...(o.fg || [0, 0, 0])), wordSpacing: ws || undefined });
    });
    bericht.push({ id: o.id, art: 'abgedeckt', ocr: !!o.ocr, laenger: !!o.ocr && zeilen.length > Math.max(1, Math.round(h * vp.height / abst)) });
  }
  return bericht;
}
// Vorschau: die Seite so zeigen, wie sie nach dem Sichern aussieht
async function ptVorschau(n) {
  const div = seitenEl[n - 1]; if (!div || !div.querySelector('canvas')) return;
  const objs = objekte.filter(o => o.typ === 'ersatz' && o.seite === n);
  const schluessel = JSON.stringify(objs.map(o => [o.ai, o.text, o.ausrichtung, o.schrift, o.ocr])) + '|' + zoom;
  const alt = div.querySelector('.ptbild');
  if (!objs.length) { if (alt) alt.remove(); ptBilder.delete(n); return; }
  if (alt && alt.dataset.k === schluessel) return;
  const meldung = ptMeldung; ptMeldung = null;
  try {
    const src = await ptQuelle(), d = await W.PDFDocument.create(); const [p] = await d.copyPages(src, [n - 1]); d.addPage(p);
    const page = await doc.getPage(n), vp1 = page.getViewport({ scale: 1 });
    const bericht = await ptAnwenden(d, 0, objs, vp1);
    const b = await d.save(), pd = await pdfjs.getDocument({ data: b, isEvalSupported: false }).promise, pg = await pd.getPage(1);
    const vp = pg.getViewport({ scale: zoom, rotation: page.rotate }), ratio = window.devicePixelRatio || 1;
    const c = el('canvas', 'ptbild'); c.width = vp.width * ratio; c.height = vp.height * ratio; c.style.width = vp.width + 'px'; c.style.height = vp.height + 'px'; c.dataset.k = schluessel;
    await pg.render({ canvasContext: c.getContext('2d'), viewport: vp, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : null }).promise;
    pd.destroy();
    const jetzt = div.querySelector('.ptbild'); if (jetzt) jetzt.remove();
    const basis = div.querySelector('canvas'); if (basis) basis.after(c);
    if (meldung) { const m = bericht.find(x => x.id === meldung); if (m) ptHinweis(m); }
  } catch (e) { if (meldung) hinweis('Die Vorschau liess sich nicht erstellen. Beim Sichern deckt Lumen den alten Text ab.'); }
}
function ptHinweis(m) {
  const teile = [];
  if (m.ocr) teile.push('Gescannte Seite: Lumen deckt den alten Text ab und schreibt den neuen darüber.');
  else if (m.art === 'abgedeckt') teile.push('Diese Stelle liess sich nicht sauber aus der PDF entfernen. Lumen deckt den alten Text ab und schreibt den neuen darüber.');
  if (m.fehlend) { const z = [...m.fehlend]; teile.push(z.length === 1 ? `Das Zeichen «${z[0]}» fehlt in der Schrift der PDF. Lumen nimmt es aus «${m.ersatzName}».` : `Die Zeichen «${z.join(' ')}» fehlen in der Schrift der PDF. Lumen nimmt sie aus «${m.ersatzName}».`); }
  if (m.laenger) teile.push('Der Text ist länger geworden und ragt vielleicht in den Text darunter. Kürze ihn bei Bedarf.');
  const T = window.t || (x => x);
  if (teile.length) hinweis(teile.map(T).join(' '), 7000);
}
function ptAlleVorschauen() { const seiten = new Set(objekte.filter(o => o.typ === 'ersatz').map(o => o.seite)); for (const d of document.querySelectorAll('.pg .ptbild')) seiten.add(+d.closest('.pg').dataset.n); for (const n of seiten) ptVorschau(n); if (werkzeug === 'textbearbeiten') for (let n = 1; n <= seitenEl.length; n++) if (seitenEl[n - 1].querySelector('.ov')) ptZeichnen(n); }

// ---------- Seiten ordnen, drehen, löschen, zusammenfügen ----------
async function seitenOrdnen(startQuellen) {
  // quellen: [{ name, bytes, doc }], eintraege: [{ q, n, dreh, leer }]
  const quellen = [], eintraege = [];
  if (startQuellen) { for (const q of startQuellen) await quelleDazu(q.name, q.bytes, q.art); }
  else {
    let b = bytes;
    if (ungesichert()) b = await arbeit('Änderungen werden übernommen …', () => backen(bytes, doc, objekte, formWerte));
    await quelleDazu(name, b, 'pdf');
  }
  async function quelleDazu(nm, b, art) {
    if (art === 'png' || art === 'jpg') { const p = await W.PDFDocument.create(); const im = art === 'png' ? await p.embedPng(b) : await p.embedJpg(b); const k = Math.min(1, 595 / im.width, 842 / im.height); const pg = p.addPage([595.28, 841.89]); const w = im.width * k, h = im.height * k; pg.drawImage(im, { x: (595.28 - w) / 2, y: (841.89 - h) / 2, width: w, height: h }); b = await p.save(); }
    const d = await pdfjs.getDocument({ data: new Uint8Array(b).slice(), isEvalSupported: false }).promise;
    const idx = quellen.push({ name: nm, bytes: new Uint8Array(b), doc: d }) - 1;
    for (let n = 1; n <= d.numPages; n++) eintraege.push({ q: idx, n, dreh: 0, id: uid() });
  }
  const pruefCache = new Map();
  async function gesperrtQ(e) {
    const k = e.q + ':' + e.n; if (pruefCache.has(k)) return pruefCache.get(k);
    const q = quellen[e.q], page = await q.doc.getPage(e.n), tc = await page.getTextContent(), t = tc.items.map(x => x.str).join(' ');
    let bad = !!(t && await D('pruefen', t));
    if (!bad) { const c = await kleinBild(q.doc, e.n, 256); try { bad = !!(await D('bildPruefen', c.toDataURL('image/jpeg', .8))); } catch {} }
    pruefCache.set(k, bad); return bad;
  }
  let gewaehlt = new Set(), ziehId = null;
  const o = el('div', 'ordnen'); o.setAttribute('role', 'dialog'); o.setAttribute('aria-label', 'Seiten ordnen');
  const kopf = el('div', 'kopf'); const titel = el('b', '', 'Seiten ordnen'); const info = el('span', 'small'); const tipp = el('span', 'small', 'Ziehen zum Ordnen · ⌘-Klick wählt mehrere · ⌥← → verschiebt'); tipp.style.flex = '1';
  const abbr = el('button', 'sec', 'Abbrechen'); titel.style.flex = 'none'; kopf.append(titel, tipp, info, abbr);
  const raster = el('div', 'raster'); const unten = el('div', 'unten');
  const k = (label, fn, sek = true) => { const b = el('button', sek ? 'sec' : '', label); b.onclick = fn; unten.append(b); return b; };
  const bLinks = k('↺ Links drehen', () => drehen(-90)), bRechts = k('↻ Rechts drehen', () => drehen(90)), bLoesch = k('Löschen', loeschen);
  k('Leere Seite einfügen', leerEinfuegen); k('PDF oder Bild anhängen …', anhaengen);
  const bTeil = k('Auswahl als eigene PDF …', auswahlSichern);
  const bKopie = k('Als neue PDF sichern …', () => fertig(true));
  const bSich = k(pfad && !startQuellen ? 'Speichern' : 'Sichern …', () => fertig(!pfad || !!startQuellen), false);
  o.append(kopf, raster, unten); document.body.append(o);
  abbr.onclick = () => { o.remove(); for (const q of quellen) try { q.doc.destroy(); } catch {} };
  function zeichnen() {
    raster.innerHTML = '';
    info.textContent = `${quellen.map(q => q.name).join(' + ')} · ${eintraege.length} Seiten`;
    for (const [i, e] of eintraege.entries()) {
      const d = el('div', 'ks' + (gewaehlt.has(e.id) ? ' on' : '')); d.draggable = true; d.dataset.id = e.id; d.tabIndex = 0; d.setAttribute('role', 'option'); d.setAttribute('aria-selected', gewaehlt.has(e.id)); d.setAttribute('aria-label', 'Seite ' + (i + 1));
      const bild = el('div', 'bildchen'); d.append(bild);
      if (e.leer) bild.append(el('div', 'weiss')); else { const ph = el('div', 'weiss'); bild.append(ph); kleinBild(quellen[e.q].doc, e.n, 140, e.dreh).then(async c => { if (await gesperrtQ(e)) c.style.filter = 'blur(10px)'; ph.replaceWith(c); }); }
      d.append(document.createTextNode(String(i + 1) + (e.dreh ? ' · gedreht' : '') + (e.leer ? ' · leer' : '')));
      if (quellen.length > 1 && !e.leer) d.append(el('span', 'tag', quellen[e.q].name.replace(/\.pdf$/i, '')));
      d.onclick = ev => { if (ev.metaKey || ev.ctrlKey) gewaehlt.has(e.id) ? gewaehlt.delete(e.id) : gewaehlt.add(e.id); else if (ev.shiftKey && gewaehlt.size) { const ids = eintraege.map(x => x.id), a = ids.findIndex(x => gewaehlt.has(x)); const [s, t] = [Math.min(a, i), Math.max(a, i)]; for (let j = s; j <= t; j++) gewaehlt.add(ids[j]); } else gewaehlt = new Set([e.id]); zeichnen(); };
      d.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); d.onclick(ev); } if (ev.key === 'Backspace' || ev.key === 'Delete') loeschen(); if ((ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') && ev.altKey) { const j = i + (ev.key === 'ArrowLeft' ? -1 : 1); if (j >= 0 && j < eintraege.length) { eintraege.splice(j, 0, eintraege.splice(i, 1)[0]); zeichnen(); raster.children[j].focus(); } } };
      d.ondragstart = ev => { ziehId = e.id; if (!gewaehlt.has(e.id)) gewaehlt = new Set([e.id]); d.classList.add('zieh'); ev.dataTransfer.effectAllowed = 'move'; };
      d.ondragend = () => { ziehId = null; zeichnen(); };
      d.ondragover = ev => { if (!ziehId) return; ev.preventDefault(); raster.querySelectorAll('.ziel').forEach(x => x.classList.remove('ziel')); d.classList.add('ziel'); };
      d.ondrop = ev => { ev.preventDefault(); if (!ziehId) return; const bewegt = eintraege.filter(x => gewaehlt.has(x.id)); if (bewegt.some(x => x.id === e.id)) return; const rest = eintraege.filter(x => !gewaehlt.has(x.id)); const j = rest.findIndex(x => x.id === e.id); rest.splice(j, 0, ...bewegt); eintraege.splice(0, eintraege.length, ...rest); ziehId = null; zeichnen(); };
      raster.append(d);
    }
    const ende = el('div', 'ks'); ende.style.cssText = 'width:60px;cursor:default'; ende.ondragover = ev => { if (ziehId) { ev.preventDefault(); } }; ende.ondrop = ev => { ev.preventDefault(); const bewegt = eintraege.filter(x => gewaehlt.has(x.id)); const rest = eintraege.filter(x => !gewaehlt.has(x.id)); eintraege.splice(0, eintraege.length, ...rest, ...bewegt); ziehId = null; zeichnen(); }; raster.append(ende);
    const keine = !gewaehlt.size; for (const b of [bLinks, bRechts, bLoesch, bTeil]) b.disabled = keine;
    bSich.disabled = bKopie.disabled = !eintraege.length;
  }
  function drehen(g) { for (const e of eintraege) if (gewaehlt.has(e.id)) e.dreh = (e.dreh + g + 360) % 360; zeichnen(); }
  function loeschen() { if (!gewaehlt.size) return; const rest = eintraege.filter(e => !gewaehlt.has(e.id)); eintraege.splice(0, eintraege.length, ...rest); gewaehlt = new Set(); zeichnen(); }
  function leerEinfuegen() { const ids = eintraege.map(x => x.id); let j = eintraege.length; if (gewaehlt.size) j = Math.max(...[...gewaehlt].map(id => ids.indexOf(id))) + 1; const e = { leer: true, id: uid(), dreh: 0 }; eintraege.splice(j, 0, e); gewaehlt = new Set([e.id]); zeichnen(); }
  async function anhaengen() {
    const r = await D('holen', { arten: ['pdf', 'bild', 'word'], titel: 'PDFs, Bilder oder Word-Dateien anhängen' }); if (!r) return;
    for (const f of r) { if (f.fehler) { hinweis(f.name + ': ' + f.fehler, 5000); continue; } try { await quelleDazu(f.name, f.daten, f.art); } catch { hinweis(f.name + ' konnte nicht gelesen werden.'); } }
    zeichnen(); raster.scrollTop = raster.scrollHeight;
  }
  async function bauen(nur) {
    const ziel = await W.PDFDocument.create(), geladen = new Map();
    for (const e of eintraege) {
      if (nur && !nur.has(e.id)) continue;
      if (e.leer) { const vorher = ziel.getPageCount() ? ziel.getPage(ziel.getPageCount() - 1).getSize() : { width: 595.28, height: 841.89 }; const p = ziel.addPage([vorher.width, vorher.height]); if (e.dreh) p.setRotation(W.degrees(e.dreh)); continue; }
      if (await gesperrtQ(e)) continue;
      if (!geladen.has(e.q)) geladen.set(e.q, await W.PDFDocument.load(quellen[e.q].bytes, { updateMetadata: false }));
      const [p] = await ziel.copyPages(geladen.get(e.q), [e.n - 1]);
      if (e.dreh) p.setRotation(W.degrees((p.getRotation().angle + e.dreh) % 360));
      ziel.addPage(p);
    }
    return ziel.save();
  }
  async function auswahlSichern() {
    if (!gewaehlt.size) return;
    let b; try { b = await arbeit('PDF wird erstellt …', () => bauen(gewaehlt)); } catch { hinweis('Das hat nicht geklappt.'); return; }
    const r = await D('speichern', { pfad, daten: b, alsKopie: true, name: pdfName('(Auswahl)') || 'Auswahl', endung: 'pdf', titel: 'Auswahl als eigene PDF sichern' });
    if (r && !r.fehler) hinweis('Gesichert: ' + r.name); else if (r && r.fehler) hinweis(r.fehler);
  }
  async function fertig(alsKopie) {
    let b; try { b = await arbeit('PDF wird erstellt …', () => bauen(null)); } catch (e) { hinweis(/encrypt/i.test(String(e && e.message)) ? 'Eine der PDFs ist geschützt und lässt sich nicht verändern.' : 'Das hat nicht geklappt.'); return; }
    const r = await D('speichern', { pfad: startQuellen ? null : pfad, daten: b, alsKopie, name: startQuellen ? (quellen.length > 1 ? 'Zusammengefügt' : quellen[0].name.replace(/\.[^.]+$/, '')) : (alsKopie ? pdfName('(neu)') : name), endung: 'pdf', altKey: alsKopie ? null : key, titel: 'PDF sichern' });
    if (!r) return; if (r.fehler) { hinweis(r.fehler); return; }
    o.remove(); for (const q of quellen) try { q.doc.destroy(); } catch {}
    if (!alsKopie && !startQuellen) { objekte = []; formWerte = {}; await D('entwurf', { key, objekte: [] }); }
    hinweis('Gesichert ✓'); await oeffnen(r.pfad);
  }
  zeichnen();
}
$('seitenKnopf').onclick = () => { if (doc) seitenOrdnen(null).catch(() => hinweis('Diese PDF lässt sich nicht verändern. Vielleicht ist sie geschützt.')); };

// ---------- Umwandeln ----------
function menue(anker, eintraege) {
  document.querySelectorAll('.menue').forEach(x => x.remove());
  const m = el('div', 'menue'); m.setAttribute('role', 'menu');
  for (const e of eintraege) { if (e.lab) { m.append(el('div', 'lab', e.lab)); continue; } const b = el('button'); b.setAttribute('role', 'menuitem'); b.append(document.createTextNode(e.t)); if (e.s) b.append(el('small', '', e.s)); b.onclick = () => { m.remove(); e.fn(); }; m.append(b); }
  document.body.append(m); const r = anker.getBoundingClientRect(); m.style.left = clamp(r.right - m.offsetWidth, 8, innerWidth - m.offsetWidth - 8) + 'px'; m.style.top = r.bottom + 6 + 'px';
  setTimeout(() => document.addEventListener('pointerdown', function zu(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('pointerdown', zu); } }), 0);
  m.querySelector('button').focus();
}
$('umwandeln').onclick = () => menue($('umwandeln'), [
  { lab: 'Diese PDF umwandeln in' },
  { t: 'Word (.docx), bearbeitbar', s: 'Text, Überschriften und Absätze zum Weiterschreiben', fn: () => alsWord(false) },
  { t: 'Word (.docx), genaues Aussehen', s: 'Jede Seite als Bild, sieht aus wie das Original', fn: () => alsWord(true) },
  { t: 'Text (.txt)', s: 'Nur der reine Text', fn: alsText },
  { t: 'Bilder (PNG)', s: 'Eine Bilddatei pro Seite, beste Qualität', fn: () => alsBilder('png') },
  { t: 'Bilder (JPG)', s: 'Eine Bilddatei pro Seite, kleinere Dateien', fn: () => alsBilder('jpg') }
]);
async function seitenFrei(d) {
  // vor dem Umwandeln jede Seite prüfen; ausgeblendete Seiten kommen nicht mit
  const frei = []; for (let n = 1; n <= d.numPages; n++) if (!(await seitePruefen(n))) frei.push(n); return frei;
}
async function aktuelleFassung() {
  // ungesicherte Änderungen kommen beim Umwandeln mit
  if (!ungesichert()) return doc;
  const b = await backen(bytes, doc, objekte, formWerte);
  return pdfjs.getDocument({ data: b, isEvalSupported: false }).promise;
}
async function alsText() {
  const teile = await arbeit('Text wird gelesen …', async () => {
    const d = await aktuelleFassung(), frei = await seitenFrei(doc), out = [];
    for (const n of frei) { const abs = await absaetze(d, n); out.push(abs.map(a => a.text).join('\n\n')); }
    if (d !== doc) d.destroy(); return out;
  });
  const t = teile.join('\n\n\f\n\n');
  if (!t.trim()) { hinweis('In dieser PDF ist kein Text enthalten (zum Beispiel ein Scan).', 5000); return; }
  const r = await D('speichern', { pfad, daten: new TextEncoder().encode(t), alsKopie: true, name: pdfName(), endung: 'txt', titel: 'Als Text sichern' });
  if (r && !r.fehler) hinweis('Gesichert: ' + r.name); else if (r && r.fehler) hinweis(r.fehler);
}
async function seiteAlsBild(d, n, scale, typ) {
  const page = await d.getPage(n), vp = page.getViewport({ scale }), c = el('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: g, viewport: vp, annotationMode: pdfjs.AnnotationMode.ENABLE }).promise;
  const blob = await new Promise(r => c.toBlob(r, typ === 'jpg' ? 'image/jpeg' : 'image/png', .9));
  return { daten: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height };
}
async function alsBilder(typ) {
  const dateien = await arbeit('Bilder werden erstellt …', async () => {
    const d = await aktuelleFassung(), frei = await seitenFrei(doc), out = [];
    for (const n of frei) { const b = await seiteAlsBild(d, n, 2, typ); out.push({ name: `Seite ${String(n).padStart(3, '0')}.${typ}`, daten: b.daten }); }
    if (d !== doc) d.destroy(); return out;
  });
  if (!dateien.length) { hinweis('Keine Seite konnte umgewandelt werden.'); return; }
  const r = dateien.length === 1 ? await D('speichern', { pfad, daten: dateien[0].daten, alsKopie: true, name: pdfName(), endung: typ, titel: 'Als Bild sichern' }) : await D('ordnerSpeichern', { name: pdfName('– Seiten'), dateien });
  if (r && !r.fehler) hinweis(dateien.length === 1 ? 'Gesichert' : `${dateien.length} Bilder gesichert`); else if (r && r.fehler) hinweis(r.fehler);
}
// Text einer Seite in Zeilen und Absätze ordnen, mit Überschriften und Fettdruck
async function absaetze(d, n) {
  const page = await d.getPage(n), tc = await page.getTextContent();
  let fettInfo = () => false;
  try { await page.getOperatorList(); fettInfo = fn => { try { const f = page.commonObjs.get(fn); return !!(f && (f.bold || /bold|black|heavy|semibold/i.test(f.name || ''))); } catch { return false; } }; } catch {}
  const items = tc.items.filter(i => i.str !== undefined).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], g: Math.hypot(i.transform[2], i.transform[3]) || i.height || 10, w: i.width, f: i.fontName, eol: i.hasEOL }));
  if (!items.length) return [];
  const zeilen = [];
  for (const i of items) {
    if (!i.s.trim() && !i.eol) { const l = zeilen[zeilen.length - 1]; if (l) l.teile.push(i); continue; }
    let l = zeilen[zeilen.length - 1];
    if (!l || Math.abs(l.y - i.y) > Math.max(l.g, i.g) * .5) { l = { y: i.y, g: i.g, x: i.x, teile: [] }; zeilen.push(l); }
    l.teile.push(i); l.g = Math.max(l.g, i.g); l.x = Math.min(l.x, i.x);
  }
  for (const l of zeilen) {
    l.teile.sort((a, b) => a.x - b.x); let t = '', ende = null, fett = 0, alle = 0;
    for (const p of l.teile) { if (ende != null && p.x - ende > l.g * .18 && !t.endsWith(' ') && !p.s.startsWith(' ')) t += ' '; t += p.s; ende = p.x + p.w; const len = p.s.trim().length; alle += len; if (fettInfo(p.f)) fett += len; }
    l.text = t.replace(/\s+/g, ' ').trim(); l.fett = alle > 0 && fett / alle > .6;
  }
  const gueltig = zeilen.filter(l => l.text);
  const groessen = gueltig.flatMap(l => Array(Math.max(1, l.text.length)).fill(Math.round(l.g * 2) / 2)).sort((a, b) => a - b);
  const koerper = groessen[Math.floor(groessen.length / 2)] || 10;
  const abs = []; let a = null, vorige = null;
  for (const l of gueltig) {
    const ueber = l.g >= koerper * 1.25 ? (l.g >= koerper * 1.7 ? 1 : 2) : (l.fett && l.text.length < 90 && !/[.,;:]$/.test(l.text) ? 3 : 0);
    const abstand = vorige ? vorige.y - l.y : 0, aufz = /^([•\-–·▪●]|\d{1,2}[.)])\s/.test(l.text);
    const neu = !a || ueber !== a.ueber || ueber || aufz || abstand > Math.max(l.g, vorige.g) * 1.75 || abstand < -l.g || Math.abs(l.g - vorige.g) > koerper * .2;
    if (neu) { a = { text: l.text, ueber, fett: l.fett && !ueber, aufz }; abs.push(a); }
    else if (/[A-Za-zÄÖÜäöüß]-$/.test(a.text) && /^[a-zäöüß]/.test(l.text)) a.text = a.text.slice(0, -1) + l.text;
    else a.text += ' ' + l.text;
    vorige = l;
  }
  return abs;
}
async function alsWord(bilder) {
  let blob;
  try {
    blob = await arbeit(bilder ? 'Seiten werden übernommen …' : 'Text wird übernommen …', async () => {
      const d = await aktuelleFassung(), frei = await seitenFrei(doc), kinder = [];
      for (const [k, n] of frei.entries()) {
        if (bilder) {
          const b = await seiteAlsBild(d, n, 2, 'png'); const breite = 620, hoehe = Math.round(b.h / b.w * breite), max = 900, f = hoehe > max ? max / hoehe : 1;
          kinder.push(new W.Paragraph({ alignment: W.AlignmentType.CENTER, children: [new W.ImageRun({ type: 'png', data: b.daten, transformation: { width: Math.round(breite * f), height: Math.round(hoehe * f) } })], ...(k < frei.length - 1 ? { pageBreakBefore: false } : {}) }));
          if (k < frei.length - 1) kinder.push(new W.Paragraph({ children: [new W.PageBreak()] }));
        } else {
          for (const a of await absaetze(d, n)) {
            if (a.ueber === 1 || a.ueber === 2) kinder.push(new W.Paragraph({ heading: a.ueber === 1 ? W.HeadingLevel.HEADING_1 : W.HeadingLevel.HEADING_2, children: [new W.TextRun(a.text)] }));
            else if (a.ueber === 3) kinder.push(new W.Paragraph({ heading: W.HeadingLevel.HEADING_3, children: [new W.TextRun(a.text)] }));
            else kinder.push(new W.Paragraph({ spacing: { after: 120 }, children: [new W.TextRun({ text: a.text, bold: a.fett })] }));
          }
          if (k < frei.length - 1) kinder.push(new W.Paragraph({ children: [new W.PageBreak()] }));
        }
      }
      if (d !== doc) d.destroy();
      if (!bilder && !kinder.some(k => k instanceof W.Paragraph)) throw new Error('leer');
      const dok = new W.Document({ creator: 'Lumen', title: pdfName(), styles: { default: { document: { run: { font: 'Calibri', size: 22 } } } }, sections: [{ properties: bilder ? { page: { margin: { top: 500, bottom: 500, left: 500, right: 500 } } } : {}, children: kinder }] });
      return W.Packer.toBlob(dok);
    });
  } catch { hinweis('In dieser PDF ist kein Text enthalten (zum Beispiel ein Scan). Versuche «genaues Aussehen».', 6000); return; }
  const r = await D('speichern', { pfad, daten: new Uint8Array(await blob.arrayBuffer()), alsKopie: true, name: pdfName(), endung: 'docx', titel: 'Als Word-Datei sichern' });
  if (r && !r.fehler) hinweis('Gesichert: ' + r.name + (bilder ? '' : '. Das Layout kann vom Original abweichen.'), 5000); else if (r && r.fehler) hinweis(r.fehler);
}

// ---------- Startseite ----------
$('waehlen').onclick = async () => { const p = await D('waehlen'); if (p) oeffnen(p); };
$('kOeffnen').onclick = $('waehlen').onclick;
// Scannen (ab 1.96): Kamera oder iPhone, Text lokal erkennen, als durchsuchbares PDF sichern und hier öffnen
$('scannen').onclick = async () => {
  const { scannen } = await import('./scanner.js');
  const r = await scannen({ ziele: ['dokumente'], api: { pruefen: u => D('bildPruefen', u), kamera: () => D('kamera') } });
  if (!r) return;
  const x = await D('speichern', { daten: r.pdf, name: r.titel, endung: 'pdf', alsKopie: true, titel: 'Scan als PDF sichern' });
  if (x && x.fehler) { hinweis(x.fehler); return; }
  if (x && x.pfad) oeffnen(x.pfad);
};
$('kVonPdf').onclick = async () => { const p = await D('waehlen'); if (!p) return; await oeffnen(p); if (doc) $('umwandeln').click(); };
$('kZusammen').onclick = async () => {
  const r = await D('holen', { arten: ['pdf', 'bild', 'word'], titel: 'PDFs, Bilder oder Word-Dateien wählen' }); if (!r || !r.length) return;
  const ok = r.filter(f => !f.fehler); for (const f of r.filter(f => f.fehler)) hinweis(f.name + ': ' + f.fehler, 5000);
  if (ok.length) seitenOrdnen(ok.map(f => ({ name: f.name, bytes: f.daten, art: f.art }))).catch(() => hinweis('Eine der Dateien liess sich nicht lesen.'));
};
$('kZuPdf').onclick = async () => {
  const r = await D('holen', { arten: ['word', 'bild'], titel: 'Word-, Text- oder Bilddateien wählen' }); if (!r || !r.length) return;
  const ok = r.filter(f => !f.fehler); for (const f of r.filter(f => f.fehler)) hinweis(f.name + ': ' + f.fehler, 5000);
  if (!ok.length) return;
  if (ok.length > 1) { seitenOrdnen(ok.map(f => ({ name: f.name, bytes: f.daten, art: f.art }))); return; }
  let b = ok[0].daten;
  if (ok[0].art !== 'pdf') { const p = await W.PDFDocument.create(); const im = ok[0].art === 'png' ? await p.embedPng(b) : await p.embedJpg(b); const k = Math.min(1, 595 / im.width, 842 / im.height); const pg = p.addPage([595.28, 841.89]); pg.drawImage(im, { x: (595.28 - im.width * k) / 2, y: (841.89 - im.height * k) / 2, width: im.width * k, height: im.height * k }); b = await p.save(); }
  const s = await D('speichern', { pfad: null, daten: b, alsKopie: true, name: ok[0].name.replace(/\.[^.]+$/, ''), endung: 'pdf', titel: 'Als PDF sichern' });
  if (s && !s.fehler) { hinweis('Als PDF gesichert ✓'); oeffnen(s.pfad); } else if (s && s.fehler) hinweis(s.fehler);
};
liste().then(r => { if (r.oeffne) oeffnen(r.oeffne); });
