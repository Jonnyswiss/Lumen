const $ = id => document.getElementById(id);
const P = (c, a) => window.lumen.programm(c, a);
const datum = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('de-CH', { day: 'numeric', month: 'long', year: 'numeric' }); };
let stand = null;

function show(id) { for (const x of ['wahl', 'aktiv', 'fertig']) $(x).classList.toggle('hidden', x !== id); }

async function liste() {
  const L = await P('liste'), box = $('liste'); box.innerHTML = '';
  for (const p of L) {
    const c = document.createElement('div'); c.className = 'card wahl';
    const h = document.createElement('h2'); h.textContent = p.titel;
    const u = document.createElement('div'); u.className = 'unt'; u.textContent = p.untertitel;
    const t = document.createElement('p'); t.textContent = p.text;
    const k = document.createElement('div'); k.className = 'knopfe';
    const b1 = document.createElement('button'); b1.textContent = 'Heute beginnen'; b1.onclick = async () => { await P('beginnen', { id: p.id }); laden(); };
    const b2 = document.createElement('button'); b2.className = 'sec'; b2.textContent = 'Morgen beginnen'; b2.onclick = async () => { await P('beginnen', { id: p.id, morgen: true }); laden(); };
    const b3 = document.createElement('button'); b3.className = 'sec'; b3.textContent = 'Ich bin schon weiter';
    const ein = document.createElement('span'); ein.className = 'hidden'; ein.innerHTML = 'Heute ist Tag <input type="number" min="1" style="width:70px"> ';
    const ok = document.createElement('button'); ok.textContent = 'Einsteigen'; ein.append(ok);
    b3.onclick = () => { ein.classList.remove('hidden'); ein.querySelector('input').max = p.tage; ein.querySelector('input').focus(); };
    ok.onclick = async () => { const n = parseInt(ein.querySelector('input').value, 10); if (!(n >= 1 && n <= p.tage)) return; await P('beginnen', { id: p.id, tag: n }); laden(); };
    k.append(b1, b2, b3, ein); c.append(h, u, t, k); box.append(c);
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
  $('uZeit').textContent = `vom ${datum(s.start)} bis ${ende.toLocaleDateString('de-CH', { day: 'numeric', month: 'long', year: 'numeric' })}`;
  $('uZahl').textContent = `${s.erledigt} von ${s.len} Tagen bewusst gelebt`;
}

async function laden() {
  const s = stand = await P('stand');
  if (!s || !s.aktiv) { show('wahl'); return liste(); }
  if (s.n > s.len) return urkunde(s);
  show('aktiv');
  $('aLab').textContent = s.titel + (s.abschnitt ? ' · ' + s.abschnitt : '');
  $('aTag').textContent = s.n < 1 ? 'Beginnt morgen' : `Tag ${s.n} von ${s.len}`;
  $('aStand').textContent = `${s.erledigt} Tage abgeschlossen`;
  $('aBar').style.width = Math.max(0, Math.min(100, 100 * s.n / s.len)) + '%';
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
    $('hGut').textContent = s.n === s.len ? 'Geschafft! Morgen wartet deine Urkunde.' : `Gut gemacht. Morgen öffnet sich Tag ${s.n + 1}.`;
  }
  weg(s);
}

$('hAufCb').onchange = () => P('aufgabe', $('hAufCb').checked);
$('hTb').onclick = () => P('tagebuch');
$('hFertig').onclick = async () => { await P('erledigt'); laden(); };
$('beenden').onclick = () => $('best').classList.remove('hidden');
$('bestNein').onclick = () => $('best').classList.add('hidden');
$('bestJa').onclick = async () => { await P('beenden'); $('best').classList.add('hidden'); laden(); };
$('uDruck').onclick = () => window.print();
$('uNeu').onclick = async () => { await P('beenden'); laden(); };
laden();

$('tagAnders').onclick = () => { $('tagBox').classList.remove('hidden'); $('tagNr').max = stand ? stand.len : 90; $('tagNr').value = stand && stand.n > 0 ? stand.n : 1; $('tagNr').focus(); };
$('tagOk').onclick = async () => { const n = parseInt($('tagNr').value, 10); if (!(n >= 1 && n <= (stand ? stand.len : 90))) return; await P('tagSetzen', n); $('tagBox').classList.add('hidden'); laden(); };

// Weg durchs Kirchenjahr (z. B. Advent): erscheint von selbst in seiner Zeit
P('zeitweg').then(k => {
  if (!k || !k.tag) return;
  const t = k.tag; $('zw').classList.remove('hidden');
  $('zwLab').textContent = `${k.titel} · Tag ${k.n} von ${k.len}`;
  $('zwTitel').textContent = t.t; $('zwVers').textContent = t.v[0]; $('zwRef').textContent = t.v[1];
  $('zwImp').textContent = t.i; $('zwAuf').textContent = t.a; $('zwFrage').textContent = t.f; $('zwGebet').textContent = t.g;
  $('zwDone').checked = k.erledigt; $('zwDone').onchange = () => P('zeitwegErledigt', $('zwDone').checked);
});
