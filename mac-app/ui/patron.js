// Mein Patron (ausgebaut 17.12.): Wahl nach Thema oder Vorname, Wort für jeden Tag, Lebensgeschichte, Novene vor dem Fest, Tugend, Jahresheiliger
const $ = id => document.getElementById(id), L = window.lumen, P = window.LUMEN_PATRONE || [];
const heute = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const tagImJahr = d => Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
const kurzName = p => p.name.replace(/^(Hl\.|Hll\.|St|Ste|Sts|S\.|Ss\.|Bx|Bse|B\.|Bl\.) (Erzengel )?/, '');
let look = {}, thema = '', vorschauId = '';

function naechstesFest(p) {
  const [m, t] = p.fest.split('-').map(Number), h = heute();
  let f = new Date(h.getFullYear(), m - 1, t); if (f < h) f = new Date(h.getFullYear() + 1, m - 1, t);
  return { f, n: Math.round((f - h) / 864e5) };
}
function festText(p) {
  const { f, n } = naechstesFest(p), datum = f.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { day: 'numeric', month: 'long' });
  return n === 0 ? 'Heute ist sein Fest. Feiere es bewusst mit einem Gebet oder einem Besuch in der Kirche.' : `Sein Fest: ${datum} (in ${n} ${n === 1 ? 'Tag' : 'Tagen'})`;
}
function wortHeute(p) {
  // Jeden zweiten Tag ein eigenes Wort des Patrons, dazwischen ein Bibelwort zu seinen Themen
  const d = tagImJahr(new Date()), W = window.lumenPatronWorte ? lumenPatronWorte(p) : p.worte, eigen = p.worte.length, rest = W.length - eigen;
  const w = d % 2 === 0 || !rest ? W[Math.floor(d / 2) % eigen] : W[eigen + Math.floor(d / 2) % rest];
  return [w[0], /\d+,\d+|Bedeutung/.test(w[1]) ? w[1] : kurzName(p) + ' · ' + w[1]];
}
const setzen = arg => L.look('set', arg).then(l => { if (l) look = l; return l; });

// ---------- Auswahl ----------
function auswahl() {
  const ch = $('themen'); ch.textContent = '';
  const alle = document.createElement('button'); alle.textContent = 'Alle'; alle.className = thema ? '' : 'on'; alle.onclick = () => { thema = ''; auswahl(); }; ch.append(alle);
  for (const [k, n] of Object.entries(window.LUMEN_PATRON_THEMEN || {})) {
    const b = document.createElement('button'); b.textContent = n; b.className = thema === k ? 'on' : ''; b.onclick = () => { thema = k; auswahl(); }; ch.append(b);
  }
  const g = $('grid'); g.textContent = '';
  for (const x of P.filter(p => !thema || (p.themen || []).includes(thema))) {
    const c = document.createElement('div'); c.className = 'card wahl';
    const b = document.createElement('b'); b.textContent = x.name;
    const s = document.createElement('span'); s.textContent = 'Patron für ' + x.schutz;
    const t = document.createElement('small'); t.textContent = 'Fest: ' + new Date(2027, +x.fest.split('-')[0] - 1, +x.fest.split('-')[1]).toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { day: 'numeric', month: 'long' });
    c.append(b, s, t); c.onclick = () => vorschau(x.id); g.append(c);
  }
}
function namenSuchen() {
  const v = $('vn').value.trim().toLowerCase().normalize('NFC'), out = $('vnT'); out.textContent = '';
  if (!v) return;
  const T = P.filter(p => (p.namen || []).includes(v));
  if (!T.length) { out.textContent = 'Für diesen Namen ist noch kein Patron dabei. Wähle unten einen nach Thema.'; return; }
  out.append(T.length > 1 ? 'Passende Namenspatrone: ' : 'Dein Namenspatron: ');
  T.forEach((p, i) => {
    if (i) out.append(', ');
    const a = document.createElement('a'); a.textContent = p.name; a.onclick = () => vorschau(p.id); out.append(a);
    out.append(' (Namenstag ' + new Date(2027, +p.fest.split('-')[0] - 1, +p.fest.split('-')[1]).toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { day: 'numeric', month: 'long' }) + ')');
  });
}
$('vnOk').onclick = namenSuchen; $('vn').onkeydown = e => { if (e.key === 'Enter') namenSuchen(); };

function vorschau(id) {
  const p = P.find(x => x.id === id); if (!p) return;
  vorschauId = id; zeige('vorschau');
  $('vName').textContent = p.name; $('vKurz').textContent = p.kurz; $('vSchutz').textContent = p.schutz;
  const [w, r] = wortHeute(p); $('vWort').textContent = w; $('vRef').textContent = r; $('vFest').textContent = festText(p);
  scrollTo(0, 0);
}
$('vWaehlen').onclick = async () => { await setzen({ patron: vorschauId }); render(); scrollTo(0, 0); };
$('vZurueck').onclick = () => { zeige('ohne'); };

