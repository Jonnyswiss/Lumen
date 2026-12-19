const L = window.lumen;
const $ = id => document.getElementById(id);
// Neues Tagebuch: Aufbau bleibt, Inhalte trägt jeder selbst ein
const DEFAULT_ROUTINE = [];
const DEFAULT_AREAS = ['Ich selbst', 'Pflichten', 'Glaube'];
const AREA_ICONS = ['✦', '⚒︎', '✝︎'];
const MOODS = [['😣', 'schwer'], ['😕', 'mühsam'], ['😐', 'okay'], ['🙂', 'gut'], ['😊', 'sehr gut']];

let data = { days: {}, config: {} };
let cur = todayKey();
let saveT = null;

function todayKey(d = new Date()) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function keyToDate(k) { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(k, n) { const d = keyToDate(k); d.setDate(d.getDate() + n); return todayKey(d); }
const cfg = () => data.config || {};
const DEFAULT_ALTERNATIVES = ['Laufen oder spazieren gehen', '20 Liegestützen', 'Jemanden anrufen', 'Kalt duschen', 'Rosenkranz beten', 'Aufräumen', 'Ein Buch lesen', 'Zu den anderen gehen'];
const alternatives = () => (cfg().alternativen && cfg().alternativen.length ? cfg().alternativen : DEFAULT_ALTERNATIVES.map(x => x === 'Rosenkranz beten' ? ar().alt : x));
const routineList = () => (Array.isArray(cfg().routine) ? cfg().routine : DEFAULT_ROUTINE);
const areas = () => (cfg().areas && cfg().areas.length === 3 ? cfg().areas : DEFAULT_AREAS);
function day(k = cur) {
  if (!data.days[k]) data.days[k] = {};
  const d = data.days[k];
  d.routine ||= {}; d.tasks ||= [[], [], []];
  for (const a of d.tasks) while (a.length < 3) a.push({ t: '', d: false });
  return d;
}
function isEmpty(d) {
  return !d || (!Object.values(d.routine || {}).some(Boolean) && !(d.tasks || []).flat().some(x => x.t) &&
    !(d.own || []).some(x => x.t) && !(d.routineExtra || []).some(x => x.t) && !Object.values(d.ave || {}).some(Boolean) && !d.notizen &&
    !d.leitsatz && !d.ende && !d.impuls && !d.weg && !d.woche && !d.minus && !d.plus && !(d.dank || []).some(Boolean) && !d.gefuehle && d.rein == null && d.moodM == null && d.moodA == null);
}

function save() {
  clearTimeout(saveT);
  $('saved').textContent = '…';
  saveT = setTimeout(async () => {
    const d = data.days[cur];
    await L.diary('saveDay', { date: cur, day: isEmpty(d) ? null : d });
    if (isEmpty(d)) delete data.days[cur];
    $('saved').textContent = 'Gespeichert ✓';
    renderStreak();
  }, 350);
}

// ---------- Kopf ----------
function renderDate() {
  const d = keyToDate(cur);
  const t = d.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  $('date').textContent = (cur === todayKey() ? 'Heute, ' : '') + t;
  $('next').disabled = cur >= todayKey();
  $('today').classList.toggle('hidden', cur === todayKey());
  const w = lumenWord(d);
  const q = $('word'); q.textContent = '„' + w.text + '“';
  const c = document.createElement('cite');
  if (w.bible) { const a = document.createElement('a'); a.href = '#'; a.textContent = w.ref + ((window.LUMEN_LANG || 'de') === 'de' ? ' (Allioli)' : ''); a.style.color = 'inherit';
    a.onclick = e => { e.preventDefault(); L.diary('openBible', w.bible); }; c.append(a); } else c.textContent = w.ref;
  q.append(c);
}

// ---------- Reinheit ----------
function streakAt(k) {
  let n = 0, x = k;
  if (!(data.days[x] && data.days[x].rein === true)) x = addDays(x, -1);
  while (data.days[x] && data.days[x].rein === true) { n++; x = addDays(x, -1); }
  return n;
}
function bestStreak() {
  const keys = Object.keys(data.days).filter(k => data.days[k].rein === true).sort();
  let best = 0, run = 0, prev = null;
  for (const k of keys) { run = prev && addDays(prev, 1) === k ? run + 1 : 1; best = Math.max(best, run); prev = k; }
  return best;
}
function renderStreak() {
  const n = streakAt(todayKey()), best = bestStreak(), goal = +cfg().goal || 30;
  $('streak').textContent = n; $('best').textContent = best; $('goal').textContent = goal;
  const C = 2 * Math.PI * 52, f = $('ringfg');
  f.style.strokeDasharray = C; f.style.strokeDashoffset = C * (1 - Math.min(1, n / goal));
  $('streakMsg').textContent = n === 0 ? 'Jeder Tag ist ein neuer Anfang. Heute kannst du beginnen.'
    : n >= goal ? 'Ziel erreicht. Gott sei Dank! Setz dir ein neues Ziel.'
    : n === 1 ? 'Der erste Schritt ist getan. Bleib dran.'
    : `Noch ${goal - n} Tage bis zu deinem Ziel. Schritt für Schritt.`;
  renderMilestones(n);
  renderPrior();
  const sg = (data.days[todayKey()] || {}).siege;
  if (sg) $('streakMsg').textContent += ` Heute ${sg === 1 ? 'einmal' : sg + '-mal'} widerstanden. Stark!`;
  const dots = $('dots'); dots.innerHTML = '';
  for (let i = 29; i >= 0; i--) {
    const k = addDays(todayKey(), -i), d = data.days[k], el = document.createElement('i');
    if (d && d.rein === true) el.className = 'y'; else if (d && d.rein === false) el.className = 'n';
    if (k === cur) el.classList.add('sel');
    el.title = keyToDate(k).toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { weekday: 'short', day: 'numeric', month: 'short' });
    el.onclick = () => go(k);
    dots.append(el);
  }
}

// ---------- Meilensteine ----------
const MILESTONES = [
  [1, 'Der erste Tag', ['Neu sind sie an jedem Morgen, groß ist deine Treue.', 'Klgl 3,23']],
  [3, 'Drei Tage', ['Kommet zu mir alle, die ihr mühselig und beladen seid, und ich werde euch erquicken!', 'Mt 11,28']],
  [7, 'Eine ganze Woche', ['Wer im Geringsten treu ist, ist auch im Größern getreu.', 'Lk 16,10']],
  [14, 'Zwei Wochen', ['Nichts soll dich verwirren, nichts dich erschrecken. Gott allein genügt.', 'Hl. Teresa von Ávila']],
  [17, 'Siebzehn Tage', ['Fürchte dich nicht, denn ich bin mit dir; wanke nicht, denn ich bin dein Gott.', 'Jes 41,10']],
  [21, 'Drei Wochen', ['Lasset uns also Gutes tun und nicht ermüden; denn zu seiner Zeit werden wir ernten, wenn wir nicht nachlassen.', 'Gal 6,9']],
  [30, 'Ein ganzer Monat', ['Alles vermag ich in dem, der mich stark macht.', 'Phil 4,13']],
  [40, 'Vierzig Tage', ['Nicht vom Brote allein lebt der Mensch, sondern von jedem Worte, das aus dem Munde Gottes hervorgeht.', 'Mt 4,4']],
  [60, 'Zwei Monate', ['Selig, die reinen Herzens sind, denn sie werden Gott schauen!', 'Mt 5,8']],
  [90, 'Neunzig Tage', ['Siehe, ich mache alles neu!', 'Offb 21,5']],
  [120, 'Vier Monate', ['Trübsal wirket Ausdauer, die Ausdauer aber Bewährung, die Bewährung aber Hoffnung.', 'Röm 5,3-4']],
  [180, 'Ein halbes Jahr', ['Die Wahrheit wird euch frei machen.', 'Joh 8,32']],
  [270, 'Neun Monate', ['Selig der Mann, welcher die Anfechtung besteht!', 'Jak 1,12']],
  [365, 'Ein ganzes Jahr', ['Ich habe den guten Kampf gekämpft, den Lauf vollendet, den Glauben bewahrt.', '2 Tim 4,7']]];
