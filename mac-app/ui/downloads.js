const k = window.lumen;
const fmt = n => n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.round(n / 1e3) + ' KB';
function render(list) {
  const box = document.getElementById('list'); box.textContent = '';
  if (!list.length) { const p = document.createElement('p'); p.textContent = 'Noch keine Downloads.'; box.append(p); return; }
  for (const d of list) {
    const el = document.createElement('div'); el.className = 'card item';
    const ic = document.createElement('div'); ic.className = 'ic'; ic.textContent = d.state === 'Blockiert' ? '⛔' : d.done ? '✓' : '⤓';
    const info = document.createElement('div');
    const n = document.createElement('div'); n.className = 'n'; n.textContent = d.name;
    const st = document.createElement('div'); st.className = 'st' + (d.state === 'Blockiert' ? ' bad' : d.done ? ' ok' : '');
    st.textContent = d.state === 'Lädt …' && d.total ? `Lädt … ${fmt(d.received)} von ${fmt(d.total)}` : d.state + (d.reason ? ': ' + d.reason : '');
    info.append(n, st);
    const acts = document.createElement('div'); acts.className = 'acts';
    if (d.done) {
      const o = document.createElement('button'); o.textContent = 'Öffnen'; o.onclick = () => k.ui('openDownload', d.id);
      const f = document.createElement('button'); f.className = 'sec'; f.textContent = 'Im Finder'; f.onclick = () => k.ui('showDownload', d.id);
      if (/\.(pdf|txt|md)$/i.test(d.name)) { const l = document.createElement('button'); l.textContent = 'In Lumen lesen'; l.onclick = () => k.ui('openDok', d.id); acts.append(l); }
      acts.append(o, f);
    }
    el.append(ic, info, acts); box.append(el);
  }
}
k.on('downloads', render);
k.ui('downloads').then(render);
