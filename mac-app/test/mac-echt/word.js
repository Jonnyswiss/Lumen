// Erzeugt eine Word-Datei mit textutil und wandelt sie wie dkZuPdf (main.js) nach HTML.
const fs = require('fs'), { execFileSync } = require('child_process');
fs.writeFileSync('/tmp/probe.html', '<h1>Überschrift</h1><p>Grüezi <b>fett</b> und <i>kursiv</i>.</p><ul><li>Eins</li><li>Zwei</li></ul><table border=1><tr><td>A</td><td>B</td></tr></table>');
execFileSync('/usr/bin/textutil', ['-convert', 'docx', '-output', '/tmp/probe.docx', '/tmp/probe.html']);
for (const f of ['/tmp/probe.docx']) {
  const out = execFileSync('/usr/bin/textutil', ['-convert', 'html', '-stdout', '-noload', '-nostore', f], { maxBuffer: 1 << 27 }).toString();
  const ok = /Grüezi|Gr&uuml;ezi/.test(out) && /<b>|font-weight: bold|<strong/i.test(out) && /<table/i.test(out);
  console.log(f, out.length + ' Zeichen', ok ? 'bestanden' : 'FEHLER'); if (!ok) { console.log(out.slice(0, 2000)); process.exit(1); }
}
