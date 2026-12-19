const $ = id => document.getElementById(id);
const now = new Date(), h = now.getHours();
const GRUSS0 = () => h < 11 ? 'Guten Morgen' : h < 14 ? (window.lumenAusrichtung === 'ohne' ? 'Guten Mittag' : 'Gesegneten Mittag') : h < 18 ? 'Guten Nachmittag' : 'Guten Abend';
window.lumenGruss = name => { $('greet').textContent = GRUSS0() + (name ? ', ' + name : ''); };
window.lumenGruss(window.lumenName || '');
$('date').textContent = now.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const L = window.lumenStart;

// Heute-Karte je Ausrichtung: katholisch = Kirchenjahr + Heilige des Tages, christlich = Bibellese, ohne = Gedanke für heute
let kj = null;
const KJF = { w: '#fff', r: '#c0493a', g: '#5f9b4f', v: '#7b4f9e', ro: '#e7a3b8', s: '#222' };
const iso = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
const chipsSetzen = l => { const m = $('mehr'); m.querySelectorAll('span').forEach(x => x.remove()); for (const c of l.slice().reverse()) { const sp = document.createElement('span'); sp.textContent = c; m.prepend(sp); } };
async function heuteKarte() {
  const ar = window.lumenAusrichtung || 'katholisch';
  kj = window.lumenJahr ? lumenJahr(now, ar) : (window.lumenKirchenjahr ? lumenKirchenjahr(now) : null);
  const kjEl = $('kj'); kjEl.textContent = '';
  if (kj) {
    if (kj.farbCode) { const i = document.createElement('i'); i.style.background = KJF[kj.farbCode] || '#fff'; kjEl.append(i); }
    const parts = [kj.zeit]; if (kj.fest && kj.fest !== 'Sonntag' && kj.rang && kj.rang !== 'G') parts.push(kj.fest); if (kj.fasten) parts.push(kj.fasten); if (kj.extra) parts.push(kj.extra);
    kjEl.append(parts.join(' · '));
  }
  $('hText').style.webkitLineClamp = '';
  const weiter = $('mehr').querySelector('b').firstChild;
  if (ar === 'ohne' && window.lumenGedanke) {
    const g = lumenGedanke(now);
    $('hName').textContent = g.titel; $('hText').textContent = '«' + g.zitat + '» ' + g.text;
    chipsSetzen(['Gedanke', 'Frage für heute', '1 Minute Stille']); weiter.textContent = 'Mehr dazu ';
  } else if (ar === 'christlich') {
    $('hName').textContent = kj && kj.fest && kj.fest !== 'Sonntag' ? kj.fest : 'Bibellese für heute';
    chipsSetzen(['Lesung', 'Psalm', 'Evangelium']); weiter.textContent = 'Bibel lesen ';
    const L = (window.LUMEN_LESUNGEN || {})[iso], ev = L && L.r.find(r => r[0] === 'ev');
    $('hText').textContent = ev ? 'Evangelium: ' + ev[1] : 'Lies heute einen Abschnitt aus der Bibel.';
    if (ev && ev[2] && ev[3] && ev[3].length) try {
      const data = await (await fetch(`bibel/${ev[2]}.json`)).json(), [c1, v1, c2, v2] = ev[3][0], ch = new Map(data);
      let t = ''; for (const [v, x] of (ch.get(c1) || [])) if (v >= v1 && (c1 !== c2 || v <= v2) && t.length < 260) t += x.replace(/\s*\[[^\]]*\]\s*/g, ' ') + ' ';
      if (t) $('hText').textContent = ev[1] + ': «' + t.trim().replace(/[,;:]$/, '') + (t.length >= 260 ? ' …' : '') + '»';
    } catch {}
  } else {
    const H = (window.LUMEN_HEILIGE || {})[(now.getMonth() + 1) + '-' + now.getDate()];
    if (H) { $('hName').textContent = H[0]; $('hText').textContent = H[1]; }
    else if (kj) { $('hName').textContent = kj.fest || kj.zeit; $('hText').textContent = ''; }
    chipsSetzen(['Lesung', 'Psalm', 'Evangelium']); weiter.textContent = 'Heute lesen ';
  }
  requestAnimationFrame(() => { if ($('hName').getBoundingClientRect().height > 60) $('hText').style.webkitLineClamp = '3'; });
  if (window.lumenPatronFest) window.lumenPatronFest(window.lumenPatron);
}
if (window.lumenAdventskranz) { const kr = lumenAdventskranz(now, 'B'); if (kr) { $('heuteCard').insertAdjacentHTML('beforeend', kr); $('hName').style.paddingRight = '120px'; } }
heuteKarte();
$('heuteCard').onclick = e => { e.preventDefault(); L && L.heute && L.heute(); };
$('statBtn').onclick = e => { e.stopPropagation(); L && L.statistik && L.statistik(); };
$('fz').onclick = () => L && L.fokus && L.fokus();
$('prg').onclick = e => { e.preventDefault(); L && L.programm && L.programm(); };
// Symbole unter der Heute-Karte öffnen die Bereiche direkt
let startZahl = {};
async function symbole() {
  const l = window.lumenArStart((L && L.symbole && await L.symbole()) || window.LUMEN_START_STANDARD);
  $('symbole').innerHTML = l.map(k => `<a class="ic" href="#" data-seite="${k}"${k === 'programm' ? ' id="progTile"' : ''}><div class="${window.LUMEN_TON[k]}">${window.lumenSvg(k, 24)}</div>${k === 'programm' ? '<i class="dotp" id="prgDot"></i>' : ''}${startZahl[k] ? `<i class="nz">${startZahl[k] > 99 ? '99+' : startZahl[k]}</i>` : ''}${window.LUMEN_NAMEN[k]}</a>`).join('');
  if ($('prgDot')) $('prgDot').style.display = window._prgPunkt ? 'block' : 'none';
  for (const a of document.querySelectorAll('.ic[data-seite]')) a.onclick = e => { e.preventDefault(); L && L.seite && L.seite(a.dataset.seite); };
}
symbole();
// Neue Nachrichten als Zahl auf den Symbolen (Mail, WhatsApp, Telegram, Threema), alle 15 Sekunden nachgeführt
async function startNachr() { const z = (L && L.nachrichten && await L.nachrichten()) || {}; if (JSON.stringify(z) !== JSON.stringify(startZahl)) { startZahl = z; symbole(); } }
startNachr(); setInterval(startNachr, 15000); document.addEventListener('visibilitychange', () => { if (!document.hidden) startNachr(); });
$('anpassen').onclick = e => { e.preventDefault(); L && L.seite && L.seite('werkzeuge'); };

