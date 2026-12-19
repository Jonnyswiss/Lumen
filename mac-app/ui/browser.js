const k = window.lumen;
const $ = id => document.getElementById(id);
let tabs = [];

let innerPage = null;
function render() {
  const box = $('tabs'); box.textContent = '';
  for (const t of tabs) {
    const el = document.createElement('div');
    el.className = 'tab' + (t.active && !innerPage ? ' active' : '');
    const label = document.createElement('span'); label.textContent = (t.loading ? '⏳ ' : '') + t.title;
    const x = document.createElement('button'); x.className = 'x'; x.textContent = '×'; x.title = 'Tab schliessen';
    x.onclick = e => { e.stopPropagation(); k.ui('closeTab', t.id); };
    el.onclick = () => k.ui('activate', t.id);
    el.setAttribute('role', 'tab'); el.setAttribute('aria-selected', String(!!(t.active && !innerPage))); el.tabIndex = 0; el.dataset.a11yKlick = '1'; el.setAttribute('aria-label', t.title || 'Neuer Tab');
    x.setAttribute('aria-label', 'Tab ' + (t.title || '') + ' schliessen');
    el.append(label, x); box.append(el);
  }
  // Messenger, Karte und eigene Web-Apps erscheinen als eigener Tab: die Webseite daneben bleibt offen (Wunsch 18.12.)
  if (innerPage && innerPage.tab) {
    const el = document.createElement('div'); el.className = 'tab active app';
    const label = document.createElement('span'); label.textContent = (innerPage.laedt ? '⏳ ' : '') + innerPage.title;
    const x = document.createElement('button'); x.className = 'x'; x.textContent = '×'; x.title = innerPage.title + ' schliessen (läuft im Hintergrund weiter)';
    x.onclick = e => { e.stopPropagation(); k.ui('innerZu'); };
    el.setAttribute('role', 'tab'); el.setAttribute('aria-selected', 'true'); el.tabIndex = 0; el.setAttribute('aria-label', innerPage.title);
    x.setAttribute('aria-label', innerPage.title + ' schliessen');
    el.append(label, x); box.append(el);
    requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
  }
  const a = tabs.find(t => t.active);
  if (innerPage) { $('back').disabled = false; $('forward').disabled = true; if (document.activeElement !== $('addr')) $('addr').value = 'Lumen · ' + innerPage.title + (innerPage.laedt ? ' · ' + (window.t ? window.t('wird geladen …') : 'wird geladen …') : ''); return; }
  if (a) {
    $('back').disabled = !a.canBack; $('forward').disabled = !a.canForward;
    if (document.activeElement !== $('addr')) $('addr').value = a.url;
    $('star').classList.toggle('on', !!a.bookmarked);
  }
}
function showUsage(u) {
  const el = $('time');
  if (!u || !u.limit) return el.classList.add('hidden');
  const left = Math.max(0, u.limit - u.used);
  el.textContent = `Noch ${left} Min. heute`;
  el.classList.toggle('warn', left <= 10);
  el.classList.remove('hidden');
}
function showLock(d) {
  const on = !!d.locked;
  $('lock').classList.toggle('hidden', !on);
  if (d.locked === 'quiet') { $('lockTitle').textContent = 'Sperrzeit'; $('lockText').textContent = (d.quietTo ? `Der Browser ist bis ${d.quietTo} Uhr gesperrt.` : 'Der Browser ist gerade gesperrt.') + ' Tagebuch (⌥⌘T) bleibt offen.'; }
  if (d.locked === 'limit') { $('lockTitle').textContent = 'Zeitlimit für heute erreicht'; $('lockText').textContent = 'Deine Surfzeit für heute ist aufgebraucht. Morgen geht es weiter. Tagebuch (⌥⌘T) und Notfall-Hilfe bleiben offen.'; }
  showUsage(d.usage);
}

k.on('tabs', t => { tabs = t; render(); });
k.on('inner', i => { innerPage = i; render(); });
k.on('locked', showLock);
k.on('usage', showUsage);
k.on('focus-address', () => { $('addr').focus(); $('addr').select(); });
$('addrForm').onsubmit = e => { e.preventDefault(); k.ui('navigate', $('addr').value); $('addr').blur(); };
$('addr').onfocus = () => $('addr').select();
$('back').onclick = () => k.ui('back');
$('forward').onclick = () => k.ui('forward');
$('reload').onclick = () => k.ui('reload');
$('newTab').onclick = () => k.ui('newTab');
$('settings').onclick = () => k.ui('seite', 'einstellungen'); // Übersicht aller Einstellungen (Feinschliff 17.12.)
k.ui('state').then(st => { tabs = st.tabs; render(); showLock({ locked: st.locked, usage: st.usage }); });
$('pwBtn').onclick = () => k.ui('openPasswoerter');
$('ueBtn').onclick = () => k.ui('uebersetzen');
$('wbBtn').onclick = () => k.ui('werbeblocker');
$('nachrBtn').onclick = () => k.ui('nachrichten');
k.on('nachrichten', n => { const z = $('nachrZahl'); z.textContent = n.total > 99 ? '99+' : String(n.total); z.classList.toggle('hidden', !n.total); $('nachrBtn').classList.toggle('neu', !!n.total);
  $('nachrBtn').title = n.total ? 'Neue Nachrichten: ' + Object.entries({ Mail: n.z.mail, WhatsApp: n.z.whatsapp, Telegram: n.z.telegram, Threema: n.z.threema }).filter(x => x[1]).map(x => x[0] + ' ' + x[1]).join(', ') : 'Keine neuen Nachrichten'; });
