const $ = id => document.getElementById(id);
const now = new Date(), h = now.getHours();
$('greet').textContent = h < 11 ? 'Guten Morgen' : h < 14 ? 'Gesegneten Mittag' : h < 18 ? 'Guten Nachmittag' : 'Guten Abend';
$('date').textContent = now.toLocaleDateString('de-CH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
if (window.lumenKirchenjahr) {
  const kj = lumenKirchenjahr(now), C = { w: '#fff', r: '#c0493a', g: '#5f9b4f', v: '#7b4f9e', ro: '#e7a3b8', s: '#222' };
  const i = document.createElement('i'); i.style.background = C[kj.farbCode] || '#fff';
  const parts = [kj.fest && kj.fest !== 'Sonntag' ? kj.fest : kj.zeit]; if (kj.heilige) parts.push(kj.heilige); if (kj.fasten) parts.push(kj.fasten);
  $('kj').append(i, parts.join(' · '));
}
$('lookTile').onclick = e => { e.preventDefault(); window.lumenStart && window.lumenStart.look(); };
$('calTile').onclick = e => { e.preventDefault(); window.lumenStart && window.lumenStart.calendar(); };

const w = lumenWord();
const q = $('verse'); q.textContent = '„' + w.text + '“';
const c = document.createElement('cite');
if (w.bible) { const a = document.createElement('a'); a.href = 'lumen://app/bibel.html' + w.bible; a.textContent = w.ref + ' (Allioli)'; c.append(a); } else c.textContent = w.ref;
q.append(c);

const PHASES = [[1, 3, 'Der Anfang'], [4, 14, 'Die ersten zwei Wochen'], [15, 30, 'Falsche Sicherheit'], [31, 90, 'Neue Gewohnheiten festigen'], [91, 1e9, 'Freiheit leben']];
const L = window.lumenStart;
$('openDiary').onclick = () => L && L.openDiary();
$('sos').onclick = () => L && L.sos();

function refresh() { if (L) L.today().then(t => {
  if (!t) return;
  $('streak').textContent = t.streak;
  const C = 2 * Math.PI * 52; $('ring').style.strokeDasharray = C; $('ring').style.strokeDashoffset = C * (1 - Math.min(1, t.streak / t.goal));
  $('phase').textContent = (PHASES.find(p => t.day >= p[0] && t.day <= p[1]) || PHASES[0])[2];
  $('goal').textContent = t.streak >= t.goal ? 'Ziel erreicht. Gott sei Dank!' : `Noch ${t.goal - t.streak} Tage bis zu deinem Ziel`;
  if (t.critical) { $('streakCard').classList.add('crit'); $('warn').style.display = 'block'; $('warn').textContent = `Kritische Phase: bisher meist um Tag ${t.median} schwer. Bleib wachsam.`; }
  const pct = ([a, b]) => b ? Math.round(100 * a / b) : 0;
  $('pR').style.width = pct(t.routine) + '%'; $('tR').textContent = `${t.routine[0]}/${t.routine[1]}`;
  $('pT').style.width = pct(t.tasks) + '%'; $('tT').textContent = t.tasks[1] ? `${t.tasks[0]}/${t.tasks[1]}` : '–';
  const beads = $('beads'); beads.innerHTML = '';
  for (const k of ['m', 't', 'a']) { const g = document.createElement('div'); const b = document.createElement('i'); if ((t.ave[k] || 0) >= 3) b.className = 'on'; g.append(b); beads.append(g); }
  if (window.lumenImpulse) $('impF').textContent = lumenImpulse(t.day, new Date(), !!t.critical).frage;
  if (t.leitsatz) { $('motto').style.display = 'block'; $('motto').textContent = '„' + t.leitsatz + '“'; }
  if (h >= 18 && !t.abend) { $('todayTitle').textContent = 'Zeit für den Abend'; $('diaryLabel').textContent = 'Abendreflexion schreiben'; }
  else if (h < 11 && t.routine[0] < t.routine[1]) { $('todayTitle').textContent = 'Starte gut in den Tag'; $('diaryLabel').textContent = 'Morgenroutine abhaken'; }
  else if (!t.tasks[1]) { $('diaryLabel').textContent = 'Ziele für heute eintragen'; }
  const ul = $('open'); ul.innerHTML = '';
  if (!t.open.length) { const li = document.createElement('p'); li.className = 'empty'; li.textContent = t.tasks[1] ? 'Alles erledigt für heute. Gut gemacht!' : 'Noch keine Aufgaben für heute. Trag sie im Tagebuch ein.'; ul.append(li); }
  for (const o of t.open) { const li = document.createElement('li'); li.textContent = o; li.onclick = () => L.openDiary(); ul.append(li); }
}); }
refresh(); setInterval(refresh, 20000); window.addEventListener('focus', refresh);

// Tage nur auf Klick zeigen, nach 20 Sekunden oder beim Verlassen wieder verbergen
let hideT = null;
const hideStreak = () => $('streakCard').classList.add('hidden-mode');
$('streakCard').onclick = () => {
  const card = $('streakCard');
  if (card.classList.toggle('hidden-mode')) return;
  clearTimeout(hideT); hideT = setTimeout(hideStreak, 20000);
};
window.addEventListener('blur', hideStreak);
document.addEventListener('visibilitychange', () => { if (document.hidden) hideStreak(); });
