const k = window.lumen;
const $ = id => document.getElementById(id);
// ---------- Notfall und Fokus ----------
let tmr = null, fState = {};
function showOverlay(d) {
  const on = !!(d && d.mode);
  $('ov').classList.toggle('hidden', !on);
  if (!on) { clearInterval(tmr); $('sosMove').textContent = ''; $('sosWissen').textContent = ''; return; }
  $('ovSos').classList.toggle('hidden', d.mode !== 'sos');
  $('ovFocus').classList.toggle('hidden', d.mode !== 'focus');
  if (d.mode === 'sos') {
    $('sosContact').textContent = d.contact ? `Schreib oder ruf jetzt ${d.contact} an. Ein ehrliches Wort nimmt der Versuchung die Kraft.` : 'Melde dich bei deiner Vertrauensperson. Ein ehrliches Wort nimmt der Versuchung die Kraft.';
    setupSosNote(a => k.ui('sosNote', a), d);
    setupAlternatives(a => k.ui('sosNote', a), d.alternativen || [], d.alternative);
    if (!$('sosWissen').childElementCount) { const m = lumenMotivation('drang', Math.floor(Math.random() * 1000)); const w = $('sosWissen'); w.innerHTML = '<div class="q">Gut zu wissen</div><b></b><p></p><small></small>'; w.querySelector('b').textContent = m.h; w.querySelector('p').textContent = m.t; w.querySelector('small').textContent = m.q; }
    if (!$('sosMove').childElementCount) lumenMoveBox($('sosMove'), m => k.ui('move', m), 'notfall');
    window.sosChanged = sel => lumenPlans(d.plaene || [], sel); sosChanged(sosSel);
    lumenWave(a => k.ui('sosNote', a), () => sosSel.drang);
    $('sosWhy').textContent = d.why || 'Trage dein Warum im Tagebuch unter ⚙︎ ein.';
    clearInterval(tmr);
    const tick = () => {
      const left = Math.max(0, Math.ceil(((d.until || 0) - Date.now()) / 1000));
      $('tmr').textContent = left ? String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0') : '✓';
      $('sosWon').disabled = left > 0;
      $('tmrTxt').textContent = left ? 'Der Browser bleibt gesperrt, bis die Zeit um ist. Nutze sie für die Schritte unten.' : 'Geschafft. Gott sei Dank! Du kannst jetzt weitermachen.';
      if (!left) clearInterval(tmr);
    };
    tick(); tmr = setInterval(tick, 1000);
  } else {
    fState = { hilft: null, next: '', info: d };
    $('fTitle').textContent = d.kind === 'long' ? 'Zeit für eine kurze Pause' : 'Kurz innehalten';
    $('fSub').textContent = d.kind === 'long'
      ? `Du surfst seit ${d.minutes} Minuten am Stück. Bevor es weitergeht, ein paar ehrliche Fragen.`
      : `Du bist seit ${d.minutes} Minuten auf Seiten wie ${d.host || 'Nachrichten oder Videos'}. Ist das gerade wirklich wichtig?`;
    $('fQ').classList.remove('hidden'); $('fCalm').classList.add('hidden');
    lumenMoveBox($('fMove'), m => k.ui('move', m), 'fokus');
    $('fZiel').value = ''; $('fNext').value = '';
    document.querySelectorAll('.opt').forEach(b => b.classList.remove('on'));
    const box = $('fTasks'); box.innerHTML = '';
    for (const t of d.tasks || []) {
      const b = document.createElement('button'); b.textContent = t;
      b.onclick = () => { box.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); $('fNext').value = t; checkF(); };
      box.append(b);
    }
    checkF(); setTimeout(() => $('fZiel').focus(), 50);
  }
}
function checkF() {
  const ok = $('fZiel').value.trim().length >= 3 && fState.hilft !== null && $('fNext').value.trim().length >= 2;
  $('fGo').disabled = !ok; $('fHint').textContent = ok ? '' : 'Beantworte alle drei Fragen.';
}
$('fZiel').oninput = checkF; $('fNext').oninput = () => { $('fTasks').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.textContent === $('fNext').value)); checkF(); };
document.querySelectorAll('.opt').forEach(b => b.onclick = () => { document.querySelectorAll('.opt').forEach(x => x.classList.remove('on')); b.classList.add('on'); fState.hilft = b.dataset.h === '1'; checkF(); });
$('fGo').onclick = () => {
  $('fQ').classList.add('hidden'); $('fCalm').classList.remove('hidden');
  const w = lumenWord(); const q = $('fWord'); q.textContent = '„' + w.text + '“'; const c = document.createElement('cite'); c.textContent = w.ref; q.append(c);
  $('fMine').textContent = 'Dein nächster Schritt: ' + $('fNext').value.trim();
  $('fCont').classList.toggle('hidden', !fState.hilft);
  $('fBack').textContent = fState.info.kind === 'long' && fState.hilft ? 'Pause gemacht, weiter' : 'Zurück zum Fokus';
  let n = 20; $('fBack').disabled = true; $('fCont').disabled = true; $('fWait').textContent = `Noch ${n} Sekunden Stille …`;
  clearInterval(tmr);
  tmr = setInterval(() => { n--; $('fWait').textContent = n > 0 ? `Noch ${n} Sekunden Stille …` : ''; if (n <= 0) { clearInterval(tmr); $('fBack').disabled = false; $('fCont').disabled = false; } }, 1000);
};
const done = action => k.ui('focusDone', { ziel: $('fZiel').value, hilft: fState.hilft, next: $('fNext').value, action });
$('fBack').onclick = () => done(fState.info.kind === 'long' && fState.hilft ? 'continue' : 'close');
$('fCont').onclick = () => done('continue');
$('sosBtn').onclick = () => k.ui('sos');
$('sosWon').onclick = () => k.ui('sosWon');
document.querySelectorAll('[data-ui]').forEach(b => b.onclick = () => k.ui(b.dataset.ui));
k.on('overlay', showOverlay);
k.ui('state').then(st => { if (st.overlay) showOverlay(st.overlay); });

