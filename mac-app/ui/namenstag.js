// Namenstag aus dem Vornamen: Fest des passenden Heiligen aus der Patronen-Liste (patrone.js), für Kontakte und Kalender.
// Bei mehreren Heiligen gleichen Namens zählt zuerst der Heilige, der genau so heisst (z. B. «Maria, Mutter Gottes», «Johannes, Apostel»).
window.lumenNamenstag = function (vorname) {
  const vn = String(vorname || '').trim().split(/[\s-]+/)[0].toLocaleLowerCase('de');
  if (vn.length < 2) return null;
  let best = null, wert = -1;
  for (const p of window.LUMEN_PATRONE || []) {
    if (!p.fest || !(p.namen || []).includes(vn)) continue;
    const n = String(p.name || '').replace(/^(Hl\.|Hll\.|Sel\.)\s+/, '').toLocaleLowerCase('de');
    const w = p.id === vn ? 3 : p.namen[0] === vn && (n === vn || /^[^ ,]+(,| der | von | vom )/.test(n) && n.split(/[ ,]/)[0] === vn) ? 2 : p.namen[0] === vn ? 1 : 0;
    if (w > wert) { best = p; wert = w; }
  }
  if (!best) return null;
  const [m, t] = best.fest.split('-').map(Number);
  return { md: String(m).padStart(2, '0') + '-' + String(t).padStart(2, '0'), heilig: best.name };
};
