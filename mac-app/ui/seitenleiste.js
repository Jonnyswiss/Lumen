// Schmale Seitenleiste nach Thema: klappt beim Drüberfahren auf. Lieblingswerkzeuge wählt man unter «Alle Werkzeuge».
const L = window.lumen;
const N = window.LUMEN_NAMEN, TON = window.LUMEN_TON;
let t = null, offen = false, favs = null, cur = '', zuletzt = '';
const auf = v => { if (v === offen) return; offen = v; document.body.classList.toggle('auf', v); L.side(v ? 'auf' : 'zu'); };
document.addEventListener('mouseenter', () => { clearTimeout(t); t = setTimeout(() => auf(true), 120); });
document.addEventListener('mouseleave', () => { clearTimeout(t); t = setTimeout(() => auf(false), 200); });
const FEST = ['tagebuch', 'programm', 'heute', 'bibel', 'kalender', 'mail', 'karte'];
const it = k => `<button class="it${k === cur ? ' on' : ''}" data-s="${k}" title="${N[k]}"><span class="tile ${TON[k]}">${window.lumenSvg(k)}</span><span class="lb">${N[k]}</span></button>`;
const lab = s => `<div class="lab"><span>${s}</span></div>`;
function zeichnen() {
  const f = (favs || ['aufgaben', 'timer', 'dokumente']).filter(k => N[k] && !FEST.includes(k)).slice(0, 6);
  document.getElementById('oben').innerHTML = it('home') + lab('Mein Weg') + ['tagebuch', 'programm', 'heute', 'bibel'].map(it).join('') +
    lab('Alltag') + ['kalender', 'mail', 'karte'].map(it).join('') + lab('Meine Werkzeuge') + f.map(it).join('') + it('alle');
  document.getElementById('unten').innerHTML = it('settings');
  for (const b of document.querySelectorAll('.it[data-s]')) b.onclick = () => {
    const s = b.dataset.s; auf(false);
    if (s === 'home') L.ui('home'); else if (s === 'alle') L.ui('seite', 'werkzeuge'); else L.ui('seite', s);
  };
}
L.on('side', d => {
  cur = d.inner === 'werkzeuge' ? 'alle' : d.inner || (/^lumen:\/\/app\/start/.test(d.url) ? 'home' : /^lumen:\/\/app\/bibel/.test(d.url) ? 'bibel' : '');
  const neu = cur + '|' + JSON.stringify(d.favs || favs);
  if (d.favs) favs = d.favs;
  if (neu !== zuletzt) { zuletzt = neu; zeichnen(); }
});
zeichnen();
