// Lumen-Kalender (1.89+): eigene Termine, Apple-Kalender, Kirchenjahr, Tagebuch-Tage und Aufgaben in einer Ansicht
const $ = id => document.getElementById(id), L = window.lumen;
const ar = () => window.lumenAusrichtung || 'katholisch';
const jahr = d => window.lumenJahr ? lumenJahr(d, ar()) : lumenKirchenjahr(d);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const key = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const vonKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const plusTage = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const tagAnfang = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const hm = d => d.toLocaleTimeString((window.LUMEN_LOCALE || 'de-CH'), { hour: '2-digit', minute: '2-digit' });
const FARBEN = { gold: '#a8781f', salbei: '#4f7a4a', himmel: '#3f6f9f', wein: '#8e2f3c', violett: '#6b4a8c', navy: '#26304f' };
const FARB_NAMEN = { gold: 'Gold', salbei: 'Salbei', himmel: 'Himmelblau', wein: 'Weinrot', violett: 'Violett', navy: 'Nachtblau' };
const dunkel = () => document.documentElement.classList.contains('th-dunkel');
function farbTon(hex) { // Hintergrund und Schrift für einen Termin aus seiner Farbe
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (dunkel()) return { c: hex, b: `rgba(${r},${g},${b},.28)`, f: '#ece7df' };
  const mix = (x, a) => Math.round(x + (255 - x) * a);
  return { c: hex, b: `rgb(${mix(r, .84)},${mix(g, .84)},${mix(b, .84)})`, f: `rgb(${Math.round(r * .55)},${Math.round(g * .55)},${Math.round(b * .55)})` };
}
const WT = (window.LUMEN_LANG && window.LUMEN_LANG !== 'de') ? Array.from({ length: 7 }, (_, i) => new Date(2026, 0, 5 + i).toLocaleDateString(window.LUMEN_LOCALE, { weekday: 'short' }).replace(/\.$/, '')) : ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const MONATE = i => new Date(2026, i, 1).toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { month: 'long' });

let ansicht = 'monat', sel = tagAnfang(new Date()), basis = tagAnfang(new Date()), miniMonat = null;
let daten = { days: {}, aufgaben: {}, termine: [], apple: false, ebenen: {}, appleAus: [] }, apple = [], appleKal = [], appleFehler = '', such = '', lookK = {};
let ebenen = { termine: true, apple: true, kirchenjahr: true, tagebuch: true, aufgaben: true, geburtstage: true };
let wegAn = false;

// ---------- Zeitraum der aktuellen Ansicht ----------
function zeitraum() {
  if (ansicht === 'tag') return [sel, plusTage(sel, 1)];
  if (ansicht === 'woche') { const a = plusTage(sel, -((sel.getDay() + 6) % 7)); return [a, plusTage(a, 7)]; }
  if (ansicht === 'liste') { const a = tagAnfang(basis); return [a, plusTage(a, such ? 366 : 42)]; }
  const f = new Date(basis.getFullYear(), basis.getMonth(), 1), a = plusTage(f, -((f.getDay() + 6) % 7));
  return [a, plusTage(a, 42)];
}

// ---------- Laden ----------
let ladeNr = 0;
async function laden() {
  const nr = ++ladeNr, [von, bis] = zeitraum();
  const r = await L.calendar('range', { von: key(von), bis: key(bis), such });
  if (nr !== ladeNr || !r) return;
  daten = r; if (r.ebenen) ebenen = { ...ebenen, ...r.ebenen };
  render();
  apple = []; appleFehler = '';
  if (r.apple) {
    const a = await L.calendar('apple', { von: key(von), bis: key(bis) });
    if (nr !== ladeNr) return;
    if (a && a.ok) { apple = a.events.map(e => ({ ...e, quelle: 'apple' })); if (a.kalender) appleKal = a.kalender; }
    else appleFehler = (a && a.error) || '';
    render();
  }
}

