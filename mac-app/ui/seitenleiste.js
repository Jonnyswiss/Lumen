// Schmale Seitenleiste nach Thema: zeigt alles, was nicht auf der Startseite steht. Klappt beim Drüberfahren auf.
const L = window.lumen;
const N = window.LUMEN_NAMEN, TON = window.LUMEN_TON;
let t = null, offen = false, start = null, msg = [], cur = '', zuletzt = '';
const auf = v => { if (v === offen) return; offen = v; document.body.classList.toggle('auf', v); L.side(v ? 'auf' : 'zu'); };
document.addEventListener('mouseenter', () => { clearTimeout(t); t = setTimeout(() => auf(true), 120); });
document.addEventListener('mouseleave', () => { clearTimeout(t); t = setTimeout(() => auf(false), 200); });
const it = k => `<button class="it${k === cur ? ' on' : ''}" data-s="${k}" title="${N[k]}"><span class="tile ${TON[k]}">${window.lumenSvg(k)}</span><span class="lb">${N[k]}</span></button>`;
const lab = s => `<div class="lab"><span>${s}</span></div>`;
function zeichnen() {
  const st = window.lumenArStart(start || window.LUMEN_START_STANDARD);
  let h = it('home');
  for (const [g, l] of window.lumenGruppen(msg)) {
    const rest = l.map(x => x[0]).filter(k => !st.includes(k));
    if (rest.length) h += lab(g) + rest.map(it).join('');
  }
  document.getElementById('oben').innerHTML = h;
  document.getElementById('unten').innerHTML = it('alle'); // Einstellungen nur noch oben rechts (Wunsch 17.12.)
  for (const b of document.querySelectorAll('.it[data-s]')) b.onclick = () => {
    const s = b.dataset.s; auf(false);
    if (s === 'home') L.ui('home'); else if (s === 'alle') L.ui('seite', 'werkzeuge'); else L.ui('seite', s);
  };
}
L.on('side', d => {
  cur = d.inner === 'werkzeuge' ? 'alle' : d.inner || (/^lumen:\/\/app\/start/.test(d.url) ? 'home' : /^lumen:\/\/app\/bibel/.test(d.url) ? 'bibel' : '');
  if (d.start) start = d.start;
  if (d.messenger) msg = d.messenger;
  const neu = cur + '|' + JSON.stringify(start) + JSON.stringify(msg);
  if (neu !== zuletzt) { zuletzt = neu; zeichnen(); }
});
window.lumenSymNeu = () => zeichnen();
zeichnen();
