// Alle Werkzeuge nach Thema; mit dem Häuschen wählt man, was auf der Startseite steht (bis 10)
// Dazu «Meine Web-Apps»: eigene Web-Apps hinzufügen und entfernen (18.12.)
const L = window.lumen, N = window.LUMEN_NAMEN, TON = window.LUMEN_TON;
const $ = id => document.getElementById(id);
const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const HAUS = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 10.5 12 4l8.5 6.5"/><path d="M5.5 9.5V20h13V9.5"/></svg>';
const TAG = { schutz: '<span class="tag s">Schutzregeln</span>', freigabe: '<span class="tag f">nur mit Freigabe</span>' };
let start = [], msg = [], wa = [], leiste = [];
const NADEL = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4h6l-1 5 3 3H7l3-3z"/><path d="M12 12v8"/></svg>';
const nrm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const tx = x => (window.t ? window.t(x) : x);
function zeichnen() {
  $('zahl').textContent = `Auf der Startseite: ${start.length} von 10`;
  $('zahlL').textContent = `In der Seitenleiste: ${leiste.length}`;
  const q = nrm($('suche').value.trim());
  const gr = window.lumenThemen(msg).map(([g, l]) => [g, l.filter(([k, d]) => !q || [N[k], tx(N[k]), d, tx(d)].some(x => nrm(x).includes(q)))]).filter(([, l]) => l.length || !q);
  if (!gr.some(([g]) => g === 'Meine Web-Apps')) { const i = gr.findIndex(([g]) => g === 'Mail und Chats'); gr.splice(i >= 0 ? i + 1 : Math.min(2, gr.length), 0, ['Meine Web-Apps', []]); }
  $('g').innerHTML = gr.map(([n, l]) => `<div class="grp">${n}</div><div class="grid">` + l.map(([k, d]) => {
    const on = start.includes(k), w = wa.find(x => x.id === k);
    const sub = w ? `${esc(w.host)}${TAG[w.stufe] || ''}<br><button class="weg" data-weg="${k}">Entfernen</button>` : d;
    return `<div class="card" data-k="${k}" role="button" tabindex="0"><span class="tile ${TON[k]}">${window.lumenSvg(k, 24)}</span><div><b>${esc(N[k])}</b><small>${sub}</small></div>` +
      `<button class="star${on ? ' on' : ''}" data-f="${k}" title="${on ? 'Von der Startseite nehmen' : 'Auf die Startseite'}">${HAUS}</button>` +
      `<button class="pin${leiste.includes(k) ? ' on' : ''}" data-p="${k}" title="${leiste.includes(k) ? 'Aus der Seitenleiste nehmen' : 'In die Seitenleiste'}">${NADEL}</button></div>`;
  }).join('') + (n === 'Meine Web-Apps' && !q ? '<div class="card add" id="neu" role="button" tabindex="0"><span class="tile gold" style="font:400 26px Nunito,sans-serif">+</span><div><b>Web-App hinzufügen</b><small>Jede Seite mit Web-Version</small></div></div>' : '') + '</div>').join('');
  for (const c of document.querySelectorAll('.card[data-k]')) { c.onclick = () => L.ui('seite', c.dataset.k); c.oncontextmenu = e => { e.preventDefault(); L.leiste('menu', c.dataset.k); }; }
  for (const p of document.querySelectorAll('.pin')) p.onclick = async e => {
    e.stopPropagation(); const k = p.dataset.p;
    leiste = await L.leiste(leiste.includes(k) ? 'weg' : 'dazu', k) || leiste; zeichnen();
  };
  if ($('neu')) $('neu').onclick = () => oeffnen();
  for (const b of document.querySelectorAll('.weg')) b.onclick = async e => {
    e.stopPropagation();
    if (b.dataset.sicher !== '1') { b.dataset.sicher = '1'; b.textContent = 'Wirklich entfernen?'; return; }
    await L.werkzeuge('webappWeg', b.dataset.weg); location.replace('werkzeuge.html');
  };
  for (const s of document.querySelectorAll('.star')) s.onclick = async e => {
    e.stopPropagation();
    const k = s.dataset.f, m = $('msg');
    m.textContent = '';
    if (start.includes(k)) start = start.filter(x => x !== k);
    else if (start.length >= 10) { m.textContent = 'Auf der Startseite haben höchstens 10 Symbole Platz. Nimm zuerst eines weg.'; return; }
    else start = start.concat(k);
    start = await L.werkzeuge('setzen', start) || start; zeichnen();
  };
}

