// Schreibt ui/gebete-ton/index.js: welche Gebets-Aufnahmen es je Sprache gibt (Schlüssel → Dauer in Sekunden, aus 64 kbit/s geschätzt).
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'ui', 'gebete-ton'), aus = {};
for (const s of ['de', 'fr', 'it', 'en']) {
  const d = path.join(dir, s); if (!fs.existsSync(d)) continue;
  aus[s] = {};
  for (const f of fs.readdirSync(d).filter(f => f.endsWith('.mp3')).sort()) aus[s][f.slice(0, -4)] = Math.round(fs.statSync(path.join(d, f)).size * 8 / 64000 * 10) / 10;
}
fs.writeFileSync(path.join(dir, 'index.js'), '// Erzeugt von build/gebete-ton-index.js\nwindow.LUMEN_GEBETE_TON = ' + JSON.stringify(aus) + ';\n');
console.log(Object.entries(aus).map(([s, o]) => `${s}: ${Object.keys(o).length}`).join(', '));