// Wort für heute als Band unten (bei «christlich» nur Bibel, bei «ohne» als Weisheit)
function wortBand() {
  const ar = window.lumenAusrichtung || 'katholisch';
  let w = lumenWord();
  // Ohne Konfession: eine zweite Lebensweisheit aus der Gedanken-Sammlung (nicht dieselbe wie auf der Karte)
  if (ar === 'ohne' && window.LUMEN_GEDANKEN) { const G = window.LUMEN_GEDANKEN, n = Math.floor((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(2026, 0, 1)) / 864e5) + 35, g = G[((n % G.length) + G.length) % G.length], m = /^(\d? ?[A-ZÄÖÜ][a-zäöü]*) (\d+),(\d+)/.exec(g[2]); w = { text: g[1], ref: g[2], bible: m ? '#' + encodeURIComponent(m[1]) + '/' + m[2] + '/' + m[3] : null }; }
  if (window._meinWort) w = window._meinWort; // selbst gewählter Vers (Zwei-Finger-Klick in der Bibel)
  document.querySelector('.band .label').textContent = { katholisch: 'Wort für heute', christlich: 'Bibelwort für heute', ohne: 'Weisheit für heute' }[ar];
  const q = $('verse'); q.textContent = '„' + w.text + '“';
  const c = document.createElement('cite');
  if (w.bible) { const a = document.createElement('a'); a.href = 'lumen://app/bibel.html' + w.bible; a.textContent = (ar === 'ohne' ? 'Bibel, ' : '') + w.ref + (ar === 'katholisch' && (window.LUMEN_LANG || 'de') === 'de' ? ' (Allioli)' : ''); c.append(a); } else c.textContent = w.ref;
  q.append(c);
}
wortBand();
if (L && L.meinWort) L.meinWort().then(w => { if (w && w.text) { window._meinWort = { text: w.text, ref: w.ref, bible: w.bible }; wortBand(); } }).catch(() => {});
// Wechsel der Ausrichtung: Karte, Band, Symbole und Tageszeile neu
document.addEventListener('lumen-ausrichtung', () => { heuteKarte(); wortBand(); symbole(); refresh(); });

