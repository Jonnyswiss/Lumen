const L = window.lumen, $ = id => document.getElementById(id);
let look = {};
const BILDER = window.LUMEN_BILDER || {};
async function set(p) { look = await L.look('set', p) || look; render(); $('msg').textContent = 'Gespeichert ✓'; setTimeout(() => $('msg').textContent = '', 1500); }
function seg(id, val, key) { $(id).querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.v === val); b.onclick = () => set({ [key]: b.dataset.v }); }); }
function render() {
  seg('abend', look.abend, 'abend'); seg('schrift', look.schrift, 'schrift'); seg('kontrast', look.kontrast ? 'an' : 'aus', 'kontrast'); seg('uhr', look.uhr || 'digital', 'uhr'); seg('farbe', look.farbe || 'gold', 'farbe'); seg('dichte', look.dichte || 'normal', 'dichte'); seg('stil', look.stil || 'warm', 'stil'); seg('thema', look.thema || 'creme', 'thema'); seg('ausrichtung', look.ausrichtung || 'katholisch', 'ausrichtung'); seg('sprache', look.sprache || 'de', 'sprache'); sprVor(look.sprache || 'de');
  $('arInfo').textContent = { katholisch: 'Mit Tagesheiligem, Mein Patron, Lesungen der Messe, Kirchenjahr mit Farben, Ave Maria und Rosenkranz.', christlich: 'Mit Bibellese, Bibelwort, Gebet am Morgen, Mittag und Abend und den christlichen Festen. Ohne Heilige.', ohne: 'Mit einem Gedanken für jeden Tag, Weisheiten aus der Bibel und Momenten der Stille. Weihnachten und Ostern bleiben im Kalender.' }[look.ausrichtung || 'katholisch']; $('farbe').closest('.card').classList.toggle('hidden', look.stil === 'ruhig');
  $('glas').checked = !!look.glas; $('glasStaerke').value = look.glasStaerke == null ? 50 : look.glasStaerke; $('glasWrap').style.opacity = look.glas ? 1 : .4; $('illu').checked = look.illu !== false; glasVorschau();
  $('abendAb').value = look.abendAb || '20:00'; $('abWrap').style.opacity = look.abend === 'auto' ? 1 : .4;
  $('anim').checked = look.anim !== false; $('sekunden').checked = !!look.sekunden; $('startklang').checked = look.startklang !== false; $('wischen').checked = look.wischen !== false;
  if (document.activeElement !== $('name')) $('name').value = look.anzeigeName || '';
  $('bildCard').classList.toggle('hidden', !Object.keys(BILDER).length);
  $('bildKlar').checked = !!look.bildKlar; $('bildKlar').closest('label').style.opacity = look.bild ? 1 : .4;
  bilderZeigen();
}
$('abendAb').onchange = () => set({ abendAb: $('abendAb').value });
$('anim').onchange = () => set({ anim: $('anim').checked });
$('sekunden').onchange = () => set({ sekunden: $('sekunden').checked });
$('startklang').onchange = () => set({ startklang: $('startklang').checked });
$('wischen').onchange = () => set({ wischen: $('wischen').checked });
L.look('get').then(l => { look = l || {}; render(); });

$('name').onchange = () => set({ name: $('name').value });
$('name').onkeydown = e => { if (e.key === 'Enter') $('name').blur(); };

$('glas').onchange = () => { glasVorschau(); set({ glas: $('glas').checked }); };
$('illu').onchange = () => set({ illu: $('illu').checked });
// Live-Vorschau beim Glas-Regler (Wunsch 17.12.): gleiche Formel wie look.js
function glasVorschau() {
  const an = $('glas').checked, g = +$('glasStaerke').value, o = (0.9 - g * 0.007).toFixed(2), bl = Math.round(6 + g * 0.2);
  const bild = look.bild || (look.bilder || [])[0];
  $('glasV').style.backgroundImage = bild ? `url("bilder/${bild}-klein.jpg")` : '';
  for (const k of document.querySelectorAll('#glasV .gk')) { k.style.background = an ? `rgba(255,253,249,${o})` : '#fffdf9'; k.style.backdropFilter = an ? `blur(${bl}px) saturate(1.4)` : 'none'; k.style.border = an ? '1px solid rgba(255,255,255,.6)' : '1px solid #eadfcd'; }
}
let glasT = null;
$('glasStaerke').oninput = () => { glasVorschau(); clearTimeout(glasT); const v = +$('glasStaerke').value; glasT = setTimeout(() => set({ glasStaerke: v, glas: true }), 120); };

