let IDX = [], cur = { b: 0, c: 1, v: 0 }, cache = {};
const $ = id => document.getElementById(id);
const norm = s => s.toLowerCase().replace(/\s+/g, '').replace('ö', 'o').replace('ä', 'a').replace('ü', 'u');

async function book(i) {
  if (!cache[i]) cache[i] = await (await fetch(`bibel/${i}.json`)).json();
  return cache[i];
}
function findBook(abbr) {
  const n = norm(abbr);
  return IDX.find(b => norm(b[2]) === n) || IDX.find(b => b[5] && norm(b[5]) === n) || IDX.find(b => norm(b[1]).includes(n)) || null;
}
function parseRef(s) {
  const m = /^\s*(\d?\s*[^\d\s,]+\.?)\s*(\d+)?(?:\s*[,:]\s*(\d+))?/.exec(s || '');
  if (!m) return null;
  const b = findBook(m[1].replace('.', ''));
  return b ? { b: b[0], c: +(m[2] || 1), v: +(m[3] || 0) } : null;
}
async function show(b, c, v = 0, push = true) {
  const info = IDX[b - 1]; if (!info) return;
  c = Math.max(1, Math.min(c, info[3]));
  cur = { b, c, v };
  const data = await book(b);
  const ch = data.find(x => x[0] === c) || data[c - 1];
  $('title').textContent = `${info[1]} ${c}`;
  document.title = `${info[2]} ${c} – ${window.t ? window.t('Bibel') : 'Bibel'} (${window.LUMEN_BIBEL || 'Allioli'})`;
  $('chs').innerHTML = '';
  for (let k = 1; k <= info[3]; k++) {
    const a = document.createElement('a'); a.textContent = k; if (k === c) a.className = 'on';
    a.onclick = () => show(b, k); $('chs').append(a);
  }
  const t = $('txt'); t.innerHTML = '';
  for (const [n, text] of ch[1]) {
    const sup = document.createElement('sup'); sup.textContent = n;
    const sp = document.createElement('span'); sp.textContent = text + ' ';
    if (n === v) { sp.className = 'hl'; sp.id = 'hl'; }
    t.append(sup, sp);
  }
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', +a.dataset.b === b));
  if (push) history.replaceState(null, '', `#${encodeURIComponent(info[2])}/${c}${v ? '/' + v : ''}`);
  const hl = $('hl'); if (hl) hl.scrollIntoView({ block: 'center' }); else document.querySelector('main').scrollTop = 0;
}
function step(d) {
  let { b, c } = cur; c += d;
  if (c < 1) { b--; if (b < 1) return; c = IDX[b - 1][3]; }
  else if (c > IDX[b - 1][3]) { b++; if (b > IDX.length) return; c = 1; }
  show(b, c);
}
(async () => {
  IDX = await (await fetch('bibel/index.json')).json();
  const nav = $('books');
  let group = '';
  for (const [i, name, , , t] of IDX) {
    if (t !== group) { group = t; const h = document.createElement('h3'); h.textContent = t === 'at' ? 'Altes Testament' : 'Neues Testament'; nav.append(h); }
    const a = document.createElement('a'); a.textContent = name.replace(/^Das (\d\. )?Buch (der |des )?/, '$1'); a.dataset.b = i;
    a.onclick = () => show(i, 1); nav.append(a);
  }
  $('prev').onclick = () => step(-1); $('next').onclick = () => step(1);
  $('q').addEventListener('keydown', e => { if (e.key === 'Enter') { const r = parseRef(e.target.value); if (r) show(r.b, r.c, r.v); } });
  const h = decodeURIComponent(location.hash.slice(1)).split('/');
  const b = h[0] && findBook(h[0]);
  if (b) show(b[0], +(h[1] || 1), +(h[2] || 0)); else show(IDX.findIndex(x => x[2] === 'Mt') + 1, 1);
})();
