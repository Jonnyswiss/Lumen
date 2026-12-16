const L = window.lumen, N = window.LUMEN_NAMEN, TON = window.LUMEN_TON;
const FEST = ['kalender', 'mail', 'karte'];
let favs = [];
function zeichnen() {
  document.getElementById('g').innerHTML = window.LUMEN_GRUPPEN.map(([n, l]) => `<div class="grp">${n}</div><div class="grid">` + l.map(([k, d]) =>
    `<div class="card" data-k="${k}" role="button" tabindex="0"><span class="tile ${TON[k]}">${window.lumenSvg(k, 24)}</span><div><b>${N[k]}</b><small>${d}</small></div>` +
    (FEST.includes(k) ? '<span class="fix" title="Steht immer in der Seitenleiste">fest</span>' : `<button class="star${favs.includes(k) ? ' on' : ''}" data-f="${k}" title="${favs.includes(k) ? 'Aus der Seitenleiste nehmen' : 'In die Seitenleiste'}">★</button>`) + '</div>').join('') + '</div>').join('');
  for (const c of document.querySelectorAll('.card')) c.onclick = () => L.ui('seite', c.dataset.k);
  for (const s of document.querySelectorAll('.star')) s.onclick = async e => {
    e.stopPropagation();
    const k = s.dataset.f, msg = document.getElementById('msg');
    msg.textContent = '';
    if (favs.includes(k)) favs = favs.filter(x => x !== k);
    else if (favs.length >= 6) { msg.textContent = 'Es haben höchstens 6 Werkzeuge Platz. Nimm zuerst eines heraus.'; return; }
    else favs = favs.concat(k);
    favs = await L.werkzeuge('setzen', favs) || favs; zeichnen();
  };
}
L.werkzeuge('favs').then(f => { favs = f || []; zeichnen(); });