function renderMilestones(n) {
  const got = data.milestones || [], box = $('badges'); box.innerHTML = '';
  let upcoming = 0;
  for (const [m, title, q] of MILESTONES) {
    const reached = got.includes(m) || n >= m;
    if (!reached && ++upcoming > 2) continue;
    const b = document.createElement('span'); b.className = 'badge-m' + (reached ? ' got' : ''); b.innerHTML = `<i>${m}</i>${m === 365 ? '1 Jahr' : m + ' Tage'}`;
    if (reached) b.onclick = () => showMilestone(m, title, q);
    box.append(b);
  }
  const pending = MILESTONES.filter(([m]) => n >= m && !got.includes(m));
  if (pending.length) { data.milestones = got.concat(pending.map(([m]) => m)); pending.forEach(([m]) => L.diary('milestone', m)); showMilestone(...pending[pending.length - 1]); }
}
function showMilestone(m, title, [text, ref]) {
  $('msN').textContent = m === 365 ? '1' : m; document.querySelector('.medal span').textContent = m === 365 ? 'Jahr' : 'Tage';
  $('msTitle').textContent = title + ' in Reinheit';
  $('msQuote').innerHTML = ''; $('msQuote').append('„' + text + '“'); const c = document.createElement('cite'); c.textContent = ref; $('msQuote').append(c);
  let won = 0, ave = 0, tasks = 0;
  for (let i = 0; i < m; i++) {
    const x = data.days[addDays(todayKey(), -i)]; if (!x) continue;
    won += (x.notfall || []).filter(e => e.widerstanden).length;
    ave += Object.values(x.ave || {}).reduce((a, b) => a + b, 0);
    tasks += (x.tasks || []).flat().filter(t => t && t.t && t.d).length;
  }
  $('msStats').innerHTML = `<div><b>${won}</b><span>Mal widerstanden</span></div><div><b>${ave}</b><span>${ar().stat}</span></div><div><b>${tasks}</b><span>Aufgaben erledigt</span></div>`;
  const mm = lumenMotivation(['weg', 'warum'], m);
  $('msText').textContent = 'Gott sei Dank für jeden dieser Tage. Bleib demütig und wachsam, und geh weiter, Tag für Tag. ' + mm.t + ' (' + mm.q + ')';
  $('msModal').classList.remove('hidden');
}

// ---------- Phasen des Weges ----------
const PHASES = [
  [1, 3, 'Der Anfang', 'Die ersten Tage sind oft vom alten Muster geprägt. Der Drang kann plötzlich und stark kommen, vor allem in gewohnten Situationen.',
    ['Meide heute bewusst deine bekannten Auslöser (allein, spät, im Bett mit Gerät).', 'Plane den Abend: Was tust du ab 21 Uhr?', 'Drück den Notfall-Knopf lieber einmal zu früh.']],
  [4, 14, 'Die ersten zwei Wochen', 'In der Suchtforschung ist das die Zeit mit den meisten Rückfällen. Unruhe, Gereiztheit, Langeweile oder schlechter Schlaf sind möglich und gehen vorbei.',
    ['Bewegung jeden Tag, sie senkt den Druck.', 'Schreib im Notfall deine Gefühle auf, so erkennst du deine Auslöser.', 'Sag deiner Vertrauensperson, dass du in dieser Phase bist.']],
  [15, 30, 'Falsche Sicherheit', 'Es wird ruhiger. Gerade jetzt kommen oft Gedanken wie «einmal schadet nicht» oder «ich habe es im Griff». Das ist der Moment, wachsam zu bleiben.',
    ['Erkenne solche Gedanken als Versuchung, nicht als Wahrheit.', 'Bleib bei deiner Routine, auch wenn es leicht scheint.', 'Lies dein Warum jeden Morgen.']],
  [31, 90, 'Neue Gewohnheiten festigen', 'Der Drang wird seltener, kommt aber in Wellen, oft bei Stress, Einsamkeit oder Erfolg. Das Gehirn lernt neue Wege.',
    ['Achte besonders auf Stresstage und Feiertage.', 'Pflege echte Beziehungen, Einsamkeit ist ein grosser Auslöser.', 'Danke Gott für jeden Tag.']],
  [91, 99999, 'Freiheit leben', 'Das Risiko sinkt deutlich. Es bleibt aber, vor allem in Krisen. Freiheit wird jetzt zum Lebensstil.',
    ['Bleib demütig: Schutz und Routinen nicht abbauen.', 'Hilf vielleicht einmal jemand anderem auf dem gleichen Weg.', 'Feiere Meilensteine bewusst.']]];
async function renderPhase() {
  const p = await L.diary('pattern'); if (!p) return;
  const day = p.day, ph = PHASES.find(x => day >= x[0] && day <= x[1]) || PHASES[0];
  $('phTitle').textContent = ph[2]; $('phDay').textContent = `Tag ${day}`; $('phText').textContent = ph[3];
  $('phTips').innerHTML = ''; for (const t of ph[4]) { const li = document.createElement('li'); li.textContent = t; $('phTips').append(li); }
  $('phBar').innerHTML = '';
  for (const x of PHASES) { const d = document.createElement('div'); d.className = day > x[1] ? 'done' : (x === ph ? 'now' : ''); d.innerHTML = `<i></i>${x[1] > 9999 ? '90+' : x[0] + '–' + x[1]}`; $('phBar').append(d); }
  const me = $('phMe');
  $('phase').classList.toggle('crit', !!p.critical);
  const imp = lumenImpulse(day, keyToDate(cur), !!p.critical);
  $('impG').textContent = imp.gedanke; $('impF').textContent = imp.frage;
  $('impuls').classList.toggle('krit', imp.kritisch); $('impLabel').textContent = imp.kritisch ? 'Impuls für einen schwierigen Tag' : 'Impuls für heute';
  $('phLabel').textContent = p.critical ? 'Achtung: kritische Phase' : 'Dein Weg';
  if (p.critical) me.textContent = `Dein Muster: Bisher wurde es meist nach etwa ${p.median} Tagen schwer (zwischen ${p.min} und ${p.max}). Heute ist Tag ${day}. Lumen ist heute strenger. Plane den Tag gut, meide deine Auslöser und melde dich bei deiner Vertrauensperson.`;
  else if (p.falls >= 2) me.textContent = `Dein Muster: Bisher wurde es meist nach etwa ${p.median} Tagen schwer (zwischen ${p.min} und ${p.max}). ` + (day < p.median - 2 ? `Ab Tag ${Math.max(1, p.median - 2)} ist Lumen besonders wachsam.` : 'Du bist über deine bisherige Grenze hinaus. Grossartig, bleib dran!');
  else me.textContent = p.falls === 1 ? `Bisher ein Rückfall nach ${p.lens[0]} Tagen. Ab dem zweiten erkennt Lumen dein persönliches Muster.` : 'Lumen lernt aus deinem Tagebuch, nach wie vielen Tagen es für dich schwierig wird, und warnt dich rechtzeitig.';
}

