const $ = id => document.getElementById(id);
const P = (c, a) => window.lumen.programm(c, a);
const datum = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { day: 'numeric', month: 'long', year: 'numeric' }); };
let stand = null, sel = decodeURIComponent(location.hash.slice(1)) || null, neuWahl = false;

function show(id) { for (const x of ['wahl', 'aktiv', 'fertig']) $(x).classList.toggle('hidden', x !== id); }

async function liste() {
  const L = await P('liste'), box = $('liste'); box.innerHTML = '';
  for (const p of L) {
    if (p.laeuft) { const c = document.createElement('div'); c.className = 'card wahl'; c.innerHTML = '<div class="knopfe" style="align-items:center"><h2 style="margin:0;flex:1"></h2><span class="laeuft">Läuft schon</span><button class="sec">Ansehen</button></div>'; c.querySelector('h2').textContent = p.titel; c.querySelector('button').onclick = () => { sel = p.id; neuWahl = false; laden(); }; box.append(c); continue; }
    const c = document.createElement('div'); c.className = 'card wahl';
    const h = document.createElement('h2'); h.textContent = p.titel;
    const u = document.createElement('div'); u.className = 'unt'; u.textContent = p.untertitel;
    const t = document.createElement('p'); t.textContent = p.text;
    const k = document.createElement('div'); k.className = 'knopfe';
    const b1 = document.createElement('button'); b1.textContent = p.saison ? 'Mitgehen' : 'Heute beginnen'; b1.onclick = async () => { await P('beginnen', { id: p.id }); sel = p.id; neuWahl = false; laden(); };
    const b2 = document.createElement('button'); b2.className = 'sec'; b2.textContent = 'Morgen beginnen'; b2.onclick = async () => { await P('beginnen', { id: p.id, morgen: true }); sel = p.id; neuWahl = false; laden(); };
    const b3 = document.createElement('button'); b3.className = 'sec'; b3.textContent = 'Ich bin schon weiter';
    const ein = document.createElement('span'); ein.className = 'hidden'; ein.innerHTML = 'Heute ist Tag <input type="number" min="1" style="width:70px"> ';
    const ok = document.createElement('button'); ok.textContent = 'Einsteigen'; ein.append(ok);
    b3.onclick = () => { ein.classList.remove('hidden'); ein.querySelector('input').max = p.tage; ein.querySelector('input').focus(); };
    ok.onclick = async () => { const n = parseInt(ein.querySelector('input').value, 10); if (!(n >= 1 && n <= p.tage)) return; await P('beginnen', { id: p.id, tag: n }); sel = p.id; neuWahl = false; laden(); };
    if (p.saison) k.append(b1); else k.append(b1, b2, b3, ein); c.append(h, u, t, k); box.append(c);
  }
}

function weg(s) {
  const w = $('weg'); w.innerHTML = '';
  for (const t of s.tage) {
    const i = document.createElement('i'); i.textContent = t.n;
    if (t.done) i.className = 'd'; else if (t.ausgelassen) i.className = 'x'; else if (t.vorbei) i.className = 'm';
    if (t.n === s.n) i.classList.add('h');
    i.title = t.titel ? `Tag ${t.n}: ${t.titel}` + (t.ausgelassen && !t.done ? ' (vor deinem Einstieg)' : t.vorbei && !t.done ? ' (verpasst)' : '') : `Tag ${t.n} öffnet sich an seinem Tag`;
    w.append(i);
  }
}

function urkunde(s) {
  show('fertig');
  $('uTitel').textContent = s.titel;
  const e = s.start.split('-').map(Number), ende = new Date(e[0], e[1] - 1, e[2] + s.len - 1);
  $('uZeit').textContent = `vom ${datum(s.start)} bis ${ende.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { day: 'numeric', month: 'long', year: 'numeric' })}`;
  $('uZahl').textContent = `${s.erledigt} von ${s.len} Tagen bewusst gelebt`;
}

