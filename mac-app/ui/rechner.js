// Lumen – Rechner: Rechnen, Prozent, Währungen, Einheiten. Rechnet ohne eval mit eigenem Zerleger.
const $ = id => document.getElementById(id);
const R = (c, a) => window.lumen.rechner(c, a);
const LS = { get: (k, d) => { try { const v = JSON.parse(localStorage.getItem('rechner.' + k)); return v == null ? d : v; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('rechner.' + k, JSON.stringify(v)); } catch {} } };

// ---------- Zahlen lesen und schön zeigen ----------
const rund = x => Number.isFinite(x) ? Number(x.toPrecision(12)) : x;
const nf = (x, max = 10, min = 0) => {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : '–';
  x = rund(x);
  if (x !== 0 && (Math.abs(x) >= 1e15 || Math.abs(x) < 1e-9)) return x.toExponential(6).replace('e+', ' × 10^').replace('e-', ' × 10^-');
  return new Intl.NumberFormat('de-CH', { maximumFractionDigits: max, minimumFractionDigits: min }).format(x).replace(/-/g, '−');
};
const geld = x => nf(x, 2, 2);
const zahl = s => { s = String(s || '').trim().replace(/[’'\s]/g, '').replace(/−/g, '-'); if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.'); const v = parseFloat(s); return Number.isFinite(v) ? v : NaN; };

const rechne = window.lumenRechnen; // aus rechnen-kern.js
const schoen = s => s.replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/(\d|\))\s*-\s*/g, '$1 − ').replace(/\s*\+\s*/g, ' + ').replace(/\s+/g, ' ').trim();

// ---------- Tabs ----------
const zeigeTab = n => {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === n));
  for (const k of ['rechnen', 'prozent', 'waehrung', 'einheiten']) $('t-' + k).classList.toggle('hidden', k !== n);
  LS.set('tab', n);
  if (n === 'rechnen') $('ausdruck').focus();
  if (n === 'waehrung') kurseLaden();
};
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => zeigeTab(b.dataset.t));

let kopT = null;
const kopieren = txt => { if (!txt || txt === '–') return; navigator.clipboard.writeText(String(txt).replace(/’/g, '').replace(/−/g, '-')).catch(() => {}); $('kopiert').classList.add('an'); clearTimeout(kopT); kopT = setTimeout(() => $('kopiert').classList.remove('an'), 1200); };

// ---------- Rechnen ----------
let verlauf = LS.get('verlauf', []), fertig = false;
const aus = $('ausdruck'), erg = $('ergebnis');
function vorschau() {
  const s = aus.value.trim();
  if (!s) { erg.textContent = '0'; erg.classList.add('vor'); return; }
  try { const v = rechne(s); erg.textContent = v == null ? '0' : nf(v); erg.classList.add('vor'); } catch { /* während des Tippens nichts zeigen */ }
}
function ausrechnen() {
  const s = aus.value.trim(); if (!s) return;
  try {
    const v = rechne(s); if (v == null || !Number.isFinite(v)) { erg.textContent = 'Nicht möglich'; return; }
    erg.textContent = nf(v); erg.classList.remove('vor');
    if (!verlauf.length || verlauf[0].a !== s) { verlauf.unshift({ a: s, e: v }); verlauf = verlauf.slice(0, 40); LS.set('verlauf', verlauf); zeigeVerlauf(); }
    aus.value = String(v); fertig = true;
  } catch (e) { erg.textContent = /Wurzel/.test(e.message) ? e.message : 'Rechnung unvollständig'; erg.classList.remove('vor'); }
}
function zeigeVerlauf() {
  const el = $('verl'); el.textContent = '';
  if (!verlauf.length) { el.innerHTML = '<div class="leer">Hier erscheinen deine Rechnungen. Ein Klick holt eine zurück.</div>'; return; }
  for (const x of verlauf) {
    const b = document.createElement('button'); const sm = document.createElement('small'); sm.textContent = schoen(x.a) + ' ='; b.append(sm, document.createTextNode(nf(x.e)));
    b.onclick = () => { aus.value = x.a; fertig = false; vorschau(); aus.focus(); }; el.append(b);
  }
}
function taste(k) {
  if (k === 'C') { aus.value = ''; fertig = false; vorschau(); return; }
  if (k === '⌫') { aus.value = aus.value.slice(0, -1); fertig = false; vorschau(); return; }
  if (k === '=') { ausrechnen(); return; }
  const z = { '×': '*', '÷': '/', '−': '-' }[k] || k;
  if (fertig && /^[\d.(√π]/.test(z)) aus.value = '';
  fertig = false; aus.value += z; vorschau();
}
$('keys').onclick = e => { const b = e.target.closest('button'); if (b) { taste(b.dataset.k); aus.focus(); } };
aus.addEventListener('input', () => { fertig = false; vorschau(); });
aus.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); ausrechnen(); }
  else if (e.key === 'Escape') { e.preventDefault(); taste('C'); }
  else if (e.key === 'ArrowUp' && verlauf.length) { e.preventDefault(); aus.value = verlauf[0].a; vorschau(); }
  else if (fertig && e.key.length === 1 && /[\d.(]/.test(e.key)) { aus.value = ''; fertig = false; }
  else if (fertig) fertig = false;
});
erg.onclick = () => kopieren(erg.textContent);
$('verlLeer').onclick = () => { verlauf = []; LS.set('verlauf', verlauf); zeigeVerlauf(); };