// ---------- Notiz im Notfall (wird ins Tagebuch geschrieben) ----------
const FEELINGS = ['müde', 'gelangweilt', 'einsam', 'gestresst', 'überfordert', 'traurig', 'wütend', 'ängstlich', 'leer', 'unruhig', 'abgelehnt', 'unzufrieden'];
const TRIGGERS = ['Allein am Abend', 'Im Bett mit Handy', 'Nichts zu tun', 'Etwas gesehen', 'Social Media', 'Streit', 'Misserfolg', 'Arbeit, Druck', 'Wenig Schlaf', 'Gedanken, Fantasie', 'Alkohol'];
let sosSel = { gefuehle: [], ausloeser: [], drang: 0 }, sosT = null;
function setupSosNote(send, d) {
  sosSel = { gefuehle: (d.gefuehle || []).slice(), ausloeser: (d.ausloeser || []).slice(), drang: d.drang || 0 };
  const push = () => { clearTimeout(sosT); $('sosSaved').textContent = '…'; sosT = setTimeout(async () => { await send({ gedanken: $('sosNote').value, ...sosSel }); $('sosSaved').textContent = 'Im Tagebuch gespeichert ✓'; }, 400); };
  const chips = (id, list, key) => {
    const box = $(id); box.innerHTML = '';
    for (const t of list) {
      const b = document.createElement('button'); b.textContent = t; if (sosSel[key].includes(t)) b.className = 'on';
      b.onclick = () => { const a = sosSel[key], i = a.indexOf(t); if (i >= 0) a.splice(i, 1); else a.push(t); b.classList.toggle('on', i < 0); push(); if (window.sosChanged) sosChanged(sosSel); };
      box.append(b);
    }
  };
  chips('sosFeel', FEELINGS, 'gefuehle'); chips('sosTrig', TRIGGERS, 'ausloeser');
  const dr = $('sosDrang'); dr.innerHTML = '';
  const showD = () => { $('sosDrangV').textContent = sosSel.drang ? sosSel.drang + ' von 10' : '–'; dr.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', i < sosSel.drang)); };
  for (let i = 1; i <= 10; i++) { const b = document.createElement('button'); b.textContent = i; b.onclick = () => { sosSel.drang = sosSel.drang === i ? 0 : i; showD(); push(); }; dr.append(b); }
  showD();
  $('sosNote').value = d.gedanken || '';
  $('sosNote').oninput = push;
}

function setupAlternatives(send, list, chosen) {
  const box = $('sosAlt'); box.innerHTML = '';
  for (const t of list) {
    const b = document.createElement('button'); b.textContent = t; if (t === chosen) b.className = 'on';
    b.onclick = () => { box.querySelectorAll('button').forEach(x => x.classList.remove('on')); b.classList.add('on'); send({ alternative: t }); };
    box.append(b);
  }
}

k.on('risk', r => { $('risk').classList.toggle('hidden', !r); $('sosBtn').classList.toggle('pulse', !!(r && r.active)); });

// ---------- Aufräumen (19.12.): «…»-Menü, Profilbild, Downloads nur während des Ladens, Timer auf jedem Tab ----------
$('mehrBtn').onclick = () => k.ui('mehrMenu');
$('profilBtn').onclick = () => k.ui('profilMenu');
function profilZeigen(p) {
  const b = $('profilBild'); if (!b || !p) return;
  if (p.foto) { b.style.backgroundImage = `url("${p.foto}")`; b.textContent = ''; }
  else { b.style.backgroundImage = ''; b.textContent = (String(p.name || '').trim()[0] || '').toUpperCase(); if (!b.textContent) b.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/></svg>'; }
}
k.ui('profilbild').then(profilZeigen).catch(() => {});
if (k.on) { k.on('profilbild', profilZeigen); k.on('look-changed', () => k.ui('profilbild').then(profilZeigen).catch(() => {})); }
let dlBisT = null;
if (k.on) k.on('downloads', list => {
  const laeuft = (list || []).some(d => !d.done && (d.state === 'Lädt …' || d.freigabe));
  const b = $('dl');
  if (laeuft) { clearTimeout(dlBisT); dlBisT = null; b.classList.add('laedt'); }
  else if (b.classList.contains('laedt') && !dlBisT) dlBisT = setTimeout(() => { b.classList.remove('laedt'); dlBisT = null; }, 30000); // nach dem Laden noch kurz sichtbar
});
// Timer: kleine Anzeige mit Restzeit, Klick öffnet den Timer
let tmL = null, tmDiff = 0, tmI = null;
function tmZeigen() {
  const b = $('tmBtn');
  if (!tmL || !tmL.ende) { b.classList.add('hidden'); clearInterval(tmI); tmI = null; return; }
  const rest = Math.max(0, Math.round((tmL.ende - (Date.now() + tmDiff)) / 1000));
  const mm = Math.floor(rest / 60), ss = String(rest % 60).padStart(2, '0');
  const h = Math.floor(mm / 60), zeit = h ? `${h}:${String(mm % 60).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
  b.textContent = '⏱ ' + zeit + (tmL.phase === 'pause' ? ' · ' + (window.t ? t('Pause') : 'Pause') : '');
  b.classList.toggle('pause', tmL.phase === 'pause');
  b.title = (tmL.titel || 'Timer') + ' · ' + (window.t ? t('Timer öffnen') : 'Timer öffnen');
  b.classList.remove('hidden');
}
function tmSetzen(st) { tmL = st && st.laeuft; tmDiff = st && st.jetzt ? st.jetzt - Date.now() : 0; tmZeigen(); if (tmL && !tmI) tmI = setInterval(tmZeigen, 1000); }
$('tmBtn').onclick = () => k.ui('openTimer');
k.ui('timerStand').then(tmSetzen).catch(() => {});
if (k.on) k.on('timer', tmSetzen);
// Sanfter Klang (kein Glockenschlag): drei weiche Töne aufwärts; am Ende dreimal, beim Wecker fünfmal, Pause/Runde einmal
function timerKlang(art) {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const mal = art === 'wecker' ? 5 : art === 'ende' ? 3 : 1, toene = [523.25, 659.25, 783.99];
    for (let r = 0; r < mal; r++) toene.forEach((f, i) => {
      const t0 = ac.currentTime + r * 1.6 + i * 0.22, o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1);
      o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + 1.2);
    });
    setTimeout(() => ac.close().catch(() => {}), mal * 1600 + 1500);
  } catch {}
}
if (k.on) k.on('timerKlang', timerKlang);