// ---------- Termine eines Tages zusammenstellen ----------
const kalFarbe = name => { const k = appleKal.find(x => x.name === name); return (k && k.farbe) || '#3f6f9f'; };
function alleTermine() {
  const out = [];
  if (ebenen.termine) for (const t of daten.termine || []) out.push({ ...t, quelle: 'lumen', S: new Date(t.s), E: new Date(t.e), farbe: FARBEN[t.farbe] || FARBEN.gold });
  if (ebenen.apple) for (const t of apple) if (!(daten.appleAus || []).includes(t.c)) out.push({ ...t, S: new Date(t.s), E: new Date(t.e), farbe: kalFarbe(t.c) });
  if (ebenen.geburtstage) out.push(...geburtstage());
  const q = such.trim().toLowerCase();
  return q ? out.filter(t => (t.t + ' ' + (t.ort || '') + ' ' + (t.notiz || '')).toLowerCase().includes(q)) : out;
}
// Geburtstage und Namenstage aus den Kontakten (ganztägig, öffnen den Kontakt)
const GEB_FARBE = '#b86a3a';
function geburtstage() {
  const out = [], [a, b] = zeitraum();
  for (const g of daten.geburtstage || []) { const S = vonKey(g.datum); out.push({ id: g.id, t: g.name + (g.alter ? ' (' + g.alter + ')' : ''), S, E: plusTage(S, 1), a: true, quelle: 'geb', farbe: GEB_FARBE, geb: true }); }
  if (ar() !== 'ohne') for (const n of daten.namenstage || []) {
    let md = n.nt, heilig = '';
    if (!md) { const x = window.lumenNamenstag && window.lumenNamenstag(n.vn); if (!x) continue; md = x.md; heilig = x.heilig; }
    for (let j = a.getFullYear(); j <= b.getFullYear(); j++) { const S = new Date(j, +md.slice(0, 2) - 1, +md.slice(3)); if (S >= a && S < b) out.push({ id: n.id, t: 'Namenstag ' + n.name, S, E: plusTage(S, 1), a: true, quelle: 'geb', farbe: '#c99a6a', heilig }); }
  }
  return out;
}
function amTag(liste, d) {
  const a = tagAnfang(d), b = plusTage(a, 1);
  return liste.filter(t => t.S < b && (t.E > a || +t.S === +a)).sort((p, q) => (q.a - p.a) || (p.S - q.S));
}
const aufgabenAm = k => ebenen.aufgaben ? ((daten.aufgaben || {})[k] || []) : [];

function patronFest(d) {
  if (ar() !== 'katholisch') return '';
  const md = (d.getMonth() + 1) + '-' + d.getDate(), P = window.LUMEN_PATRONE || [], out = [];
  const p = P.find(x => x.id === lookK.patron); if (p && p.fest === md) out.push('Fest deines Patrons: ' + p.name);
  const j = lookK.jahresheiliger && lookK.jahresheiliger.jahr === d.getFullYear() && P.find(x => x.id === lookK.jahresheiliger.id); if (j && j.fest === md && (!p || j.id !== p.id)) out.push('Fest deines Jahresheiligen: ' + j.name);
  if (p) { const f = new Date(d.getFullYear(), +p.fest.split('-')[0] - 1, +p.fest.split('-')[1]), n = Math.round((f - tagAnfang(d)) / 864e5); if (n >= 1 && n <= 9) out.push('Novene zu ' + p.name.replace(/^(Hl\.|Hll\.|St|Ste|Sts|S\.|Ss\.|Bx|Bse|B\.|Bl\.) (Erzengel )?/, '') + ', Tag ' + (10 - n)); }
  return out.join(' · ');
}

