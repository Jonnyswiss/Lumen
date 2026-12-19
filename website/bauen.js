// Baut die Lumen-Website in einen Zielordner (Standard: _site).
// Aufruf: node website/bauen.js [ziel] [pfad-zu-marked]
// Inhalt: website/src/*.html (Seiten), Datenschutz und Impressum aus DATENSCHUTZ.md / IMPRESSUM.md,
// dazu der Lumen Begleiter (Ordner begleiter/) unter /begleiter/.
const fs = require('fs'), path = require('path');
const W = __dirname, R = path.join(W, '..');
const ZIEL = path.resolve(process.argv[2] || path.join(R, '_site'));
const { marked } = require(process.argv[3] || 'marked');

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const kopie = (von, nach) => { fs.mkdirSync(nach, { recursive: true }); for (const f of fs.readdirSync(von)) { const a = path.join(von, f), b = path.join(nach, f); if (fs.statSync(a).isDirectory()) kopie(a, b); else fs.copyFileSync(a, b); } };

const NAV = [['index.html#funktionen', 'Funktionen', 'start'], ['anleitung.html', 'Anleitung', 'anleitung'], ['hilfe.html', 'Hilfe', 'hilfe']];
function seite({ titel, beschreibung, seite: id }, inhalt) {
  const nav = NAV.map(([h, t, s]) => `<a href="${h}"${s === id && s !== 'start' ? ' aria-current="page"' : ''}>${t}</a>`).join('');
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titel)}</title>
<meta name="description" content="${esc(beschreibung)}">
<meta name="theme-color" content="#fbf4e8">
<meta property="og:title" content="${esc(titel)}">
<meta property="og:description" content="${esc(beschreibung)}">
<meta property="og:image" content="img/start.jpg">
<link rel="icon" href="img/icon-64.png">
<link rel="apple-touch-icon" href="img/apple-touch-icon.png">
<link rel="preload" href="fonts/fraunces-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="site.css">
${id === 'start' ? `<script>
// Lumen-Begleiter-Links und Home-Bildschirm-Symbole von früher (Begleiter lag bis Dez. 2026 hier) weiterleiten
if (/^#([kabexm]=|heute$|berichte$|ermutigen$|hilfe$|einrichten$)/.test(location.hash)) location.replace('begleiter/' + location.hash);
</script>` : ''}
</head>
<body>
<a class="skip" href="#inhalt">Zum Inhalt</a>
<div class="top" id="top"><div class="wrap">
  <a class="brand" href="index.html"><img src="img/lumen-192.png" alt="" width="36" height="36">Lumen</a>
  <button class="menu" aria-expanded="false" aria-controls="nav">Menü</button>
  <nav class="nav" id="nav" aria-label="Hauptmenü">${nav}<a class="btn pri" href="index.html#download">Download</a></nav>
</div></div>
${id === 'start' ? `<main id="inhalt">${inhalt}</main>` : inhalt}
<footer><div class="wrap">
  <div><a class="brand" href="index.html"><img src="img/lumen-192.png" alt="" width="30" height="30">Lumen</a>
  <div>Kostenlos, ohne Konto, ohne Werbung.</div>
  <div class="help">In einer Krise: Die Dargebotene Hand, Telefon 143 · Notfall 144 / 112</div></div>
  <nav aria-label="Fusszeile"><a href="anleitung.html">Anleitung</a><a href="hilfe.html">Hilfe</a><a href="begleiter/">Begleiter</a><a href="datenschutz.html">Datenschutz</a><a href="impressum.html">Impressum</a><a href="mailto:kontakt.lumen@icloud.com">Kontakt</a></nav>
</div></footer>
<script>
(function () { var t = document.getElementById('top'), m = document.querySelector('.menu'), n = document.getElementById('nav');
  addEventListener('scroll', function () { t.classList.toggle('s', scrollY > 8); }, { passive: true });
  m.addEventListener('click', function () { var o = n.classList.toggle('open'); m.setAttribute('aria-expanded', o); });
  n.addEventListener('click', function (e) { if (e.target.tagName === 'A') { n.classList.remove('open'); m.setAttribute('aria-expanded', false); } }); })();