// ---------- Morgen ----------
function checkRow(text, on, toggle, extra) {
  const r = document.createElement('div'); r.className = 'check' + (on ? ' on' : '');
  const b = document.createElement('span'); b.className = 'box'; b.textContent = '✓';
  const t = document.createElement('span'); t.className = 't'; t.textContent = text;
  r.append(b, t); if (extra) r.append(extra);
  r.onclick = e => { if (e.target.tagName === 'A') return; toggle(); };
  return r;
}
function renderRoutine() {
  const d = day(), list = routineList(), box = $('routine'); box.innerHTML = '';
  list.forEach((txt, i) => {
    let extra = null;
    if (/bibel/i.test(txt)) { extra = document.createElement('a'); extra.href = '#'; extra.textContent = 'Bibel öffnen';
      extra.onclick = e => { e.preventDefault(); L.diary('openBible', ''); }; }
    const row = checkRow(txt, d.routine[txt], () => { d.routine[txt] = !d.routine[txt]; renderRoutine(); save(); }, extra);
    const del = document.createElement('a'); del.href = '#'; del.className = 'rdel'; del.textContent = '×'; del.title = 'Aus der Morgenroutine entfernen (gilt ab heute)';
    del.onclick = e => { e.preventDefault(); e.stopPropagation(); routineSetzen(routineList().filter(x => x !== txt)); };
    row.append(del); box.append(row);
  });
  if (!list.length) {
    const p = document.createElement('p'); p.className = 'emptyHint';
    const a = document.createElement('a'); a.href = '#'; a.textContent = 'Morgenroutine festlegen';
    a.onclick = e => { e.preventDefault(); $('cfg').click(); setTimeout(() => $('cRoutine').focus(), 100); };
    p.append('Noch leer. Was willst du jeden Morgen tun? ', a); box.append(p);
  }
  const ex = (d.routineExtra || []).filter(x => x.t);
  const done = list.filter(t => d.routine[t]).length + ex.filter(x => x.d).length;
  $('routinePct').textContent = Math.round(100 * done / Math.max(1, list.length + ex.length)) + ' %';
}
// Morgenroutine gilt jeden Tag, bis man sie ändert (Wunsch 17.12.): neue Punkte kommen dauerhaft dazu
async function routineSetzen(list) { data.config = { ...cfg(), routine: list }; renderRoutine(); applyReadonly(); await L.diary('saveConfig', data.config); }
function routineNeu() {
  const box = $('routineExtra'); box.innerHTML = '';
  const r = document.createElement('div'); r.className = 'row-item';
  const inp = document.createElement('input'); inp.type = 'text'; inp.placeholder = 'z. B. Morgengebet, Bibel lesen, Bett machen'; inp.maxLength = 80;
  const ok = document.createElement('button'); ok.className = 'del'; ok.textContent = '✓'; ok.title = 'Hinzufügen';
  let fertig = false;
  const fin = async () => { if (fertig) return; fertig = true; const v = inp.value.trim(); box.innerHTML = ''; if (v && !routineList().includes(v)) await routineSetzen([...routineList(), v]); };
  inp.onkeydown = e => { if (e.key === 'Enter') fin(); if (e.key === 'Escape') { fertig = true; box.innerHTML = ''; } };
  inp.onblur = () => setTimeout(fin, 150); ok.onmousedown = e => e.preventDefault(); ok.onclick = fin;
  r.append(inp, ok); box.append(r); inp.focus();
}
// Früher pro Tag eingetippte Routine-Punkte («Heute zusätzlich») einmalig in die feste Routine übernehmen
function routineMigrieren() {
  if (cfg().routineV2) return;
  const tage = Object.keys(data.days).filter(k => k <= todayKey()).sort().reverse().slice(0, 14);
  const quelle = tage.find(k => (data.days[k].routineExtra || []).some(x => x.t && x.t.trim()));
  const neu = quelle ? data.days[quelle].routineExtra.map(x => x.t.trim()).filter(t => t && !routineList().includes(t)) : [];
  const t = data.days[todayKey()];
  if (t && t.routineExtra) { for (const x of t.routineExtra) if (x.t && x.t.trim()) { (t.routine ||= {})[x.t.trim()] = !!x.d || !!(t.routine || {})[x.t.trim()]; } delete t.routineExtra; }
  data.config = { ...cfg(), routine: [...routineList(), ...[...new Set(neu)]], routineV2: true };
  L.diary('saveConfig', data.config); if (t) { const c = cur; cur = todayKey(); save(); cur = c; }
}
function renderMood(id, key) {
  const box = $(id); box.innerHTML = '';
  MOODS.forEach(([e, t], i) => {
    const b = document.createElement('button'); b.innerHTML = `<span>${e}</span>${t}`;
    if (day()[key] === i) b.className = 'on';
    b.onclick = () => { const d = day(); d[key] = d[key] === i ? null : i; renderMood(id, key); save(); };
    box.append(b);
  });
}

// ---------- Ave Maria ----------
const SLOTS = [['m', 'Morgen', 'nach dem Aufstehen'], ['t', 'Mittag', 'zum Angelus'], ['a', 'Abend', 'vor dem Schlafen']];
// Ausrichtung: Ave Maria (katholisch), Gebet (christlich) oder Stille (ohne Konfession); gespeichert wird gleich (d.ave)
const AR = {
  katholisch: { h: 'Ave Maria durch den Tag', ok: '3 Ave Maria gebetet ✓', mittag: 'zum Angelus', gew: 'Gewissenserforschung', wz: 'Alle drei Ave Maria', btn: 'Gebetstext', txt: 'Gegrüsset seist du, Maria, voll der Gnade, der Herr ist mit dir. Du bist gebenedeit unter den Frauen, und gebenedeit ist die Frucht deines Leibes, Jesus. Heilige Maria, Mutter Gottes, bitte für uns Sünder jetzt und in der Stunde unseres Todes. Amen.', stat: 'Ave Maria', alt: 'Rosenkranz beten',
    nein: 'Fallen ist menschlich, liegen bleiben nicht. Gott wartet auf dich wie der Vater auf den verlorenen Sohn. Geh bald zur Beichte und fang morgen neu an. Du bist nicht allein.' },
  christlich: { h: 'Gebet durch den Tag', ok: 'Gebetet ✓', mittag: 'eine kurze Pause mit Gott', gew: 'Rückblick vor Gott', wz: 'Alle drei Gebetszeiten', btn: 'Vaterunser', txt: 'Vater unser im Himmel, geheiligt werde dein Name. Dein Reich komme. Dein Wille geschehe, wie im Himmel, so auf Erden. Unser tägliches Brot gib uns heute. Und vergib uns unsere Schuld, wie auch wir vergeben unsern Schuldigern. Und führe uns nicht in Versuchung, sondern erlöse uns von dem Bösen. Denn dein ist das Reich und die Kraft und die Herrlichkeit in Ewigkeit. Amen.', stat: 'Gebete', alt: 'Beten oder in der Bibel lesen',
    nein: 'Fallen ist menschlich, liegen bleiben nicht. Gott wartet auf dich wie der Vater auf den verlorenen Sohn. Bring es vor ihn, sprich mit einem Seelsorger oder einem Freund und fang morgen neu an. Du bist nicht allein.' },
  ohne: { h: 'Stille durch den Tag', ok: 'Stille gehalten ✓', mittag: 'eine Minute Pause', gew: 'Tagesrückblick', wz: 'Alle drei Momente der Stille', btn: 'Anleitung', txt: 'Setz dich bequem hin und leg das Handy weg. Schliesse die Augen und atme langsam ein und aus. Nimm wahr, wie es dir gerade geht, ohne zu urteilen. Nach etwa einer Minute öffnest du die Augen und fragst dich: Was ist jetzt wichtig?', stat: 'Momente der Stille', alt: 'Eine Minute still sein',
    nein: 'Fallen ist menschlich, liegen bleiben nicht. Sei nicht zu hart mit dir. Sprich mit jemandem, dem du vertraust, und fang morgen neu an. Du bist nicht allein.' }
};
const ar = () => AR[window.lumenAusrichtung] || AR.katholisch;
function arTexte() {
  const a = ar(); $('aveH').textContent = a.h; $('aveText').textContent = a.txt; $('gewH').textContent = a.gew; $('wzAve').textContent = a.wz;
  SLOTS[1][2] = a.mittag; $('aveTxt').textContent = $('aveText').classList.contains('hidden') ? a.btn + ' zeigen' : a.btn + ' ausblenden';
}
function renderAve() {
  const d = day(); d.ave ||= {};
  const box = $('ave'); box.innerHTML = ''; 
  for (const [k, name, sub] of SLOTS) {
    const c = d.ave[k] || 0;
    const el = document.createElement('div'); el.className = 'slot' + (c >= 3 ? ' done' : '');
    el.innerHTML = `<h4>${name}</h4><small>${c >= 3 ? ar().ok : sub}</small>`;
    // Ein Kreis pro Tageszeit: gebetet oder nicht (gespeichert als 3 Ave Maria)
    const beads = document.createElement('div'); beads.className = 'beads';
    const b = document.createElement('button'); b.className = 'bead' + (c >= 3 ? ' on' : ''); b.title = c >= 3 ? 'Erledigt – nochmals tippen zum Zurücksetzen' : 'Als gebetet abhaken';
    b.onclick = () => { d.ave[k] = c >= 3 ? 0 : 3; renderAve(); save(); };
    beads.append(b);
    el.append(beads); box.append(el);
  }
  $('avePct').textContent = `${SLOTS.filter(([k]) => (d.ave[k] || 0) >= 3).length} von 3`;
}
$('aveTxt').onclick = () => { const h = $('aveText').classList.toggle('hidden'); $('aveTxt').textContent = ar().btn + (h ? ' zeigen' : ' ausblenden'); };
document.addEventListener('lumen-ausrichtung', () => { try { arTexte(); render(); } catch {} });

