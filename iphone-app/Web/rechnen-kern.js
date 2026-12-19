// Lumen – sicherer Rechen-Zerleger (ohne eval), für Rechner und ⌘K-Schnellsuche
(() => {
const rund = x => Number.isFinite(x) ? Number(x.toPrecision(12)) : x;
// ---------- Rechen-Zerleger ----------
function zerlege(s) {
  const t = []; let i = 0;
  s = s.replace(/[’']/g, '').replace(/×|·/g, '*').replace(/÷|:/g, '/').replace(/−|–/g, '-').replace(/\bwurzel\b|sqrt/gi, '√').replace(/\bpi\b/gi, 'π');
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const m = /^(\d+(?:[.,]\d*)?|[.,]\d+)/.exec(s.slice(i));
    if (m) { t.push({ z: parseFloat(m[1].replace(',', '.')) }); i += m[1].length; continue; }
    if ('+-*/^%()√π'.includes(c)) { t.push({ o: c }); i++; continue; }
    throw new Error('Unbekanntes Zeichen: ' + c);
  }
  return t;
}
function rechne(text) {
  const t = zerlege(text); let p = 0;
  const sieh = () => t[p], ist = o => t[p] && t[p].o === o;
  const primaer = () => {
    const k = t[p];
    if (!k) throw new Error('unvollständig');
    if (k.z != null) { p++; return k.z; }
    if (k.o === 'π') { p++; return Math.PI; }
    if (k.o === '(') { p++; const v = summe().v; if (ist(')')) p++; return v; }
    if (k.o === '√') { p++; const v = potenz(); if (v < 0) throw new Error('Wurzel aus negativer Zahl'); return Math.sqrt(v); }
    throw new Error('unvollständig');
  };
  const potenz = () => { let v = primaer(); if (ist('^')) { p++; const e = vorzeichen(); v = Math.pow(v, e); } return v; };
  const vorzeichen = () => { if (ist('-')) { p++; return -vorzeichen(); } if (ist('+')) { p++; return vorzeichen(); } return potenz(); };
  const prozent = () => { let v = vorzeichen(), pz = false; if (ist('%')) { p++; v /= 100; pz = true; } return { v, pz }; };
  const produkt = () => {
    let a = prozent();
    for (;;) {
      if (ist('*') || ist('/')) { const o = t[p++].o, b = prozent(); a = { v: o === '*' ? a.v * b.v : a.v / b.v, pz: false }; continue; }
      const k = sieh(); // 2π, 3(4+1), 2√9
      if (k && (k.z != null || k.o === '(' || k.o === 'π' || k.o === '√')) { const b = prozent(); a = { v: a.v * b.v, pz: false }; continue; }
      return a;
    }
  };
  const summe = () => {
    let a = produkt();
    while (ist('+') || ist('-')) { const o = t[p++].o, b = produkt(); const d = b.pz ? a.v * b.v : b.v; a = { v: o === '+' ? a.v + d : a.v - d, pz: false }; }
    return a;
  };
  if (!t.length) return null;
  const r = summe();
  if (p < t.length) throw new Error('unvollständig');
  return rund(r.v);
}
window.lumenRechnen = rechne;
})();