</script>
</body>
</html>
`;
}

function kopfdaten(html) {
  const m = /^<!--([^]*?)-->\n?/.exec(html), d = {};
  if (m) for (const teil of m[1].split('|')) { const i = teil.indexOf(':'); d[teil.slice(0, i).trim()] = teil.slice(i + 1).trim(); }
  return [d, m ? html.slice(m[0].length) : html];
}

// Markdown → HTML; Links auf die .md-Dateien zeigen auf die Website-Seiten
const md = t => marked.parse(t).replace(/href="DATENSCHUTZ\.md"/g, 'href="datenschutz.html"').replace(/href="IMPRESSUM\.md"/g, 'href="impressum.html"')
  .replace(/<table>/g, '<div class="tab"><table>').replace(/<\/table>/g, '</table></div>');
const teile = text => text.split('\n## ').slice(1).map(b => { const i = b.indexOf('\n'); return { h: b.slice(0, i).trim(), body: b.slice(i + 1).trim() }; });

function datenschutz() {
  const ds = fs.readFileSync(path.join(R, 'DATENSCHUTZ.md'), 'utf8');
  const stand = (ds.match(/^Stand: (.+)$/m) || [])[1] || '';
  const intro = ds.split('\n## ')[0].replace(/^# .*\n/, '').replace(/^Stand: .*\n/m, '').trim();
  const secs = teile(ds), kurz = secs.shift();
  const kacheln = kurz.body.split('\n').filter(l => l.startsWith('- ')).map(l => `<div class="kachel"><span class="ki">✓</span><div>${marked.parseInline(l.slice(2))}</div></div>`).join('');
  const toc = secs.map((s, i) => `<a href="#s${i + 1}"><b>${i + 1}</b>${esc(s.h.replace(/^\d+\.\s*/, ''))}</a>`).join('');
  const abs = secs.map((s, i) => `<h2 id="s${i + 1}">${i + 1}. ${esc(s.h.replace(/^\d+\.\s*/, ''))}</h2>\n${md(s.body)}`).join('\n');
  return seite({ titel: 'Datenschutz – Lumen', beschreibung: 'Datenschutzerklärung für Lumen, den Lumen Begleiter und diese Website.', seite: 'datenschutz' },
    `<main class="page legal" id="inhalt"><div class="wrap"><div class="eyebrow">Datenschutz</div><h1>Datenschutzerklärung</h1><p class="mut">Stand: ${esc(stand)}</p>${md(intro)}<h2>${esc(kurz.h)}</h2><div class="kacheln">${kacheln}</div><nav class="toc" aria-label="Inhalt">${toc}</nav>${abs}</div></main>`);
}

function impressum() {
  const im = fs.readFileSync(path.join(R, 'IMPRESSUM.md'), 'utf8').replace(/^# .*\n/, '');
  return seite({ titel: 'Impressum – Lumen', beschreibung: 'Impressum von Lumen.', seite: 'impressum' },
    `<main class="page legal" id="inhalt"><div class="wrap"><div class="eyebrow">Impressum</div><h1>Impressum</h1>${md(im)}</div></main>`);
}

fs.rmSync(ZIEL, { recursive: true, force: true });
fs.mkdirSync(ZIEL, { recursive: true });
for (const f of fs.readdirSync(path.join(W, 'src')).filter(f => f.endsWith('.html'))) {
  const [d, inhalt] = kopfdaten(fs.readFileSync(path.join(W, 'src', f), 'utf8'));
  fs.writeFileSync(path.join(ZIEL, f), seite(d, inhalt));
}
fs.writeFileSync(path.join(ZIEL, 'datenschutz.html'), datenschutz());
fs.writeFileSync(path.join(ZIEL, 'impressum.html'), impressum());
fs.copyFileSync(path.join(W, 'site.css'), path.join(ZIEL, 'site.css'));
kopie(path.join(W, 'img'), path.join(ZIEL, 'img'));
kopie(path.join(W, 'fonts'), path.join(ZIEL, 'fonts'));
kopie(path.join(R, 'begleiter'), path.join(ZIEL, 'begleiter'));
fs.rmSync(path.join(ZIEL, 'begleiter', 'README.md'), { force: true });
// Früher lag der Begleiter samt Offline-Speicher (Service Worker) hier oben. Dieser Ersatz räumt ihn auf,
// damit die Website nicht aus dem alten Zwischenspeicher kommt. Der Begleiter registriert sich unter /begleiter/ neu.
fs.writeFileSync(path.join(ZIEL, 'sw.js'), `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('begleiter-')) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
})()));
`);
fs.writeFileSync(path.join(ZIEL, '.nojekyll'), '');
console.log('Website gebaut:', ZIEL);
