const $ = id => document.getElementById(id);
const K = (c, a) => window.lumen.karte(c, a);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let map, ebeneLayer, ich = null, ichMarker = null, ziel = null, zielMarker = null, start = null, startMarker = null, linie = null, art = 'fuss', zuletzt = [], suchT = null, suchFeld = 'q';
const EBENEN = {
  karte: () => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }),
  luft: () => L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Luftbild © Esri' })
};
const km = m => m >= 1000 ? (m / 1000).toFixed(m >= 10000 ? 0 : 1).replace('.', ',') + ' km' : Math.round(m / 10) * 10 + ' m';
const dauer = s => { const m = Math.round(s / 60); return m < 60 ? m + ' Min.' : Math.floor(m / 60) + ' Std. ' + (m % 60 ? m % 60 + ' Min.' : ''); };
const RICHT = { left: 'links', right: 'rechts', 'slight left': 'leicht links', 'slight right': 'leicht rechts', 'sharp left': 'scharf links', 'sharp right': 'scharf rechts', straight: 'geradeaus', uturn: 'wenden' };
const PFEIL = { left: '←', right: '→', 'slight left': '↖', 'slight right': '↗', 'sharp left': '↙', 'sharp right': '↘', straight: '↑', uturn: '↩' };
function schrittText(s) {
  const auf = s.name ? ` auf ${s.name}` : (s.ref ? ` auf ${s.ref}` : ''), r = RICHT[s.richtung] || '';
  switch (s.typ) {
    case 'depart': return 'Losgehen' + auf;
    case 'arrive': return 'Ziel erreicht';
    case 'roundabout': case 'rotary': return `Im Kreisel ${s.exit ? s.exit + '. Ausfahrt' : 'ausfahren'}` + auf;
    case 'merge': return 'Einfädeln' + auf;
    case 'on ramp': return 'Auffahrt nehmen' + auf;
    case 'off ramp': return 'Ausfahrt nehmen' + auf;
    case 'fork': return `An der Gabelung ${r}` + auf;
    case 'continue': case 'new name': return (r && r !== 'geradeaus' ? `${r[0].toUpperCase() + r.slice(1)} halten` : 'Weiter') + auf;
    default: return (r ? (r === 'geradeaus' ? 'Geradeaus' : (r === 'wenden' ? 'Wenden' : `${r[0].toUpperCase() + r.slice(1)} abbiegen`)) : 'Weiter') + auf;
  }
}

function setEbene(e) {
  if (ebeneLayer) map.removeLayer(ebeneLayer);
  ebeneLayer = (EBENEN[e] || EBENEN.karte)().addTo(map);
  document.querySelectorAll('.ebene button').forEach(b => b.classList.toggle('on', b.dataset.e === e));
  K('merken', { ebene: e });
}
function pin(p, farbe) {
  return L.marker([p.lat, p.lon], { icon: L.divIcon({ className: '', iconSize: [26, 34], iconAnchor: [13, 32], html: `<svg width="26" height="34" viewBox="0 0 26 34"><path d="M13 1C6.4 1 1 6.2 1 12.7 1 21.5 13 33 13 33s12-11.5 12-20.3C25 6.2 19.6 1 13 1z" fill="${farbe}" stroke="#fff" stroke-width="2"/><circle cx="13" cy="12.5" r="4.5" fill="#fff"/></svg>` }) });
}

function liste() { return $('liste'); }
function zeigeStart() {
  const L1 = liste(); L1.innerHTML = '';
  if (ziel) return zeigeZiel();
  if (zuletzt.length) {
    L1.append(el('div', 'lab', 'Zuletzt gesucht'));
    for (const z of zuletzt) L1.append(treffer(z, () => waehle(z)));
    const v = el('button', 'tr', 'Liste leeren'); v.style.color = 'var(--mut)'; v.style.fontSize = '12.5px'; v.onclick = async () => { await K('vergessen'); zuletzt = []; zeigeStart(); }; L1.append(v);
  } else L1.append(el('div', 'hinweis', 'Such einen Ort, eine Adresse oder eine Haltestelle. Du kannst auch lange auf die Karte klicken, um einen Punkt zu wählen. Lumen braucht dafür kein Konto, die Karte kommt von OpenStreetMap.'));
}
function treffer(x, fn) { const b = el('button', 'tr'); b.append(document.createTextNode(x.name)); if (x.adresse) b.append(el('small', '', x.adresse)); b.onclick = fn; return b; }

async function suche(feld) {
  const q = $(feld).value.trim(); suchFeld = feld;
  if (q.length < 2) return zeigeStart();
  const c = map.getCenter(), r = await K('suche', { q, nahe: { lat: c.lat, lon: c.lng } });
  const L1 = liste(); L1.innerHTML = '';
  if (!Array.isArray(r)) return L1.append(el('div', 'fehler', 'Die Suche ist gerade nicht erreichbar. Bist du mit dem Internet verbunden?'));
  if (!r.length) return L1.append(el('div', 'hinweis', 'Nichts gefunden. Versuch es mit Ort und Strasse, zum Beispiel «Bahnhofplatz 1, Bern».'));
  L1.append(el('div', 'lab', feld === 'von' ? 'Start wählen' : 'Treffer'));
  for (const x of r) L1.append(treffer(x, () => feld === 'von' ? setzeStart(x) : waehle(x)));
}