const PHASES = [[1, 3, 'Der Anfang'], [4, 14, 'Die ersten zwei Wochen'], [15, 30, 'Falsche Sicherheit'], [31, 90, 'Neue Gewohnheiten festigen'], [91, 1e9, 'Freiheit leben']];
$('openDiary').onclick = () => L && L.openDiary();
$('sos').onclick = () => L && L.sos();

function ermutigung() {
  if (!L || !L.ermutigung) return;
  L.ermutigung().then(e => {
    $('erm').classList.toggle('hidden', !e); if (!e) return;
    $('ermV').textContent = 'Von ' + (e.v || 'deiner Vertrauensperson'); $('ermT').textContent = e.t;
  });
}
$('ermX').onclick = () => { $('erm').classList.add('hidden'); L && L.ermutigungWeg && L.ermutigungWeg(); };
ermutigung(); window.addEventListener('focus', ermutigung);

function refresh() { if (L) L.today().then(t => {
  if (!t) return;
  $('streak').textContent = t.streak;
  const C = 2 * Math.PI * 52; $('ring').style.strokeDasharray = C; $('ring').style.strokeDashoffset = C * (1 - Math.min(1, t.streak / t.goal));
  $('phase').textContent = (PHASES.find(p => t.day >= p[0] && t.day <= p[1]) || PHASES[0])[2];
  $('goal').textContent = t.streak >= t.goal ? 'Ziel erreicht. Gott sei Dank!' : `Noch ${t.goal - t.streak} Tage bis zu deinem Ziel`;
  if (t.critical) { $('wegDot').style.display = 'block'; $('warn').style.display = 'block'; $('warn').textContent = `Kritische Phase: bisher meist um Tag ${t.median} schwer. Bleib wachsam.`; }
  const pct = ([a, b]) => b ? Math.round(100 * a / b) : 0;
  $('pR').style.width = pct(t.routine) + '%'; $('tR').textContent = `${t.routine[0]}/${t.routine[1]}`;
  $('pT').style.width = pct(t.tasks) + '%'; $('tT').textContent = t.tasks[1] ? `${t.tasks[0]}/${t.tasks[1]}` : '–';
  const beads = $('beads'); beads.innerHTML = '';
  $('aveL').textContent = { katholisch: 'Ave Maria', christlich: 'Gebet', ohne: 'Stille' }[window.lumenAusrichtung || 'katholisch'];
  for (const k of ['m', 't', 'a']) { const b = document.createElement('i'); if ((t.ave[k] || 0) >= 3) b.className = 'on'; beads.append(b); }
  const wz = t.wochenziel;
  $('wzRow').classList.toggle('hidden', !wz || wz.neu);
  if (wz && !wz.neu) { $('wzT').textContent = wz.titel.length > 14 ? 'Wochenziel' : wz.titel; $('wzT').title = wz.titel; $('pW').style.width = Math.min(100, Math.round(100 * wz.ist / wz.n)) + '%'; $('tW').textContent = `${wz.ist}/${wz.n}`; }
  const fz = $('fz');
  if (t.fokus) { fz.style.display = 'block'; fz.className = 'fz' + (t.fokus.aktiv ? ' aktiv' : ''); fz.textContent = t.fokus.aktiv ? `Fokuszeit: ${t.fokus.titel} bis ${t.fokus.bis} Uhr` : `Heute ${t.fokus.von}–${t.fokus.bis} Uhr: ${t.fokus.titel}`; } else fz.style.display = 'none';
  const pgs = (t.programme || (t.programm ? [t.programm] : [])).filter(p => !p.bald), prg = $('prg');
  document.querySelectorAll('.prg.extra').forEach(x => x.remove());
  if (pgs.length) {
    let last = prg;
    pgs.forEach((pg, i) => {
      const el = i ? prg.cloneNode(true) : prg; if (i) { el.removeAttribute('id'); el.classList.add('extra'); el.querySelectorAll('[id]').forEach(x => x.removeAttribute('id')); last.after(el); el.onclick = prg.onclick; }
      last = el;
      el.style.display = 'flex'; el.className = 'prg' + (i ? ' extra' : '') + (pg.erledigt ? ' ok' : '');
      const N = el.querySelector('.pr b'), R = el.querySelectorAll('circle')[1], Lb = el.querySelector('.pl'), T = el.querySelector('.pn');
      if (pg.fertig) { N.textContent = '✓'; R.style.strokeDashoffset = 0; Lb.textContent = pg.titel + ' · geschafft'; T.textContent = 'Deine Urkunde wartet'; }
      else { N.textContent = pg.n; R.style.strokeDashoffset = 119.4 * (1 - pg.n / pg.len); Lb.textContent = `${pg.titel} · Tag ${pg.n}`; T.textContent = '«' + pg.tag + '»'; }
    });
  } else prg.style.display = 'none';
  window._prgPunkt = pgs.some(pg => !pg.fertig && !pg.erledigt); if ($('prgDot')) $('prgDot').style.display = window._prgPunkt ? 'block' : 'none';
  const fr = t.leitsatz ? '„' + t.leitsatz + '“' : (window.lumenImpulse ? lumenImpulse(t.day, new Date(), !!t.critical).frage : '');
  $('frage').textContent = fr;
  if (t.open.length) $('frage').textContent = (fr ? fr + ' · ' : '') + 'Noch offen: ' + t.open.slice(0, 2).join(', ') + (t.open.length > 2 ? ' …' : '');
  if (h >= 18 && !t.abend) { $('todayTitle').textContent = 'Zeit für den Abend'; $('diaryLabel').textContent = 'Abendreflexion schreiben'; }
  else if (h < 11 && t.routine[0] < t.routine[1]) { $('todayTitle').textContent = 'Starte gut in den Tag'; $('diaryLabel').textContent = 'Morgenroutine abhaken'; }
  else if (!t.tasks[1]) { $('todayTitle').textContent = 'Heute'; $('diaryLabel').textContent = 'Ziele für heute eintragen'; }
}); }
refresh(); setInterval(refresh, 20000); window.lumenModus = () => refresh(); window.addEventListener('focus', refresh);

