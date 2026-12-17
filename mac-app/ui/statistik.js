const $ = id => document.getElementById(id);
const MOODS = ['😣', '😕', '😐', '🙂', '😊'];
const key = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
let data = null, span = 30;
function tile(box, val, label) { const t = document.createElement('div'); t.className = 't'; const b = document.createElement('b'); b.textContent = val; const s = document.createElement('span'); s.textContent = label; t.append(b, s); box.append(t); }
function render() {
  const days = [], now = new Date();
  for (let i = span - 1; i >= 0; i--) { const d = new Date(now); d.setDate(now.getDate() - i); days.push([key(d), data.days[key(d)] || {}]); }
  const c = data.config || {}, routine = Array.isArray(c.routine) ? c.routine : [];
  let rein = 0, fall = 0, best = 0, run = 0, rFull = 0, rDays = 0, ave = 0, bew = 0, nf = 0, sieg = 0, surf = 0, surfDays = 0, abl = 0, dank = 0, fok = 0;
  const mM = [], mA = [];
  for (const [, x] of days) {
    if (x.rein === true) { rein++; run++; best = Math.max(best, run); } else if (x.rein === false) { fall++; run = 0; } 
    if (routine.length && x.routine) { rDays++; if (routine.every(r => x.routine[r])) rFull++; }
    if (['m', 't', 'a'].every(k => (x.ave || {})[k] >= 3)) ave++;
    bew += (x.bewegung || []).length; nf += (x.notfall || []).length; sieg += (x.notfall || []).filter(n => n.widerstanden).length;
    if (x.zeit) { surf += x.zeit.surf || 0; abl += x.zeit.ablenkung || 0; surfDays++; }
    if ((x.dank || []).some(Boolean)) dank++;
    fok += (x.fokus || []).length;
    if (x.moodM != null) mM.push(x.moodM); if (x.moodA != null) mA.push(x.moodA);
  }
  const T = $('tiles'); T.innerHTML = '';
  const G = document.documentElement.classList.contains('modus-glaube');
  if (!G) { tile(T, rein, 'reine Tage eingetragen'); tile(T, best, 'längste Serie im Zeitraum'); tile(T, fall, 'Tage gefallen'); }
  tile(T, rDays ? Math.round(100 * rFull / rDays) + '%' : 'keine', 'ganze Morgenroutine');
  tile(T, ave, 'Tage mit allen drei Ave'); tile(T, bew, 'Mal Bewegung'); if (!G) tile(T, nf ? `${sieg}/${nf}` : '0', 'Notfall-Hilfe: widerstanden/genutzt'); tile(T, dank, 'Tage Dankbarkeit');
  tile(T, surfDays ? Math.round(surf / surfDays / 60) + ' Min.' : '0 Min.', 'Browserzeit pro Tag (Ø)'); tile(T, surf ? Math.round(100 * abl / surf) + '%' : '0 %', 'davon Ablenkung'); tile(T, fok, 'Fokus-Unterbrechungen');
  const st = $('strip'); st.innerHTML = '';
  for (const [k, x] of days) { const i = document.createElement('i'); if (x.rein === true) i.className = 'r'; else if (x.rein === false) i.className = 'f'; if (k === key(now)) i.classList.add('h'); i.title = k; st.append(i); }
  const ch = $('chart'); ch.innerHTML = '';
  const last = days.slice(-Math.min(span, 60)); const max = Math.max(60, ...last.map(([, x]) => (x.zeit && x.zeit.surf) || 0));
  for (const [k, x] of last) { const d = document.createElement('div'); const v = (x.zeit && x.zeit.surf) || 0; d.style.height = (100 * v / max) + '%'; if (x.zeit && x.zeit.ablenkung > v / 2) d.className = 'ab'; d.title = `${k}: ${Math.round(v / 60)} Min.`; ch.append(d); }
  $('chartLeg').textContent = `Letzte ${last.length} Tage · höchster Wert ${Math.round(max / 60)} Min. · rot = mehr als die Hälfte Ablenkung`;
  const M = $('mood'); M.innerHTML = '';
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const am = avg(mM), aa = avg(mA);
  tile(M, am == null ? 'noch offen' : MOODS[Math.round(am)], 'Stimmung am Morgen (Ø)'); tile(M, aa == null ? 'noch offen' : MOODS[Math.round(aa)], 'Stimmung am Abend (Ø)');
}
for (const b of document.querySelectorAll('#seg button')) b.onclick = () => { span = +b.dataset.v; document.querySelectorAll('#seg button').forEach(x => x.classList.toggle('on', x === b)); render(); };
window.lumen.diary('get').then(d => { data = d || { days: {} }; render(); });
window.lumenModus = () => { if (data) render(); };
