// Übersetzt die Kalender-Skripte aus lib/termine.js mit osacompile (Syntax) und versucht einmal zu lesen.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const src = fs.readFileSync(path.join(__dirname, '..', '..', 'lib', 'termine.js'), 'utf8');
let fehler = 0;
for (const name of ['JXA_LESEN', 'JXA_SCHREIBEN']) {
  const m = src.match(new RegExp('const ' + name + ' = `([\\s\\S]*?)`;'));
  if (!m) { console.log(name + ': nicht gefunden'); fehler++; continue; }
  const f = '/tmp/' + name + '.js'; fs.writeFileSync(f, m[1]);
  try { execFileSync('/usr/bin/osacompile', ['-l', 'JavaScript', '-o', '/tmp/' + name + '.scpt', f], { stdio: 'pipe' }); console.log(name + ': übersetzt, bestanden'); }
  catch (e) { console.log(name + ': FEHLER ' + e.stderr); fehler++; }
}
// Lesen ausprobieren (auf GitHub-Macs fehlt meist die Automation-Freigabe; dann nur Meldung)
const T = require('../../lib/termine');
const heute = new Date().toISOString().slice(0, 10), spaeter = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
const t0 = Date.now();
T.appleLesen(heute, spaeter, []).then(r => {
  console.log('Lesen nach ' + (Date.now() - t0) + ' ms:', JSON.stringify(r).slice(0, 600));
  process.exit(fehler ? 1 : 0);
});