// «Mein Weg» nur auf Tippen zeigen, nach 20 Sekunden oder beim Verlassen wieder verbergen
let hideT = null;
const hideWeg = () => $('weg').classList.remove('show');
$('wegBtn').onclick = e => {
  e.stopPropagation();
  if (!$('weg').classList.toggle('show')) return;
  clearTimeout(hideT); hideT = setTimeout(hideWeg, 20000);
};
document.addEventListener('click', e => { if (!$('weg').contains(e.target)) hideWeg(); });
window.addEventListener('blur', hideWeg);
document.addEventListener('visibilitychange', () => { if (document.hidden) hideWeg(); });

// Wetter klein oben, Tippen öffnet «Wetter und Karte»
$('wx').onclick = () => L && L.wetterOpen && L.wetterOpen();
function wetter() { if (L && L.wetter) L.wetter().then(w => {
  if (!w || !w.ort) { $('wxT').textContent = ''; $('wxOrt').textContent = 'Wetter'; return; }
  $('wxOrt').textContent = w.ort; $('wxT').textContent = w.temp != null ? w.temp + '°' : ''; if (w.icon) $('wxIc').textContent = w.icon;
  $('wx').title = (w.text ? w.text + ' in ' : '') + w.ort;
}); }
wetter(); setInterval(wetter, 60000); window.addEventListener('focus', wetter);


