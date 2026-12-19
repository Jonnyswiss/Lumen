// Liste der Gebets-Aufnahmen (Schlüssel, Text, Zieldatei) für build/gebete-ton.py.
// THORSTEN=Pfad zu einer Referenz-Aufnahme von Thorsten-Voice (CC0) für die deutsche Stimme.
const path = require('path');
globalThis.window = globalThis;
require('../ui/gebete-texte.js');
const K = require('../ui/gebete-kern.js');
const ziel = path.join(__dirname, '..', 'ui', 'gebete-ton');
const jobs = [];
for (const s of (process.argv[2] || 'de,fr,it,en').split(',')) {
  for (const [key, text] of Object.entries(K.tonListe(globalThis.LUMEN_GEBETE, s)))
    jobs.push({ lang: s, key, text: text.replace(/[«»„“]/g, ''), ziel: path.join(ziel, s, key + '.mp3'), ...(s === 'de' && process.env.THORSTEN ? { ref: process.env.THORSTEN } : {}) });
}
process.stdout.write(JSON.stringify(jobs));
