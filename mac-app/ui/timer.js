const $ = id => document.getElementById(id);
const T = (c, a) => window.lumen.timer(c, a);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const VORL = [
  { titel: 'Lernen', arbeit: 25, pause: 5, runden: 4, text: '4 × 25 Min. mit 5 Min. Pause', sperre: true },
  { titel: 'Konzentriert arbeiten', arbeit: 50, pause: 10, runden: 2, text: '2 × 50 Min. mit 10 Min. Pause', sperre: true },
  { titel: 'Gebet', arbeit: 10, text: '10 Minuten Stille' },
  { titel: 'Rosenkranz', arbeit: 20, text: '20 Minuten' },
  { titel: 'Pause', arbeit: 15, text: '15 Minuten abschalten' },
  { titel: 'Bewegung', arbeit: 30, text: '30 Minuten draussen' }
];
const TAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], ORD = [1, 2, 3, 4, 5, 6, 0];
let stand = null, delta = 0, wecker = [], timerTon = 'dreiklang';
const mmss = ms => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };

function zeige(s) {
  stand = s; delta = s.jetzt - Date.now();
  const l = s.laeuft; $('lauf').classList.toggle('hidden', !l);
  if (l) {
    $('lTitel').textContent = l.titel;
    $('lRunde').textContent = l.runden > 1 ? `Runde ${l.runde} von ${l.runden}` : 'Läuft';
    $('phase').textContent = l.phase === 'pause' ? 'Pause' : (l.sperre ? 'Ablenkungen gesperrt' : 'läuft');
    $('lInfo').textContent = l.phase === 'pause' ? 'Steh auf, trink etwas, schau in die Ferne.' : `Endet um ${new Date(l.ende).toTimeString().slice(0, 5)} Uhr.`;
  }
  wecker = s.wecker.map(w => ({ ...w })); zeichneWecker(); timerTon = s.timerTon || 'dreiklang'; zeichneTimerTon(); tick();
}
function tick() {
  const l = stand && stand.laeuft; if (!l) return;
  const now = Date.now() + delta, rest = l.ende - now, tot = l.ende - l.start;
  $('rest').textContent = mmss(rest);
  $('rg').style.strokeDashoffset = 527.8 * (1 - Math.max(0, Math.min(1, rest / tot)));
  document.title = mmss(rest) + ' · ' + l.titel;
}
setInterval(tick, 1000);
window.lumen.on('timer', zeige);

function start(v) { T('start', { ...v, sperre: v.sperre != null ? (v.sperre && $('sperre').checked) : $('sperre').checked }).then(zeige); }
// Vorlagen je Ausrichtung: Rosenkranz nur katholisch, «Gebet» heisst ohne Konfession «Stille»
function vorlagen() {
  const ar = window.lumenAusrichtung || 'katholisch'; $('vorl').textContent = '';
  for (const v0 of VORL) {
    if (v0.titel === 'Rosenkranz' && ar !== 'katholisch') continue;
    const v = v0.titel === 'Gebet' && ar === 'ohne' ? { ...v0, titel: 'Stille' } : v0;
    const b = el('button'); b.append(el('b', '', v.titel), document.createTextNode(v.text)); b.onclick = () => start(v); $('vorl').append(b);
  }
}
vorlagen(); document.addEventListener('lumen-ausrichtung', vorlagen);
$('eGo').onclick = () => start({ titel: $('eT').value, arbeit: +$('eA').value, pause: +$('eP').value, runden: +$('eR').value });
$('plus').onclick = () => T('plus').then(zeige);
$('stopp').onclick = () => {
  const l = stand && stand.laeuft;
  if (!l || !l.sperre || l.phase !== 'arbeit') return T('stopp').then(zeige);
  // Bedenkzeit wie bei Fokuszeiten
  let n = 30; $('stopp').disabled = true; $('warte').classList.remove('hidden');
  const iv = setInterval(() => { n--; $('warte').textContent = `Atme kurz durch. Beenden ist in ${n} Sekunden möglich.`; if (n <= 0) { clearInterval(iv); $('warte').textContent = 'Wenn du wirklich aufhören willst, tippe nochmals auf Beenden.'; $('stopp').disabled = false; $('stopp').onclick = () => T('stopp').then(s => { location.reload(); }); } }, 1000);
  $('warte').textContent = `Atme kurz durch. Beenden ist in ${n} Sekunden möglich.`;
};

function speichern() { T('wecker', wecker); }
// Tonwahl mit Probehören (Wunsch 19.12.: verschiedene Töne für den Wecker). Die Töne stehen in klaenge.js.
let probe = null;
function anhoeren(id) { if (probe) probe.stopp(); probe = window.LumenKlaenge.spiele(id, 1); }
function tonwahl(box, wert, aendern) {
  box.textContent = ''; box.append(document.createTextNode('Ton'));
  const s = el('select'); s.setAttribute('aria-label', 'Ton');
  for (const k of window.LumenKlaenge.liste) { const o = el('option', '', k.name); o.value = k.id; s.append(o); }
  s.value = window.LumenKlaenge.gibt(wert) ? wert : 'dreiklang';
  s.onchange = () => { aendern(s.value); anhoeren(s.value); };
  const h = el('button', 'hoer', 'Anhören'); h.onclick = () => anhoeren(s.value);
  box.append(s, h);
}
function zeichneTimerTon() {
  const box = $('timerTon'); if (box.childNodes.length) { box.querySelector('select').value = timerTon; return; }
  tonwahl(box, timerTon, id => { timerTon = id; T('timerTon', id); });
  box.firstChild.textContent = 'Ton am Ende';
}
function zeichneWecker() {
  const box = $('wecker'); box.innerHTML = '';
  if (!wecker.length) box.append(el('p', 'small', 'Noch kein Wecker.'));
  wecker.forEach((w, i) => {
    const r = el('div', 'wk');
    const sw = el('input', 'sw'); sw.type = 'checkbox'; sw.checked = w.an; sw.onchange = () => { w.an = sw.checked; speichern(); };
    const z = el('input'); z.type = 'time'; z.value = w.zeit; z.onchange = () => { w.zeit = z.value; w.an = true; sw.checked = true; speichern(); };
    const t = el('input', 't'); t.type = 'text'; t.placeholder = 'z. B. Angelus, Aufstehen'; t.value = w.titel; t.onchange = () => { w.titel = t.value; speichern(); };
    const tg = el('div', 'tage');
    for (const d of ORD) { const b = el('button', w.tage.includes(d) ? 'on' : '', TAGE[d]); b.onclick = () => { w.tage = w.tage.includes(d) ? w.tage.filter(x => x !== d) : [...w.tage, d]; b.classList.toggle('on'); speichern(); }; tg.append(b); }
    const x = el('button', 'x', '×'); x.title = 'Löschen'; x.onclick = () => { wecker.splice(i, 1); speichern(); zeichneWecker(); };
    const tw = el('div', 'tonwahl'); tonwahl(tw, w.ton, id => { w.ton = id; speichern(); });
    r.append(sw, z, t, tg, x, tw); box.append(r);
  });
}
$('wNeu').onclick = () => { wecker.push({ id: String(Date.now()), zeit: '07:00', titel: '', tage: [1, 2, 3, 4, 5], an: true, ton: 'dreiklang' }); speichern(); zeichneWecker(); };
T('stand').then(zeige);

document.getElementById('zuFokus').onclick = e => { e.preventDefault(); window.lumen.ui('seite', 'fokuszeiten'); };