// Uhr oben (digital, analog oder keine; Wahl unter Darstellung)
window.lumenUhr = () => {
  const el = $('uhr'); if (!el) return;
  const art = window.lumenUhrArt || 'digital', n = new Date();
  if (art === 'aus') { el.innerHTML = ''; return; }
  if (art === 'digital') { const z = n.toLocaleTimeString((window.LUMEN_LOCALE || 'de-CH'), { hour: '2-digit', minute: '2-digit', ...(window.lumenUhrSek ? { second: '2-digit' } : {}) }); if (el.textContent !== z) el.innerHTML = '<span class="dig">' + [...z].map(c => /\d/.test(c) ? '<i>' + c + '</i>' : '<b>' + c + '</b>').join('') + '</span>'; return; } // jede Ziffer in fester Breite, damit nichts daneben mitwandert
  const h = (n.getHours() % 12 + n.getMinutes() / 60) * 30, m = (n.getMinutes() + n.getSeconds() / 60) * 6;
  let striche = '';
  for (let i = 0; i < 12; i++) { const a = i * 30 * Math.PI / 180, r1 = i % 3 ? 20 : 18; striche += `<line x1="${25 + Math.sin(a) * r1}" y1="${25 - Math.cos(a) * r1}" x2="${25 + Math.sin(a) * 22}" y2="${25 - Math.cos(a) * 22}" stroke="#c9b07a" stroke-width="${i % 3 ? 1 : 1.8}" stroke-linecap="round"/>`; }
  el.innerHTML = `<svg viewBox="0 0 50 50"><circle cx="25" cy="25" r="24" fill="#fffdf9" stroke="#eadfcd"/>${striche}<line x1="25" y1="25" x2="${25 + Math.sin(h * Math.PI / 180) * 12}" y2="${25 - Math.cos(h * Math.PI / 180) * 12}" stroke="#26304f" stroke-width="2.6" stroke-linecap="round"/><line x1="25" y1="25" x2="${25 + Math.sin(m * Math.PI / 180) * 18}" y2="${25 - Math.cos(m * Math.PI / 180) * 18}" stroke="#26304f" stroke-width="1.7" stroke-linecap="round"/>${window.lumenUhrSek ? `<line x1="25" y1="25" x2="${25 + Math.sin(n.getSeconds() * 6 * Math.PI / 180) * 19}" y2="${25 - Math.cos(n.getSeconds() * 6 * Math.PI / 180) * 19}" stroke="#a8781f" stroke-width="1" stroke-linecap="round"/>` : ''}<circle cx="25" cy="25" r="2" fill="#a8781f"/></svg>`;
};
window.lumenUhr(); setInterval(window.lumenUhr, 1000);

// Festtag des eigenen Patrons: ein kleiner Hinweis auf der Heute-Karte
window.lumenPatronFest = id => {
  const p = (window.LUMEN_PATRONE || []).find(x => x.id === id), alt = document.getElementById('patronFest');
  if (alt) alt.remove();
  if (!p || (window.lumenAusrichtung && window.lumenAusrichtung !== 'katholisch')) return;
  // Fest des Patrons oder Novene (9 Tage vorher): kleiner Hinweis auf der Heute-Karte, Tippen öffnet «Mein Patron»
  const [m, t] = p.fest.split('-').map(Number), h0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let f = new Date(h0.getFullYear(), m - 1, t); if (f < h0) f = new Date(h0.getFullYear() + 1, m - 1, t);
  const n = Math.round((f - h0) / 864e5); if (n > 9) return;
  const nv = window.lumenNovene, fertig = n >= 1 && nv && nv.id === p.id && nv.jahr === f.getFullYear() && (nv.tage || []).includes(10 - n);
  const sp = document.createElement('span'); sp.id = 'patronFest'; sp.style.cssText = 'margin-left:6px;color:var(--acc);font-weight:700;cursor:pointer';
  sp.textContent = n === 0 ? '· Fest deines Patrons' : `· Novene zu ${p.name.replace(/^(Hl\.|Hll\.|St|Ste|Sts|S\.|Ss\.|Bx|Bse|B\.|Bl\.) (Erzengel )?/, '')}, Tag ${10 - n}${fertig ? ' ✓' : ''}`;
  sp.onclick = e => { e.stopPropagation(); L && L.seite && L.seite('patron'); };
  $('kj').append(sp);
};
if (window.lumenPatron) window.lumenPatronFest(window.lumenPatron);