function waehle(x) {
  ziel = x; $('q').value = x.name;
  if (zielMarker) map.removeLayer(zielMarker);
  zielMarker = pin(x, '#a8781f').addTo(map);
  if (x.bbox && !linie) { const [s, n, w, e] = x.bbox.map(Number); if (n - s > 0.01) map.fitBounds([[s, w], [n, e]]); else map.setView([x.lat, x.lon], 16); } else if (!linie) map.setView([x.lat, x.lon], Math.max(map.getZoom(), 15));
  K('zuletzt', x); zuletzt = [x, ...zuletzt.filter(z => z.name !== x.name)].slice(0, 8);
  if (!$('arten').classList.contains('hidden')) return route(); zeigeZiel();
}
function zeigeZiel() {
  const L1 = liste(); L1.innerHTML = '';
  const c = el('div', 'info'); c.append(el('h2', '', ziel.name), el('p', '', ziel.adresse || `${ziel.lat.toFixed(5)}, ${ziel.lon.toFixed(5)}`));
  const kn = el('div', 'kn'), r = el('button', '', 'Route hierher'), z = el('button', 'sec', 'Schliessen');
  r.onclick = () => routeModus(true); z.onclick = schliessen; kn.append(r, z); c.append(kn); L1.append(c);
}
function schliessen() {
  ziel = null; start = null; $('q').value = ''; $('von').value = '';
  for (const m of [zielMarker, startMarker, linie]) if (m) map.removeLayer(m);
  zielMarker = startMarker = linie = null; routeModus(false); zeigeStart();
}
function routeModus(an) {
  $('vonFeld').classList.toggle('hidden', !an); $('arten').classList.toggle('hidden', !an); $('tausch').classList.toggle('hidden', !an);
  if (an) route();
}
function setzeStart(x) {
  start = x; $('von').value = x.name;
  if (startMarker) map.removeLayer(startMarker); startMarker = pin(x, '#26304f').addTo(map); route();
}
const startPunkt = () => start || ich;

async function route() {
  const L1 = liste(); L1.innerHTML = '';
  if (!ziel) return zeigeStart();
  const von = startPunkt();
  if (!von) { L1.append(el('div', 'hinweis', 'Gib oben einen Start ein, oder erlaube Lumen deinen Standort mit dem Pfeil oben rechts auf der Karte.')); return; }
  if (linie) { map.removeLayer(linie); linie = null; }
  L1.append(el('div', 'hinweis', 'Route wird berechnet …'));
  if (art === 'oev') return oev(von);
  const r = await K('route', { art, von, nach: ziel });
  L1.innerHTML = '';
  if (!r || r.fehler) return L1.append(el('div', 'fehler', (r && r.fehler) || 'Keine Route gefunden.'));
  linie = L.polyline(r.linie, { color: art === 'auto' ? '#26304f' : '#a8781f', weight: 6, opacity: .85 }).addTo(map);
  map.fitBounds(linie.getBounds(), { padding: [40, 40] });
  const s = el('div', 'sum'); s.append(el('b', '', dauer(r.s)), el('span', '', km(r.m))); L1.append(s);
  L1.append(el('div', 'lab', 'Wegbeschreibung'));
  const ul = el('ul', 'schr');
  for (const st of r.schritte) { const li = el('li'); li.append(el('i', '', st.typ === 'arrive' ? '◉' : st.typ === 'depart' ? '●' : (PFEIL[st.richtung] || '↑')), el('span', '', schrittText(st))); if (st.m && st.typ !== 'arrive') li.append(el('em', '', km(st.m))); ul.append(li); }
  L1.append(ul);
}
async function oev(von, wann) {
  const L1 = liste();
  const r = await K('oev', { von, nach: ziel, ...(wann || {}) });
  L1.innerHTML = '';
  const zw = el('div', 'zeitw'); const d = el('input'); d.type = 'date'; const t = el('input'); t.type = 'time'; const go = el('button', 'sec', 'Suchen'); go.style.fontSize = '12.5px'; go.style.padding = '5px 10px';
  const jetzt = new Date(); d.value = (wann && wann.datum) || jetzt.toISOString().slice(0, 10); t.value = (wann && wann.zeit) || jetzt.toTimeString().slice(0, 5);
  go.onclick = () => { L1.innerHTML = ''; L1.append(el('div', 'hinweis', 'Fahrplan wird geladen …')); oev(von, { datum: d.value, zeit: t.value }); };
  zw.append(el('span', '', 'Ab'), d, t, go); L1.append(zw);
  if (!r || r.fehler) return L1.append(el('div', 'fehler', (r && r.fehler) || 'Keine Verbindung gefunden.'));
  L1.append(el('div', 'lab', `${r.von} → ${r.nach}`));
  if (!r.verbindungen.length) return L1.append(el('div', 'hinweis', 'Keine Verbindung gefunden.'));
  for (const v of r.verbindungen) {
    const b = el('div', 'vb'), z = el('div', 'z');
    const m = /(\d+)d(\d\d):(\d\d)/.exec(v.dauer || ''); const min = m ? (+m[1] * 1440 + +m[2] * 60 + +m[3]) : null;
    z.append(el('b', '', `${v.ab} – ${v.an}`), el('span', '', `${min != null ? dauer(min * 60) : ''} · ${v.umst ? v.umst + '× umsteigen' : 'direkt'}`));
    const t2 = el('div', 't');
    for (const x of v.teile) {
      const row = el('div');
      if (x.fuss) row.textContent = `🚶 ${x.min ? x.min + ' Min. ' : ''}zu Fuss nach ${x.nach}`;
      else { row.append(el('span', 'lin', x.linie || '–'), document.createTextNode(`${x.ab} ${x.von}${x.gleis ? ', Gleis ' + x.gleis : ''} → ${x.an} ${x.nach}`)); }
      t2.append(row);
    }
    b.append(z, t2); b.onclick = () => b.classList.toggle('auf'); L1.append(b);
  }
  L1.append(el('div', 'hinweis', 'Fahrplan: transport.opendata.ch (Schweiz). Antippen zeigt die Details.'));
}

