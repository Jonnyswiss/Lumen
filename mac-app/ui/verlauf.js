const k = window.lumen, $ = id => document.getElementById(id);
let all = [], canDel = false;
const dayName = t => {
  const d = new Date(t), today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((today - new Date(d).setHours(0, 0, 0, 0)) / 86400000);
  if (diff === 0) return 'Heute'; if (diff === 1) return 'Gestern';
  return d.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { weekday: 'long', day: 'numeric', month: 'long' });
};
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
function render() {
  const q = $('q').value.trim().toLowerCase(), list = $('list'); list.textContent = '';
  const items = all.filter(h => !q || (h.ti + ' ' + h.u).toLowerCase().includes(q)).slice(0, 1500);
  if (!items.length) { const p = document.createElement('p'); p.className = 'empty'; p.textContent = q ? 'Nichts gefunden.' : 'Noch kein Verlauf.'; list.append(p); return; }
  let cur = '';
  for (const h of items) {
    const dn = dayName(h.t);
    if (dn !== cur) { cur = dn; const h2 = document.createElement('h2'); h2.textContent = dn; list.append(h2); }
    const r = document.createElement('div'); r.className = 'row'; r.title = h.u;
    const t = document.createElement('span'); t.className = 't'; t.textContent = new Date(h.t).toLocaleTimeString((window.LUMEN_LOCALE || 'de-CH'), { hour: '2-digit', minute: '2-digit' });
    const ti = document.createElement('span'); ti.className = 'ti'; ti.textContent = h.ti || host(h.u);
    const ho = document.createElement('span'); ho.className = 'h'; ho.textContent = host(h.u);
    const x = document.createElement('button'); x.className = 'x' + (canDel ? ' ok' : ''); x.textContent = '✕'; x.title = 'Eintrag löschen';
    x.onclick = async e => { e.stopPropagation(); const res = await k.history('delete', h.t); if (res && res.ok) load(); else $('msg').textContent = res && res.error || ''; };
    r.onclick = () => k.history('open', h.u);
    r.append(t, ti, ho, x); list.append(r);
  }
}
async function load() {
  all = await k.history('list') || []; canDel = await k.history('canDelete');
  $('clear').style.display = canDel ? '' : 'none';
  $('msg').textContent = 'Du kannst den Verlauf frei löschen. Der Wochenbericht nennt nur, wie oft, nie welche Seiten.';
  render();
}
$('q').oninput = render;
$('clear').onclick = async () => { const res = await k.history('clear'); if (res && res.ok) load(); else $('msg').textContent = res && res.error || ''; };
k.on('history-changed', load);
window.addEventListener('focus', load);
load();