$('sucheBtn').onclick = () => k.ui('schnellsuche');
$('asBtn').onclick = () => k.ui('assistent');
k.on('assistent', a => { if (a && 'hoert' in a) $('asBtn').classList.toggle('hidden', !a.hoert); });
k.on('werbeblocker', w => { $('wbBtn').classList.toggle('aus', !w.an); $('wbBtn').classList.toggle('hidden', !w.web); $('wbBtn').title = w.an ? 'Werbeblocker: an' : 'Werbeblocker: aus für diese Seite'; });
$('zoomBtn').onclick = () => k.ui('zoomMenu');
let zoomJetzt = 100, zoomT = 0;
if (k.on) k.on('zoom', p => { zoomJetzt = p; if (zoomT) return; $('zoomBtn').textContent = '🔍 ' + p + ' %'; $('zoomBtn').classList.toggle('hidden', p === 100); });
// Beim Zoomen (zwei Finger, ⌘+/⌘−) erscheint die Grösse kurz hervorgehoben, auch bei 100 %
if (k.on) k.on('zoomHinweis', p => {
  const b = $('zoomBtn'); b.textContent = '🔍 ' + p + ' %'; b.classList.remove('hidden'); b.classList.add('hinweis');
  clearTimeout(zoomT); zoomT = setTimeout(() => { zoomT = 0; b.classList.remove('hinweis'); b.textContent = '🔍 ' + zoomJetzt + ' %'; b.classList.toggle('hidden', zoomJetzt === 100); }, 1600);
});
// Mit zwei Fingern seitwärts über den Tabs wischen: nächster oder vorheriger Tab
{ let sum = 0, fertig = false, wt = 0;
  $('tabs').addEventListener('wheel', ev => {
    if (ev.ctrlKey) return;
    clearTimeout(wt); wt = setTimeout(() => { sum = 0; fertig = false; }, 220);
    if (fertig || Math.abs(ev.deltaX) < Math.abs(ev.deltaY)) return;
    sum += ev.deltaX;
    if (Math.abs(sum) < 60 || tabs.length < 2) return;
    fertig = true;
    const i = Math.max(0, tabs.findIndex(t => t.active)), n = tabs[(i + (sum > 0 ? 1 : -1) + tabs.length) % tabs.length];
    if (n) k.ui('activate', n.id);
  }, { passive: true });
}
k.on('update-ready', () => $('update').classList.remove('hidden'));
let updCount = null;
$('update').onclick = () => k.ui(updCount ? 'updateNow' : 'restart');
k.on('update-coming', u => {
  let n = u.seconds || 30; const b = $('update'); b.classList.remove('hidden');
  const show = () => { b.textContent = `Update ${u.version}: Neustart in ${n} s · jetzt`; };
  show(); clearInterval(updCount); updCount = setInterval(() => { n = Math.max(0, n - 1); show(); }, 1000);
});

