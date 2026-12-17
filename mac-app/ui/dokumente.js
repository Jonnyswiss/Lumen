import * as pdfjs from './pdfjs/pdf.min.mjs';
pdfjs.GlobalWorkerOptions.workerSrc = './pdfjs/pdf.worker.min.mjs';
const $ = id => document.getElementById(id);
const D = (c, a) => window.lumen.dokumente(c, a);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let doc = null, pfad = null, key = null, notizen = [], zoom = 1.3, seitenEl = [], aktSeite = 1;

async function liste() {
  const r = await D('liste'), L = $('liste'); L.innerHTML = '';
  const gruppe = (titel, arr) => { if (!arr.length) return; L.append(el('div', 'lab', titel)); for (const x of arr) { const b = el('button', 'd' + (x.pfad === pfad ? ' on' : ''), x.name); b.title = x.pfad; b.onclick = () => oeffnen(x.pfad); L.append(b); } };
  gruppe('Zuletzt gelesen', r.zuletzt.slice(0, 10)); gruppe('Downloads', r.downloads);
  if (!L.children.length) { const h = el('div', 'hint', 'Noch nichts gelesen. Öffne oben eine PDF- oder Textdatei.'); h.style.cssText = 'color:var(--mut);font-size:13px;padding:8px 2px'; L.append(h); }
  return r;
}
async function oeffnen(p) {
  const r = await D('lesen', p); if (!r || r.fehler) { alertBox((r && r.fehler) || 'Nicht lesbar.'); return; }
  pfad = p; key = r.key; notizen = r.notizen || []; aktSeite = r.seite || 1;
  $('start').classList.add('hidden'); $('kopf').classList.remove('hidden'); $('rechts').classList.remove('hidden');
  $('titel').textContent = r.name; liste();
  const S = $('seiten'); S.innerHTML = ''; seitenEl = [];
  if (r.art === 'text') { doc = null; const t = el('div', 'txt'); t.textContent = await D('pruefen', r.daten) ? 'Dieser Text enthält Inhalte, die Lumen nicht anzeigt.' : r.daten; S.append(t); $('seiteNr').textContent = ''; zeichneNotizen(); return; }
  doc = await pdfjs.getDocument({ data: r.daten, isEvalSupported: false }).promise;
  $('seiteNr').textContent = doc.numPages + ' Seiten';
  for (let i = 1; i <= doc.numPages; i++) { const d = el('div', 'pg'); d.dataset.n = i; d.style.width = '600px'; d.style.height = '800px'; S.append(d); seitenEl.push(d); }
  beobachten();
  zeichneNotizen();
  if (aktSeite > 1 && seitenEl[aktSeite - 1]) setTimeout(() => seitenEl[aktSeite - 1].scrollIntoView(), 300);
}
function alertBox(t) { const S = $('seiten'); S.innerHTML = ''; S.append(el('div', 'start', t)); }

let io = null;
function beobachten() {
  if (io) io.disconnect();
  io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { seiteZeichnen(e.target, +e.target.dataset.n); } }, { root: $('mitte'), rootMargin: '600px 0px' });
  for (const s of seitenEl) io.observe(s);
}
async function seiteZeichnen(div, n) {
  if (div.dataset.z === String(zoom)) return; div.dataset.z = String(zoom);
  const page = await doc.getPage(n), vp = page.getViewport({ scale: zoom });
  div.innerHTML = ''; div.style.width = vp.width + 'px'; div.style.height = vp.height + 'px';
  const c = el('canvas'), ratio = window.devicePixelRatio || 1; c.width = vp.width * ratio; c.height = vp.height * ratio; c.style.width = vp.width + 'px'; c.style.height = vp.height + 'px';
  div.append(c);
  const tc = await page.getTextContent();
  const text = tc.items.map(x => x.str).join(' ');
  if (text && await D('pruefen', text)) { div.classList.add('verdeckt'); div.append(el('div', 'vh', 'Diese Seite enthält Inhalte, die Lumen nicht anzeigt.')); }
  await page.render({ canvasContext: c.getContext('2d'), viewport: vp, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : null }).promise;
  if (div.classList.contains('verdeckt')) return;
  const tl = el('div', 'tl'); div.append(tl);
  tl.style.setProperty('--scale-factor', zoom);
  try { await new pdfjs.TextLayer({ textContentSource: tc, container: tl, viewport: vp }).render(); } catch {}
  markierungenZeichnen(div, n);
}
function markierungenZeichnen(div, n) {
  div.querySelectorAll('.hl,.nz').forEach(x => x.remove());
  const w = parseFloat(div.style.width), h = parseFloat(div.style.height);
  for (const m of notizen.filter(m => m.seite === n)) {
    for (const [x, y, rw, rh] of m.rects) { const d = el('div', 'hl ' + m.farbe); Object.assign(d.style, { left: x * w + 'px', top: y * h + 'px', width: rw * w + 'px', height: rh * h + 'px' }); div.append(d); }
    if (m.notiz && m.rects[0]) { const z = el('div', 'nz', '✎'); z.style.top = m.rects[0][1] * h + 'px'; z.title = m.notiz; z.onclick = () => zeigeNotiz(m.id); div.append(z); }
  }
}
function speichern() { D('notizen', { key, liste: notizen }); }
function zeichneNotizen() {
  const box = $('notizen'); box.innerHTML = '';
  if (!notizen.length) box.append(el('div', 'leer', 'Markiere Text mit der Maus, dann erscheinen hier deine Markierungen.'));
  for (const m of [...notizen].sort((a, b) => a.seite - b.seite || (a.rects[0] || [0, 0])[1] - (b.rects[0] || [0, 0])[1])) {
    const c = el('div', 'n'); c.id = 'n-' + m.id;
    const x = el('button', 'x', '×'); x.title = 'Löschen'; x.onclick = ev => { ev.stopPropagation(); notizen = notizen.filter(y => y.id !== m.id); speichern(); zeichneNotizen(); const s = seitenEl[m.seite - 1]; if (s) markierungenZeichnen(s, m.seite); };
    c.append(x, el('div', 's', 'Seite ' + m.seite), el('q', '', m.text.length > 180 ? m.text.slice(0, 180) + '…' : m.text));
    const ta = el('textarea'); ta.placeholder = 'Notiz …'; ta.value = m.notiz; ta.onchange = () => { m.notiz = ta.value; speichern(); const s = seitenEl[m.seite - 1]; if (s) markierungenZeichnen(s, m.seite); };
    ta.onclick = ev => ev.stopPropagation(); c.append(ta);
    c.onclick = () => { const s = seitenEl[m.seite - 1]; if (s) s.scrollIntoView({ behavior: 'smooth', block: 'center' }); };
    box.append(c);
  }
}
function zeigeNotiz(id) { const n = $('n-' + id); if (n) { n.scrollIntoView({ block: 'center' }); const t = n.querySelector('textarea'); t.focus(); } }