// ---------- Darstellung ----------
function evChip(t, mitZeit = true) {
  const f = farbTon(t.farbe), c = el('div', 'ev' + (t.a ? ' g' : ''));
  c.style.setProperty('--evc', f.c); c.style.setProperty('--evb', f.b); c.style.setProperty('--evf', f.f);
  if (!t.a && mitZeit) c.append(el('span', 'u', hm(t.S)));
  c.append(document.createTextNode(t.t));
  if (t.quelle === 'geb') { const i = el('span', 'u'); i.innerHTML = t.geb ? '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" style="vertical-align:-1px"><path d="M4 21h16v-8H4zM12 13V8"/></svg>' : '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" style="vertical-align:-1px"><path d="m12 4 2.4 5 5.4.7-4 3.7 1 5.4L12 16.2 7.2 18.8l1-5.4-4-3.7 5.4-.7z"/></svg>'; c.prepend(i); }
  c.title = (t.a ? 'Ganztägig' : hm(t.S) + '–' + hm(t.E)) + ' · ' + t.t + (t.ort ? ' · ' + t.ort : '') + (t.quelle === 'apple' ? ' (' + t.c + ')' : '') + (t.heilig ? ' · ' + t.heilig : '') + (t.quelle === 'geb' ? ' · Kontakt öffnen' : '');
  c.addEventListener('click', e => { e.stopPropagation(); oeffnen(t); });
  return c;
}
function render() {
  $('app').classList.toggle('ohne-detail', ansicht === 'tag' || ansicht === 'liste');
  for (const b of $('seg').children) { b.classList.toggle('on', b.dataset.v === ansicht); b.setAttribute('aria-selected', b.dataset.v === ansicht); }
  titel(); zeitband(); mini(); seitenleiste();
  const v = $('view'), st = v.scrollTop; v.textContent = '';
  if (ansicht === 'monat') monat(v); else if (ansicht === 'liste') liste(v); else woche(v, ansicht === 'tag' ? 1 : 7, st);
  if (ansicht !== 'tag' && ansicht !== 'liste') detail();
}
function titel() {
  const h = $('titel'); h.textContent = '';
  if (ansicht === 'monat') { h.textContent = MONATE(basis.getMonth()); h.append(el('small', '', String(basis.getFullYear()))); }
  else if (ansicht === 'woche') { const [a, b] = zeitraum(), e = plusTage(b, -1); h.textContent = a.getMonth() === e.getMonth() ? MONATE(a.getMonth()) : MONATE(a.getMonth()).slice(0, 3) + '. – ' + MONATE(e.getMonth()).slice(0, 3) + '.'; h.append(el('small', '', e.getFullYear() + ' · Woche ' + kw(a))); }
  else if (ansicht === 'tag') { h.textContent = sel.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { weekday: 'long', day: 'numeric', month: 'long' }); h.append(el('small', '', String(sel.getFullYear()))); }
  else h.textContent = such ? 'Suche' : 'Nächste Wochen';
}
function kw(d) { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const n = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - n); const j = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - j) / 864e5 + 1) / 7); }
function zeitband() {
  const z = $('zeitband'); z.textContent = '';
  if (!ebenen.kirchenjahr) return;
  const d = ansicht === 'monat' ? (basis.getMonth() === new Date().getMonth() && basis.getFullYear() === new Date().getFullYear() ? new Date() : new Date(basis.getFullYear(), basis.getMonth(), 15)) : sel, kj = jahr(d);
  if (kj.farbCode && ar() === 'katholisch') z.append(el('i', 'lf c-' + kj.farbCode));
  z.append(document.createTextNode(kj.zeit + (kj.extra ? ' · ' + kj.extra : '')));
}
function mini() {
  const m = miniMonat || new Date(sel.getFullYear(), sel.getMonth(), 1), w = $('mini'); w.textContent = '';
  const k = el('div', 'mk'), p = el('button', '', '‹'), n = el('button', '', '›');
  p.setAttribute('aria-label', 'Monat zurück'); n.setAttribute('aria-label', 'Monat weiter');
  p.onclick = () => { miniMonat = new Date(m.getFullYear(), m.getMonth() - 1, 1); mini(); };
  n.onclick = () => { miniMonat = new Date(m.getFullYear(), m.getMonth() + 1, 1); mini(); };
  k.append(p, el('span', '', MONATE(m.getMonth()) + ' ' + m.getFullYear()), n); w.append(k);
  const g = el('div', 'g'); for (const x of WT) g.append(el('i', '', x.slice(0, 2)));
  const a = plusTage(m, -((m.getDay() + 6) % 7)), heute = key(new Date()), selK = key(sel);
  const mitTermin = new Set(); for (const t of alleTermine()) for (let d = tagAnfang(t.S), n = 0; d < t.E && n < 42; d = plusTage(d, 1), n++) mitTermin.add(key(d));
  for (let i = 0; i < 42; i++) {
    const d = plusTage(a, i), dk = key(d), b = el('b', (d.getMonth() !== m.getMonth() ? 'o ' : '') + (dk === heute ? 't ' : '') + (dk === selK ? 's ' : '') + (mitTermin.has(dk) ? 'p' : ''), String(d.getDate()));
    b.onclick = () => waehle(d); g.append(b);
  }
  w.append(g);
}
function ebene(id, name, farbe, an, klick, extra) {
  const e = el('div', 'eb' + (an ? ' on' : '')); e.style.setProperty('--c', farbe); e.setAttribute('role', 'checkbox'); e.setAttribute('aria-checked', an); e.tabIndex = 0;
  e.append(el('i', 'bx'), el('span', 'nm', name)); if (extra) e.append(el('small', '', extra));
  e.onclick = klick; e.onkeydown = ev => { if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); klick(); } };
  if (id) e.dataset.id = id; return e;
}
function seitenleiste() {
  const w = $('ebenen'); w.textContent = '';
  const um = k => () => { ebenen[k] = !ebenen[k]; L.calendar('ebenen', ebenen); render(); };
  w.append(ebene('termine', 'Meine Termine', '#a8781f', ebenen.termine, um('termine')));
  w.append(ebene('kirchenjahr', ar() === 'ohne' ? 'Feiertage und Jahreszeiten' : 'Kirchenjahr', '#7b4f9e', ebenen.kirchenjahr, um('kirchenjahr')));
  w.append(ebene('tagebuch', 'Tagebuch-Tage', '#c99a3f', ebenen.tagebuch, um('tagebuch')));
  w.append(ebene('aufgaben', 'Aufgaben', '#857a6a', ebenen.aufgaben, um('aufgaben')));
  w.append(ebene('geburtstage', ar() === 'ohne' ? 'Geburtstage' : 'Geburtstage und Namenstage', GEB_FARBE, ebenen.geburtstage, um('geburtstage')));
  const mw = ebene('weg', 'Mein Weg', '#5f9b4f', wegAn, () => { wegAn = !wegAn; clearTimeout(window.__wt); if (wegAn) window.__wt = setTimeout(() => { wegAn = false; render(); }, 20000); render(); }, 'nur kurz');
  mw.classList.add('nur-kampf'); mw.title = 'Zeigt 20 Sekunden lang die Tage in Reinheit an'; w.append(mw);
  // Apple-Kalender
  const a = $('appleListe'); a.textContent = '';
  if (!daten.apple) {
    const t = el('div', 'apple-an', 'Zeige die Termine aus dem Apple-Kalender (auch iCloud, Google, Outlook, falls dort eingerichtet) und trage neue Termine direkt dort ein.');
    const b = el('button', 'sec', 'Apple-Kalender verbinden'); b.onclick = async () => { await L.calendar('appleOn', true); laden(); };
    t.append(el('br'), b); a.append(t); return;
  }
  if (appleFehler) a.append(el('div', 'hint', appleFehler));
  else if (!appleKal.length) a.append(el('div', 'apple-an', 'Wird geladen …'));
  for (const k of appleKal) {
    const an = !(daten.appleAus || []).includes(k.name);
    a.append(ebene('', k.name, k.farbe || '#3f6f9f', an && ebenen.apple, async () => {
      const aus = new Set(daten.appleAus || []); if (an) aus.add(k.name); else aus.delete(k.name);
      daten.appleAus = [...aus]; ebenen.apple = true; await L.calendar('appleAus', daten.appleAus); render();
    }));
  }
  const tr = el('div', 'apple-an'), b = el('button', 'sec', 'Trennen'); b.onclick = async () => { await L.calendar('appleOn', false); apple = []; appleKal = []; laden(); };
  tr.append(b); a.append(tr);
}
function monat(v) {
  const g = el('div', 'mon'); for (const w of WT) g.append(el('div', 'wd', w));
  const [a] = zeitraum(), heute = key(new Date()), selK = key(sel), liste = alleTermine();
  const zeilen = (() => { const letzter = new Date(basis.getFullYear(), basis.getMonth() + 1, 0); return Math.ceil((((new Date(basis.getFullYear(), basis.getMonth(), 1).getDay() + 6) % 7) + letzter.getDate()) / 7); })();
  g.style.gridTemplateRows = `auto repeat(${zeilen},minmax(108px,1fr))`;
  for (let i = 0; i < zeilen * 7; i++) {
    const d = plusTage(a, i), k = key(d), x = (daten.days || {})[k] || {};
    const c = el('div', 'tag' + (d.getMonth() !== basis.getMonth() ? ' o' : '') + (k === heute ? ' t' : '') + (k === selK ? ' s' : ''));
    c.tabIndex = 0; c.setAttribute('aria-label', d.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { weekday: 'long', day: 'numeric', month: 'long' }));
    const kk = el('div', 'k');
    if (ebenen.kirchenjahr) { const kj = jahr(d); if (kj.farbCode && ar() === 'katholisch') kk.append(el('i', 'lc c-' + kj.farbCode)); }
    kk.append(el('span', 'z', String(d.getDate()))); c.append(kk);
    let platz = 4;
    if (ebenen.kirchenjahr) {
      const kj = jahr(d), pf = patronFest(d);
      if (kj.fest && kj.fest !== 'Sonntag') { c.append(el('div', 'fest ' + (kj.rang || ''), kj.fest)); platz--; }
      else if (kj.heilige) { c.append(el('div', 'fest h', kj.heilige)); platz--; }
      if (pf) { c.append(el('div', 'fest H', pf)); platz--; }
    }
    const tt = amTag(liste, d), au = aufgabenAm(k), alle = tt.length + au.length;
    let n = 0;
    for (const t of tt) { if (n >= Math.max(1, platz) && alle > platz) break; c.append(evChip(t)); n++; }
    for (const t of au) { if (n >= Math.max(1, platz) && alle > platz) break; c.append(el('div', 'ev auf', (t.erledigt ? '✓ ' : '○ ') + t.t)); n++; }
    if (alle > n) c.append(el('div', 'mehr-ev', '+ ' + (alle - n) + ' weitere'));
    if (ebenen.tagebuch || wegAn) {
      const p = el('div', 'punkte');
      if (ebenen.tagebuch) { if (x.eintrag) p.append(el('i', 'pk e')); if (x.notfall) p.append(el('i', 'pk x')); if (x.woche) p.append(el('i', 'pk w')); }
      if (wegAn && x.rein === 1) p.append(el('i', 'pk r'));
      c.append(p);
    }
    c.onclick = () => waehle(d, true);
    c.ondblclick = () => neu(d);
    c.onkeydown = e => { if (e.key === 'Enter') neu(d); };
    g.append(c);
  }
  v.append(g);
}
const STD = 46;
function lanes(liste) { // überlappende Termine nebeneinander
  liste.sort((p, q) => p.S - q.S || q.E - p.E); let grp = [], ende = 0;
  const fertig = () => { const n = Math.max(...grp.map(t => t._l)) + 1; for (const t of grp) t._n = n; grp = []; };
  for (const t of liste) {
    if (grp.length && t.S >= ende) fertig();
    const belegt = new Set(grp.filter(x => x.E > t.S).map(x => x._l)); let l = 0; while (belegt.has(l)) l++;
    t._l = l; grp.push(t); ende = Math.max(ende, +t.E);
  }
  if (grp.length) fertig();
}
function woche(v, tage, alterScroll) {
  const [a] = ansicht === 'tag' ? [sel] : zeitraum(), heute = key(new Date()), selK = key(sel), liste = alleTermine();
  const spalten = `52px repeat(${tage},minmax(0,1fr))`, w = el('div', 'wo');
  const kopf = el('div', 'kopf'); kopf.style.gridTemplateColumns = spalten; kopf.append(el('div'));
  const gz = el('div', 'gz'); gz.style.gridTemplateColumns = spalten; gz.append(el('div', 'std', 'ganzt.'));
  for (let i = 0; i < tage; i++) {
    const d = plusTage(a, i), k = key(d), h = el('div', 'hd' + (k === heute ? ' t' : '') + (k === selK && tage > 1 ? ' s' : ''));
    h.append(el('span', '', WT[(d.getDay() + 6) % 7]), el('b', '', String(d.getDate())));
    if (ebenen.kirchenjahr) { const kj = jahr(d); const f = (kj.fest && kj.fest !== 'Sonntag') ? kj.fest : (kj.heilige || ''); if (f) h.append(el('div', 'fz', f)); }
    h.onclick = () => waehle(d); kopf.append(h);
    const zelle = el('div'); zelle.style.cssText = 'display:flex;flex-direction:column;gap:2px;min-width:0';
    for (const t of amTag(liste, d).filter(t => t.a || (t.E - t.S) >= 864e5)) zelle.append(evChip(t, false));
    for (const t of aufgabenAm(k)) zelle.append(el('div', 'ev auf', (t.erledigt ? '✓ ' : '○ ') + (t.zeit ? t.zeit + ' ' : '') + t.t));
    gz.append(zelle);
  }
  w.append(kopf, gz);
  const r = el('div', 'raster'); r.style.gridTemplateColumns = spalten;
  const sc = el('div'); for (let h = 0; h < 24; h++) sc.append(el('div', 'std', h ? String(h).padStart(2, '0') + ':00' : '')); r.append(sc);
  for (let i = 0; i < tage; i++) {
    const d = plusTage(a, i), k = key(d), sp = el('div', 'spalte' + (k === heute ? ' t' : ''));
    for (let h = 0; h < 24; h++) { const z = el('div', 'zl'); z.ondblclick = () => neu(d, h); sp.append(z); }
    const tt = amTag(liste, d).filter(t => !t.a && (t.E - t.S) < 864e5).map(t => ({ ...t })); lanes(tt);
    for (const t of tt) {
      const a0 = Math.max(0, (t.S - tagAnfang(d)) / 36e5), b0 = Math.min(24, (t.E - tagAnfang(d)) / 36e5), f = farbTon(t.farbe);
      const b = el('div', 'blk'); b.style.top = a0 * STD + 'px'; b.style.height = Math.max(20, (b0 - a0) * STD - 2) + 'px';
      b.style.left = `calc(${t._l / t._n * 100}% + 3px)`; b.style.right = 'auto'; b.style.width = `calc(${100 / t._n}% - 6px)`;
      b.style.setProperty('--evc', f.c); b.style.setProperty('--evb', f.b); b.style.setProperty('--evf', f.f);
      b.append(el('b', '', t.t), el('span', '', hm(t.S) + '–' + hm(t.E) + (t.ort ? ' · ' + t.ort : '')));
      b.onclick = e => { e.stopPropagation(); oeffnen(t); }; sp.append(b);
    }
    if (k === heute) { const n = new Date(), j = el('div', 'jetzt'); j.style.top = (n.getHours() + n.getMinutes() / 60) * STD + 'px'; sp.append(j); }
    r.append(sp);
  }
  w.append(r); v.append(w);
  v.scrollTop = alterScroll || 7 * STD;
}
function liste(v) {
  const [a, b] = zeitraum(), l = alleTermine(), w = el('div', 'liste'), heute = key(new Date()); let n = 0;
  for (let d = a; d < b; d = plusTage(d, 1)) {
    const k = key(d), tt = amTag(l, d), au = such ? [] : aufgabenAm(k), kj = ebenen.kirchenjahr && !such ? jahr(d) : null;
    const fest = kj && ((kj.fest && kj.fest !== 'Sonntag' && kj.rang && kj.rang !== '') ? kj.fest : '');
    if (!tt.length && !au.length && !fest) continue; n++;
    const z = el('div', 'lt' + (k === heute ? ' t' : '')), dd = el('div', 'd');
    dd.append(el('b', '', String(d.getDate())), el('span', '', d.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { weekday: 'short', month: 'short' })));
    const e = el('div', 'e');
    if (fest) e.append(el('div', 'fest ' + kj.rang, fest));
    for (const t of tt) { const c = evChip(t); if (!t.a) c.firstChild.textContent = hm(t.S) + '–' + hm(t.E) + ' '; if (t.ort) c.append(document.createTextNode(' · ' + t.ort)); e.append(c); }
    for (const t of au) e.append(el('div', 'ev auf', (t.erledigt ? '✓ ' : '○ ') + 'Aufgabe: ' + t.t));
    z.append(dd, e); z.onclick = () => { waehle(d); ansicht = 'tag'; laden(); }; w.append(z);
  }
  if (!n) w.append(el('div', 'leer', such ? 'Keine Termine gefunden.' : 'In den nächsten Wochen steht nichts an.'));
  v.append(w);
}
function detail() {
  const a = $('det'), d = sel, k = key(d), x = (daten.days || {})[k] || {}; a.textContent = '';
  a.append(el('h3', '', d.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { weekday: 'long' })), el('div', 'wt', d.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { day: 'numeric', month: 'long', year: 'numeric' })));
  if (ebenen.kirchenjahr) {
    const kj = jahr(d), pf = patronFest(d), c = el('div', 'kj'), zt = el('div', 'zt');
    if (kj.farbCode && ar() === 'katholisch') zt.append(el('i', 'lc c-' + kj.farbCode));
    zt.append(document.createTextNode(kj.zeit + (kj.farbCode && ar() === 'katholisch' ? ' · ' + kj.farbe : ''))); c.append(zt);
    if (kj.fest && kj.fest !== 'Sonntag') c.append(el('div', 'fn', kj.fest)); else if (kj.sonntag) c.append(el('div', 'fn', 'Sonntag'));
    if (kj.heilige) c.append(el('p', '', 'Gedenken: ' + kj.heilige));
    if (pf) c.append(el('p', '', pf));
    if (kj.fasten) c.append(el('p', '', kj.fasten));
    if (kj.extra) c.append(el('p', '', kj.extra));
    a.append(c);
  }
  const tt = amTag(alleTermine(), d), au = aufgabenAm(k);
  a.append(el('div', 'dl', 'Termine'));
  if (!tt.length && !au.length) a.append(el('p', '', 'Keine Termine.'));
  for (const t of tt) {
    const r = el('div', 'de'), st = el('i', 'st'); st.style.setProperty('--evc', t.farbe);
    const tx = el('div', 'tx'); tx.append(el('b', '', t.t), el('span', '', (t.a ? 'Ganztägig' : hm(t.S) + '–' + hm(t.E)) + (t.ort ? ' · ' + t.ort : '') + (t.wdh ? ' · wiederholt sich' : '')));
    r.append(st, tx, el('span', 'quelle', t.quelle === 'apple' ? t.c : t.quelle === 'geb' ? 'Kontakte' : 'Lumen')); r.onclick = () => oeffnen(t); a.append(r);
  }
  for (const t of au) { const r = el('div', 'de'), st = el('i', 'st'); st.style.setProperty('--evc', '#bfb3a0'); const tx = el('div', 'tx'); tx.append(el('b', '', (t.erledigt ? '✓ ' : '○ ') + t.t), el('span', '', 'Aufgabe' + (t.zeit ? ' · ' + t.zeit : ''))); r.append(st, tx); a.append(r); }
  if (ebenen.tagebuch || wegAn) {
    const ch = el('div', 'tb'), dot = (c, t) => { const s = el('span'); s.append(el('i', 'pk ' + c), document.createTextNode(t)); ch.append(s); };
    if (ebenen.tagebuch) { if (x.eintrag) dot('e', 'Tagebuch ausgefüllt'); if (x.notfall) dot('x', x.notfall + '× Notfall-Hilfe'); if (x.woche) dot('w', 'Wochenrückblick'); }
    if (wegAn && x.rein != null) dot('r', x.rein ? 'Tag in Reinheit' : 'Neu angefangen');
    if (ch.childNodes.length) { a.append(el('div', 'dl', 'Tagebuch')); a.append(ch); }
  }
  const b = el('button', 'knopf', 'Termin an diesem Tag'); b.onclick = () => neu(d); a.append(b);
  if (k <= key(new Date())) { const t = el('button', 'knopf sec', 'Tagebuch für diesen Tag'); t.onclick = () => L.calendar('openDay', k); a.append(t); }
}