// ---------- Eigene Punkte ----------
function itemRow(item, list, rerender) {
  const r = document.createElement('div'); r.className = 'row-item' + (item.d ? ' on' : '');
  const b = document.createElement('span'); b.className = 'box'; b.textContent = '✓';
  b.onclick = () => { if (!item.t) return; item.d = !item.d; r.classList.toggle('on', item.d); save(); if (list === day().routineExtra) renderRoutine(); };
  const inp = document.createElement('input'); inp.type = 'text'; inp.value = item.t; inp.placeholder = 'Neuer Punkt';
  inp.oninput = () => { item.t = inp.value; save(); };
  const del = document.createElement('button'); del.className = 'del'; del.textContent = '×'; del.title = 'Entfernen';
  del.onclick = () => { list.splice(list.indexOf(item), 1); rerender(); save(); };
  r.append(b, inp, del); return r;
}
let ownAuf = false;
function renderOwn() {
  const d = day(); d.own ||= [];
  const box = $('own'); box.innerHTML = '';
  for (const it of d.own) box.append(itemRow(it, d.own, renderOwn));
  // Leer und nicht geöffnet: eingeklappt, damit kein leerer Platz bleibt (Wunsch 17.12.)
  const leer = !d.own.some(x => x.t) && !d.notizen && !d.own.length;
  $('ownBlock').classList.toggle('zu', leer && !ownAuf);
}
$('ownKopf').onclick = () => {
  const d = day(), leer = !(d.own || []).some(x => x.t) && !d.notizen;
  if ($('ownBlock').classList.contains('zu')) ownAuf = true; else if (leer) { ownAuf = false; d.own = []; } else return;
  renderOwn(); if (ownAuf) $('notizen').focus();
};
function renderRoutineExtra() {
  const d = day(); d.routineExtra ||= [];
  const box = $('routineExtra'); box.innerHTML = '';
  for (const it of d.routineExtra) if (it.t) box.append(itemRow(it, d.routineExtra, renderRoutineExtra));
}
function addAndFocus(list, rerender, boxId) { list.push({ t: '', d: false }); rerender(); const ins = $(boxId).querySelectorAll('input'); ins[ins.length - 1].focus(); }
$('addOwn').onclick = () => addAndFocus(day().own, renderOwn, 'own');
$('addRoutine').onclick = routineNeu;

// ---------- Aufgaben ----------
function renderTasks() {
  const d = day(), box = $('tasks'); box.innerHTML = '';
  areas().forEach((name, ai) => {
    const c = document.createElement('div'); c.className = 'card area';
    // Überschrift jederzeit umbenennen (gilt ab heute; frühere Tage behalten ihren Namen)
    const label = (d.areaNames && d.areaNames[ai]) || name;
    const h = document.createElement('h4'); h.innerHTML = `<i>${AREA_ICONS[ai]}</i>`;
    const nm = document.createElement('span'); nm.className = 'aname'; nm.textContent = label; nm.title = 'Zum Umbenennen klicken';
    const pen = document.createElement('button'); pen.className = 'pen'; pen.title = 'Umbenennen'; pen.textContent = '✎';
    const edit = () => {
      const inp = document.createElement('input'); inp.type = 'text'; inp.value = label; inp.className = 'aedit'; inp.maxLength = 40;
      nm.replaceWith(inp); pen.remove(); inp.focus(); inp.select();
      let done = false;
      const fin = async ok => {
        if (done) return; done = true;
        const v = inp.value.trim();
        if (ok && v && v !== label) {
          const list = areas().slice(); list[ai] = v;
          data.config = { ...cfg(), areas: list }; await L.diary('saveConfig', data.config);
          d.areaNames = list.slice(); save();
        }
        renderTasks();
      };
      inp.onkeydown = e => { if (e.key === 'Enter') fin(true); if (e.key === 'Escape') fin(false); };
      inp.onblur = () => fin(true);
    };
    nm.onclick = edit; pen.onclick = edit;
    h.append(nm, pen); c.append(h);
    d.tasks[ai].forEach((tk, ti) => {
      const r = document.createElement('div'); r.className = 'task' + (tk.d ? ' on' : '');
      const n = document.createElement('span'); n.className = 'n'; n.textContent = ti + 1;
      const b = document.createElement('span'); b.className = 'box'; b.textContent = '✓';
      b.onclick = () => { if (!tk.t) return; tk.d = !tk.d; r.classList.toggle('on', tk.d); countTasks(); save(); };
      const inp = document.createElement('input'); inp.type = 'text'; inp.value = tk.t; inp.placeholder = ti === 0 ? 'Was ist heute wichtig?' : '';
      inp.oninput = () => { tk.t = inp.value; if (!d.areaNames) d.areaNames = areas().slice(); countTasks(); save(); };
      r.append(n, b, inp); c.append(r);
    });
    const add = document.createElement('button'); add.className = 'add'; add.textContent = '＋ weitere Aufgabe';
    add.onclick = () => { d.tasks[ai].push({ t: '', d: false }); renderTasks(); const ins = box.children[ai].querySelectorAll('input'); ins[ins.length - 1].focus(); };
    c.append(add);
    box.append(c);
  });
  countTasks();
}
function countTasks() {
  const all = day().tasks.flat().filter(t => t.t);
  $('taskPct').textContent = `${all.filter(t => t.d).length} von ${all.length}`;
  const y = data.days[addDays(cur, -1)];
  $('carry').classList.toggle('hidden', !(y && y.tasks && y.tasks.flat().some(t => t.t && !t.d)));
}
$('carry').onclick = () => {
  const y = data.days[addDays(cur, -1)], d = day();
  y.tasks.forEach((list, ai) => list.filter(t => t.t && !t.d).forEach(t => {
    if (d.tasks[ai].some(x => x.t === t.t)) return;
    const slot = d.tasks[ai].find(x => !x.t);
    if (slot) slot.t = t.t; else d.tasks[ai].push({ t: t.t, d: false });
  }));
  renderTasks(); save();
};

