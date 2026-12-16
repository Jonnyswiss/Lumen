// Schmale Seitenleiste: klappt beim Drüberfahren über der Seite auf und beim Verlassen wieder zu
const L = window.lumen;
let t = null, offen = false;
const auf = v => { if (v === offen) return; offen = v; document.body.classList.toggle('auf', v); L.side(v ? 'auf' : 'zu'); };
document.addEventListener('mouseenter', () => { clearTimeout(t); t = setTimeout(() => auf(true), 120); });
document.addEventListener('mouseleave', () => { clearTimeout(t); t = setTimeout(() => auf(false), 200); });
for (const b of document.querySelectorAll('.it[data-s]')) b.onclick = () => {
  const s = b.dataset.s; auf(false);
  if (s === 'home') L.ui('home'); else L.ui('seite', s);
};
document.getElementById('wk').onclick = () => { document.getElementById('sub').classList.toggle('show'); document.getElementById('pf').classList.toggle('offen'); };
L.on('side', d => {
  const cur = d.inner || (/^lumen:\/\/app\/start/.test(d.url) ? 'home' : /^lumen:\/\/app\/bibel/.test(d.url) ? 'bibel' : '');
  for (const b of document.querySelectorAll('.it[data-s]')) b.classList.toggle('on', b.dataset.s === cur);
  if (['uebersetzer', 'nachschlagen', 'dokumente', 'aufgaben', 'timer', 'wetter', 'fokuszeiten', 'passwoerter'].includes(cur)) { document.getElementById('sub').classList.add('show'); document.getElementById('pf').classList.add('offen'); }
});