// Auswahl -> kleine Leiste mit Farben und Notiz
document.addEventListener('mouseup', () => setTimeout(() => {
  const sel = window.getSelection(), pop = $('pop');
  if (!sel || sel.isCollapsed || !sel.toString().trim()) { pop.style.display = 'none'; return; }
  const r = sel.getRangeAt(0), pg = (r.startContainer.parentElement || r.startContainer).closest && (r.startContainer.parentElement || r.startContainer).closest('.pg');
  if (!pg) { pop.style.display = 'none'; return; }
  const b = r.getBoundingClientRect(); pop.style.display = 'flex'; pop.style.left = Math.max(8, b.left + b.width / 2 - 110) + 'px'; pop.style.top = Math.max(8, b.top - 46) + 'px';
}, 10));
for (const b of document.querySelectorAll('#pop button')) b.onmousedown = ev => {
  ev.preventDefault();
  const sel = window.getSelection(); if (!sel || sel.isCollapsed) return;
  const r = sel.getRangeAt(0), pg = (r.startContainer.parentElement || r.startContainer).closest('.pg'); if (!pg) return;
  const pr = pg.getBoundingClientRect(), rects = [...r.getClientRects()].filter(x => x.width > 1 && x.height > 1).map(x => [(x.left - pr.left) / pr.width, (x.top - pr.top) / pr.height, x.width / pr.width, x.height / pr.height]);
  const m = { id: Date.now().toString(36), seite: +pg.dataset.n, rects, text: sel.toString().trim(), notiz: '', farbe: b.dataset.f === 'notiz' ? 'gelb' : b.dataset.f, zeit: Date.now() };
  notizen.push(m); speichern(); sel.removeAllRanges(); $('pop').style.display = 'none';
  markierungenZeichnen(pg, m.seite); zeichneNotizen(); if (b.dataset.f === 'notiz') zeigeNotiz(m.id);
};
$('mitte').addEventListener('scroll', () => { const top = $('mitte').getBoundingClientRect().top + 120; const s = seitenEl.find(x => x.getBoundingClientRect().bottom > top); if (s && +s.dataset.n !== aktSeite) { aktSeite = +s.dataset.n; $('seiteNr').textContent = `Seite ${aktSeite} von ${doc ? doc.numPages : ''}`; clearTimeout(window.__sT); window.__sT = setTimeout(() => D('seite', { pfad, seite: aktSeite }), 800); } });
const neuZoom = z => { zoom = Math.max(.6, Math.min(3, z)); for (const s of seitenEl) s.dataset.z = ''; const a = aktSeite; beobachten(); setTimeout(() => seitenEl[a - 1] && seitenEl[a - 1].scrollIntoView(), 200); };
$('plus').onclick = () => neuZoom(zoom + .2); $('minus').onclick = () => neuZoom(zoom - .2);
$('finder').onclick = () => D('finder', pfad);
$('waehlen').onclick = async () => { const p = await D('waehlen'); if (p) oeffnen(p); };
liste().then(r => { if (r.oeffne) oeffnen(r.oeffne); });
