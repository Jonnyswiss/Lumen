const $ = id => document.getElementById(id);
const A = (c, a) => window.lumen.aufgaben(c, a);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const key = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const WDH = { taeglich: 'täglich', woechentlich: 'jede Woche', monatlich: 'jeden Monat' };
let liste = [], tagebuch = [], offenId = null;
function wann(x) {
  if (!x.datum) return '';
  const h = key(new Date()), m = new Date(); m.setDate(m.getDate() + 1);
  const [y, mo, d] = x.datum.split('-').map(Number);
  const tag = x.datum === h ? 'Heute' : x.datum === key(m) ? 'Morgen' : new Date(y, mo - 1, d).toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { weekday: 'short', day: 'numeric', month: 'short' });
  return tag + (x.zeit ? ', ' + x.zeit + ' Uhr' : '') + (x.wdh ? ' · ' + WDH[x.wdh] : '');
}
function zeile(x) {
  const h = key(new Date()), r = el('div', 'a' + (x.erledigt ? ' done' : '') + (offenId === x.id ? ' auf' : ''));
  const cb = el('input'); cb.type = 'checkbox'; cb.checked = x.erledigt; cb.onchange = async () => { liste = await A('erledigt', { id: x.id, an: cb.checked }); zeichne(); };
  const t = el('div', 't'); t.append(el('div', '', x.t));
  const w = wann(x); if (w || x.notiz) { const sm = el('small', !x.erledigt && x.datum && x.datum < h ? 'spät' : '', [w, x.notiz ? '📝 Notiz' : ''].filter(Boolean).join(' · ')); t.append(sm); }
  t.onclick = () => { offenId = offenId === x.id ? null : x.id; zeichne(); };
  const ed = el('div', 'ed'), ta = el('textarea'); ta.placeholder = 'Notiz'; ta.value = x.notiz;
  const o = el('div', 'opt'); const d = el('input'); d.type = 'date'; d.value = x.datum; const z = el('input'); z.type = 'time'; z.value = x.zeit;
  const sel = el('select'); for (const [v, n] of [['', 'einmal'], ['taeglich', 'täglich'], ['woechentlich', 'jede Woche'], ['monatlich', 'jeden Monat']]) { const op = el('option', '', n); op.value = v; if (x.wdh === v) op.selected = true; sel.append(op); }
  const sv = el('button', 'sec', 'Speichern'); sv.style.cssText = 'font-size:12.5px;padding:5px 10px';
  sv.onclick = async () => { liste = await A('speichern', { ...x, notiz: ta.value, datum: d.value, zeit: z.value, wdh: sel.value }); offenId = null; zeichne(); };
  o.append(el('span', '', 'Am'), d, el('span', '', 'um'), z, sel, sv); ed.append(ta, o); t.append(ed); ed.onclick = e => e.stopPropagation();
  const del = el('button', 'x', '×'); del.title = 'Löschen'; del.onclick = async () => { liste = await A('loeschen', x.id); zeichne(); };
  r.append(cb, t, del); return r;
}
function zeichne() {
  const h = key(new Date()), box = { heute: [], spaeter: [], offen: [], erledigt: [] };
  for (const x of liste) (x.erledigt ? box.erledigt : !x.datum ? box.offen : x.datum <= h ? box.heute : box.spaeter).push(x);
  const so = (a, b) => (a.datum + a.zeit).localeCompare(b.datum + b.zeit);
  const alleLeer = Object.values(box).every(a => !a.length);
  for (const [k, arr] of Object.entries(box)) { const c = $(k); c.innerHTML = ''; arr.sort(so); const zeigen = arr.length || k === 'heute'; c.style.display = zeigen ? '' : 'none'; if (c.previousElementSibling) c.previousElementSibling.style.display = zeigen ? '' : 'none'; if (!arr.length && k === 'heute') c.append(el('div', 'leer', alleLeer ? 'Keine Aufgaben. Schreib oben, was du dir vornimmst.' : 'Heute ist nichts fällig. Schön!')); for (const x of arr) c.append(zeile(x)); }
  $('clean').classList.toggle('hidden', !box.erledigt.length);
  const tb = $('tb'); tb.innerHTML = '';
  if (!tagebuch.length) tb.append(el('div', 'hinweis', 'Für heute stehen im Tagebuch noch keine Aufgaben.'));
  for (const x of tagebuch) tb.append(el('div', x.d ? 'd' : '', (x.d ? '✓ ' : '○ ') + x.t));
}
async function add() {
  const t = $('t').value.trim(); if (!t) return;
  let d = $('d').value; if (!d && $('z').value) d = key(new Date());
  liste = await A('speichern', { t, datum: d, zeit: $('z').value, wdh: $('w').value });
  $('t').value = ''; $('z').value = ''; $('w').value = ''; $('d').value = ''; zeichne(); $('t').focus();
}
$('add').onclick = add; $('t').addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
$('clean').onclick = async () => { liste = await A('aufraeumen'); zeichne(); };
$('tbOpen').onclick = () => A('tagebuch');
A('liste').then(r => { liste = r.liste; tagebuch = r.tagebuch; zeichne(); });
window.lumen.on('abgleich', d => { if (d && (d.geaendert || []).includes('aufgaben')) A('liste').then(r => { liste = r.liste; tagebuch = r.tagebuch; zeichne(); }); });