function tabs(L) {
  const t = $('tabs'); t.innerHTML = ''; t.classList.toggle('hidden', !L.length);
  for (const p of L) {
    const b = document.createElement('button'); b.className = !neuWahl && p.id === sel ? 'an' : '';
    const i = document.createElement('i'); if (p.erledigt || p.fertig) i.className = 'ok';
    b.append(i, document.createTextNode(p.titel + (p.n && !p.fertig ? ' · Tag ' + p.n : p.fertig ? ' · geschafft' : p.bald ? ' · ab morgen' : '')));
    b.onclick = () => { sel = p.id; neuWahl = false; laden(); }; t.append(b);
  }
  const n = document.createElement('button'); n.className = 'neu' + (neuWahl ? ' an' : ''); n.textContent = '+ Weiteren Plan beginnen';
  n.onclick = () => { neuWahl = true; laden(); }; t.append(n);
}

async function laden() {
  const L = await P('plaene') || [];
  if (!L.find(p => p.id === sel)) sel = (L.find(p => !p.erledigt && !p.bald && !p.fertig) || L[0] || {}).id || null;
  tabs(L);
  if (!sel || neuWahl) { show('wahl'); $('wahlH').textContent = L.length ? 'Weiteren Plan beginnen' : 'Mein Plan'; return liste(); }
  const s = stand = await P('stand', sel);
  if (!s || !s.aktiv) { show('wahl'); return liste(); }
  if (s.n > s.len) return urkunde(s);
  show('aktiv');
  $('aLab').textContent = s.titel + (s.abschnitt ? ' · ' + s.abschnitt : '');
  $('aTag').textContent = s.n < 1 ? 'Beginnt morgen' : `Tag ${s.n} von ${s.len}`;
  $('aStand').textContent = `${s.erledigt} Tage abgeschlossen`;
  $('aBar').style.width = Math.max(0, Math.min(100, 100 * s.n / s.len)) + '%';
  $('tagAnders').parentElement.classList.toggle('hidden', !!s.saison);
  $('beenden').textContent = s.saison ? 'Diesen Weg für dieses Jahr beenden' : 'Plan beenden';
  $('heute').classList.toggle('hidden', !s.heute); $('morgen').classList.toggle('hidden', !!s.heute);
  if (s.heute) {
    const h = s.heute;
    $('hAbschnitt').textContent = 'Heute · Tag ' + s.n;
    $('hTitel').textContent = h.t; $('hVers').textContent = h.v[0]; $('hRef').textContent = h.v[1];
    $('hImp').textContent = h.i; $('hAuf').textContent = h.a; $('hFrage').textContent = h.f; $('hGebet').textContent = h.g;
    $('hAufCb').checked = s.aufgabe;
    const done = s.tage[s.n - 1].done;
    $('hFertig').parentElement.classList.toggle('hidden', done);
    $('hGut').classList.toggle('hidden', !done);
    $('hGut').textContent = s.n === s.len ? (s.saison ? 'Gesegnete Festtage!' : 'Geschafft! Morgen wartet deine Urkunde.') : `Gut gemacht. Morgen öffnet sich Tag ${s.n + 1}.`;
  }
  weg(s);
}

$('hAufCb').onchange = () => P('aufgabe', { id: sel, wert: $('hAufCb').checked });
$('hTb').onclick = () => P('tagebuch');
$('hFertig').onclick = async () => { await P('erledigt', sel); laden(); };
$('beenden').onclick = () => $('best').classList.remove('hidden');
$('bestNein').onclick = () => $('best').classList.add('hidden');
$('bestJa').onclick = async () => { await P('beenden', sel); sel = null; $('best').classList.add('hidden'); laden(); };
$('uDruck').onclick = () => window.print();
$('uNeu').onclick = async () => { await P('beenden', sel); sel = null; neuWahl = true; laden(); };
laden();

$('tagAnders').onclick = () => { $('tagBox').classList.remove('hidden'); $('tagNr').max = stand ? stand.len : 90; $('tagNr').value = stand && stand.n > 0 ? stand.n : 1; $('tagNr').focus(); };
$('tagOk').onclick = async () => { const n = parseInt($('tagNr').value, 10); if (!(n >= 1 && n <= (stand ? stand.len : 90))) return; await P('tagSetzen', { id: sel, tag: n }); $('tagBox').classList.add('hidden'); laden(); };


document.querySelectorAll('.zumKurs').forEach(a => a.onclick = () => window.lumen.ui('seite', 'kurs'));
document.querySelectorAll('.zuAnlauf').forEach(a => a.onclick = () => window.lumen.ui('seite', 'anlaufstellen'));
