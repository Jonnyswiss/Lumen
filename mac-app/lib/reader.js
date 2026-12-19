// Lesemodus: holt den Haupttext einer Seite und zeigt ihn ruhig, ohne Bilder, Werbung und Ablenkung.
// Läuft per executeJavaScript in der Seite; baut alles nur mit textContent (kein fremdes HTML).
module.exports = `(() => {
  const ID = '__lumenReader';
  const old = document.getElementById(ID);
  if (old) { old.remove(); document.documentElement.style.overflow = ''; return 'closed'; }
  const textLen = el => (el.innerText || '').trim().length;
  let best = null, bestScore = 0;
  const cands = new Set([...document.querySelectorAll('article, main, [role=main]')]);
  for (const p of document.querySelectorAll('p')) if (p.parentElement) { cands.add(p.parentElement); if (p.parentElement.parentElement) cands.add(p.parentElement.parentElement); }
  for (const c of cands) {
    let score = 0;
    for (const p of c.querySelectorAll('p')) { const n = textLen(p); if (n > 40) score += n; }
    score -= (c.querySelectorAll('a').length * 8);
    if (score > bestScore) { bestScore = score; best = c; }
  }
  const blocks = [];
  if (best) for (const el of best.querySelectorAll('h1,h2,h3,h4,p,li,blockquote,pre')) {
    if (el.closest('nav,aside,footer,form,figure,[aria-hidden=true]')) continue;
    if (el.parentElement && el.parentElement.closest('p,li,blockquote') && el.tagName !== 'LI') continue;
    const t = (el.innerText || '').replace(/\\s+\\n/g, '\\n').trim();
    if (!t || (el.tagName === 'P' && t.length < 25 && !/[.!?:]$/.test(t))) continue;
    blocks.push([el.tagName, t]);
  }
  const total = blocks.reduce((a, b) => a + b[1].length, 0);
  const title = (document.querySelector('h1') || {}).innerText || document.title;
  const root = document.createElement('div'); root.id = ID;
  const st = document.createElement('style');
  st.textContent = '#' + ID + '{position:fixed;inset:0;z-index:2147483647;background:#fbf4e8;overflow:auto;color:#26304f;font-family:"Iowan Old Style",Palatino,Georgia,serif}' +
    '#' + ID + ' .bar{position:sticky;top:0;display:flex;gap:8px;justify-content:flex-end;padding:12px 20px;background:linear-gradient(#fbf4e8 70%,rgba(251,244,232,0))}' +
    '#' + ID + ' .bar button{font:600 14px -apple-system,sans-serif;border:1px solid #e3d3b3;background:#fffaf0;color:#26304f;border-radius:10px;padding:6px 12px;cursor:pointer}' +
    '#' + ID + ' article{max-width:680px;margin:0 auto;padding:8px 28px 90px;font-size:var(--s,20px);line-height:1.7}' +
    '#' + ID + ' h1{font-size:1.75em;line-height:1.25;margin:.2em 0 .2em}#' + ID + ' .src{font:14px -apple-system,sans-serif;color:#8a8470;margin-bottom:2em}' +
    '#' + ID + ' h2,#' + ID + ' h3,#' + ID + ' h4{line-height:1.3;margin:1.4em 0 .4em}#' + ID + ' p{margin:0 0 1em}' +
    '#' + ID + ' blockquote{border-left:3px solid #a8781f;margin:1em 0;padding:.2em 0 .2em 1em;font-style:italic}#' + ID + ' li{margin:0 0 .5em 1.2em}' +
    '#' + ID + ' .none{font:17px -apple-system,sans-serif;color:#8a8470;text-align:center;margin-top:20vh}';
  const bar = document.createElement('div'); bar.className = 'bar';
  const btn = (label, fn) => { const b = document.createElement('button'); b.textContent = label; b.onclick = fn; bar.append(b); };
  const art = document.createElement('article');
  let size = +(localStorage.getItem('__lumenReaderSize') || 20);
  const setSize = d => { size = Math.max(15, Math.min(30, size + d)); art.style.setProperty('--s', size + 'px'); try { localStorage.setItem('__lumenReaderSize', size); } catch {} };
  btn('A−', () => setSize(-2)); btn('A+', () => setSize(2)); btn('Schliessen', () => { root.remove(); document.documentElement.style.overflow = ''; });
  setSize(0);
  if (total < 600) { const p = document.createElement('p'); p.className = 'none'; p.textContent = 'Auf dieser Seite gibt es keinen längeren Text zum Lesen.'; art.append(p); }
  else {
    const h = document.createElement('h1'); h.textContent = title.trim(); art.append(h);
    const src = document.createElement('div'); src.className = 'src'; src.textContent = location.hostname.replace(/^www\\./, '') + ' · ' + 'ca. {0} Min. Lesezeit'.replace('{0}', Math.max(1, Math.round(total / 1100))); art.append(src);
    let skipFirstH1 = true;
    for (const [tag, t] of blocks) {
      if (tag === 'H1' && skipFirstH1 && t.trim() === title.trim()) { skipFirstH1 = false; continue; }
      const el = document.createElement(tag === 'LI' ? 'p' : tag.toLowerCase()); el.textContent = (tag === 'LI' ? '• ' : '') + t; art.append(el);
    }
  }
  root.append(st, bar, art); document.body.append(root); document.documentElement.style.overflow = 'hidden';
  root.tabIndex = -1; root.focus();
  root.addEventListener('keydown', e => { if (e.key === 'Escape') { root.remove(); document.documentElement.style.overflow = ''; } });
  return total < 600 ? 'empty' : 'open';
})()`;