let dragUrl = null;
function renderBookmarks(list) {
  const bar = $('bmbar'); bar.textContent = '';
  if (!list.length) { const e = document.createElement('span'); e.className = 'empty'; e.textContent = 'Mit ☆ legst du Lesezeichen an.'; bar.append(e); return; }
  list.forEach((b, idx) => {
    const el = document.createElement('div'); el.className = 'bm'; el.title = b.url;
    const fav = document.createElement('span'); fav.className = 'fav'; fav.textContent = '●';
    const t = document.createElement('span'); t.textContent = b.title;
    const rm = document.createElement('button'); rm.className = 'rm'; rm.textContent = '×'; rm.title = 'Lesezeichen entfernen';
    rm.onclick = e => { e.stopPropagation(); k.ui('removeBookmark', b.url); };
    el.onclick = () => k.ui('openBookmark', b.url);
    el.tabIndex = 0; el.setAttribute('role', 'link'); el.dataset.a11yKlick = '1'; el.setAttribute('aria-label', b.title || b.url); rm.setAttribute('aria-label', 'Lesezeichen ' + (b.title || '') + ' entfernen');
    // Reihenfolge per Ziehen ändern
    el.draggable = true;
    el.ondragstart = e => { dragUrl = b.url; el.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.url); };
    el.ondragend = () => { dragUrl = null; el.classList.remove('dragging'); bar.querySelectorAll('.drop-l,.drop-r').forEach(x => x.classList.remove('drop-l', 'drop-r')); };
    el.ondragover = e => {
      if (!dragUrl || dragUrl === b.url) return; e.preventDefault();
      const r = el.getBoundingClientRect(), after = e.clientX > r.left + r.width / 2;
      el.classList.toggle('drop-r', after); el.classList.toggle('drop-l', !after);
    };
    el.ondragleave = () => el.classList.remove('drop-l', 'drop-r');
    el.ondrop = e => {
      e.preventDefault(); if (!dragUrl || dragUrl === b.url) return;
      const from = list.findIndex(x => x.url === dragUrl), r = el.getBoundingClientRect();
      let to = idx + (e.clientX > r.left + r.width / 2 ? 1 : 0); if (from < to) to--;
      k.ui('moveBookmark', { url: dragUrl, to });
    };
    el.append(fav, t, rm); bar.append(el);
  });
}
k.on('bookmarks', renderBookmarks);
k.on('do', cmd => k.ui(cmd));
$('star').onclick = () => k.ui('toggleBookmark');
$('dl').onclick = () => k.ui('openDownloads');
$('hist').onclick = () => k.ui('openHistory');
$('reader').onclick = () => k.ui('reader');
$('diary').onclick = () => k.ui('openDiary');
k.ui('state').then(st => renderBookmarks(st.bookmarks || []));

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
    sosMeldenZeigen();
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
if ($('sosAnlauf')) $('sosAnlauf').onclick = () => k.ui('sosAnlauf');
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
  if (tmKlingelt) return;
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
$('tmBtn').onclick = () => { if (tmKlingelt) return tmKlingelnAus(); k.ui('openTimer'); };
k.ui('timerStand').then(tmSetzen).catch(() => {});
if (k.on) k.on('timer', tmSetzen);
// Sanfter Klang (kein Glockenschlag): drei weiche Töne aufwärts. Pause/Runde einmal.
// Ende und Wecker klingen weiter, bis man oben auf «Ausschalten» klickt (Wunsch 19.12.), höchstens 10 Minuten.
let tmKlingelt = null;
function tmDreiklang(ac, t0) {
  [523.25, 659.25, 783.99].forEach((f, i) => {
    const s = t0 + i * 0.22, o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.35, s + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, s + 1.1);
    o.connect(g).connect(ac.destination); o.start(s); o.stop(s + 1.2);
  });
}
function tmKlingelnAus() {
  if (!tmKlingelt) return;
  clearInterval(tmKlingelt.iv); clearTimeout(tmKlingelt.max); tmKlingelt.ac.close().catch(() => {}); tmKlingelt = null;
  $('tmBtn').classList.remove('klingelt'); tmZeigen();
}
function timerKlang(art) {
  try {
    if (art === 'stopp') return tmKlingelnAus();
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    if (art !== 'ende' && art !== 'wecker') { tmDreiklang(ac, ac.currentTime); setTimeout(() => ac.close().catch(() => {}), 3000); return; }
    tmKlingelnAus();
    tmDreiklang(ac, ac.currentTime);
    tmKlingelt = { ac, iv: setInterval(() => tmDreiklang(ac, ac.currentTime), 2400), max: setTimeout(tmKlingelnAus, 10 * 60000) };
    const b = $('tmBtn');
    b.textContent = (art === 'wecker' ? '⏰ ' + (window.t ? t('Wecker') : 'Wecker') : '⏱ ' + (window.t ? t('Zeit ist um') : 'Zeit ist um')) + ' · ' + (window.t ? t('Ausschalten') : 'Ausschalten');
    b.title = window.t ? t('Ton ausschalten') : 'Ton ausschalten';
    b.classList.remove('hidden', 'pause'); b.classList.add('klingelt');
  } catch {}
}
if (k.on) k.on('timerKlang', timerKlang);

// Hilfe-Knopf: schickt der Vertrauensperson sofort eine Meldung aufs Handy (nur wenn Sofort-Meldungen eingerichtet sind)
async function sosMeldenZeigen() {
  const b = $('sosMelden'); if (!b || !k.meldung) return;
  const m = await k.meldung('get').catch(() => null);
  b.classList.toggle('hidden', !(m && m.bereit && m.abos && m.abos.length));
}
$('sosMelden')?.addEventListener('click', async () => {
  const b = $('sosMelden'); b.disabled = true; $('sosGemeldet').textContent = 'Einen Moment …';
  const r = await k.meldung('hilfe').catch(() => null);
  $('sosGemeldet').textContent = r && r.ok ? (r.schon ? 'Deine Vertrauensperson wurde gerade benachrichtigt.' : 'Deine Vertrauensperson weiss jetzt Bescheid. Du bist nicht allein.') : ((r && r.error) || 'Das hat nicht geklappt. Ruf sie direkt an.');
  b.disabled = false;
});