// ---------- Fenster «Web-App hinzufügen» ----------
document.documentElement.append($('dim')); // ausserhalb von body: body hat eine Einblend-Animation, die position:fixed verschiebt
const FARBEN = ['gold', 'sonne', 'rot', 'salbei', 'blau', 'lila', 'terra', 'navy'];
let ton = 'navy', gewaehltK = '', nameSelbst = false, pruefT = null, pruefNr = 0, ok = false;
$('farben').innerHTML = FARBEN.map(f => `<i class="${f}${f === ton ? ' sel' : ''}" data-t="${f}" title="Farbe"></i>`).join('');
for (const i of document.querySelectorAll('#farben i')) i.onclick = () => { ton = i.dataset.t; for (const x of document.querySelectorAll('#farben i')) x.classList.toggle('sel', x === i); vorschau(); };
function vorschau() { const v = $('vorschau'); v.className = 'tile ' + ton; v.textContent = ($('wName').value.trim()[0] || '?').toUpperCase(); }
function note(text, art) { const n = $('wNote'); n.className = 'note ' + (art || ''); n.textContent = text; n.classList.toggle('hidden', !text); }
async function pruefen() {
  const nr = ++pruefNr, url = $('wUrl').value.trim();
  ok = false; $('wOk').disabled = true;
  if (!url) return note('');
  const r = await L.werkzeuge('webappPruefen', url);
  if (nr !== pruefNr || !r) return;
  if (r.leer) return note('Bitte eine Adresse wie notion.so eingeben.', 'err');
  if (!r.ok) return note(r.fehler, 'err');
  if (!nameSelbst) { $('wName').value = r.name || ''; vorschau(); }
  note((r.stufe === 'schutz' ? `${r.name} bekommt Schutzregeln. ` : '') + r.text, r.stufe);
  ok = true; $('wOk').disabled = false;
}
$('wUrl').oninput = () => { gewaehltK = ''; clearTimeout(pruefT); pruefT = setTimeout(pruefen, 350); };
$('wName').oninput = () => { nameSelbst = !!$('wName').value.trim(); vorschau(); };
$('wUrl').onkeydown = $('wName').onkeydown = e => { if (e.key === 'Enter' && ok) hinzu(); if (e.key === 'Escape') zu(); };
function oeffnen(url, name) {
  $('dim').classList.remove('hidden'); nameSelbst = false; gewaehltK = '';
  $('wUrl').value = url || ''; $('wName').value = name || ''; vorschau(); note(''); ok = false; $('wOk').disabled = true; $('wOk').textContent = 'Hinzufügen';
  if (url) pruefen();
  $('wUrl').focus();
}
function zu() { $('dim').classList.add('hidden'); if (location.hash) history.replaceState(null, '', 'werkzeuge.html'); }
$('wAb').onclick = zu;
$('dim').onclick = e => { if (e.target === $('dim')) zu(); };
async function hinzu() {
  if (!ok) return;
  $('wOk').disabled = true; $('wOk').textContent = 'Symbol wird geholt …';
  const r = await L.werkzeuge('webappNeu', { k: gewaehltK || undefined, url: $('wUrl').value.trim(), name: $('wName').value.trim(), ton });
  if (!r || !r.ok) { $('wOk').disabled = false; $('wOk').textContent = 'Hinzufügen'; return note((r && r.fehler) || 'Hinzufügen ging nicht.', 'err'); }
  location.replace('werkzeuge.html');
}
$('wOk').onclick = hinzu;

window.lumenSymNeu = () => zeichnen();
$('suche').oninput = () => zeichnen();
Promise.all([L.werkzeuge('start'), L.werkzeuge('messenger'), L.werkzeuge('webapps'), L.werkzeuge('beliebt'), L.leiste('get')]).then(([f, m, w, b, ls]) => {
  start = f || []; msg = m || []; wa = w || []; leiste = (ls && ls.leiste) || []; zeichnen();
  if (location.hash === '#leiste') { // «Seitenleiste wählen …»
    const h = document.createElement('div'); h.className = 'leistehin';
    h.textContent = tx('Tippe bei jedem Werkzeug auf die Nadel: dann steht es links in deiner Seitenleiste. Alles andere findest du unter «Alle Werkzeuge».');
    $('msg').after(h);
  }
  const bl = (b || []).filter(x => !x.da && !x.gruppe);
  const ms = (b || []).filter(x => x.gruppe === 'Microsoft 365' && !x.da);
  $('chips').innerHTML = bl.map((x, i) => `<button class="chip" data-i="${i}">${esc(x.name)}${TAG[x.stufe] || ''}</button>`).join('') +
    (ms.length ? `<button class="chip" id="msAlle">Microsoft 365 <span class="tag s" style="background:#e0eaf3;color:#3f6690">${ms.length} Apps</span></button>` : '') || '<span class="klein">Alle schon hinzugefügt.</span>';
  for (const c of document.querySelectorAll('.chip[data-i]')) c.onclick = () => { const x = bl[+c.dataset.i]; gewaehltK = x.k; nameSelbst = false; $('wUrl').value = x.url.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, ''); $('wName').value = x.name; vorschau(); pruefen(); };
  if ($('msAlle')) $('msAlle').onclick = async () => {
    $('msAlle').disabled = true; $('msAlle').textContent = 'Microsoft 365 wird hinzugefügt …';
    const r = await L.werkzeuge('paket', 'Microsoft 365');
    if (r && r.ok) location.replace('werkzeuge.html'); else { $('msAlle').textContent = 'Ging nicht'; }
  };
  if (location.hash === '#neu') oeffnen();
  window.addEventListener('hashchange', () => { if (location.hash === '#neu') oeffnen(); });
});