// ---------- Navigation ----------
function waehle(d, nurAuswahl) {
  const alt = sel; sel = tagAnfang(d); miniMonat = null;
  if (ansicht === 'monat' && (d.getMonth() !== basis.getMonth() || d.getFullYear() !== basis.getFullYear())) { basis = new Date(d.getFullYear(), d.getMonth(), 1); return laden(); }
  if (ansicht === 'monat' || nurAuswahl) return render();
  if (ansicht === 'liste') basis = sel;
  const [a, b] = zeitraum(); if (alt >= a && alt < b && ansicht === 'woche') return render();
  laden();
}
function schritt(n) {
  if (ansicht === 'monat') { basis = new Date(basis.getFullYear(), basis.getMonth() + n, 1); sel = (new Date().getMonth() === basis.getMonth() && new Date().getFullYear() === basis.getFullYear()) ? tagAnfang(new Date()) : basis; }
  else if (ansicht === 'woche') sel = plusTage(sel, 7 * n);
  else if (ansicht === 'tag') sel = plusTage(sel, n);
  else basis = plusTage(basis, 28 * n);
  miniMonat = null; laden();
}
$('prev').onclick = () => schritt(-1); $('next').onclick = () => schritt(1);
$('heute').onclick = () => { sel = tagAnfang(new Date()); basis = new Date(sel.getFullYear(), sel.getMonth(), ansicht === 'liste' ? sel.getDate() : 1); miniMonat = null; laden(); };
for (const b of $('seg').children) b.onclick = () => { ansicht = b.dataset.v; if (ansicht === 'monat') basis = new Date(sel.getFullYear(), sel.getMonth(), 1); if (ansicht === 'liste') basis = sel; L.calendar('ansicht', ansicht); laden(); };
let suchT; $('such').addEventListener('input', () => { clearTimeout(suchT); suchT = setTimeout(() => { such = $('such').value.trim(); if (such) { ansicht = 'liste'; basis = plusTage(tagAnfang(new Date()), -183); } else basis = tagAnfang(new Date()); laden(); }, 250); });
document.addEventListener('keydown', e => {
  if (e.target.closest('input,textarea,select') || !$('schleier').classList.contains('hidden')) return;
  if (e.key === 'ArrowLeft' && !e.metaKey) schritt(-1); else if (e.key === 'ArrowRight' && !e.metaKey) schritt(1);
  else if (e.key === 't' || e.key === 'T') $('heute').click();
  else if (e.key === 'n' || e.key === 'N') neu(sel);
  else if ('1234'.includes(e.key) && !e.metaKey) $('seg').children[+e.key - 1].click();
});
window.addEventListener('blur', () => { if (wegAn) { wegAn = false; render(); } });