// Bildbibliothek nach Themen (1.58): Themen-Leiste oben, darunter die Bilder des gewählten Themas
const THEMEN = window.LUMEN_BILDTHEMEN || [];
let thema = null;
function bilderZeigen() {
  const ids = (look.bilder || []).filter(id => BILDER[id]);
  const proThema = {}; for (const id of ids) (proThema[BILDER[id].thema] = proThema[BILDER[id].thema] || []).push(id);
  if (!thema) thema = (BILDER[look.bild] && BILDER[look.bild].thema) || (THEMEN[0] && THEMEN[0][0]) || 'alle';
  const leiste = $('themen'); leiste.textContent = '';
  for (const [key, name] of THEMEN) {
    if (!proThema[key]) continue;
    const b = document.createElement('button'); b.className = 'thema' + (thema === key ? ' on' : '');
    b.innerHTML = `<span></span><small>${proThema[key].length}</small>`; b.firstChild.textContent = name;
    b.onclick = () => { thema = key; bilderZeigen(); }; leiste.append(b);
  }
  const g = $('gal'); g.textContent = '';
  const none = document.createElement('button'); none.className = 'pic none' + (!look.bild ? ' on' : ''); none.textContent = 'Kein Bild'; none.onclick = () => set({ bild: '' }); g.append(none);
  for (const id of proThema[thema] || []) {
    const b = BILDER[id];
    const el = document.createElement('button'); el.className = 'pic' + (look.bild === id ? ' on' : ''); el.title = b.titel;
    el.style.backgroundImage = `url("bilder/${id}-klein.jpg")`;
    const sp = document.createElement('span'); sp.textContent = b.titel; el.append(sp);
    el.onclick = () => set({ bild: id }); g.append(el);
  }
  $('bildAnzahl').textContent = ids.length ? `${ids.length} Bilder in ${Object.keys(proThema).length} Themen` : '';
  const cur = BILDER[look.bild];
  $('credit').textContent = cur ? `Gewählt: ${cur.titel}. ${cur.quelle}` : '';
}

$('bildKlar').onchange = () => set({ bildKlar: $('bildKlar').checked });