// ---------- Prozent ----------
const v = id => zahl($(id).value);
const setz = (id, haupt, klein) => { const el = $(id); el.textContent = haupt; if (klein) { const s = document.createElement('small'); s.textContent = klein; el.append(s); } };
const chipWert = id => { const b = $(id).querySelector('.on'); return b ? parseFloat(b.dataset.v) : 0; };
for (const id of ['p5c', 'p6c']) $(id).onclick = e => { const b = e.target.closest('button'); if (!b) return; $(id).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); prozente(); };
function prozente() {
  const ok = (...xs) => xs.every(Number.isFinite);
  let a = v('p1a'), b = v('p1b'); ok(a, b) ? setz('p1r', nf(a / 100 * b), `${nf(a)} % von ${nf(b)}`) : setz('p1r', '–');
  a = v('p2a'); b = v('p2b'); ok(a, b) && b ? setz('p2r', nf(a / b * 100, 2) + ' %', `${nf(a)} ist dieser Anteil von ${nf(b)}`) : setz('p2r', '–');
  a = v('p3a'); b = v('p3b'); if (ok(a, b) && a) { const d = (b - a) / Math.abs(a) * 100; setz('p3r', (d > 0 ? '+' : '') + nf(d, 2) + ' %', `${d >= 0 ? 'Zunahme' : 'Abnahme'} um ${nf(Math.abs(b - a))}`); } else setz('p3r', '–');
  a = v('p4a'); b = v('p4b'); const sg = +$('p4s').value; ok(a, b) ? setz('p4r', geld(a * (1 + sg * b / 100)), `${sg < 0 ? 'Du sparst' : 'Aufschlag'} ${geld(a * b / 100)}`) : setz('p4r', '–');
  a = v('p5a'); const m = chipWert('p5c');
  if (ok(a)) { if ($('p5s').value === 'ohne') setz('p5r', geld(a * (1 + m / 100)) + ' mit MWST', `davon MWST ${geld(a * m / 100)}`); else { const netto = a / (1 + m / 100); setz('p5r', geld(netto) + ' ohne MWST', `darin enthalten ${geld(a - netto)} MWST`); } } else setz('p5r', '–');
  a = v('p6a'); const pers = Math.max(1, Math.round(v('p6p')) || 1), tg = chipWert('p6c');
  if (ok(a)) { const tot = a * (1 + tg / 100), auf = Math.ceil(tot * 2) / 2; setz('p6r', geld(tot / pers) + (pers > 1 ? ' pro Person' : ''), `Total ${geld(tot)} (Trinkgeld ${geld(tot - a)}), aufgerundet ${geld(auf)}`); } else setz('p6r', '–');
}
document.querySelectorAll('#t-prozent input, #t-prozent select').forEach(el => el.addEventListener('input', prozente));

