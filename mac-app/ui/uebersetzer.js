const $ = id => document.getElementById(id);
const U = (c, a) => window.lumen.uebersetzer(c, a);
let sprachen = {}, t = null;
async function los() {
  const text = $('ein').value.trim(); $('f').textContent = '';
  if (!text) { $('aus').value = ''; return; }
  const r = await U('text', { text, von: $('von').value, ziel: $('ziel').value });
  if (!r || r.fehler) { $('f').textContent = (r && r.fehler) || 'Fehler'; return; }
  $('aus').value = r.text; $('erk').textContent = $('von').value === 'auto' && sprachen[r.von] ? 'erkannt: ' + sprachen[r.von] : '';
}
$('go').onclick = los;
$('ein').addEventListener('input', () => { clearTimeout(t); t = setTimeout(los, 900); });
$('ziel').onchange = los;
$('tausch').onclick = () => { const v = $('von').value; if (v === 'auto') return; $('von').value = $('ziel').value; $('ziel').value = v; $('ein').value = $('aus').value; los(); };
$('seite').onclick = async () => { const r = await U('seite', $('sz').value); if (r && r.fehler) $('f').textContent = r.fehler; };
U('start').then(r => {
  sprachen = r.sprachen;
  for (const [k, n] of Object.entries(sprachen)) { for (const id of ['von', 'ziel', 'sz']) { const o = document.createElement('option'); o.value = k; o.textContent = n; $(id).append(o); } }
  $('ziel').value = window.LUMEN_LANG || 'de'; $('sz').value = window.LUMEN_LANG || 'de';
  if (r.q) { $('ein').value = r.q; if (/^[\x00-\x7F]*$/.test(r.q) === false || true) los(); }
});
