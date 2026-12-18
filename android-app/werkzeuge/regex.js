// Node auf Android (nodejs-mobile) kennt keine Unicode-Klassen wie \p{L} in regulären Ausdrücken.
// Dieses Skript schreibt sie in gleichwertige Zeichenbereiche um (Babel), nur in Dateien, die sie brauchen.
// Aufruf: node regex.js <ordner>   (braucht @babel/core und @babel/plugin-transform-unicode-property-regex)
const fs = require('fs'), path = require('path');
const babel = require('@babel/core');
const ordner = process.argv[2];
let n = 0;
(function geh(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) { geh(p); continue; }
    if (!f.endsWith('.js')) continue;
    const s = fs.readFileSync(p, 'utf8');
    if (!/\\p\{|\\P\{/.test(s)) continue;
    const r = babel.transformSync(s, { babelrc: false, configFile: false, compact: false, retainLines: true, sourceType: 'script',
      plugins: [require.resolve('@babel/plugin-transform-unicode-property-regex'), require.resolve('@babel/plugin-transform-unicode-sets-regex')] });
    fs.writeFileSync(p, r.code); n++;
    console.log('umgeschrieben:', path.relative(ordner, p));
  }
})(ordner);
console.log(n, 'Dateien');