// ---------- Währung ----------
const WN = { CHF: 'Schweizer Franken', EUR: 'Euro', USD: 'US-Dollar', GBP: 'Britisches Pfund', JPY: 'Japanischer Yen', CAD: 'Kanadischer Dollar', AUD: 'Australischer Dollar', NZD: 'Neuseeland-Dollar', SEK: 'Schwedische Krone', NOK: 'Norwegische Krone', DKK: 'Dänische Krone', ISK: 'Isländische Krone', PLN: 'Polnischer Złoty', CZK: 'Tschechische Krone', HUF: 'Ungarischer Forint', RON: 'Rumänischer Leu', BGN: 'Bulgarischer Lew', TRY: 'Türkische Lira', CNY: 'Chinesischer Yuan', HKD: 'Hongkong-Dollar', SGD: 'Singapur-Dollar', KRW: 'Südkoreanischer Won', INR: 'Indische Rupie', IDR: 'Indonesische Rupiah', MYR: 'Malaysischer Ringgit', PHP: 'Philippinischer Peso', THB: 'Thailändischer Baht', ILS: 'Israelischer Schekel', ZAR: 'Südafrikanischer Rand', BRL: 'Brasilianischer Real', MXN: 'Mexikanischer Peso' };
let kurse = null, favs = LS.get('favs', ['EUR', 'USD', 'GBP', 'JPY', 'SEK', 'PLN']);
const kursVon = c => c === 'EUR' ? 1 : kurse && kurse.kurse[c];
const umrechnen = (b, von, zu) => { const a = kursVon(von), z = kursVon(zu); return a && z ? b / a * z : NaN; };
function waehrungenFuellen() {
  const codes = Object.keys(WN).filter(c => kursVon(c));
  for (const id of ['wVon', 'wZu']) { const s = $(id), alt = s.value; s.textContent = ''; for (const c of codes) { const o = document.createElement('option'); o.value = c; o.textContent = c + ' · ' + WN[c]; s.append(o); } s.value = alt || ''; }
  $('wVon').value = LS.get('wVon', 'CHF'); $('wZu').value = LS.get('wZu', 'EUR');
  if (!$('wVon').value) $('wVon').value = 'CHF'; if (!$('wZu').value) $('wZu').value = 'EUR';
}
function waehrung() {
  if (!kurse) return;
  const b = v('wBetrag'), von = $('wVon').value, zu = $('wZu').value; LS.set('wVon', von); LS.set('wZu', zu);
  const r = umrechnen(b, von, zu); $('wErg').textContent = Number.isFinite(r) ? geld(r) : '–';
  const q = $('wQuelle'); q.textContent = '';
  const eins = umrechnen(1, von, zu);
  q.append(document.createTextNode(`1 ${von} = ${nf(eins, 4)} ${zu} · Kurse der Europäischen Zentralbank vom ${new Date(kurse.datum + 'T12:00').toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'))}${kurse.alt ? ' (ohne Internet: zuletzt geholte Kurse)' : ''}. Nur zur Orientierung, Banken rechnen mit eigenen Kursen.`));
  const nb = document.createElement('button'); nb.className = 'sec'; nb.textContent = 'Kurse neu holen'; nb.onclick = () => kurseLaden(true); q.append(nb);
  const l = $('wListe'); l.textContent = '';
  const alle = Object.keys(WN).filter(c => kursVon(c) && c !== von);
  alle.sort((x, y) => (favs.includes(y) - favs.includes(x)) || (favs.indexOf(x) - favs.indexOf(y)));
  const zeigen = alle.filter(c => favs.includes(c) || c === zu); for (const c of alle) if (zeigen.length < 8 && !zeigen.includes(c)) zeigen.push(c);
  for (const c of alle.filter(c => zeigen.includes(c))) {
    const d = document.createElement('div'); if (c === zu) d.className = 'akt';
    const sp = document.createElement('span'); const st = document.createElement('button'); st.className = 'fav' + (favs.includes(c) ? ' on' : ''); st.textContent = favs.includes(c) ? '★' : '☆'; st.title = favs.includes(c) ? 'Nicht mehr hier zeigen' : 'Immer hier zeigen';
    st.onclick = () => { favs = favs.includes(c) ? favs.filter(x => x !== c) : favs.concat(c); LS.set('favs', favs); waehrung(); };
    sp.append(st, document.createTextNode(WN[c] + ' (' + c + ')'));
    const bb = document.createElement('b'); const w = umrechnen(b, von, c); bb.textContent = Number.isFinite(w) ? geld(w) : '–'; bb.style.cursor = 'pointer'; bb.title = 'Als Zielwährung wählen'; bb.onclick = () => { $('wZu').value = c; waehrung(); };
    d.append(sp, bb); l.append(d);
  }
}
let ladeP = null;
async function kurseLaden(neu) {
  if (kurse && !neu) return waehrung();
  if (ladeP) return ladeP;
  $('wQuelle').textContent = 'Kurse werden geholt …';
  ladeP = R(neu ? 'kurseNeu' : 'kurse').then(r => {
    ladeP = null;
    if (!r || !r.kurse) { $('wQuelle').textContent = (r && r.fehler) || 'Die Kurse konnten nicht geholt werden. Prüfe die Internetverbindung.'; return; }
    kurse = r; waehrungenFuellen(); waehrung();
  });
  return ladeP;
}
$('wTausch').onclick = () => { const a = $('wVon').value; $('wVon').value = $('wZu').value; $('wZu').value = a; waehrung(); };
for (const id of ['wBetrag', 'wVon', 'wZu']) $(id).addEventListener('input', waehrung);
$('wErg').onclick = () => kopieren($('wErg').textContent);

