// Kurs «Gemeinsam unterwegs»: welche Lektion offen ist (zwölf Lektionen, eine pro Woche oder im eigenen Tempo)
const N = 12;
const tagStr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
// k: { start: 'YYYY-MM-DD', done: { n: 'YYYY-MM-DD' }, tempo: 'woche' | 'frei' }, heute: 'YYYY-MM-DD'
function lektionen(k, heute) {
  const done = (k && k.done) || {}, out = [];
  for (let n = 1; n <= N; n++) {
    const d = new Date(k.start + 'T12:00:00'); d.setDate(d.getDate() + 7 * (n - 1));
    const ab = tagStr(d);
    // Lektion n öffnet sich, wenn die vorige besprochen ist und (im Wochentakt) ihre Woche begonnen hat
    const frei = n === 1 || (!!done[n - 1] && (k.tempo === 'frei' || heute >= ab));
    out.push({ n, ab, frei, done: done[n] || null });
  }
  return out;
}
// Besprochen setzen oder zurücknehmen (zurücknehmen nimmt auch alle späteren zurück); nur für offene Lektionen
function besprochen(k, n, wert, heute) {
  if (!Number.isInteger(n) || n < 1 || n > N) return false;
  if (!lektionen(k, heute)[n - 1].frei) return false;
  k.done ||= {};
  if (wert) k.done[n] = heute; else for (let i = n; i <= N; i++) delete k.done[i];
  return true;
}
module.exports = { N, lektionen, besprochen, tagStr };
