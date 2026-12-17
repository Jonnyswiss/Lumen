// Alle Werkzeuge nach Thema; mit dem Häuschen wählt man, was auf der Startseite steht (bis 10)
const L = window.lumen, N = window.LUMEN_NAMEN, TON = window.LUMEN_TON;
const HAUS = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 10.5 12 4l8.5 6.5"/><path d="M5.5 9.5V20h13V9.5"/></svg>';
let start = [], msg = [];
function zeichnen() {
  document.getElementById('zahl').textContent = `Auf der Startseite: ${start.length} von 10`;
  document.getElementById('g').innerHTML = window.lumenGruppen(msg).map(([n, l]) => `<div class="grp">${n}</div><div class="grid">` + l.map(([k, d]) => {
    const on = start.includes(k);
    return `<div class="card" data-k="${k}" role="button" tabindex="0"><span class="tile ${TON[k]}">${window.lumenSvg(k, 24)}</span><div><b>${N[k]}</b><small>${d}</small></div>` +
      `<button class="star${on ? ' on' : ''}" data-f="${k}" title="${on ? 'Von der Startseite nehmen (dann in der Seitenleiste)' : 'Auf die Startseite'}">${HAUS}</button></div>`;
  }).join('') + '</div>').join('');
  for (const c of document.querySelectorAll('.card')) c.onclick = () => L.ui('seite', c.dataset.k);
  for (const s of document.querySelectorAll('.star')) s.onclick = async e => {
    e.stopPropagation();
    const k = s.dataset.f, msg = document.getElementById('msg');
    msg.textContent = '';
    if (start.includes(k)) start = start.filter(x => x !== k);
    else if (start.length >= 10) { msg.textContent = 'Auf der Startseite haben höchstens 10 Symbole Platz. Nimm zuerst eines weg.'; return; }
    else start = start.concat(k);
    start = await L.werkzeuge('setzen', start) || start; zeichnen();
  };
}
window.lumenSymNeu = () => zeichnen();
Promise.all([L.werkzeuge('start'), L.werkzeuge('messenger')]).then(([f, m]) => { start = f || []; msg = m || []; zeichnen(); });
