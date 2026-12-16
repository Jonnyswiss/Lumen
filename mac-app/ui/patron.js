const $ = id => document.getElementById(id), L = window.lumen, P = window.LUMEN_PATRONE || [];
const tagImJahr = d => Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
function festInfo(fest) {
  const [m, t] = fest.split('-').map(Number), heute = new Date(); heute.setHours(0, 0, 0, 0);
  let f = new Date(heute.getFullYear(), m - 1, t); if (f < heute) f = new Date(heute.getFullYear() + 1, m - 1, t);
  const n = Math.round((f - heute) / 864e5), datum = f.toLocaleDateString('de-CH', { day: 'numeric', month: 'long' });
  return n === 0 ? `🎉 Heute ist sein Fest. Feiere es bewusst mit einem Gebet oder einem Besuch in der Kirche.` : `Sein Fest: ${datum} (in ${n} ${n === 1 ? 'Tag' : 'Tagen'})`;
}
function zeigen(id) {
  const p = P.find(x => x.id === id);
  $('ohne').classList.toggle('hidden', !!p); $('mit').classList.toggle('hidden', !p);
  if (!p) {
    const g = $('grid'); g.textContent = '';
    for (const x of P) {
      const c = document.createElement('div'); c.className = 'card wahl';
      const b = document.createElement('b'); b.textContent = x.name; const s = document.createElement('span'); s.textContent = 'Patron für ' + x.schutz;
      c.append(b, s); c.onclick = async () => { await L.look('set', { patron: x.id }); zeigen(x.id); }; g.append(c);
    }
    return;
  }
  $('pName').textContent = p.name; $('pKurz').textContent = p.kurz; $('pSchutz').textContent = p.schutz;
  const w = p.worte[tagImJahr(new Date()) % p.worte.length];
  $('pWort').textContent = w[0]; $('pRef').textContent = /\d+,\d+|Bedeutung/.test(w[1]) ? w[1] : p.name.replace(/^Hl\. /, '') + ' · ' + w[1];
  $('pGebet').textContent = p.gebet; $('pFest').textContent = festInfo(p.fest);
}
$('wechsel').onclick = () => zeigen('');
$('tg').onclick = () => L.ui('seite', 'heute');
L.look('get').then(l => zeigen((l && l.patron) || ''));
