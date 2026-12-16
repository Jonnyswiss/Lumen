const $ = id => document.getElementById(id);
const N = (c, a) => window.lumen.nachschlagen(c, a);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
async function suche() {
  const q = $('q').value.trim(); if (!q) return;
  const o = $('out'); o.innerHTML = ''; o.append(el('div', 'hinweis', 'Suche …'));
  const r = await N('suche', q); o.innerHTML = '';
  if (!r || r.gesperrt) return o.append(el('div', 'hinweis', 'Dazu zeigt Lumen keine Erklärung.'));
  if (!r.eintraege.length) return o.append(el('div', 'hinweis', r.mehrdeutig ? 'Der Begriff hat mehrere Bedeutungen. Versuch es genauer.' : 'Nichts gefunden. Ohne Internet hilft das macOS-Lexikon.'));
  for (const x of r.eintraege) {
    const c = el('div', 'e'); c.append(el('div', 'q', x.quelle), el('h2', '', x.titel));
    if (x.beschreibung) c.append(el('div', 'b', x.beschreibung));
    c.append(el('p', '', x.text));
    if (x.url) { const a = el('a', '', 'Ganzen Artikel lesen →'); a.onclick = () => window.lumen.ui('openLink', x.url); c.append(a); }
    o.append(c);
  }
}
$('go').onclick = suche; $('q').addEventListener('keydown', e => { if (e.key === 'Enter') suche(); });
$('lex').onclick = () => { if ($('q').value.trim()) N('lexikon', $('q').value.trim()); };
N('start').then(r => { if (r && r.q) { $('q').value = r.q; suche(); } else $('q').focus(); });