// ---------- Einheiten ----------
const EH = {
  'Länge': { m: ['Meter', 1], km: ['Kilometer', 1000], cm: ['Zentimeter', .01], mm: ['Millimeter', .001], mi: ['Meilen', 1609.344], yd: ['Yard', .9144], ft: ['Fuss', .3048], in: ['Zoll', .0254], sm: ['Seemeilen', 1852] },
  'Gewicht': { kg: ['Kilogramm', 1], g: ['Gramm', .001], mg: ['Milligramm', 1e-6], t: ['Tonnen', 1000], lb: ['Pfund (lb)', .45359237], oz: ['Unzen', .028349523125], st: ['Stone', 6.35029318] },
  'Temperatur': { C: ['Grad Celsius', 0], F: ['Grad Fahrenheit', 0], K: ['Kelvin', 0] },
  'Fläche': { m2: ['Quadratmeter', 1], km2: ['Quadratkilometer', 1e6], ha: ['Hektaren', 1e4], a: ['Aren', 100], cm2: ['Quadratzentimeter', 1e-4], ac: ['Acres', 4046.8564224], ft2: ['Quadratfuss', .09290304] },
  'Volumen': { l: ['Liter', 1], ml: ['Milliliter', .001], dl: ['Deziliter', .1], m3: ['Kubikmeter', 1000], galUS: ['Gallonen (US)', 3.785411784], galUK: ['Gallonen (UK)', 4.54609], floz: ['Flüssigunzen (US)', .0295735295625] },
  'Kochen': { tasse: ['Tassen (US, 2.4 dl)', .2365882365], el: ['Esslöffel', .015], tl: ['Teelöffel', .005], dl: ['Deziliter', .1], ml: ['Milliliter', .001], l: ['Liter', 1], prise: ['Prisen (ca.)', .0003] },
  'Tempo': { kmh: ['km/h', 1 / 3.6], ms: ['m/s', 1], mph: ['Meilen/h', .44704], kn: ['Knoten', 1852 / 3600], minkm: ['Min. pro km', 0] },
  'Zeit': { s: ['Sekunden', 1], min: ['Minuten', 60], h: ['Stunden', 3600], d: ['Tage', 86400], w: ['Wochen', 604800], mo: ['Monate (Ø)', 2629746], y: ['Jahre', 31556952] },
  'Daten': { B: ['Byte', 1], KB: ['Kilobyte', 1e3], MB: ['Megabyte', 1e6], GB: ['Gigabyte', 1e9], TB: ['Terabyte', 1e12], KiB: ['Kibibyte', 1024], MiB: ['Mebibyte', 1048576], GiB: ['Gibibyte', 1073741824] },
  'Energie': { kcal: ['Kilokalorien', 4184], kJ: ['Kilojoule', 1000], kWh: ['Kilowattstunden', 3.6e6], J: ['Joule', 1] }
};
const STD = { 'Länge': ['km', 'mi'], 'Gewicht': ['kg', 'lb'], 'Temperatur': ['C', 'F'], 'Fläche': ['m2', 'ft2'], 'Volumen': ['l', 'galUS'], 'Kochen': ['tasse', 'dl'], 'Tempo': ['kmh', 'minkm'], 'Zeit': ['h', 'min'], 'Daten': ['GB', 'MB'], 'Energie': ['kcal', 'kJ'] };
let kat = LS.get('kat', 'Länge'); if (!EH[kat]) kat = 'Länge';
function zuBasis(k, u, x) {
  if (k === 'Temperatur') return u === 'C' ? x : u === 'F' ? (x - 32) * 5 / 9 : x - 273.15;
  if (u === 'minkm') return x > 0 ? 1000 / (x * 60) : NaN;
  return x * EH[k][u][1];
}
function vonBasis(k, u, x) {
  if (k === 'Temperatur') return u === 'C' ? x : u === 'F' ? x * 9 / 5 + 32 : x + 273.15;
  if (u === 'minkm') return x > 0 ? 1000 / x / 60 : NaN;
  return x / EH[k][u][1];
}
const minSek = m => { if (!Number.isFinite(m)) return '–'; const s = Math.round(m * 60); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' min/km'; };
const ehZeig = (k, u, x) => u === 'minkm' ? minSek(x) : nf(x, 6);
function katZeigen() {
  const el = $('eKat'); el.textContent = '';
  for (const k of Object.keys(EH)) { const b = document.createElement('button'); b.textContent = k; b.className = k === kat ? 'on' : ''; b.onclick = () => { kat = k; LS.set('kat', k); katZeigen(); einheitenFuellen(true); }; el.append(b); }
}
function einheitenFuellen(std) {
  for (const id of ['eVon', 'eZu']) { const s = $(id); s.textContent = ''; for (const [u, [n]] of Object.entries(EH[kat])) { const o = document.createElement('option'); o.value = u; o.textContent = n; s.append(o); } }
  const g = LS.get('eh.' + kat, STD[kat]); $('eVon').value = std ? g[0] : g[0]; $('eZu').value = g[1];
  einheit();
}
function einheit() {
  const x = $('eVon').value === 'minkm' ? minWert($('eWert').value) : v('eWert'), von = $('eVon').value, zu = $('eZu').value; LS.set('eh.' + kat, [von, zu]);
  const basis = zuBasis(kat, von, x);
  $('eErg').textContent = Number.isFinite(x) ? ehZeig(kat, zu, vonBasis(kat, zu, basis)) : '–';
  const l = $('eListe'); l.textContent = '';
  for (const [u, [n]] of Object.entries(EH[kat])) {
    if (u === von) continue;
    const d = document.createElement('div'); if (u === zu) d.className = 'akt';
    const sp = document.createElement('span'); sp.textContent = n; const b = document.createElement('b'); b.textContent = Number.isFinite(x) ? ehZeig(kat, u, vonBasis(kat, u, basis)) : '–';
    b.style.cursor = 'pointer'; b.title = 'Als Ziel wählen'; b.onclick = () => { $('eZu').value = u; einheit(); };
    d.append(sp, b); l.append(d);
  }
}
const minWert = s => { const m = /^\s*(\d+)\s*[:.]\s*(\d{1,2})\s*$/.exec(s); return m ? +m[1] + +m[2] / 60 : zahl(s); };
$('eTausch').onclick = () => { const a = $('eVon').value; $('eVon').value = $('eZu').value; $('eZu').value = a; einheit(); };
for (const id of ['eWert', 'eVon', 'eZu']) $(id).addEventListener('input', einheit);
$('eErg').onclick = () => kopieren($('eErg').textContent);

// ---------- Start ----------
zeigeVerlauf(); prozente(); katZeigen(); einheitenFuellen();
(async () => { const r = await R('start'); if (r && r.q) { aus.value = r.q; vorschau(); } zeigeTab(r && r.tab ? r.tab : LS.get('tab', 'rechnen')); })();
document.addEventListener('keydown', e => { if (e.target === document.body && !$('t-rechnen').classList.contains('hidden') && e.key.length === 1 && /[\d+\-*/().%^]/.test(e.key)) { aus.focus(); } });