// ---------- Kleine Vorschau neben jeder Einstellung ----------
// Zeigt die aktuelle Wahl; fährt man über einen anderen Knopf, zeigt sie diese Möglichkeit, bevor man klickt.
const MV_THEMA = { creme: ['#fbf4e8', '#fffdf9', '#26304f', '#857a6a', '#eadfcd'], weiss: ['#ffffff', '#ffffff', '#111111', '#555555', '#e3e3e3'], dunkel: ['#16181d', '#20232a', '#ece7df', '#a49c90', '#33363e'] };
const MV_RUHIG = { creme: ['#f6f1e7', '#fbf8f1', '#22252b', '#6b655c', '#d8cfbf'] };
const MV_FARBE = { gold: '#a8781f', salbei: '#4f7a4a', himmelblau: '#3f6f9f', weinrot: '#8e2f3c', kirchenjahr: '#6b4a8c' };
const MV_SEGS = { thema: 'thema', stil: 'stil', farbe: 'farbe', dichte: 'dichte', schrift: 'schrift', kontrast: 'kontrast', uhr: 'uhr', abend: 'abend' };
const mvs = [];
function mvZeichnen(mv, l) {
  let th = l.thema || 'creme'; const macDunkel = th === 'system' && matchMedia('(prefers-color-scheme: dark)').matches;
  if (th === 'system') th = macDunkel ? 'dunkel' : 'creme';
  const ruhig = l.stil === 'ruhig';
  const [bg, card, fg, mut, bd] = (ruhig && MV_RUHIG[th]) || MV_THEMA[th] || MV_THEMA.creme;
  let acc = ruhig ? '#8a2b22' : (MV_FARBE[l.farbe] || MV_FARBE.gold);
  if (th === 'dunkel' && !ruhig) acc = { '#a8781f': '#d9b46a' }[acc] || acc;
  const st = mv.style;
  st.setProperty('--mbg', bg); st.setProperty('--mcard', card); st.setProperty('--mfg', fg); st.setProperty('--mmut', mut); st.setProperty('--mbd', bd); st.setProperty('--macc', acc);
  st.setProperty('--mk', { normal: 1, gross: 1.12, sehrgross: 1.25, riesig: 1.5, maximal: 1.75 }[l.schrift] || 1);
  const kontrast = l.kontrast === true || l.kontrast === 'an';
  mv.classList.toggle('kontrast', kontrast);
  if (kontrast) { st.setProperty('--mmut', th === 'dunkel' ? '#ecebe8' : fg); st.setProperty('--mbd', th === 'dunkel' ? '#8a8f99' : '#6b6358'); }
  st.setProperty('--mg', { kompakt: .55, normal: 1, luftig: 1.5 }[l.dichte] || 1);
  mv.classList.toggle('dunkel', th === 'dunkel'); mv.classList.toggle('ruhig', ruhig);
  const abend = l.abend === 'immer' || (l.abend === 'auto' && mv.dataset.key === 'abend');
  mv.classList.toggle('abend', abend);
  const n = new Date(), hh = String(n.getHours()).padStart(2, '0'), mm = String(n.getMinutes()).padStart(2, '0');
  const uhr = mv.querySelector('.uh');
  if (l.uhr === 'aus') uhr.innerHTML = '';
  else if (l.uhr === 'analog') { const h = (n.getHours() % 12 + n.getMinutes() / 60) * 30, m = n.getMinutes() * 6, p = (a, r) => [8 + r * Math.sin(a * Math.PI / 180), 8 - r * Math.cos(a * Math.PI / 180)].map(x => x.toFixed(1)); const [hx, hy] = p(h, 3.6), [mx, my] = p(m, 5.6); uhr.innerHTML = `<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="7" fill="${card}" stroke="${bd}"/><line x1="8" y1="8" x2="${hx}" y2="${hy}" stroke="${fg}" stroke-width="1.4" stroke-linecap="round"/><line x1="8" y1="8" x2="${mx}" y2="${my}" stroke="${fg}" stroke-width="1" stroke-linecap="round"/></svg>`; }
  else uhr.textContent = hh + ':' + mm + (l.sekunden ? ':' + String(n.getSeconds()).padStart(2, '0') : '');
  const name = look.name != null ? look.name : (look.anzeigeName || '');
  mv.querySelector('.gr').textContent = 'Guten Tag' + (name ? ', ' + name : '');
  mv.querySelector('.hw').textContent = '';
}
function mvAlle() { for (const mv of mvs) mvZeichnen(mv, mv.dataset.hover ? { ...look, [mv.dataset.key]: mv.dataset.hover } : look); }
for (const [segId, key] of Object.entries(MV_SEGS)) {
  const seg = $(segId); if (!seg) continue;
  const card = seg.closest('.card'); if (!card || card.classList.contains('mitV')) continue;
  const links = document.createElement('div'); links.className = 'links';
  while (card.firstChild) links.append(card.firstChild);
  const mv = document.createElement('div'); mv.className = 'tf-mv'; mv.dataset.key = key; mv.setAttribute('aria-hidden', 'true');
  mv.innerHTML = '<div class="t"><span class="lg">L</span><span class="gr"></span><span class="uh"></span></div><div class="k"><small>Heute</small><b>Hl. Lazarus</b><span>Ein Wort für deinen Tag.</span><span class="bt">Tagebuch</span></div><div class="ic"><i></i><i></i><i></i><i></i></div><span class="hw"></span>';
  card.classList.add('mitV'); card.append(links, mv); mvs.push(mv);
  seg.addEventListener('mouseover', e => { const b = e.target.closest('button[data-v]'); if (b) { mv.dataset.hover = b.dataset.v; mvZeichnen(mv, { ...look, [key]: b.dataset.v }); } });
  seg.addEventListener('mouseleave', () => { delete mv.dataset.hover; mvZeichnen(mv, look); });
  seg.addEventListener('focusin', e => { const b = e.target.closest('button[data-v]'); if (b) { mv.dataset.hover = b.dataset.v; mvZeichnen(mv, { ...look, [key]: b.dataset.v }); } });
  seg.addEventListener('focusout', () => { delete mv.dataset.hover; mvZeichnen(mv, look); });
}
{ const r0 = render; render = function () { r0(); mvAlle(); }; }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', mvAlle);
setInterval(mvAlle, 30000);
if ($('sekunden')) $('sekunden').addEventListener('change', () => setTimeout(mvAlle, 300));
mvAlle();

// Sprache: kleine Vorschau, wie Lumen in der Sprache aussieht (bei Mausüber die andere Sprache)
const SPR_VOR = { de: ['Guten Morgen', 'Heute', 'Tagebuch', 'Einstellungen'], fr: ['Bonjour', 'Aujourd’hui', 'Journal', 'Réglages'], it: ['Buongiorno', 'Oggi', 'Diario', 'Impostazioni'], en: ['Good morning', 'Today', 'Journal', 'Settings'] };
function sprVor(l) { const v = SPR_VOR[l] || SPR_VOR.de, el = $('sprVor'); if (!el) return; el.innerHTML = '<b></b><span></span><span></span><span></span>'; el.querySelectorAll('b,span').forEach((x, i) => { x.textContent = v[i]; }); }
if ($('sprache')) { $('sprache').addEventListener('mouseover', e => { const b = e.target.closest('button[data-v]'); if (b) sprVor(b.dataset.v); }); $('sprache').addEventListener('mouseleave', () => { const on = $('sprache').querySelector('button.on'); sprVor(on ? on.dataset.v : 'de'); }); }