// ---------- Abend ----------
const PURE_YES = ['Danke, Herr, für diesen Tag. Morgen wieder, mit deiner Hilfe.', 'Ein weiterer Tag in Freiheit. Gott sei Dank!', 'Treu im Kleinen. Darauf lässt sich bauen.'];
const PURE_YES_OHNE = ['Ein weiterer Tag in Freiheit. Gut gemacht!', 'Treu im Kleinen. Darauf lässt sich bauen.', 'Heute bestanden. Morgen wieder.'];
const PURE_NO = 'Fallen ist menschlich, liegen bleiben nicht. Gott wartet auf dich wie der Vater auf den verlorenen Sohn. Geh bald zur Beichte und fang morgen neu an. Du bist nicht allein.';
// ---------- Tag abschliessen erst am Abend, vergangene Tage nur ansehen ----------
const hmMin = hm => { const [h, m] = String(hm).split(':').map(Number); return h * 60 + (m || 0); };
function clampAbschluss(v) { const m = /^\d{1,2}:\d{2}$/.test(v || '') ? hmMin(v) : 21 * 60; const c = Math.min(23 * 60 + 30, Math.max(18 * 60, m)); return String(Math.floor(c / 60)).padStart(2, '0') + ':' + String(c % 60).padStart(2, '0'); }
const abschlussAb = () => clampAbschluss(cfg().abschlussAb || '21:00');
function dayState(k) {
  const t = todayKey(), now = new Date();
  if (k === t) return 'heute';
  if (k === addDays(t, -1) && now.getHours() < 4) return 'nachfrist'; // kurz nach Mitternacht darf der Vortag noch abgeschlossen werden
  return 'zu';
}
// Abschlusszeit pro Tag: Standard aus ⚙︎, für heute anpassbar (17:00 bis 23:30)
function endeHeute(k = cur) { const e = (data.days[k] || {}).ende; if (/^\d{1,2}:\d{2}$/.test(e || '')) { const m = Math.min(23 * 60 + 30, Math.max(17 * 60, hmMin(e))); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); } return abschlussAb(); }
function finishOpen(k) {
  const st = dayState(k); if (st === 'nachfrist') return true; if (st !== 'heute') return false;
  const n = new Date(); return n.getHours() * 60 + n.getMinutes() >= hmMin(endeHeute(k));
}
function renderEndeAsk() {
  const d = data.days[cur] || {};
  const show = dayState(cur) === 'heute' && !d.ende && !finishOpen(cur) && d.rein == null;
  $('endeAsk').classList.toggle('hidden', !show);
  if (show && document.activeElement !== $('endeTime')) $('endeTime').value = abschlussAb();
}
$('endeOk').onclick = () => { const d = day(); d.ende = $('endeTime').value || abschlussAb(); save(); renderEndeAsk(); renderPure(); };
function applyReadonly() {
  const ro = dayState(cur) === 'zu';
  document.querySelector('main').classList.toggle('readonly', ro); $('roNote').classList.toggle('hidden', !ro);
  document.querySelectorAll('main .block input, main .block textarea, main .block button, main .block select').forEach(el => {
    if (ro) { if (!el.disabled) { el.dataset.ro = '1'; el.disabled = true; } } else if (el.dataset.ro) { el.disabled = false; delete el.dataset.ro; }
  });
}
function renderPure() {
  const r = day().rein;
  const open = finishOpen(cur);
  $('pureYes').disabled = $('pureNo').disabled = !open;
  $('pureYes').classList.toggle('on', r === true); $('pureNo').classList.toggle('on', r === false);
  $('pureMsg').textContent = r === true ? (window.lumenAusrichtung === 'ohne' ? PURE_YES_OHNE : PURE_YES)[keyToDate(cur).getDate() % 3] : r === false ? ar().nein
    : (!open && dayState(cur) === 'heute' ? `Den Tag schliesst du am Abend ab, heute ab ${endeHeute()} Uhr. Bis dahin: Schritt für Schritt.` : '');
  if (!open && dayState(cur) === 'heute' && r == null) { const a = document.createElement('button'); a.className = 'link'; a.textContent = ' Zeit ändern'; a.onclick = () => { const d = day(); delete d.ende; $('endeAsk').classList.remove('hidden'); $('endeTime').value = endeHeute(); $('endeTime').focus(); window.scrollTo({ top: 0, behavior: 'smooth' }); }; $('pureMsg').append(a); }
  // Nach einem Fall: ehrlicher, aufrichtender Hinweis aus der Forschung (gegen Scham-Spirale)
  let fh = $('fallHelp'); if (!fh) { fh = document.createElement('div'); fh.id = 'fallHelp'; fh.className = 'fallhelp'; $('pureMsg').after(fh); }
  if (r === false) { const m = lumenMotivation('fall', keyToDate(cur).getDate()); fh.innerHTML = '<b></b> <span></span><small></small>'; fh.querySelector('b').textContent = m.h + '.'; fh.querySelector('span').textContent = m.t; fh.querySelector('small').textContent = m.q; fh.classList.remove('hidden'); }
  else fh.classList.add('hidden');
}
function renderWissen() {
  const n = streakAt(todayKey());
  const m = lumenMotivation(n < 3 ? ['drang', 'fall', 'glaube'] : n < 30 ? ['drang', 'weg', 'glaube'] : ['weg', 'warum', 'glaube'], Math.floor(keyToDate(cur).getTime() / 864e5));
  $('wH').textContent = m.h; $('wT').textContent = m.t; $('wQ').textContent = 'Quelle: ' + m.q;
}
$('wMore').onclick = () => L.ui('openWarum');
$('pureYes').onclick = () => { if (!finishOpen(cur)) return; const d = day(); d.rein = d.rein === true ? null : true; renderPure(); save(); setTimeout(renderPhase, 800); };
$('pureNo').onclick = () => { if (!finishOpen(cur)) return; const d = day(); d.rein = d.rein === false ? null : false; renderPure(); save(); if (cur === todayKey()) L.diary('fall', d.rein === false); setTimeout(renderPhase, 800); };

for (let i = 0; i < 3; i++) $('dank' + i).addEventListener('input', e => { const d = day(); d.dank ||= ['', '', '']; d.dank[i] = e.target.value; save(); });
$('impA').addEventListener('input', e => { day().impuls = e.target.value; save(); });
for (const id of ['leitsatz', 'minus', 'plus', 'gefuehle', 'notizen']) $(id).addEventListener('input', e => { day()[id] = e.target.value; save(); });

// ---------- Schwierige Momente und Überblick ----------
function renderMoments() {
  const d = data.days[cur] || {}, box = $('moments'); box.innerHTML = '';
  const nf = d.notfall || [], fk = d.fokus || [], sp = d.sperren || [];
  $('momentsPill').textContent = nf.length + fk.length + sp.length ? `${nf.length} Notfall · ${sp.length} gesperrt · ${fk.length} Fokus` : 'keine';
  if (!nf.length && !fk.length && !sp.length) { const p = document.createElement('p'); p.className = 'empty'; p.textContent = 'Hier erscheint automatisch, wenn du den Notfall-Knopf drückst oder der Fokus-Wächter dich unterbricht.'; box.append(p); }
  nf.forEach((e, i) => {
    const el = document.createElement('div'); el.className = 'moment';
    const h = document.createElement('div'); h.className = 'mh';
    h.innerHTML = `<b>${e.zeit}</b><span class="tag sos">Notfall</span>` + (e.widerstanden ? '<span class="tag won">widerstanden ✓</span>' : '');
    if (e.alternative) { const c = document.createElement('span'); c.className = 'tag won'; c.textContent = '→ ' + e.alternative; h.append(c); }
    if (e.drang) { const c = document.createElement('span'); c.className = 'tag drg'; c.textContent = 'Drang ' + e.drang + '/10'; h.append(c); }
    for (const t of e.gefuehle || []) { const c = document.createElement('span'); c.className = 'tag feel'; c.textContent = t; h.append(c); }
    for (const t of e.ausloeser || []) { const c = document.createElement('span'); c.className = 'tag'; c.textContent = t; h.append(c); }
    const ta = document.createElement('textarea'); ta.rows = 2; ta.value = e.gedanken || ''; ta.placeholder = 'Gedanken und Schwierigkeiten …';
    let tt = null; ta.oninput = () => { e.gedanken = ta.value; clearTimeout(tt); tt = setTimeout(() => L.diary('noteMoment', { date: cur, i, gedanken: ta.value }), 400); };
    el.append(h, ta); box.append(el);
  });
  for (const e of sp) {
    const el = document.createElement('div'); el.className = 'moment';
    const h = document.createElement('div'); h.className = 'mh';
    h.innerHTML = `<b>${e.zeit}</b><span class="tag blk">${e.art === 'suche' ? 'Gesperrt' : 'Gesperrte Seite'}</span><span class="tag">${e.art === 'text' ? 'unangemessener Text' : e.art === 'abend' ? 'Abendruhe' : e.art === 'suche' ? 'gesperrte Suche' : e.art === 'video' ? 'gesperrtes Video' : e.art === 'live' ? 'angehaltener Livestream' : e.art === 'kanal' ? 'Telegram-Kanal' : 'explizite Seite'}</span>`;
    const p = document.createElement('p'); p.className = 'fk'; p.textContent = 'Lumen hat eine Seite gesperrt. Was war in diesem Moment los? Schreib es oben unter „Welt der Gefühle“ oder drück beim nächsten Mal früher den Notfall-Knopf.';
    el.append(h, p); box.append(el);
  }
  for (const f of fk) {
    const el = document.createElement('div'); el.className = 'moment';
    const h = document.createElement('div'); h.className = 'mh';
    h.innerHTML = `<b>${f.zeit}</b><span class="tag focus">${f.art === 'long' ? 'Pause' : f.art === 'fokuszeit-beendet' ? 'Fokuszeit beendet' : 'Fokus'}</span>`;
    const p = document.createElement('p'); p.className = 'fk';
    if (f.art === 'fokuszeit-beendet') { p.textContent = `«${f.ziel}» wurde vorzeitig beendet. Was hat dich rausgeholt?`; el.append(h, p); box.append(el); continue; }
    p.textContent = `Wollte: ${f.ziel || '–'} · Hilfreich: ${f.hilft ? 'ja' : 'nein'} · Nächster Schritt: ${f.naechster || '–'}`;
    el.append(h, p); box.append(el);
  }
  // Überblick der letzten 7 Tage
  let n = 0, won = 0, foc = 0, blk = 0; const trig = {}, feel = {}, hours = {};
  for (let i = 0; i < 7; i++) {
    const x = data.days[addDays(todayKey(), -i)]; if (!x) continue;
    for (const e of x.notfall || []) { n++; if (e.widerstanden) won++; for (const t of e.ausloeser || []) trig[t] = (trig[t] || 0) + 1; for (const t of e.gefuehle || []) feel[t] = (feel[t] || 0) + 1; const hh = +e.zeit.slice(0, 2); const part = hh < 12 ? 'morgens' : hh < 18 ? 'nachmittags' : hh < 22 ? 'abends' : 'spät nachts'; hours[part] = (hours[part] || 0) + 1; }
    foc += (x.fokus || []).length; blk += (x.sperren || []).filter(e => e.art !== 'abend').length;
  }
  const top = Object.entries(trig).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
  const topF = Object.entries(feel).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
  const when = Object.entries(hours).sort((a, b) => b[1] - a[1])[0];
  $('overview').innerHTML = '';
  const o = document.createElement('div');
  o.innerHTML = `<h3>Letzte 7 Tage</h3><div class="ostats"><div><b>${n}</b><span>Notfall-Momente</span></div><div><b>${won}</b><span>davon widerstanden</span></div><div><b>${blk}</b><span>gesperrte Seiten</span></div></div>`;
  if (top.length || topF.length || when) { const p = document.createElement('p'); p.className = 'oinsight';
    p.textContent = (topF.length ? `Meist fühlst du dich dabei ${topF.join(', ')}. ` : '') + (top.length ? `Häufigste Auslöser: ${top.join(', ')}. ` : '') + (when ? `Am schwierigsten ist es meist ${when[0]}.` : ''); o.append(p); }
  $('overview').append(o);
  L.diary('risk').then(r => {
    if (!r || !r.learning) return;
    const p = document.createElement('p'); p.className = 'learned';
    p.textContent = r.slots.length
      ? `Lumen hat gelernt: Schwierig ist es oft ${r.slots.join(' und ')}. In dieser Zeit ist Lumen strenger und erinnert dich vorher an dein Warum.`
      : `Lumen lernt noch deine schwierigen Zeiten (${r.events} Momente gesammelt). Je ehrlicher du den Notfall-Knopf nutzt, desto besser hilft Lumen dir zur richtigen Zeit.`;
    o.append(p);
  });
}
L.on('diary-changed', async () => {
  const fresh = await L.diary('get');
  for (const [k, v] of Object.entries(fresh.days || {})) {
    data.days[k] ||= {};
    for (const f of ['notfall', 'fokus', 'siege', 'sperren', 'bewegung']) { if (v[f] != null) data.days[k][f] = v[f]; else if (f === 'bewegung') delete data.days[k][f]; }
  }
  renderMoments(); renderStreak(); renderMove(day());
});

