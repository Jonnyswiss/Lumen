// Dateitresor (ab 1.96): Seite. Spricht nur über window.lumen.dateitresor(cmd, arg), damit sie auch am iPhone läuft.
import * as pdfjs from './pdfjs/pdf.min.mjs';
import { scannen, verkleinern, bildLaden } from './scanner.js';
import * as ocr from './ocr.js';
pdfjs.GlobalWorkerOptions.workerSrc = './pdfjs/pdf.worker.min.mjs';

const A = (cmd, arg) => window.lumen.dateitresor(cmd, arg);
const $ = id => document.getElementById(id);
const t = s => (window.t ? window.t(s) : s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const LOC = () => window.LUMEN_LOCALE || 'de-CH';
const datum = s => s ? new Date(s + 'T00:00').toLocaleDateString(LOC(), { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const datumKurz = ms => new Date(ms).toLocaleDateString(LOC(), { day: 'numeric', month: 'numeric', year: 'numeric' });

const SYM = {
  ausweis: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="8.5" cy="12" r="2"/><path d="M13 10.5h5M13 13.5h3"/>',
  schild: '<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6z"/>',
  vertrag: '<path d="M14 3H7.5A1.5 1.5 0 0 0 6 4.5v15A1.5 1.5 0 0 0 7.5 21h9a1.5 1.5 0 0 0 1.5-1.5V7z"/><path d="M14 3v4h4M9 13h6M9 16.5h4"/>',
  bank: '<path d="M4 20h16M6 20V10M10 20V10M14 20V10M18 20V10M3 10l9-6 9 6z"/>',
  herz: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  hut: '<path d="m3 9 9-5 9 5-9 5z"/><path d="M7 11.5V16c0 1.4 2.2 3 5 3s5-1.6 5-3v-4.5"/>',
  haus: '<path d="M4 11 12 4l8 7v8.5a1 1 0 0 1-1 1h-4.5V15h-5v5.5H5a1 1 0 0 1-1-1z"/>',
  ordner: '<path d="M3.5 7.5A1.5 1.5 0 0 1 5 6h4.5l2 2H19a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z"/>',
  auto: '<path d="M5 16V12l2-5h10l2 5v4z"/><path d="M4 12h16"/><circle cx="7.5" cy="16.5" r="1.5"/><circle cx="16.5" cy="16.5" r="1.5"/>',
  stern: '<path d="m12 4 2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z"/>',
  tier: '<circle cx="7" cy="10" r="1.8"/><circle cx="11" cy="6.5" r="1.8"/><circle cx="16" cy="7.5" r="1.8"/><circle cx="18.5" cy="12" r="1.6"/><path d="M8.5 17.5c0-2.5 2-5 4.5-5s4 2 4 4-1.5 3-3 3c-1.2 0-1.8-.6-3-.6s-2.5.6-3 0-.5-.8.5-1.4z"/>',
  kreuz: '<path d="M12 3v18M7 8h10"/>',
  uhr: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  alle: '<rect x="3.5" y="5" width="17" height="14.5" rx="2.5"/><circle cx="12" cy="12.25" r="3.2"/><path d="M12 9.05v1.2M12 14.25v1.2M8.8 12.25H10M14 12.25h1.2"/>'
};
const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${SYM[k] || SYM.ordner}</svg>`;
const STD = { ausweise: ['Ausweise', 'ausweis'], versicherungen: ['Versicherungen', 'schild'], vertraege: ['Verträge', 'vertrag'], finanzen: ['Finanzen und Steuern', 'bank'], gesundheit: ['Gesundheit', 'herz'], zeugnisse: ['Zeugnisse', 'hut'], wohnen: ['Wohnen', 'haus'], sonstiges: ['Sonstiges', 'ordner'] };

let v = null, filter = 'alle', q = '', treffer = null, faehig = {}, offen = null, vorschauen = {};
const kats = () => [...Object.entries(STD).map(([id, [name, sym]]) => ({ id, name: t(name), sym })), ...(v ? v.kategorien : [])];
const katName = id => (kats().find(k => k.id === id) || { name: t('Sonstiges') }).name;

function toast(s) { const x = $('toast'); x.textContent = t(s); x.classList.add('an'); clearTimeout(toast.t); toast.t = setTimeout(() => x.classList.remove('an'), 2800); }
function lade(s) { let l = document.querySelector('.lade'); if (s == null) { if (l) l.remove(); return; } if (!l) { l = document.createElement('div'); l.className = 'lade'; l.setAttribute('role', 'status'); document.body.appendChild(l); } l.textContent = t(s); }
async function tun(cmd, arg) {
  const r = await A(cmd, arg);
  if (r && r.fehler) { toast(r.fehler); return null; }
  if (r && r.ansicht) { v = r.ansicht; zeigen(); }
  return r;
}

async function laden() {
  const r = await A('ansicht');
  if (!r) return; // gesperrt
  if (r.fehler) { $('liste').innerHTML = `<div class="fehler">${esc(t(r.fehler))}</div>`; return; }
  v = r; zeigen();
  if (r.oeffne && v.dokumente.some(d => d.id === r.oeffne)) oeffnen(r.oeffne);
}

// ---------------- Übersicht ----------------
function navZeigen() {
  const n = $('nav'), bald = v.bald.filter(b => !b.erledigt).length;
  const zahl = id => v.dokumente.filter(d => d.kat === id).length;
  let h = `<button class="it${filter === 'alle' ? ' on' : ''}" data-f="alle">${svg('alle')}<span class="nm">${t('Alle Dokumente')}</span><b>${v.dokumente.length}</b></button>
    <button class="it${filter === 'bald' ? ' on' : ''}" data-f="bald">${svg('uhr')}<span class="nm">${t('Läuft bald ab')}</span><b class="${bald ? 'w' : ''}">${v.bald.length}</b></button>
    <div class="lab">${t('Kategorien')}</div>`;
  for (const k of kats()) h += `<button class="it${filter === k.id ? ' on' : ''}" data-f="${esc(k.id)}" data-kat="${esc(k.id)}">${svg(k.sym)}<span class="nm">${esc(k.name)}</span><b>${zahl(k.id)}</b></button>`;
  n.innerHTML = h;
  n.querySelectorAll('.it').forEach(b => {
    b.addEventListener('click', () => { filter = b.dataset.f; zeigen(); $('main').scrollTop = 0; });
    if (b.dataset.kat && !STD[b.dataset.kat]) b.addEventListener('contextmenu', ev => { ev.preventDefault(); katBearbeiten(v.kategorien.find(k => k.id === b.dataset.kat)); });
    if (b.dataset.kat) {
      b.addEventListener('dragover', ev => { ev.preventDefault(); b.classList.add('drop'); });
      b.addEventListener('dragleave', () => b.classList.remove('drop'));
      b.addEventListener('drop', ev => { ev.preventDefault(); ev.stopPropagation(); b.classList.remove('drop'); dropMaske(false);
        const id = ev.dataTransfer.getData('text/lumen-dok'); if (id) { tun('aendern', { id, felder: { kat: b.dataset.kat } }); return; }
        dateienAufnehmen(ev.dataTransfer.files, b.dataset.kat); });
    }
  });
}
function hinweisZeigen() {
  const b = v.bald.find(x => !x.erledigt), h = $('hint');
  if (!b) { h.innerHTML = ''; return; }
  const d = v.dokumente.find(x => x.id === b.id);
  // Ganze Sätze übersetzen (Muster «{0} läuft am {1} ab.»), damit die Wortstellung in jeder Sprache stimmt
  const satz = b.tage < 0 ? `<b>${esc(t(`${b.titel} ist abgelaufen (${datum(b.ablauf)}).`))}</b>` : b.tage === 0 ? `<b>${esc(t(`${b.titel} läuft heute ab.`))}</b>`
    : `<b>${esc(t(`${b.titel} läuft am ${datum(b.ablauf)} ab.`))}</b> ${esc(t(b.tage === 1 ? 'Noch 1 Tag.' : `Noch ${b.tage} Tage.`))}${d && d.erinnern ? ' ' + t('Lumen erinnert dich rechtzeitig.') : ''}`;
  h.innerHTML = `<div class="hint"><div class="d">${svg('uhr')}</div><div>${satz} <a tabindex="0" data-a="auf">${t('Öffnen')}</a></div><button class="sec" data-a="ok">${t('Erledigt')}</button></div>`;
  h.querySelector('[data-a="auf"]').addEventListener('click', () => oeffnen(b.id));
  h.querySelector('[data-a="auf"]').addEventListener('keydown', e => { if (e.key === 'Enter') oeffnen(b.id); });
  h.querySelector('[data-a="ok"]').addEventListener('click', () => tun('erledigt', b.id));
}
const noch = n => t(n === 1 ? 'noch 1 Tag' : `noch ${n} Tage`);
function marke(d) {
  if (d.ablauf) {
    if (d.tage < 0) return `<span class="tag weg">${t('abgelaufen')}</span>`;
    if (d.erinnern && d.tage <= d.erinnern) return `<span class="tag warn">${esc(noch(d.tage))}</span>`;
    return `<span class="tag ok">${esc(t('bis ' + d.ablauf.slice(0, 4)))}</span>`;
  }
  if (d.typ === 'pdf') return `<span class="tag pdf">${d.hatText ? t('PDF · Text') : 'PDF'}</span>`;
  return '';
}
function karte(d) {
  const b = document.createElement('button'); b.className = 'doc'; b.draggable = true; b.dataset.id = d.id;
  const meta = d.ablauf ? `${t('gültig bis')} ${datumKurz(new Date(d.ablauf + 'T00:00'))}` : `${d.gescannt ? t('Gescannt am') : t('Hinzugefügt am')} ${datumKurz(d.erstellt)}`;
  const seiten = d.typ === 'pdf' ? ` · ${d.seiten} ${d.seiten === 1 ? t('Seite') : t('Seiten')}` : '';
  const bild = vorschauen[d.id] ? `<img src="${vorschauen[d.id]}" alt="">` : `<div class="ph">${d.typ.toUpperCase()}</div>`;
  b.innerHTML = `<div class="th">${bild}${marke(d)}</div><div class="b"><div class="t">${esc(d.titel)}</div><div class="m">${esc(meta + seiten)}</div>${q && d.auszug && treffer ? `<div class="a">${esc(d.auszug)}</div>` : ''}</div>`;
  b.setAttribute('aria-label', d.titel + ', ' + katName(d.kat) + ', ' + meta);
  b.addEventListener('click', () => oeffnen(d.id));
  b.addEventListener('dragstart', ev => ev.dataTransfer.setData('text/lumen-dok', d.id));
  return b;
}
function neuKarte(kat) {
  const b = document.createElement('button'); b.className = 'neu';
  b.innerHTML = `<div><big>＋</big>${t('Datei hierher ziehen')}<br><small>${t('PDF, Bild oder Scan')}</small></div>`;
  b.addEventListener('click', () => hinzufuegen(kat)); return b;
}
async function vorschauenHolen() {
  const fehlt = v.dokumente.filter(d => d.vid && !vorschauen[d.id]).map(d => d.id);
  if (!fehlt.length) return;
  const r = await A('vorschauen', fehlt); if (!r || r.fehler) return;
  Object.assign(vorschauen, r);
  for (const [id, url] of Object.entries(r)) document.querySelectorAll(`.doc[data-id="${id}"] .th`).forEach(th => { const ph = th.querySelector('.ph'); if (ph) { const i = new Image(); i.src = url; i.alt = ''; ph.replaceWith(i); } });
}
function zeigen() {
  if (!v) return;
  navZeigen(); hinweisZeigen();
  const L = $('liste'); L.innerHTML = '';
  if (!v.dokumente.length) {
    L.innerHTML = `<div class="leer"><h2>${t('Dein Dateitresor ist noch leer')}</h2>${t('Lege hier Ausweis, Versicherungen, Verträge oder Zeugnisse ab. Alles wird auf diesem Gerät verschlüsselt und ist mit Touch ID oder deinem Code geschützt. Für Ausweise kannst du ein Ablaufdatum eintragen, dann erinnert dich Lumen rechtzeitig.')}<div class="k"><button class="sec" data-a="scan">${t('Scannen')}</button><button data-a="neu">${t('Datei hinzufügen')}</button></div></div>`;
    L.querySelector('[data-a="scan"]').addEventListener('click', scanStarten); L.querySelector('[data-a="neu"]').addEventListener('click', () => hinzufuegen()); return;
  }
  let liste = v.dokumente;
  if (treffer) liste = liste.filter(d => treffer.has(d.id));
  if (filter === 'bald') { const ids = new Map(v.bald.map((b, i) => [b.id, i])); liste = liste.filter(d => ids.has(d.id)).sort((a, b) => ids.get(a.id) - ids.get(b.id)); }
  else if (filter !== 'alle') liste = liste.filter(d => d.kat === filter);
  const gruppe = (titel, docs, kat, neu) => {
    if (titel) { const g = document.createElement('div'); g.className = 'grp'; g.textContent = titel; L.appendChild(g); }
    const grid = document.createElement('div'); grid.className = 'grid'; for (const d of docs) grid.appendChild(karte(d)); if (neu) grid.appendChild(neuKarte(kat)); L.appendChild(grid);
  };
  if (q && !liste.length) { L.innerHTML = `<div class="leer">${t('Nichts gefunden.')}</div>`; }
  else if (filter === 'alle' && !q) { let erste = true; for (const k of kats()) { const docs = liste.filter(d => d.kat === k.id); if (!docs.length) continue; gruppe(k.name, docs, k.id, erste); erste = false; } }
  else if (filter === 'bald') { if (!liste.length) L.innerHTML = `<div class="leer">${t('Kein Dokument läuft bald ab. Trage bei Ausweisen ein Ablaufdatum ein, dann erinnert dich Lumen.')}</div>`; else gruppe('', liste); }
  else gruppe(q ? t('Gefunden') : '', liste, filter !== 'alle' ? filter : undefined, !q);
  vorschauenHolen();
}
let suchT = null;
$('such').addEventListener('input', () => {
  clearTimeout(suchT); suchT = setTimeout(async () => {
    q = $('such').value.trim();
    if (!q) { treffer = null; zeigen(); return; }
    const ids = await A('suchen', { q, katNamen: Object.fromEntries(kats().map(k => [k.id, k.name])) });
    treffer = new Set(Array.isArray(ids) ? ids : []); zeigen();
  }, 180);
});
window.addEventListener('keydown', e => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); $('such').focus(); }
  if (e.key === 'Escape' && offen && !document.querySelector('.scn') && $('blatt').classList.contains('hidden')) schliessenDetail();
});

// ---------------- Hinzufügen ----------------
const typVon = b => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 ? 'pdf' : b[0] === 0x89 && b[1] === 0x50 ? 'png' : b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : '';
const jpeg = (c, q = 0.82) => c.toDataURL('image/jpeg', q);
async function pdfSeitenBild(doc, n, breite) {
  const p = await doc.getPage(n), vp0 = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: breite / vp0.width });
  const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  await p.render({ canvasContext: g, viewport: vp }).promise; return c;
}
// Vorschaubild, Seitenzahl und Text (eingebetteter Text oder lokale Texterkennung) vorbereiten
async function vorbereiten(daten, typ, ohneOcr) {
  if (typ === 'pdf') {
    const doc = await pdfjs.getDocument({ data: daten.slice(), isEvalSupported: false }).promise;
    const seiten = doc.numPages, erste = await pdfSeitenBild(doc, 1, 900);
    for (let n = 1; n <= Math.min(seiten, 4); n++) { const c = n === 1 ? erste : await pdfSeitenBild(doc, n, 900); if (await A('bildPruefen', jpeg(c, 0.85))) return { fehler: 'Lumen hat diese Datei nicht übernommen.' }; }
    let text = '';
    for (let n = 1; n <= Math.min(seiten, 300) && text.length < 200000; n++) { const tc = await (await doc.getPage(n)).getTextContent(); text += tc.items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join('') + '\n\n'; }
    text = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
    if (text.length < 20 && !ohneOcr) { // gescanntes PDF ohne Text: lokal erkennen (die ersten 10 Seiten)
      const teile = [];
      for (let n = 1; n <= Math.min(seiten, 10); n++) { lade(t('Text wird erkannt …') + ' ' + n + ' / ' + Math.min(seiten, 10)); try { teile.push((await ocr.erkennen(await pdfSeitenBild(doc, n, 2000))).text); } catch { break; } }
      text = teile.join('\n\n');
    }
    return { vorschau: jpeg(verkleinern(erste, 360), 0.8), seiten, text };
  }
  const url = URL.createObjectURL(new Blob([daten], { type: typ === 'png' ? 'image/png' : 'image/jpeg' }));
  try {
    const i = await bildLaden(url), c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0);
    let text = ''; if (!ohneOcr) { lade('Text wird erkannt …'); try { text = (await ocr.erkennen(verkleinern(c, 2400))).text; } catch {} }
    return { vorschau: jpeg(verkleinern(c, 360), 0.8), seiten: 1, text };
  } finally { URL.revokeObjectURL(url); }
}
const titelAus = n => String(n || '').replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_]+/g, ' ').trim().slice(0, 120) || t('Dokument');
async function aufnehmen(liste, kat) {
  const gut = liste.filter(x => x && !x.fehler && x.daten);
  for (const x of liste) if (x && x.fehler) toast((x.name ? x.name + ': ' : '') + t(x.fehler));
  if (!gut.length) return;
  if (gut.length === 1) { neuBlatt(gut[0], kat); return; }
  let n = 0, letzte = null;
  for (const x of gut) {
    lade(t('Wird verschlüsselt abgelegt …') + ' ' + (n + 1) + ' / ' + gut.length);
    const p = await vorbereiten(x.daten, x.typ); if (p.fehler) { toast(x.name + ': ' + t(p.fehler)); continue; }
    const r = await tun('hinzufuegen', { daten: x.daten, vorschau: p.vorschau, text: p.text, seiten: p.seiten, titel: titelAus(x.name), name: x.name, kat: kat || 'sonstiges', geprueft: x.geprueft });
    if (r && r.ok) { n++; letzte = r.id; }
  }
  lade(null); if (n) toast(`${n} Dokumente abgelegt.`); void letzte;
}
async function hinzufuegen(kat) {
  const r = await A('waehlen'); if (!Array.isArray(r)) { if (r && r.fehler) toast(r.fehler); return; }
  aufnehmen(r.map(x => x && typeof x.daten === 'string' ? { ...x, daten: datenAusUrl(x.daten) } : x), kat || (STD[filter] || v.kategorien.some(k => k.id === filter) ? filter : ''));
}
function datenAusUrl(u) { const b = atob(u.split(',')[1] || ''); const a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
async function dateienAufnehmen(files, kat) {
  const liste = [];
  for (const f of [...files].slice(0, 40)) {
    if (f.size > 200 * 1024 * 1024) { liste.push({ name: f.name, fehler: 'Die Datei ist zu gross.' }); continue; }
    const daten = new Uint8Array(await f.arrayBuffer()), typ = typVon(daten);
    liste.push(typ ? { name: f.name, typ, daten } : { name: f.name, fehler: 'Der Tresor nimmt PDFs und Bilder (PNG, JPEG).' });
  }
  aufnehmen(liste, kat || (filter !== 'alle' && filter !== 'bald' ? filter : ''));
}
function blatt(html) { const b = $('blatt'); $('blattIn').innerHTML = `<button class="x" aria-label="${t('Schliessen')}">×</button>` + html; b.classList.remove('hidden'); b.querySelector('.x').addEventListener('click', blattZu); setTimeout(() => { const f = b.querySelector('input,select,button:not(.x)'); if (f) f.focus(); }, 30); return b; }
function blattZu() { $('blatt').classList.add('hidden'); }
$('blatt').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); blattZu(); } });
$('blatt').addEventListener('mousedown', e => { if (e.target.id === 'blatt') blattZu(); });
function katOptionen(sel) { return kats().map(k => `<option value="${esc(k.id)}"${k.id === sel ? ' selected' : ''}>${esc(k.name)}</option>`).join(''); }
function neuBlatt(x, kat) {
  const b = blatt(`<h3>${t('Neu im Dateitresor')}</h3>
    <div class="f"><label for="nbT">${t('Name')}</label><input type="text" id="nbT" maxlength="120" value="${esc(titelAus(x.name))}"></div>
    <div class="zeile"><div class="f"><label for="nbK">${t('Kategorie')}</label><select id="nbK">${katOptionen(kat || 'sonstiges')}</select></div>
    <div class="f"><label for="nbA">${t('Läuft ab am (optional)')}</label><input type="date" id="nbA"></div></div>
    <p style="font-size:12.5px">${t('Lumen verschlüsselt die Datei auf diesem Gerät und erkennt den Text, damit du sie später findest.')}</p>
    <div class="unten"><button class="sec" data-a="ab">${t('Abbrechen')}</button><button data-a="ok">${t('Ablegen')}</button></div>`);
  b.querySelector('[data-a="ab"]').addEventListener('click', blattZu);
  const ok = async () => {
    const titel = $('nbT').value.trim() || titelAus(x.name), k = $('nbK').value, ablauf = $('nbA').value; blattZu();
    lade('Wird vorbereitet …');
    try {
      const p = await vorbereiten(x.daten, x.typ); if (p.fehler) { toast(p.fehler); return; }
      lade('Wird verschlüsselt abgelegt …');
      const r = await tun('hinzufuegen', { daten: x.daten, vorschau: p.vorschau, text: p.text, seiten: p.seiten, titel, name: x.name, kat: k, ablauf, geprueft: x.geprueft });
      if (r && r.ok) { toast('Im Dateitresor abgelegt.'); }
    } finally { lade(null); }
  };
  b.querySelector('[data-a="ok"]').addEventListener('click', ok);
  $('nbT').addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
}
function katBearbeiten(k) {
  let sym = (k && k.sym) || 'ordner';
  const b = blatt(`<h3>${k ? t('Kategorie bearbeiten') : t('Eigene Kategorie')}</h3>
    <div class="f"><label for="kbN">${t('Name')}</label><input type="text" id="kbN" maxlength="40" value="${esc(k ? k.name : '')}"></div>
    <div class="f"><span class="l">${t('Symbol')}</span><div class="syms" role="radiogroup">${['ordner', 'ausweis', 'schild', 'vertrag', 'bank', 'herz', 'hut', 'haus', 'auto', 'stern', 'tier', 'kreuz'].map(s => `<button data-s="${s}" role="radio" aria-label="${s}" class="${s === sym ? 'on' : ''}">${svg(s)}</button>`).join('')}</div></div>
    <div class="unten">${k ? `<button class="sec" data-a="weg" style="margin-right:auto;color:var(--bad)">${t('Entfernen')}</button>` : ''}<button class="sec" data-a="ab">${t('Abbrechen')}</button><button data-a="ok">${t('Sichern')}</button></div>`);
  b.querySelectorAll('.syms button').forEach(x => x.addEventListener('click', () => { sym = x.dataset.s; b.querySelectorAll('.syms button').forEach(y => y.classList.toggle('on', y === x)); }));
  b.querySelector('[data-a="ab"]').addEventListener('click', blattZu);
  b.querySelector('[data-a="ok"]').addEventListener('click', async () => { const name = $('kbN').value.trim(); if (!name) { $('kbN').focus(); return; } blattZu(); await tun('kategorie', { id: k && k.id, name, sym }); });
  const weg = b.querySelector('[data-a="weg"]'); if (weg) weg.addEventListener('click', async () => { if (!confirm(t('Kategorie entfernen? Die Dokumente kommen zu «Sonstiges».'))) return; blattZu(); if (filter === k.id) filter = 'alle'; await tun('kategorie', { id: k.id, weg: true }); });
}
$('katNeu').addEventListener('click', () => katBearbeiten(null));
$('neu').addEventListener('click', () => hinzufuegen());

// Dateien auf die Seite ziehen
let zieh = 0;
function dropMaske(an) { let m = document.querySelector('.dropmask'); if (an && !m) { m = document.createElement('div'); m.className = 'dropmask'; m.textContent = t('Loslassen, um in den Dateitresor zu legen'); document.body.appendChild(m); } if (!an && m) m.remove(); }
document.addEventListener('dragenter', e => { if ([...e.dataTransfer.types].includes('Files')) { zieh++; dropMaske(true); } });
document.addEventListener('dragleave', () => { zieh = Math.max(0, zieh - 1); if (!zieh) dropMaske(false); });
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => { e.preventDefault(); zieh = 0; dropMaske(false); if (e.dataTransfer.files.length) dateienAufnehmen(e.dataTransfer.files); });

// ---------------- Scannen ----------------
const scanApi = { pruefen: u => A('bildPruefen', u), kamera: () => A('kamera'), nativ: () => A('scannen') };
async function scanStarten() {
  const kat = STD[filter] || (v && v.kategorien.some(k => k.id === filter)) ? filter : 'sonstiges';
  const r = await scannen({ ziele: ['tresor', 'dokumente'], kategorien: kats().map(k => [k.id, k.name]), kat, faehig, api: scanApi });
  if (!r) return;
  if (r.ziel === 'dokumente') { const x = await A('inDokumente', { daten: r.pdf, name: r.titel, oeffnen: true }); if (x && x.fehler) toast(x.fehler); return; }
  lade('Wird verschlüsselt abgelegt …');
  try {
    const x = await tun('hinzufuegen', { daten: r.pdf, vorschau: r.vorschau, text: r.text, seiten: r.seiten, titel: r.titel, name: r.titel + '.pdf', kat: r.kat, gescannt: true });
    if (x && x.ok) { toast('Gescannt und im Dateitresor abgelegt.'); oeffnen(x.id); }
  } finally { lade(null); }
}
$('scan').addEventListener('click', scanStarten);

// ---------------- Ein Dokument ----------------
let speichernT = null, seitenBilder = [];
function schliessenDetail() { offen = null; $('det').classList.add('hidden'); $('seiten').innerHTML = ''; seitenBilder = []; document.querySelector('.app').inert = false; zeigen(); }
$('zurueck').addEventListener('click', schliessenDetail);
async function oeffnen(id) {
  const d = v.dokumente.find(x => x.id === id); if (!d) return;
  offen = id; $('det').classList.remove('hidden'); document.querySelector('.app').inert = true; infoZeigen(d);
  const S = $('seiten'); S.innerHTML = `<div class="verdeckt">${t('Wird entschlüsselt …')}</div>`; seitenBilder = [];
  const r = await A('datei', id); if (!r || r.fehler || offen !== id) { S.innerHTML = `<div class="verdeckt">${esc(t((r && r.fehler) || 'Diese Datei liess sich nicht öffnen.'))}</div>`; return; }
  let daten; try { daten = new Uint8Array(await (await fetch(r.url)).arrayBuffer()); } catch { S.innerHTML = `<div class="verdeckt">${t('Diese Datei liess sich nicht öffnen.')}</div>`; return; }
  S.innerHTML = '';
  const pruefeUndZeige = async (c, alt) => { // Jede Seite läuft durch den Bildfilter, bevor sie erscheint
    const bad = await A('bildPruefen', jpeg(verkleinern(c, 900), 0.85)); if (offen !== id) return;
    if (bad) { const x = document.createElement('div'); x.className = 'verdeckt'; x.textContent = t('Lumen zeigt diese Seite nicht.'); S.appendChild(x); return; }
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', alt); S.appendChild(c); seitenBilder.push(c);
  };
  if (r.typ === 'pdf') {
    const doc = await pdfjs.getDocument({ data: daten, isEvalSupported: false }).promise;
    const breite = Math.min(1800, Math.round(Math.min(900, $('view').clientWidth - 40) * devicePixelRatio));
    for (let n = 1; n <= Math.min(doc.numPages, 80) && offen === id; n++) { const c = await pdfSeitenBild(doc, n, breite); c.style.width = Math.round(breite / devicePixelRatio) + 'px'; await pruefeUndZeige(c, t('Seite') + ' ' + n); }
  } else {
    const url = URL.createObjectURL(new Blob([daten], { type: r.typ === 'png' ? 'image/png' : 'image/jpeg' }));
    try { const i = await bildLaden(url), c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); c.style.width = Math.min(900, i.naturalWidth / devicePixelRatio) + 'px'; await pruefeUndZeige(c, d.titel); } finally { URL.revokeObjectURL(url); }
  }
}
function infoZeigen(d) {
  const I = $('info'), bald = d.ablauf ? (d.tage < 0 ? t('abgelaufen') : d.tage === 0 ? t('läuft heute ab') : noch(d.tage)) : '';
  I.innerHTML = `<input class="titel" id="iT" maxlength="120" aria-label="${t('Name')}" value="${esc(d.titel)}">
    <div class="sub">${esc(katName(d.kat))} · ${d.gescannt ? t('gescannt am') : t('hinzugefügt am')} ${esc(datumKurz(d.erstellt))}${d.typ === 'pdf' ? ' · ' + d.seiten + ' ' + (d.seiten === 1 ? t('Seite') : t('Seiten')) : ''}</div>
    <div class="exp"><b>${d.ablauf ? `${t('Läuft ab am')} ${esc(datum(d.ablauf))} · ${bald}` : t('Ablaufdatum')}</b>
      <input type="date" id="iA" value="${esc(d.ablauf)}" aria-label="${t('Läuft ab am')}"> ${d.ablauf ? `<button class="pill" data-a="ohne">${t('Kein Ablaufdatum')}</button>` : ''}
      <div style="font-size:12.5px;color:var(--mut);margin-top:8px">${t('Erinnern:')}</div>
      <div class="row2" role="group" aria-label="${t('Erinnern')}">${[[30, '30 Tage vorher'], [60, '60 Tage vorher'], [90, '90 Tage vorher'], [0, 'Nicht erinnern']].map(([n, l]) => `<button class="pill${d.erinnern === n ? ' on' : ''}" data-e="${n}" aria-pressed="${d.erinnern === n}">${t(l)}</button>`).join('')}
      <button class="pill${d.kalender ? ' on' : ''}" data-a="kal" aria-pressed="${d.kalender}">${t('Auch im Kalender')}</button></div></div>
    <div class="f"><label for="iK">${t('Kategorie')}</label><select id="iK">${katOptionen(d.kat)}</select></div>
    <div class="f"><label for="iN">${t('Nummer (optional)')}</label><div class="nr"><input type="password" id="iN" maxlength="80" autocomplete="off" value="${esc(d.nummer)}"><button data-a="zeig">${t('zeigen')}</button></div></div>
    <div class="f"><label for="iNo">${t('Notiz')}</label><textarea id="iNo" maxlength="4000" placeholder="${t('z. B. wo das Original liegt')}">${esc(d.notiz)}</textarea></div>
    ${v.abgleich ? `<div class="sw"><div>${t('Zwischen meinen Geräten abgleichen')}<small>${t('Ende-zu-Ende verschlüsselt, auch aufs iPhone')}</small></div><button class="tg" role="switch" id="iS" aria-checked="${!d.nurHier}" aria-label="${t('Zwischen meinen Geräten abgleichen')}"></button></div>` : ''}
    <div class="sw"><div>${t('Erkannter Text')}<small>${d.hatText ? t('Durchsuchbar, lokal erkannt') : t('Noch kein Text')}</small></div><button class="sec" data-a="text" style="margin-left:auto">${d.hatText ? t('Zeigen') : t('Text erkennen')}</button></div>
    <div id="iTxt"></div>
    <div class="acts"><button class="sec" data-a="kopie">${t('Kopie sichern …')}</button><button class="sec weg" data-a="weg">${t('Löschen')}</button></div>`;
  const spare = (felder, sofort) => { clearTimeout(speichernT); const los = async () => { const r = await A('aendern', { id: d.id, felder }); if (r && r.fehler) toast(r.fehler); else if (r && r.ansicht) { v = r.ansicht; const n = v.dokumente.find(x => x.id === d.id); if (n && sofort) infoZeigen(n); } }; if (sofort) los(); else speichernT = setTimeout(los, 500); };
  $('iT').addEventListener('input', () => spare({ titel: $('iT').value }));
  $('iNo').addEventListener('input', () => spare({ notiz: $('iNo').value }));
  $('iN').addEventListener('input', () => spare({ nummer: $('iN').value }));
  $('iA').addEventListener('change', () => spare({ ablauf: $('iA').value }, true));
  $('iK').addEventListener('change', () => spare({ kat: $('iK').value }, true));
  I.querySelectorAll('[data-e]').forEach(b => b.addEventListener('click', () => spare({ erinnern: +b.dataset.e }, true)));
  I.querySelector('[data-a="kal"]').addEventListener('click', () => spare({ kalender: !d.kalender }, true));
  const ohne = I.querySelector('[data-a="ohne"]'); if (ohne) ohne.addEventListener('click', () => spare({ ablauf: '' }, true));
  I.querySelector('[data-a="zeig"]').addEventListener('click', e => { const n = $('iN'); n.type = n.type === 'password' ? 'text' : 'password'; e.target.textContent = n.type === 'password' ? t('zeigen') : t('verbergen'); });
  const s = $('iS'); if (s) s.addEventListener('click', () => spare({ nurHier: !d.nurHier }, true));
  I.querySelector('[data-a="text"]').addEventListener('click', async () => {
    const box = $('iTxt');
    if (d.hatText) {
      if (box.innerHTML) { box.innerHTML = ''; return; }
      const r = await A('datei', d.id); if (!r || !r.text) return;
      try { await fetch(r.url); } catch {} // Adresse verbrauchen
      box.innerHTML = `<div class="textbox" tabindex="0"></div><div class="acts"><button class="sec" data-a="cp">${t('Text kopieren')}</button></div>`;
      box.querySelector('.textbox').textContent = r.text;
      box.querySelector('[data-a="cp"]').addEventListener('click', () => { navigator.clipboard.writeText(r.text).then(() => toast('Kopiert.')); });
      return;
    }
    if (!seitenBilder.length) { toast('Die Seiten werden noch geladen.'); return; }
    const teile = [];
    try { for (let i = 0; i < seitenBilder.length && i < 20; i++) { lade(t('Text wird erkannt …') + ' ' + (i + 1) + ' / ' + Math.min(seitenBilder.length, 20)); teile.push((await ocr.erkennen(seitenBilder[i])).text); } }
    catch { toast('Die Texterkennung ist auf diesem Gerät nicht verfügbar.'); } finally { lade(null); }
    const text = teile.join('\n\n').trim(); if (!text) { toast('Auf diesen Seiten wurde kein Text gefunden.'); return; }
    spare({ text }, true); toast('Text erkannt. Das Dokument ist jetzt durchsuchbar.');
  });
  I.querySelector('[data-a="kopie"]').addEventListener('click', kopieSichern);
  I.querySelector('[data-a="weg"]').addEventListener('click', async () => { const r = await tun('loeschen', d.id); if (r && r.ok) { schliessenDetail(); toast('Gelöscht.'); } });
}
async function kopieSichern() {
  if (!offen) return;
  const r = await A('exportieren', offen); if (r && r.fehler) toast(r.fehler); else if (r && r.ok) toast('Unverschlüsselte Kopie gesichert.');
}
$('sichernKopie').addEventListener('click', kopieSichern);
$('ersetzen').addEventListener('click', async () => {
  const d = offen && v.dokumente.find(x => x.id === offen); if (!d) return;
  const r = await scannen({ ziele: ['tresor'], kategorien: kats().map(k => [k.id, k.name]), kat: d.kat, faehig, api: scanApi }); if (!r) return;
  lade('Wird verschlüsselt abgelegt …');
  try { const x = await tun('inhalt', { id: d.id, daten: r.pdf, vorschau: r.vorschau, felder: { text: r.text, seiten: r.seiten } }); if (x && x.ok) { delete vorschauen[d.id]; oeffnen(d.id); toast('Neu gescannt.'); } } finally { lade(null); }
});

window.lumen.on('abgleich', d => { if (d && Array.isArray(d.geaendert) && d.geaendert.includes('dateitresor') && !offen) laden(); });
(async () => { faehig = (await A('faehig')) || {}; laden(); })();
