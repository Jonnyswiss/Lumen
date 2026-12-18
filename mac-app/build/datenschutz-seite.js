// Baut ui/datenschutz.html aus DATENSCHUTZ.md und IMPRESSUM.md (Hauptordner).
// Aufruf: node build/datenschutz-seite.js <pfad-zu-marked>   (marked wird nur hier gebraucht, nicht in der App)
const path = require('path'), fs = require('fs');
const { marked } = require(process.argv[2] || 'marked');
const R = path.join(__dirname, '..', '..');
const ds = fs.readFileSync(path.join(R, 'DATENSCHUTZ.md'), 'utf8');
const im = fs.readFileSync(path.join(R, 'IMPRESSUM.md'), 'utf8');
const md = t => marked.parse(t).replace(/<a href="[^"]*">([^<]*)<\/a>/g, '$1').replace(/<table>/g, '<div class="tab"><table>').replace(/<\/table>/g, '</table></div>');
const ico = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  server: '<rect x="4" y="4" width="16" height="6" rx="2"/><rect x="4" y="14" width="16" height="6" rx="2"/><path d="M3 3l18 18"/>',
  mac: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M9 20h6M12 16.5V20"/><path d="M10 10.5l1.5 1.5 3-3"/>',
  chip: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M9.5 3v4M14.5 3v4M9.5 17v4M14.5 17v4M3 9.5h4M3 14.5h4M17 9.5h4M17 14.5h4"/>',
  welt: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5M12 3.5C9.5 6.1 8.5 8.9 8.5 12s1 5.9 3.5 8.5"/>',
  schild: '<path d="M12 3 4.5 6v5.5c0 4.4 3.2 8.2 7.5 9.5 4.3-1.3 7.5-5.1 7.5-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m4 7 8 6 8-6"/>',
  person: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.6 7-5.6s6.2 2 7 5.6"/>',
  ort: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>'
};
// Kopf und «Kurz gesagt»
const stand = (ds.match(/^Stand: (.+)$/m) || [])[1] || '';
const intro = ds.split('\n## ')[0].replace(/^# .*\n/, '').replace(/^Stand: .*\n/m, '').trim();
const secs = ds.split('\n## ').slice(1).map(b => { const i = b.indexOf('\n'); return { h: b.slice(0, i).trim(), body: b.slice(i + 1).trim() }; });
const kurz = secs.shift();
const KI = ['server', 'mac', 'chip', 'person', 'welt'];
const kacheln = kurz.body.split('\n').filter(l => l.startsWith('- ')).map((l, i) => `<div class="kachel"><span class="ki">${ico(I[KI[i] || 'schild'])}</span><div>${marked.parseInline(l.slice(2))}</div></div>`).join('');
const toc = secs.map((s, i) => `<a href="#s${i + 1}"><b>${s.h.match(/^\d+/) ? s.h.match(/^\d+/)[0] : i + 1}</b>${s.h.replace(/^\d+\.\s*/, '')}</a>`).join('');
const abschnitte = secs.map((s, i) => `<section class="abs" id="s${i + 1}"><div class="nr">${i + 1}</div><div class="inh"><h3>${s.h.replace(/^\d+\.\s*/, '')}</h3>${md(s.body)}</div></section>`).join('\n');
// Impressum
const imSecs = im.split('\n## ').slice(1).map(b => { const i = b.indexOf('\n'); return { h: b.slice(0, i).trim(), body: b.slice(i + 1).trim() }; }).filter(s => s.h !== 'Datenschutz');
const kontakt = im.split('\n## ')[0];
const name = (kontakt.match(/\n([^\n*]+?)\s*\nE-Mail:/) || [])[1] || '';
const mail = (kontakt.match(/E-Mail:\s*(\S+)/) || [])[1] || '';
const nachsatz = kontakt.split('\n\n').slice(-1)[0].trim();
const imHtml = imSecs.map(s => `<h3>${s.h}</h3>${md(s.body)}`).join('');
const html = `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Datenschutz und Impressum</title><link rel="stylesheet" href="style.css">
<!-- Erzeugt mit build/datenschutz-seite.js aus DATENSCHUTZ.md und IMPRESSUM.md. Text bitte dort ändern. -->
<style>
html{scroll-behavior:smooth}
body{margin:0;background:radial-gradient(ellipse at 50% 0%,#fffaf0 0%,#fbf4e8 55%,#f2e6d0 100%) fixed;color:#26304f;font:15px/1.6 Nunito,-apple-system,BlinkMacSystemFont,"Helvetica Neue",sans-serif;min-height:100vh}
main{max-width:860px;margin:0 auto;padding:40px 28px 56px}
.kopf{text-align:center;margin-bottom:30px}
.logo{width:84px;height:84px;margin:0 auto 14px;border-radius:50%;display:grid;place-items:center;background:radial-gradient(circle,#fff6dc 0%,#fbe7b6 52%,rgba(251,231,182,0) 72%)}
.logo img{width:50px;height:50px;border-radius:12px}
.ueber{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#a8781f;font-weight:700}
h1{font:600 34px/1.15 Fraunces,Georgia,serif;margin:6px 0 10px;letter-spacing:-.01em}
.unter{color:#6b6f82;max-width:600px;margin:0 auto}.unter p{margin:0}
.stand{display:inline-block;margin-top:14px;padding:4px 12px;border-radius:999px;background:#f3ead9;color:#7a6a4f;font-size:12.5px;font-weight:600}
.reiter{display:flex;justify-content:center;gap:10px;margin-top:20px}
.reiter a{padding:9px 18px;border-radius:12px;background:#fffdf9;border:1px solid #eadfcd;color:#26304f;text-decoration:none;font-weight:700;font-size:14px;box-shadow:0 4px 14px rgba(120,90,40,.06)}
.reiter a:hover{border-color:#d9b46a}
.karte{background:#fffdf9;border:1px solid #eadfcd;border-radius:22px;box-shadow:0 18px 50px rgba(120,90,40,.08);padding:30px 36px;margin-bottom:24px}
h2{font:600 24px/1.2 Fraunces,Georgia,serif;margin:0 0 4px}
.lead{color:#6b6f82;margin:0 0 20px}
.kacheln{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.kachel{display:flex;gap:12px;align-items:flex-start;background:#fbf6ec;border:1px solid #f0e5d1;border-radius:16px;padding:14px 16px;color:#4a5068;font-size:14px;line-height:1.5}
.ki{flex:none;width:38px;height:38px;border-radius:11px;display:grid;place-items:center;background:#f6e7c6;color:#a8781f}
.inhalt{display:grid;grid-template-columns:1fr 1fr;gap:2px 22px;margin:0}
.inhalt a{display:flex;gap:10px;align-items:baseline;padding:7px 4px;border-bottom:1px solid #f1e8d8;color:#26304f;text-decoration:none;font-size:14px}
.inhalt a b{color:#a8781f;min-width:18px;font-variant-numeric:tabular-nums}.inhalt a:hover{color:#a8781f}
.abs{display:flex;gap:18px;padding:22px 0;border-top:1px solid #f1e8d8;scroll-margin-top:16px}
.abs:first-of-type{border-top:0}
.nr{flex:none;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,#d9b46a,#a8781f);color:#fff;font-weight:800;font-size:14px;margin-top:2px}
.inh{flex:1;min-width:0}
h3{font:600 18px/1.3 Fraunces,Georgia,serif;margin:4px 0 8px}
p,li{color:#4a5068}p{margin:0 0 10px}ul{padding-left:20px;margin:0 0 10px}li{margin:4px 0}
strong{color:#26304f}
.tab{border:1px solid #eadfcd;border-radius:14px;overflow:hidden;margin:6px 0 12px}
table{border-collapse:collapse;width:100%;font-size:13.5px;line-height:1.5}
th{background:#f6eedf;color:#26304f;text-align:left;padding:9px 12px;font-weight:700}
td{padding:9px 12px;border-top:1px solid #f0e6d4;vertical-align:top;color:#4a5068}
td:first-child{color:#26304f;font-weight:600;width:30%}
tr:nth-child(even) td{background:#fdf9f2}
code{background:#f3ead9;border-radius:5px;padding:1px 5px;font-size:12.5px;word-break:break-all}
.kontakt{display:grid;grid-template-columns:1fr .8fr 1.3fr;gap:12px;margin:14px 0 22px}
.zeile{display:flex;gap:12px;align-items:center;background:#fbf6ec;border:1px solid #f0e5d1;border-radius:14px;padding:12px 14px}
.zeile small{display:block;color:#857a6a;font-size:12px}.zeile span.w{font-weight:700;color:#26304f;word-break:break-all}
.fuss{text-align:center;color:#9a8e7a;font-size:12.5px;margin-top:8px}
@media (max-width:640px){.inhalt,.kontakt{grid-template-columns:1fr}.karte{padding:22px 20px}}
</style></head><body><main>
<header class="kopf">
  <div class="logo"><img src="128.png" alt=""></div>
  <div class="ueber">Rechtliches</div>
  <h1>Datenschutz und Impressum</h1>
  <div class="unter">${marked.parse(intro)}</div>
  <div class="stand">Stand: ${stand}</div>
  <nav class="reiter"><a href="#datenschutz">Datenschutzerklärung</a><a href="#impressum">Impressum</a></nav>
</header>
<section class="karte" id="datenschutz">
  <h2>Kurz gesagt</h2><p class="lead">Das Wichtigste auf einen Blick.</p>
  <div class="kacheln">${kacheln}</div>
</section>
<section class="karte">
  <h2>Inhalt</h2><p class="lead">Die ganze Datenschutzerklärung.</p>
  <nav class="inhalt">${toc}</nav>
</section>
<section class="karte">
${abschnitte}
</section>
<section class="karte" id="impressum">
  <h2>Impressum</h2><p class="lead">${nachsatz}</p>
  <div class="kontakt">
    <div class="zeile"><span class="ki">${ico(I.person)}</span><div><small>Herausgeber</small><span class="w">${name.replace(/,\s*Schweiz$/, '')}</span></div></div>
    <div class="zeile"><span class="ki">${ico(I.ort)}</span><div><small>Land</small><span class="w">${/Schweiz/.test(name) ? 'Schweiz' : ''}</span></div></div>
    <div class="zeile"><span class="ki">${ico(I.mail)}</span><div><small>E-Mail</small><span class="w">${mail}</span></div></div>
  </div>
  ${imHtml}
</section>
<p class="fuss">Lumen · ${mail}</p>
</main><script src="look.js"></script></body></html>
`;
fs.writeFileSync(path.join(__dirname, '..', 'ui', 'datenschutz.html'), html);
console.log('ok');