function render() {
  const d = day();
  if (cur === todayKey()) routineMigrieren();
  ownAuf = false;
  renderDate(); renderPhase(); renderMoments(); renderRoutine(); renderRoutineExtra(); renderAve(); renderOwn(); renderTasks(); renderPure(); renderStreak();
  renderMood('moodM', 'moodM'); renderMood('moodA', 'moodA');
  for (const id of ['leitsatz', 'minus', 'plus', 'gefuehle', 'notizen']) $(id).value = d[id] || '';
  for (let i = 0; i < 3; i++) $('dank' + i).value = (d.dank || [])[i] || '';
  $('impA').value = d.impuls || '';
  renderZeit(d);
  renderWeg(d); renderWoche(d); renderMove(d); renderWissen();
  const why = cfg().why;
  $('whyBox').classList.toggle('hidden', !why); $('whyTxt').textContent = why || '';
  applyReadonly(); renderEndeAsk();
}
setInterval(() => { renderPure(); applyReadonly(); renderEndeAsk(); }, 60000);
function go(k) { if (k > todayKey()) return; if (isEmpty(data.days[cur])) delete data.days[cur]; cur = k; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
$('prev').onclick = () => go(addDays(cur, -1));
$('next').onclick = () => go(addDays(cur, 1));
$('today').onclick = () => go(todayKey());

// ---------- Monatsrückblick ----------
let mCur = null;
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
function bars(id, counts, cls) {
  const box = $(id); box.innerHTML = '';
  const e = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (!e.length) { box.innerHTML = '<p class="empty2">Noch nichts eingetragen.</p>'; return; }
  const max = e[0][1];
  for (const [k, n] of e) { const r = document.createElement('div'); r.className = 'bar ' + (cls || ''); const a = document.createElement('span'); a.textContent = k; const i = document.createElement('i'); i.style.width = (n / max * 60 + 4) + '%'; const b = document.createElement('b'); b.textContent = n + '×'; r.append(a, i, b); box.append(r); }
}
function showMonth(y, m) {
  mCur = [y, m];
  $('mTitle').textContent = MONTHS[m] + ' ' + y;
  const first = new Date(y, m, 1), days = new Date(y, m + 1, 0).getDate();
  const cal = $('mCal'); cal.innerHTML = '';
  for (const w of ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']) { const h = document.createElement('div'); h.className = 'wd'; h.textContent = w; cal.append(h); }
  for (let i = 0; i < (first.getDay() + 6) % 7; i++) cal.append(document.createElement('span'));
  const st = { rein: 0, fall: 0, notfall: 0, won: 0, ave: 0, tasks: 0, routine: 0, rTotal: 0 }, feel = {}, trig = {}, plus = [], words = [], mood = [];
  let best = 0, run = 0;
  for (let d = 1; d <= days; d++) {
    const k = todayKey(new Date(y, m, d)), x = data.days[k] || {};
    const el = document.createElement('div'); el.className = 'd' + (x.rein === true ? ' y' : x.rein === false ? ' n' : '') + (k > todayKey() ? ' f' : '');
    el.textContent = d; if ((x.notfall || []).length) { const s = document.createElement('i'); s.className = 's'; el.append(s); }
    if (k <= todayKey()) { el.style.cursor = 'pointer'; el.onclick = () => { $('monthModal').classList.add('hidden'); go(k); }; }
    cal.append(el);
    if (x.rein === true) { st.rein++; run++; best = Math.max(best, run); } else { run = 0; if (x.rein === false) st.fall++; }
    for (const e of x.notfall || []) { st.notfall++; if (e.widerstanden) st.won++; for (const f of e.gefuehle || []) feel[f] = (feel[f] || 0) + 1; for (const t of e.ausloeser || []) trig[t] = (trig[t] || 0) + 1; }
    st.ave += Object.values(x.ave || {}).reduce((a, b) => a + b, 0);
    st.tasks += (x.tasks || []).flat().filter(t => t && t.t && t.d).length;
    if (x.plus) plus.push([d, x.plus.split('\n')[0]]);
    if (x.gefuehle) { const s1 = x.gefuehle.split(/(?<=[.!?])\s/)[0]; if (s1.length > 15) words.push([d, s1]); }
    mood.push([x.moodM, x.moodA]);
  }
  $('mStats').innerHTML = document.documentElement.classList.contains('modus-glaube') ? `<div><b>${st.ave}</b><span>${ar().stat}</span></div><div><b>${st.tasks}</b><span>Aufgaben erledigt</span></div>` : `<div><b>${st.rein}</b><span>Tage in Reinheit</span></div><div><b>${best}</b><span>längster Lauf</span></div><div><b>${st.won}/${st.notfall}</b><span>Notfälle widerstanden</span></div><div><b>${st.ave}</b><span>${ar().stat}</span></div>`;
  bars('mFeel', feel, 'feel'); bars('mTrig', trig);
  const mc = $('mMood'); mc.innerHTML = '';
  for (const [a, b] of mood) { const c = document.createElement('div'); for (const [v, cls] of [[a, ''], [b, 'a']]) { const i = document.createElement('i'); i.className = cls; i.style.height = v == null ? '0' : ((v + 1) * 9) + 'px'; c.append(i); } mc.append(c); }
  const list = (id, arr) => { const ul = $(id); ul.innerHTML = ''; if (!arr.length) { ul.innerHTML = '<li class="empty2" style="list-style:none">Noch keine Einträge.</li>'; return; }
    for (const [d, t] of arr.slice(-6)) { const li = document.createElement('li'); li.textContent = t; const sm = document.createElement('small'); sm.textContent = d + '. ' + MONTHS[m].slice(0, 3); li.append(sm); ul.append(li); } };
  list('mPlus', plus); list('mWords', words);
  const now = new Date(); $('mNext').disabled = y > now.getFullYear() || (y === now.getFullYear() && m >= now.getMonth());
  $('monthModal').classList.remove('hidden');
}
$('monthBtn').onclick = () => { const d = keyToDate(cur); showMonth(d.getFullYear(), d.getMonth()); };
$('mPrev').onclick = () => { let [y, m] = mCur; m--; if (m < 0) { m = 11; y--; } showMonth(y, m); };
$('mNext').onclick = () => { let [y, m] = mCur; m++; if (m > 11) { m = 0; y++; } showMonth(y, m); };
// Am Monatsanfang automatisch den Rückblick auf den letzten Monat zeigen (einmal)
function autoMonth() {
  const now = new Date(), pm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const key = pm.getFullYear() + '-' + (pm.getMonth() + 1);
  const had = Object.keys(data.days).some(k => k.startsWith(todayKey(pm).slice(0, 7)));
  if (now.getDate() <= 7 && had && cfg().lastMonthShown !== key) {
    data.config = { ...cfg(), lastMonthShown: key }; L.diary('saveConfig', data.config);
    showMonth(pm.getFullYear(), pm.getMonth());
  }
}

// ---------- Hilfe ----------
let tmr = null;
$('sos').onclick = async () => {
  const r = await L.diary('sos'), until = r.until;
  setupSosNote(a => L.diary('sosNote', a), r);
  setupAlternatives(a => L.diary('sosNote', a), alternatives(), r.alternative);
  window.sosChanged = sel => lumenPlans(cfg().plaene || [], sel); sosChanged(sosSel);
  lumenWave(a => L.diary('sosNote', a), () => sosSel.drang);
  clearInterval(tmr);
  const tick = () => {
    const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    $('tmr').textContent = left ? String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0') : '✓';
    $('tmrTxt').textContent = left ? 'Der Browser ist gesperrt, bis die Zeit um ist. Nutze sie für die Schritte unten.' : 'Geschafft. Gott sei Dank!';
    if (!left) clearInterval(tmr);
  };
  tick(); tmr = setInterval(tick, 1000);
  $('sosWhy').textContent = cfg().why || 'Trage dein Warum unter ⚙︎ ein. Es hilft, sich in schweren Momenten daran zu erinnern.';
  $('sosContact').textContent = cfg().contact ? `Schreib oder ruf jetzt ${cfg().contact} an. Ein ehrliches Wort nimmt der Versuchung die Kraft.` : 'Melde dich bei deiner Vertrauensperson. Ein ehrliches Wort nimmt der Versuchung die Kraft.';
  $('sosModal').classList.remove('hidden');
};

// ---------- Anpassen ----------
let editPlans = [];
function renderPlanEditor() {
  const box = $('cPlans'); box.innerHTML = '';
  editPlans.forEach((p, i) => {
    const r = document.createElement('div'); r.className = 'planrow';
    const w = document.createElement('input'); w.type = 'text'; w.setAttribute('list', 'wennList'); w.placeholder = 'Wenn … (z. B. Allein am Abend)'; w.value = p.wenn; w.oninput = () => p.wenn = w.value;
    const d = document.createElement('input'); d.type = 'text'; d.placeholder = 'dann … (z. B. gehe ich spazieren)'; d.value = p.dann; d.oninput = () => p.dann = d.value;
    const x = document.createElement('button'); x.className = 'del'; x.textContent = '×'; x.onclick = () => { editPlans.splice(i, 1); renderPlanEditor(); };
    r.append(w, d, x); box.append(r);
  });
}
$('cPlanAdd').onclick = () => { editPlans.push({ wenn: '', dann: '' }); renderPlanEditor(); };

$('cfg').onclick = () => {
  const c = cfg();
  $('cRoutine').value = routineList().join('\n'); $('cAreas').value = areas().join(', ');
  $('cAlt').value = alternatives().join('\n');
  editPlans = (c.plaene || []).map(p => ({ ...p })); if (!editPlans.length) editPlans = [{ wenn: 'Allein am Abend', dann: 'gehe ich zu den anderen oder rufe jemanden an' }, { wenn: 'müde', dann: 'lege ich das Gerät weg und gehe schlafen' }];
  $('wennList').innerHTML = ''; for (const w of [...FEELINGS, ...TRIGGERS]) { const o = document.createElement('option'); o.value = w; $('wennList').append(o); }
  renderPlanEditor();
  $('cWhy').value = c.why || ''; $('cContact').value = c.contact || '';
  $('cAbschluss').value = c.abschlussAb || '21:00';
  $('cMorning').value = c.morning ?? '07:00'; $('cEvening').value = c.evening ?? '21:30'; $('cGoal').value = c.goal || 30;
  $('bMsg').textContent = cfg().lastBackup ? 'Letzte Sicherung: ' + keyToDate(cfg().lastBackup).toLocaleDateString((window.LUMEN_LOCALE || 'de-CH')) : 'Noch keine Sicherung erstellt.';
  syncStatus();
  $('cfgModal').classList.remove('hidden');
};
$('cSave').onclick = async () => {
  const a = $('cAreas').value.split(',').map(s => s.trim()).filter(Boolean);
  data.config = {
    ...cfg(),
    routine: $('cRoutine').value.split('\n').map(s => s.trim()).filter(Boolean),
    areas: a.length === 3 ? a : DEFAULT_AREAS,
    plaene: editPlans.filter(p => p.wenn.trim() && p.dann.trim()).map(p => ({ wenn: p.wenn.trim(), dann: p.dann.trim().replace(/\.$/, '') })),
    alternativen: $('cAlt').value.split('\n').map(x => x.trim()).filter(Boolean),
    why: $('cWhy').value.trim(), contact: $('cContact').value.trim(),
    morning: $('cMorning').value, evening: $('cEvening').value, abschlussAb: clampAbschluss($('cAbschluss').value),
    goal: Math.max(1, parseInt($('cGoal').value, 10) || 30)
  };
  await L.diary('saveConfig', data.config);
  $('cfgModal').classList.add('hidden'); render();
};
document.querySelectorAll('.modal').forEach(m => m.addEventListener('click', e => {
  if (e.target === m || e.target.hasAttribute('data-close')) m.classList.add('hidden');
}));
document.addEventListener('keydown', e => { if (e.key === 'Escape') document.querySelectorAll('.modal').forEach(m => m.classList.add('hidden')); });

L.diary('get').then(d => { data = d || data; data.days ||= {}; render(); setTimeout(autoMonth, 600); });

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

// ---------- Bildschirmzeit ----------
function fmtMin(sec) { const m = Math.round(sec / 60); return m < 60 ? m + ' Min.' : Math.floor(m / 60) + ' Std. ' + (m % 60 ? (m % 60) + ' Min.' : ''); }
function renderZeit(d) {
  const z = d.zeit, card = $('zeitCard');
  if (!z || z.surf < 60) { card.classList.add('hidden'); return; }
  card.classList.remove('hidden');
  const pct = Math.round(100 * z.ablenkung / z.surf);
  $('zeitAbl').style.width = pct + '%';
  $('zeitTxt').textContent = (cur === todayKey() ? 'Heute' : 'An diesem Tag') + ' im Browser: ' + fmtMin(z.surf).trim() + ', davon ' +
    (z.ablenkung < 60 ? 'kaum Zeit' : fmtMin(z.ablenkung).trim()) + ' auf Ablenkungsseiten (' + pct + ' %).' +
    (pct >= 40 ? ' Was hat dich heute so stark abgelenkt?' : pct <= 15 ? ' Gut fokussiert!' : '');
}

// ---------- Sicherung ----------
async function backupAction(cmd) {
  const pw = $('bPw').value; $('bMsg').textContent = '';
  const r = await L.diary(cmd, pw);
  if (!r || !r.ok) { if (r && r.error) $('bMsg').textContent = r.error; return; }
  $('bPw').value = '';
  if (cmd === 'backup') { data.config = { ...cfg(), lastBackup: todayKey() }; $('bMsg').textContent = 'Gesichert als ' + r.file + '.'; }
  else { $('bMsg').textContent = r.added ? r.added + ' Tage aus der Sicherung übernommen.' : 'Alle Tage der Sicherung waren schon vorhanden.'; data = await L.diary('get'); render(); }
}
$('bSave').onclick = () => backupAction('backup');
$('bLoad').onclick = () => backupAction('restore');

// ---------- Abgleich mit dem iPhone ----------
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'gerade eben' : m < 60 ? 'vor ' + m + ' Min.' : new Date(t).toLocaleString((window.LUMEN_LOCALE || 'de-CH'), { dateStyle: 'short', timeStyle: 'short' }); };
async function syncStatus() {
  // Der alte Tagebuch-Abgleich (nur Tagebuch, mit dem iPhone) läuft weiter, bis er ausgeschaltet wird; neu gibt es die Seite «Abgleich zwischen Geräten»
  const st = await L.diary('syncStatus'); if (!st) return;
  $('sOff').classList.toggle('hidden', !st.on); $('sOn').classList.toggle('hidden', !st.on); $('sPw').classList.add('hidden');
  $('sMsg').textContent = st.on ? (st.error ? st.error : 'Der alte Tagebuch-Abgleich mit dem iPhone ist noch an. Zuletzt: ' + (st.last ? ago(st.last) : 'noch nie') + '.') : '';
}
$('sOpen').onclick = () => L.ui('seite', 'abgleich');
$('sOn').onclick = async () => {
  $('sMsg').textContent = 'Einen Moment …';
  const r = await L.diary('syncSetupAgain');
  if (r && r.ok === false && r.error) { $('sMsg').textContent = r.error; return; }
  data = await L.diary('get'); render(); syncStatus();
};
$('sOff').onclick = async () => { await L.diary('syncOff'); syncStatus(); };

// Sprung aus dem Kalender auf einen bestimmten Tag
L.on('do', cmd => { if (typeof cmd === 'string' && cmd.startsWith('goto:')) { const k = cmd.slice(5); if (k <= todayKey()) { cur = k; render(); window.scrollTo(0, 0); } } });

// ---------- 30-Tage-Weg ----------
function wegDay(k = cur) {
  const w = cfg().weg; if (!w || !w.start) return 0;
  return Math.round((keyToDate(k) - keyToDate(w.start)) / 86400000) + 1;
}
function renderWeg(d) {
  const ar0 = window.lumenAusrichtung || 'katholisch', W = window.LUMEN_WEG.map(t => t[0] !== 'Die Sakramente' || ar0 === 'katholisch' ? t : ar0 === 'christlich'
    ? ['Gottesdienst und Gemeinschaft', 'Gnade ist keine Theorie. Gottesdienst, Abendmahl und Gemeinschaft stärken.', 'Plane deinen nächsten Gottesdienst oder ein Gespräch mit einem Seelsorger.', 'Was hält mich davon ab?']
    : ['Gemeinschaft', 'Niemand wird allein frei. Menschen, die mit dir gehen, stärken dich.', 'Verabrede dich diese Woche mit einem Menschen, der dir guttut.', 'Was hält mich davon ab?']);
  const n = wegDay();
  const started = n >= 1 && n <= W.length;
  $('wegBody').classList.toggle('hidden', !started); $('wegStart').classList.toggle('hidden', started);
  if (!started) {
    $('wegT').textContent = n > W.length ? 'Geschafft!' : 'Dein Weg in 30 Tagen';
    $('wegN').textContent = n > W.length ? '30/30' : '';
    $('wegStartTxt').textContent = n > W.length ? 'Du hast den 30-Tage-Weg abgeschlossen. Gott sei Dank! Du kannst ihn jederzeit neu beginnen, deine Antworten bleiben im Tagebuch.' : 'Ein geführter Weg: jeden Tag ein kurzer Gedanke, eine kleine Übung und eine Frage. Etwa fünf Minuten am Tag.';
    $('wegGo').textContent = n > W.length ? 'Neu beginnen' : 'Weg beginnen';
    $('wegGo').classList.toggle('hidden', cur !== todayKey());
    return;
  }
  const [t, i, u, f] = W[n - 1], x = d.weg || {};
  $('wegT').textContent = t; $('wegN').textContent = `Tag ${n}/30`;
  $('wegI').textContent = i; $('wegU').textContent = u; $('wegF').textContent = f;
  $('wegDone').checked = !!x.done; $('wegA').value = x.antwort || '';
}
$('wegGo').onclick = async () => { data.config = { ...cfg(), weg: { start: todayKey() } }; await L.diary('saveConfig', data.config); render(); };
$('wegDone').onchange = e => { const d = day(); d.weg = { ...(d.weg || {}), n: wegDay(), done: e.target.checked }; save(); };
$('wegA').addEventListener('input', e => { const d = day(); d.weg = { ...(d.weg || {}), n: wegDay(), antwort: e.target.value }; save(); });

// ---------- Sonntags-Wochenrückblick ----------
const W_KEYS = ['gut', 'schwer', 'dank', 'vorsatz', 'gutes'];
function renderWoche(d) {
  const sunday = keyToDate(cur).getDay() === 0;
  $('woche').classList.toggle('hidden', !sunday); if (!sunday) return;
  const w = d.woche || {}; for (const k of W_KEYS) $('w_' + k).value = w[k] || '';
  $('wzArt').value = (w.ziel && w.ziel.art) || ''; $('wzN').value = (w.ziel && w.ziel.n) || ''; $('wzEinheit').textContent = w.ziel && w.ziel.art === 'bewegung' ? 'Mal' : 'Tage';
  let rein = 0, notfall = 0, dank = 0, eintraege = 0;
  for (let i = 0; i < 7; i++) { const x = data.days[addDays(cur, -i)] || {}; if (x.rein === true) rein++; notfall += (x.notfall || []).length; if ((x.dank || []).some(Boolean)) dank++; if (!isEmpty(x)) eintraege++; }
  $('wStats').textContent = document.documentElement.classList.contains('modus-glaube') ? `Diese Woche: ${eintraege} Tage im Tagebuch, an ${dank} Tagen Dankbarkeit notiert.` : `Diese Woche: ${eintraege} Tage im Tagebuch, ${rein} Tage in Reinheit, ${notfall}× Notfall-Hilfe, an ${dank} Tagen Dankbarkeit notiert.`;
}
function wzSave() { const d = day(), art = $('wzArt').value; d.woche = { ...(d.woche || {}), ziel: art ? { art, n: Math.max(1, Math.min(21, +$('wzN').value || 5)) } : null }; $('wzEinheit').textContent = art === 'bewegung' ? 'Mal' : 'Tage'; save(); }
$('wzArt').addEventListener('change', () => { if ($('wzArt').value && !$('wzN').value) $('wzN').value = 5; wzSave(); }); $('wzN').addEventListener('input', wzSave);
for (const k of W_KEYS) $('w_' + k).addEventListener('input', e => { const d = day(); d.woche = { ...(d.woche || {}), [k]: e.target.value }; save(); });

// ---------- Bisherige Tage (einmalig am Anfang) ----------
function renderPrior() {
  const show = !cfg().vorher && !Object.values(data.days).some(x => x && x.rein === false);
  $('prior').classList.toggle('hidden', !show);
  if (show) $('priorDate').max = addDays(todayKey(), -1);
}
$('priorDate').oninput = () => {
  const v = $('priorDate').value; if (!v) { $('priorN').textContent = ''; return; }
  const n = Math.round((keyToDate(addDays(todayKey(), -1)) - keyToDate(v)) / 864e5) + 1;
  $('priorN').textContent = n >= 1 ? `= ${n} ${n === 1 ? 'Tag' : 'Tage'} bis gestern` : '';
};
$('priorGo').onclick = async () => {
  const v = $('priorDate').value; if (!v) { $('priorMsg').textContent = 'Bitte zuerst ein Datum wählen.'; return; }
  const r = await L.diary('setPrior', { from: v });
  if (!r || !r.ok) { $('priorMsg').textContent = (r && r.error) || 'Nicht möglich.'; return; }
  data = await L.diary('get'); data.days ||= {}; render();
};
$('priorSkip').onclick = async () => { await L.diary('skipPrior'); data = await L.diary('get'); data.days ||= {}; render(); };

// ---------- Bewegung statt Bildschirm ----------
const MOVE_ANLASS = { notfall: 'im Notfall', fokus: 'in der Fokus-Pause', risiko: 'in schwieriger Zeit', tagebuch: '' };
function renderMove(d) {
  const list = $('moveDone'); list.textContent = '';
  (d.bewegung || []).forEach((m, i) => {
    const r = document.createElement('div'); r.className = 'move done';
    r.innerHTML = '<span class="mi">✓</span><div><b></b><small></small></div>';
    r.querySelector('b').textContent = m.t; r.querySelector('small').textContent = [m.zeit, MOVE_ANLASS[m.anlass]].filter(Boolean).join(' · ');
    if (cur === todayKey()) { const x = document.createElement('button'); x.className = 'link'; x.textContent = 'entfernen'; x.onclick = () => L.diary('unmove', i); r.append(x); }
    list.append(r);
  });
  const box = $('moveBox');
  if (cur !== todayKey()) { box.textContent = ''; return; }
  const done = m => L.diary('move', m).then(() => setTimeout(() => lumenMoveBox(box, done, 'tagebuch'), 1500));
  if (!box.childElementCount) lumenMoveBox(box, done, 'tagebuch');
}

window.lumenModus = () => { try { renderPhase(); render(); } catch {} };
