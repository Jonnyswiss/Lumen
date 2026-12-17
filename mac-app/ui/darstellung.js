const L = window.lumen, $ = id => document.getElementById(id);
let look = {};
const BILDER = window.LUMEN_BILDER || {};
async function set(p) { look = await L.look('set', p) || look; render(); $('msg').textContent = 'Gespeichert ✓'; setTimeout(() => $('msg').textContent = '', 1500); }
function seg(id, val, key) { $(id).querySelectorAll('button').forEach(b => { b.classList.toggle('on', b.dataset.v === val); b.onclick = () => set({ [key]: b.dataset.v }); }); }
function render() {
  seg('abend', look.abend, 'abend'); seg('schrift', look.schrift, 'schrift'); seg('uhr', look.uhr || 'digital', 'uhr'); seg('farbe', look.farbe || 'gold', 'farbe'); seg('dichte', look.dichte || 'normal', 'dichte'); seg('stil', look.stil || 'warm', 'stil'); seg('ausrichtung', look.ausrichtung || 'katholisch', 'ausrichtung');
  $('arInfo').textContent = { katholisch: 'Mit Tagesheiligem, Mein Patron, Lesungen der Messe, Kirchenjahr mit Farben, Ave Maria und Rosenkranz.', christlich: 'Mit Bibellese, Bibelwort, Gebet am Morgen, Mittag und Abend und den christlichen Festen. Ohne Heilige.', ohne: 'Mit einem Gedanken für jeden Tag, Weisheiten aus der Bibel und Momenten der Stille. Weihnachten und Ostern bleiben im Kalender.' }[look.ausrichtung || 'katholisch']; $('farbe').closest('.card').classList.toggle('hidden', look.stil === 'ruhig');
  $('glas').checked = !!look.glas; $('glasStaerke').value = look.glasStaerke == null ? 50 : look.glasStaerke; $('glasWrap').style.opacity = look.glas ? 1 : .4; $('illu').checked = look.illu !== false; glasVorschau();
  $('abendAb').value = look.abendAb || '20:00'; $('abWrap').style.opacity = look.abend === 'auto' ? 1 : .4;
  $('anim').checked = look.anim !== false; $('sekunden').checked = !!look.sekunden; $('startklang').checked = look.startklang !== false;
  if (document.activeElement !== $('name')) $('name').value = look.anzeigeName || '';
  $('bildCard').classList.toggle('hidden', !Object.keys(BILDER).length);
  const g = $('gal'); g.textContent = '';
  const none = document.createElement('button'); none.className = 'pic none' + (!look.bild ? ' on' : ''); none.textContent = 'Kein Bild'; none.onclick = () => set({ bild: '' }); g.append(none);
  for (const id of look.bilder || []) {
    const b = BILDER[id]; if (!b) continue;
    const el = document.createElement('button'); el.className = 'pic' + (look.bild === id ? ' on' : '');
    el.style.backgroundImage = `url("bilder/${id}-klein.jpg")`;
    const s = document.createElement('span'); s.textContent = b.titel; el.append(s);
    el.onclick = () => set({ bild: id }); g.append(el);
  }
  const cur = BILDER[look.bild];
  $('credit').textContent = cur ? `${cur.titel}: ${cur.quelle}` : '';
}
$('abendAb').onchange = () => set({ abendAb: $('abendAb').value });
$('anim').onchange = () => set({ anim: $('anim').checked });
$('sekunden').onchange = () => set({ sekunden: $('sekunden').checked });
$('startklang').onchange = () => set({ startklang: $('startklang').checked });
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