function standort(zentrieren) {
  if (!navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(p => {
    ich = { name: 'Mein Standort', lat: p.coords.latitude, lon: p.coords.longitude };
    if (ichMarker) map.removeLayer(ichMarker);
    ichMarker = L.marker([ich.lat, ich.lon], { icon: L.divIcon({ className: '', iconSize: [22, 22], html: '<div class="ich"></div>' }) }).addTo(map);
    if (zentrieren) map.setView([ich.lat, ich.lon], 15);
    if (ziel && !$('arten').classList.contains('hidden') && !start) route();
  }, () => { if (zentrieren) { const L1 = liste(); L1.prepend(el('div', 'fehler', 'Lumen darf deinen Standort nicht sehen. Erlaube es in den Systemeinstellungen unter Datenschutz › Ortungsdienste.')); } }, { timeout: 10000 });
}

async function init() {
  const s = await K('start');
  zuletzt = s.zuletzt || [];
  const v = s.ansicht || (s.ort ? { lat: s.ort.lat, lon: s.ort.lon, z: 13 } : { lat: 46.8, lon: 8.2, z: 8 });
  map = L.map('karte', { zoomControl: true }).setView([v.lat, v.lon], v.z);
  L.Icon.Default.imagePath = 'karte/images/';
  setEbene(s.ebene || 'karte');
  map.on('moveend', () => { const c = map.getCenter(); K('merken', { ansicht: { lat: c.lat, lon: c.lng, z: map.getZoom() } }); });
  map.on('contextmenu', async e => { const x = await K('wo', { lat: e.latlng.lat, lon: e.latlng.lng }); if (x) waehle(x); });
  zeigeStart(); standort(false);
}
for (const f of ['q', 'von']) $(f).addEventListener('input', () => { clearTimeout(suchT); suchT = setTimeout(() => suche(f), 450); });
$('q').addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(suchT); suche('q'); } });
$('von').addEventListener('keydown', e => { if (e.key === 'Enter') { clearTimeout(suchT); suche('von'); } });
$('von').addEventListener('focus', () => { if (!$('von').value) { liste().innerHTML = ''; if (ich) liste().append(treffer({ name: 'Mein Standort', adresse: 'Aktueller Standort' }, () => { start = null; $('von').value = ''; if (startMarker) map.removeLayer(startMarker); startMarker = null; route(); })); } });
$('tausch').onclick = () => { const a = startPunkt(); if (!a || !ziel) return; const b = ziel; ziel = a.name === 'Mein Standort' ? { ...a } : a; start = b; $('q').value = ziel.name; $('von').value = start.name;
  for (const m of [zielMarker, startMarker]) if (m) map.removeLayer(m); zielMarker = pin(ziel, '#a8781f').addTo(map); startMarker = pin(start, '#26304f').addTo(map); route(); };
for (const b of document.querySelectorAll('.arten button')) b.onclick = () => { art = b.dataset.a; document.querySelectorAll('.arten button').forEach(x => x.classList.toggle('on', x === b)); route(); };
for (const b of document.querySelectorAll('.ebene button')) b.onclick = () => setEbene(b.dataset.e);
$('hier').onclick = () => { if (ich) map.setView([ich.lat, ich.lon], 15); standort(true); };
init();