// ---------- Mein Patron ----------
function novene(p) {
  const box = $('novText'); box.textContent = '';
  const { f, n } = naechstesFest(p), N = window.LUMEN_NOVENE || [];
  const jahr = f.getFullYear(), nv = look.novene && look.novene.id === p.id && look.novene.jahr === jahr ? look.novene : { id: p.id, jahr, tage: [] };
  if (n >= 1 && n <= 9) {
    const tag = 10 - n, [titel, bitte] = N[tag - 1] || ['', ''];
    const kopf = document.createElement('p'); kopf.innerHTML = `<b>Tag ${tag} von 9: ${titel}</b>`; box.append(kopf);
    const kr = document.createElement('div'); kr.className = 'nov';
    for (let i = 1; i <= 9; i++) { const k = document.createElement('i'); k.textContent = i; if (nv.tage.includes(i)) k.className = 'on'; if (i === tag) k.classList.add('heute'); kr.append(k); }
    box.append(kr);
    const t = document.createElement('p'); t.textContent = bitte + ' Bete dann das Gebet zu ' + kurzName(p) + ', ein Vaterunser, ein Gegrüsset seist du, Maria und ein Ehre sei dem Vater.'; box.append(t);
    const g = document.createElement('p'); g.className = 'gebet'; g.textContent = p.gebet; box.append(g);
    const b = document.createElement('button'); const fertig = nv.tage.includes(tag);
    b.textContent = fertig ? 'Heute gebetet ✓' : 'Heute gebetet'; b.className = fertig ? 'sec' : '';
    b.onclick = async () => { const tage = fertig ? nv.tage.filter(x => x !== tag) : [...nv.tage, tag]; await setzen({ novene: { id: p.id, jahr, tage } }); render(); };
    box.append(b);
  } else if (n === 0) {
    const t = document.createElement('p'); t.textContent = nv.tage.length ? `Heute ist sein Fest. Du hast ${nv.tage.length} von 9 Novenentagen gebetet. Danke für deine Treue!` : 'Heute ist sein Fest. Nächstes Jahr beginnt die Novene neun Tage vorher von selbst.'; box.append(t);
  } else {
    const start = new Date(f); start.setDate(start.getDate() - 9);
    const t = document.createElement('p'); t.textContent = `Neun Tage vor dem Fest betest du jeden Tag mit einem anderen Anliegen. Die Novene beginnt am ${start.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { day: 'numeric', month: 'long' })} von selbst und erscheint dann auch auf der Startseite.`; box.append(t);
  }
}
function jahresheiliger() {
  const y = new Date().getFullYear(), j = look.jahresheiliger && look.jahresheiliger.jahr === y ? P.find(x => x.id === look.jahresheiliger.id) : null, box = $('jText');
  $('jJahr').textContent = y; box.textContent = '';
  if (j) {
    const h = document.createElement('h3'); h.className = 't'; h.style.margin = '6px 0'; h.textContent = j.name;
    const p = document.createElement('p'); p.style.margin = '0 0 10px'; p.textContent = j.kurz;
    const w = wortHeute(j), q = document.createElement('p'); q.className = 'small'; q.textContent = '«' + w[0] + '» ' + w[1];
    const b = document.createElement('button'); b.className = 'sec'; b.textContent = 'Mehr über ' + kurzName(j); b.onclick = () => vorschau(j.id);
    box.append(h, p, q, b);
  } else {
    const p = document.createElement('p'); p.textContent = 'Ein alter Brauch: Zum neuen Jahr zieht man einen Heiligen, der einen das ganze Jahr begleitet. Er wird für dich ausgelost, du suchst ihn nicht selbst aus.';
    const b = document.createElement('button'); b.textContent = 'Jahresheiligen ziehen';
    b.onclick = async () => { const z = P[Math.floor(Math.random() * P.length)]; await setzen({ jahresheiliger: { jahr: y, id: z.id } }); render(); };
    box.append(p, b);
  }
}
function meinPatron(p) {
  $('pName').textContent = p.name; $('pKurz').textContent = p.kurz; $('pSchutz').textContent = p.schutz;
  const [w, r] = wortHeute(p); $('pWort').textContent = w; $('pRef').textContent = r;
  $('pGebet').textContent = p.gebet; $('pFest').textContent = festText(p);
  novene(p);
  const lb = $('leben'); lb.textContent = '';
  for (const [t, x] of p.leben || []) { const d = document.createElement('div'); d.className = 'kap'; const b = document.createElement('b'); b.textContent = t; const q = document.createElement('p'); q.textContent = x; d.append(b, q); lb.append(d); }
  $('tName').textContent = (p.tugend || [])[0] || ''; $('tText').textContent = (p.tugend || [])[1] || '';
  const M = (window.LUMEN_TUGENDEN || [])[new Date().getMonth()] || ['', '']; $('mName').textContent = M[0]; $('mText').textContent = M[1];
  jahresheiliger();
}
function zeige(was) { for (const k of ['ohne', 'mit', 'vorschau', 'nichtKath']) $(k).classList.toggle('hidden', k !== was); }
function render() {
  if (window.lumenAusrichtung && window.lumenAusrichtung !== 'katholisch') return zeige('nichtKath');
  const p = P.find(x => x.id === look.patron);
  if (!p) { zeige('ohne'); if (!$('vn').value && look.anzeigeName) { $('vn').value = look.anzeigeName; namenSuchen(); } auswahl(); return; }
  zeige('mit'); meinPatron(p);
}
$('wechsel').onclick = () => { zeige('ohne'); if (!$('vn').value && look.anzeigeName) { $('vn').value = look.anzeigeName; namenSuchen(); } auswahl(); scrollTo(0, 0); };
$('tg').onclick = () => L.ui('seite', 'heute');
document.addEventListener('lumen-ausrichtung', () => render());
L.look('get').then(l => { look = l || {}; render(); });
