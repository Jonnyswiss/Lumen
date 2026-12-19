// Schmale Seitenleiste (Aufräumen 19.12.): Start, die selbst gewählten Werkzeuge, «Zuletzt benutzt» und «Alle Werkzeuge».
// «Alle Werkzeuge» öffnet ein Fenster über der Seite mit allem nach Thema und einer Suche. Klappt beim Drüberfahren auf.
const L = window.lumen;
const N = window.LUMEN_NAMEN, TON = window.LUMEN_TON;
const $ = id => document.getElementById(id);
const tr = s => (window.t ? window.t(s) : s);
let t = null, offen = false, panel = false, msg = [], cur = '', zuletztStand = '', zahl = {}, leiste = null, zuletzt = [];
const auf = v => { if (v === offen) return; offen = v; document.body.classList.toggle('auf', v); if (!panel) L.side(v ? 'auf' : 'zu'); };
$('col').addEventListener('mouseenter', () => { clearTimeout(t); t = setTimeout(() => auf(true), 120); });
document.addEventListener('mouseleave', () => { if (panel) return; clearTimeout(t); t = setTimeout(() => auf(false), 200); });
function panelAuf(v) {
  if (v === panel) return; panel = v; document.body.classList.toggle('panel', v);
  if (v) { $('pq').value = ''; panelZeichnen(); L.side('panel'); setTimeout(() => $('pq').focus(), 30); }
  else { L.side('panelZu'); offen = false; document.body.classList.remove('auf'); L.side('zu'); }
}
const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const it = (k, extra) => `<button class="it${k === cur ? ' on' : ''}${extra || ''}" data-s="${k}" title="${esc(N[k])}"><span class="tile ${TON[k]}">${window.lumenSvg(k)}${zahl[k] ? `<i class="nz">${zahl[k] > 99 ? '99+' : zahl[k]}</i>` : ''}</span><span class="lb">${esc(N[k])}</span></button>`;
const lab = s => `<div class="lab"><span>${s}</span></div>`;
const bekannt = k => !!N[k];
function oeffnen(s) {
  panelAuf(false); auf(false);
  if (s === 'home') L.ui('home'); else if (s === 'alle') return; else L.ui('seite', s);
}
function binden(root) {
  for (const b of root.querySelectorAll('.it[data-s]')) {
    b.onclick = () => { if (b.dataset.s === 'alle') panelAuf(!panel); else oeffnen(b.dataset.s); };
    if (b.dataset.s !== 'home' && b.dataset.s !== 'alle') b.oncontextmenu = e => { e.preventDefault(); L.leiste && L.leiste('menu', b.dataset.s); };
  }
}
function zeichnen() {
  const l = (leiste || window.LUMEN_LEISTE_STANDARD).filter(bekannt);
  let h = it('home') + lab(tr('Deine Leiste'));
  h += l.length ? l.map(k => it(k)).join('') : `<div class="leer">${tr('Rechtsklick auf ein Werkzeug unter «Alle Werkzeuge»: «In die Seitenleiste».')}</div>`;
  const z = zuletzt.filter(k => bekannt(k) && !l.includes(k));
  if (z.length) h += lab(tr('Zuletzt benutzt')) + z.map(k => it(k)).join('');
  $('oben').innerHTML = h;
  $('unten').innerHTML = it('alle', panel || cur === 'alle' ? ' on' : ''); // Einstellungen und Profil oben rechts
  binden($('col'));
}
// ---------- Fenster «Alle Werkzeuge» ----------
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
function panelZeichnen() {
  const q = norm($('pq').value.trim()), l = leiste || [];
  const gr = window.lumenThemen(msg).map(([g, li]) => [g, li.filter(([k, sub]) => !q || norm(N[k]).includes(q) || norm(tr(N[k])).includes(q) || norm(sub).includes(q) || norm(tr(sub)).includes(q))]).filter(([, li]) => li.length);
  $('cols').innerHTML = gr.map(([g, li]) => `<div class="pcol"><h4>${tr(g)}</h4>${li.map(([k]) => it(k, l.includes(k) ? ' inl' : '').replace('</button>', `<span class="pin" title="${tr('In deiner Seitenleiste')}"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4h6l-1 5 3 3H7l3-3z"/><path d="M12 12v8"/></svg></span></button>`)).join('')}</div>`).join('');
  $('pleer').style.display = gr.length ? 'none' : 'block';
  binden($('cols'));
}
$('pq').oninput = panelZeichnen;
$('pq').onkeydown = e => {
  if (e.key === 'Escape') { e.preventDefault(); panelAuf(false); }
  if (e.key === 'Enter') { const b = $('cols').querySelector('.it[data-s]'); if (b) oeffnen(b.dataset.s); }
};
document.addEventListener('keydown', e => { if (e.key === 'Escape' && panel) panelAuf(false); });
$('dim').onclick = () => panelAuf(false);
$('pSeite').onclick = () => oeffnen('werkzeuge');
$('pWahl').onclick = () => { panelAuf(false); auf(false); L.ui('seite', 'leiste-waehlen'); };
L.on('side', d => {
  cur = d.inner === 'werkzeuge' ? 'alle' : d.inner || (/^lumen:\/\/app\/start/.test(d.url) ? 'home' : /^lumen:\/\/app\/bibel/.test(d.url) ? 'bibel' : '');
  if (d.messenger) msg = d.messenger;
  if (d.nachr) zahl = d.nachr;
  if (Array.isArray(d.leiste)) leiste = d.leiste;
  if (Array.isArray(d.zuletzt)) zuletzt = d.zuletzt;
  if (d.panel === false && panel) { panel = false; document.body.classList.remove('panel'); }
  const neu = cur + '|' + JSON.stringify([msg, zahl, leiste, zuletzt, panel]);
  if (neu !== zuletztStand) { zuletztStand = neu; zeichnen(); if (panel) panelZeichnen(); }
});
// Neue Nachrichten: Zahl auf Mail-, WhatsApp-, Telegram- und Threema-Symbol (Wunsch 18.12.)
L.on('nachrichten', n => { const neu = JSON.stringify(n.z || {}); if (neu === JSON.stringify(zahl)) return; zahl = n.z || {}; zuletztStand = ''; zeichnen(); });
window.lumenSymNeu = () => { zeichnen(); if (panel) panelZeichnen(); };
window.lumenAlleWerkzeuge = () => panelAuf(true); // für ⌘K und Tastatur
zeichnen();