// ---------- Termin anlegen und bearbeiten ----------
let bearbeitet = null, gewFarbe = 'gold', gewZiel = 'lumen';
const zielWahl = () => {
  const w = $('fK'); w.textContent = '';
  const opt = [['lumen', 'Nur in Lumen', 'bleibt auf diesem Mac']];
  if (daten.apple) for (const k of appleKal.filter(k => k.schreibbar)) opt.push(['apple:' + k.name, k.name, 'Apple-Kalender']);
  for (const [v, n, s] of opt) {
    const l = el('label', gewZiel === v ? 'on' : ''), i = el('input'); i.type = 'radio'; i.name = 'ziel'; i.value = v; i.checked = gewZiel === v;
    const dot = el('i', 'lc'); dot.style.background = v === 'lumen' ? FARBEN[gewFarbe] : kalFarbe(n);
    const t = el('span'); t.append(el('b', '', n), el('br'), el('small', '', s)); t.querySelector('small').style.color = 'var(--mut)';
    l.append(i, dot, t); l.onclick = () => { gewZiel = v; zielWahl(); felder(); }; w.append(l);
  }
  $('fKr').classList.toggle('hidden', !!bearbeitet || opt.length < 2);
};
function farbWahl() {
  const w = $('fF'); w.textContent = '';
  for (const [k, c] of Object.entries(FARBEN)) { const b = el('b', gewFarbe === k ? 'on' : ''); b.style.background = c; b.title = FARB_NAMEN[k]; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', FARB_NAMEN[k]); b.onclick = () => { gewFarbe = k; farbWahl(); zielWahl(); }; w.append(b); }
}
function felder() {
  const g = $('fGanz').checked, apple = gewZiel !== 'lumen' || (bearbeitet && bearbeitet.quelle === 'apple');
  $('fV').classList.toggle('hidden', g); $('fB').classList.toggle('hidden', g);
  $('fWBr').classList.toggle('hidden', !$('fW').value);
  $('fFr').classList.toggle('hidden', apple);
  $('fW').closest('.fr').classList.toggle('hidden', apple);
  $('fE').closest('.fr').classList.toggle('hidden', apple);
  $('fHin').textContent = apple ? 'Wird im Apple-Kalender gespeichert. Erinnerungen und Wiederholungen stellst du dort ein.' : (($('fE').value !== '') ? 'Lumen erinnert dich mit einer Mitteilung, solange Lumen läuft.' : '');
}
function neu(d, stunde) {
  const s = new Date(d); if (stunde != null) s.setHours(stunde, 0, 0, 0); else { const n = new Date(); s.setHours(key(d) === key(n) ? Math.min(22, n.getHours() + 1) : 9, 0, 0, 0); }
  dialog(null, { t: '', a: false, S: s, E: new Date(+s + 36e5), farbe: 'gold', wdh: '', erin: '', ort: '', notiz: '' });
}
function oeffnen(t) {
  if (t.quelle === 'geb') { L.calendar('kontakt', t.id); return; }
  if (t.quelle === 'apple' && t.wdh) { if (confirmTxt(t)) return; }
  dialog(t, t);
}
function confirmTxt(t) { // Wiederkehrende Apple-Termine öffnen wir im Apple-Kalender, damit nicht die ganze Reihe ändert
  L.calendar('appleZeigen', { id: t.id, c: t.c, s: t.s }); return true;
}
function dialog(t, v) {
  bearbeitet = t; gewFarbe = (t && t.quelle === 'lumen' && Object.keys(FARBEN).find(k => FARBEN[k] === v.farbe)) || v.farbeName || 'gold'; gewZiel = 'lumen';
  $('fT').value = v.t; $('fGanz').checked = !!v.a;
  if (t && t.quelle === 'lumen' && t.wdh && t.sd) { v = { ...v, S: new Date(t.sd), E: new Date(t.ed) }; if (v.a) v.E = plusTage(v.E, 1); } // Reihe ab ihrem Beginn bearbeiten
  const ende = v.a ? plusTage(v.E, -1) : v.E;
  $('fD').value = key(v.S); $('fV').value = hm(v.S); $('fD2').value = key(ende < v.S ? v.S : ende); $('fB').value = hm(v.E);
  $('fW').value = v.wdhArt || ''; $('fWB').value = v.wdhBis || ''; $('fE').value = v.erin == null ? '' : String(v.erin);
  $('fO').value = v.ort || ''; $('fN').value = v.notiz || '';
  $('fWeg').classList.toggle('hidden', !t); $('fFehler').textContent = ''; $('fOk').disabled = false;
  farbWahl(); zielWahl(); felder();
  $('schleier').classList.remove('hidden'); setTimeout(() => $('fT').focus(), 30);
}
const zu = () => { $('schleier').classList.add('hidden'); bearbeitet = null; };
$('fGanz').onchange = felder; $('fW').onchange = felder; $('fE').onchange = felder;
$('fD').onchange = () => { if ($('fD2').value < $('fD').value) $('fD2').value = $('fD').value; };
$('fV').onchange = () => { if ($('fD2').value === $('fD').value && $('fB').value <= $('fV').value) { const [h, m] = $('fV').value.split(':').map(Number); $('fB').value = String(Math.min(23, h + 1)).padStart(2, '0') + ':' + String(m).padStart(2, '0'); } };
$('fAbbr').onclick = zu;
$('schleier').addEventListener('mousedown', e => { if (e.target === $('schleier')) zu(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('schleier').classList.contains('hidden')) { e.preventDefault(); e.stopPropagation(); zu(); } }, true);
$('dlg').onsubmit = async e => {
  e.preventDefault();
  const t = $('fT').value.trim(); if (!t) { $('fFehler').textContent = 'Gib dem Termin einen Titel.'; $('fT').focus(); return; }
  const ganz = $('fGanz').checked, d1 = $('fD').value, d2 = $('fD2').value || d1, v = $('fV').value || '09:00', b = $('fB').value || '10:00';
  if (!d1) { $('fFehler').textContent = 'Wähle ein Datum.'; return; }
  if (d2 < d1 || (!ganz && d2 === d1 && b <= v)) { $('fFehler').textContent = 'Das Ende liegt vor dem Beginn.'; return; }
  const x = { t, ganz, datum: d1, bisDatum: d2, von: ganz ? '' : v, bis: ganz ? '' : b, ort: $('fO').value.trim(), notiz: $('fN').value.trim() };
  $('fOk').disabled = true;
  let r;
  if (bearbeitet && bearbeitet.quelle === 'apple') r = await L.calendar('appleSpeichern', { ...x, id: bearbeitet.id, c: bearbeitet.c });
  else if (!bearbeitet && gewZiel.startsWith('apple:')) r = await L.calendar('appleSpeichern', { ...x, c: gewZiel.slice(6) });
  else r = await L.calendar('speichern', { ...x, id: bearbeitet ? bearbeitet.id : undefined, farbe: gewFarbe, wdh: $('fW').value, wdhBis: $('fWB').value, erin: $('fE').value === '' ? null : +$('fE').value });
  if (!r || !r.ok) { $('fOk').disabled = false; $('fFehler').textContent = (r && r.error) || 'Konnte nicht gespeichert werden.'; return; }
  zu(); sel = vonKey(d1); if (ansicht === 'monat') basis = new Date(sel.getFullYear(), sel.getMonth(), 1); laden();
};
$('fWeg').onclick = async () => {
  const t = bearbeitet; if (!t) return;
  if ($('fWeg').dataset.sicher !== '1') { $('fWeg').dataset.sicher = '1'; $('fWeg').textContent = t.wdh ? 'Alle Wiederholungen löschen?' : 'Wirklich löschen?'; setTimeout(() => { $('fWeg').dataset.sicher = ''; $('fWeg').textContent = 'Termin löschen'; }, 4000); return; }
  $('fWeg').dataset.sicher = ''; $('fWeg').textContent = 'Termin löschen';
  const r = await L.calendar(t.quelle === 'apple' ? 'appleLoeschen' : 'loeschen', { id: t.id, c: t.c });
  if (!r || !r.ok) { $('fFehler').textContent = (r && r.error) || 'Konnte nicht gelöscht werden.'; return; }
  zu(); laden();
};

$('neu').onclick = () => neu(sel);
// ---------- Start ----------
L.look('get').then(l => { lookK = l || {}; render(); });
document.addEventListener('lumen-ausrichtung', () => render());
L.on('kontakte-neu', () => laden());
L.calendar('start').then(s => { if (s && ['tag', 'woche', 'monat', 'liste'].includes(s.ansicht)) ansicht = s.ansicht; if (ansicht === 'liste') basis = sel; laden(); });
setInterval(() => { if (ansicht === 'tag' || ansicht === 'woche') render(); }, 60000);

// Abgleich zwischen Geräten: Termine vom anderen Gerät sofort zeigen
window.lumen.on('abgleich', d => { if (d && (d.geaendert || []).includes('kalender')) laden(); });
