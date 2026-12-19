const $ = id => document.getElementById(id), L = window.lumen;
// Ausrichtung: Kirchenjahr voll (katholisch), ohne Heilige (christlich) oder nur grosse Feste (ohne Konfession); Fest des eigenen Patrons
const ar = () => window.lumenAusrichtung || 'katholisch';
const jahr = d => window.lumenJahr ? lumenJahr(d, ar()) : lumenKirchenjahr(d);
let lookK = {};
function patronFest(d) {
  if (ar() !== 'katholisch') return '';
  const md = (d.getMonth() + 1) + '-' + d.getDate(), P = window.LUMEN_PATRONE || [], out = [];
  const p = P.find(x => x.id === lookK.patron); if (p && p.fest === md) out.push('Fest deines Patrons: ' + p.name);
  const j = lookK.jahresheiliger && lookK.jahresheiliger.jahr === d.getFullYear() && P.find(x => x.id === lookK.jahresheiliger.id); if (j && j.fest === md && (!p || j.id !== p.id)) out.push('Fest deines Jahresheiligen: ' + j.name);
  if (p) { const f = new Date(d.getFullYear(), +p.fest.split('-')[0] - 1, +p.fest.split('-')[1]), n = Math.round((f - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5); if (n >= 1 && n <= 9) out.push('Novene zu ' + p.name.replace(/^(Hl\.|Hll\.|St|Ste|Sts|S\.|Ss\.|Bx|Bse|B\.|Bl\.) (Erzengel )?/, '') + ', Tag ' + (10 - n)); }
  return out.join(' · ');
}
L.look('get').then(l => { lookK = l || {}; render(); });
document.addEventListener('lumen-ausrichtung', () => render());
const now = new Date(); let y = now.getFullYear(), m = now.getMonth() + 1, showWeg = false, data = null, apple = [], sel = null;
const key = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const evOn = d => apple.filter(e => { const s = new Date(e.s), en = new Date(e.e), a = new Date(d), b = new Date(d); b.setDate(b.getDate() + 1); return s < b && (en > a || +s === +a); })
  .sort((p, q) => (q.a - p.a) || (new Date(p.s) - new Date(q.s)));
async function load() {
  $('title').textContent = new Date(y, m - 1, 1).toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { month: 'long', year: 'numeric' });
  data = await L.calendar('month', { y, m });
  $('apple').classList.toggle('on', !!(data && data.apple));
  render();
  apple = []; $('appleMsg').textContent = '';
  if (data && data.apple) {
    $('appleMsg').textContent = 'Termine werden geladen …';
    const r = await L.calendar('apple', { y, m });
    $('appleMsg').textContent = r && r.ok ? '' : ((r && r.error) || '');
    if (r && r.ok) { apple = r.events; render(); }
  }
}
function render() {
  const g = $('grid'); g.textContent = '';
  for (const w of ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']) g.append(el('div', 'wd', w));
  const first = new Date(y, m - 1, 1), start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7));
  const todayK = key(new Date());
  $('legR').classList.toggle('hidden', !showWeg);
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    if (i >= 35 && d.getMonth() !== m - 1) break;
    const k = key(d), kj = jahr(d), x = (data && data.days[k]) || {};
    const c = el('div', 'day' + (d.getMonth() !== m - 1 ? ' out' : '') + (k === todayK ? ' today' : ''));
    const n = el('div', 'n'); n.append(el('i', 'lc' + (kj.farbCode ? ' c-' + kj.farbCode : '')), String(d.getDate())); c.append(n);
    if (kj.fest && kj.fest !== 'Sonntag') c.append(el('div', 'f ' + (kj.rang || ''), kj.fest));
    else if (kj.heilige) c.append(el('div', 'f h', kj.heilige));
    const pf = patronFest(d); if (pf) c.append(el('div', 'f H', pf));
    for (const a of ((data && data.aufgaben) || {})[k] || []) c.append(el('div', 'ev', (a.erledigt ? '✓ ' : '○ ') + a.t));
    for (const e of evOn(d).slice(0, 3)) c.append(el('div', 'ev', (e.a ? '' : new Date(e.s).toLocaleTimeString((window.LUMEN_LOCALE || 'de-CH'), { hour: '2-digit', minute: '2-digit' }) + ' ') + e.t));
    const mk = el('div', 'marks');
    if (x.eintrag) mk.append(el('i', 'mk e')); if (x.notfall) mk.append(el('i', 'mk x')); if (x.woche) mk.append(el('i', 'mk w'));
    if (showWeg && x.rein === 1) mk.append(el('i', 'mk r'));
    c.append(mk);
    if (kj.fasten) c.append(el('div', 'fast', kj.fasten.startsWith('Fast') ? 'Fasttag' : 'Freitag'));
    c.onclick = () => { sel = d; detail(); };
    g.append(c);
  }
  detail();
}
function detail() {
  const d = sel || new Date(), k = key(d), kj = jahr(d), x = (data && data.days[k]) || {}, a = $('detail'); a.textContent = '';
  a.append(el('h2', '', d.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })));
  a.append(el('p', 'm', kj.zeit + (kj.farbCode && ar() === 'katholisch' ? ' · liturgische Farbe ' + kj.farbe : '') + (kj.extra ? ' · ' + kj.extra : '')));
  const pf = patronFest(d); if (pf) a.append(el('p', '', pf));
  if (kj.fest && kj.fest !== 'Sonntag') a.append(el('p', '', kj.fest));
  if (kj.heilige) a.append(el('p', '', 'Gedenken: ' + kj.heilige));
  if (kj.fasten) a.append(el('p', '', kj.fasten));
  for (const e of evOn(d)) a.append(el('p', '', (e.a ? 'Ganztägig' : new Date(e.s).toLocaleTimeString((window.LUMEN_LOCALE || 'de-CH'), { hour: '2-digit', minute: '2-digit' })) + ' · ' + e.t + ' (' + e.c + ')'));
  for (const t of ((data && data.aufgaben) || {})[k] || []) a.append(el('p', '', (t.erledigt ? '✓ ' : '○ ') + (t.zeit ? t.zeit + ' · ' : '') + 'Aufgabe: ' + t.t));
  const parts = [];
  if (x.eintrag) parts.push('Tagebuch ausgefüllt'); if (x.notfall) parts.push(x.notfall + '× Notfall-Hilfe'); if (x.woche) parts.push('Wochenrückblick');
  if (showWeg && x.rein != null) parts.push(x.rein ? 'Tag in Reinheit' : 'Neu angefangen');
  if (parts.length) a.append(el('p', 'm', parts.join(' · ')));
  const row = el('div', 'row');
  if (k <= key(new Date())) { const b = el('button', '', 'Tagebuch für diesen Tag öffnen'); b.onclick = () => L.calendar('openDay', k); row.append(b); }
  a.append(row);
}
$('prev').onclick = () => { m--; if (m < 1) { m = 12; y--; } sel = null; load(); };
$('next').onclick = () => { m++; if (m > 12) { m = 1; y++; } sel = null; load(); };
$('today').onclick = () => { y = now.getFullYear(); m = now.getMonth() + 1; sel = null; load(); };
$('weg').onclick = () => { showWeg = !showWeg; $('weg').classList.toggle('on', showWeg); render(); if (showWeg) { clearTimeout(window.__wt); window.__wt = setTimeout(() => { showWeg = false; $('weg').classList.remove('on'); render(); }, 20000); } };
window.addEventListener('blur', () => { if (showWeg) { showWeg = false; $('weg').classList.remove('on'); render(); } });
$('apple').onclick = async () => { await L.calendar('appleOn', !(data && data.apple)); load(); };
load();
