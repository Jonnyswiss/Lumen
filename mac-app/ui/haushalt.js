// Haushaltsbuch (1.91): Monatsübersicht, Buchungen, Budgets, Sparziele, Wiederkehrende, Import und Export
const $ = id => document.getElementById(id);
const H = (c, a) => window.lumen.haushalt(c, a);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const MONATE = (window.LUMEN_LANG && window.LUMEN_LANG !== 'de') ? Array.from({ length: 12 }, (_, i) => new Date(2020, i, 1).toLocaleDateString(window.LUMEN_LOCALE, { month: 'long' })) : ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const RHYTHMUS = { woche: 'jede Woche', monat: 'jeden Monat', quartal: 'alle 3 Monate', jahr: 'jedes Jahr' };
const ZAHLART = { '': '–', karte: 'Debitkarte', kreditkarte: 'Kreditkarte', bar: 'Bar', twint: 'TWINT', konto: 'Überweisung' };
const SYM = {
  haus: '<path d="M4 11 12 4l8 7v9H4z"/><path d="M10 20v-5h4v5"/>', korb: '<path d="M3 4h2l2.4 11h11L21 8H7"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>',
  tasche: '<path d="M5 9h14l-1 11H6z"/><path d="M9 9V7a3 3 0 0 1 6 0v2"/>', zug: '<rect x="6" y="3.5" width="12" height="13" rx="3"/><path d="M6 11h12M9 20l1.5-3.5M15 20l-1.5-3.5"/><circle cx="9.5" cy="13.8" r=".6"/><circle cx="14.5" cy="13.8" r=".6"/>',
  herz: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>', kreuz: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>',
  schild: '<path d="M12 3.5 19 6v5.5c0 4.4-3 7.6-7 9-4-1.4-7-4.6-7-9V6z"/>', telefon: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 17.5h2"/>',
  stern: '<path d="m12 4 2.4 5 5.4.7-4 3.7 1 5.4L12 16.2 7.2 18.8l1-5.4-4-3.7 5.4-.7z"/>', hemd: '<path d="M8 4 4 7l2 3 2-1v11h8V9l2 1 2-3-4-3c-.5 1.5-2 2.5-4 2.5S8.5 5.5 8 4z"/>',
  buch: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19"/>', geschenk: '<rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18M12 9v11M12 9c-2-4-6-4-6-1.5S9 9 12 9zm0 0c2-4 6-4 6-1.5S15 9 12 9z"/>',
  sonne: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  waage: '<path d="M12 4v16M7 20h10M5 7h14M5 7l-2.5 6a3 3 0 0 0 5 0zM19 7l-2.5 6a3 3 0 0 0 5 0z"/>', sparschwein: '<path d="M5 11a6 5 0 0 1 11-2.5h2l-.5 2.5 2 1v3l-2 .5-1 2.5h-2.5l-.5-1.5h-4l-.5 1.5H6.5l-1-3A4.5 4.5 0 0 1 5 11z"/><path d="M10 6.5h3"/><circle cx="15" cy="11" r=".6"/>',
  punkte: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>', karte: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M7 15h4"/>',
  plus: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v8M8 12h8"/>', pfeil: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>', blatt: '<path d="M5 19c0-8 5-14 14-14 0 9-6 14-14 14z"/><path d="M5 19 13 11"/>'
};
const svg = k => `<svg viewBox="0 0 24 24">${SYM[k] || SYM.punkte}</svg>`;

let V = null, ym = '', art = 'aus', katManuell = false, filterKat = '', rechenWert = null;
const fmt = c => (c / 100).toLocaleString((window.LUMEN_LOCALE || 'de-CH'), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtKurz = c => (c / 100).toLocaleString((window.LUMEN_LOCALE || 'de-CH'), { maximumFractionDigits: 0 });
const W = () => (V && V.daten.waehrung) || 'CHF';
const geldEl = (c, cls, mitW) => { const s = el('span', 'geld' + (cls ? ' ' + cls : '')); if (mitW) { const i = el('i', '', W()); s.append(i); } s.append(document.createTextNode(fmt(c))); return s; };
const kat = id => (V.daten.kategorien.find(k => k.id === id) || { name: 'Übriges', farbe: '#8a8a8a', sym: 'punkte' });
const datumText = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const tagKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function toast(t) { const x = $('toast'); x.textContent = t; x.classList.add('an'); clearTimeout(toast.t); toast.t = setTimeout(() => x.classList.remove('an'), 2600); }
async function tun(cmd, arg) {
  const r = await H(cmd, { ...(arg || {}), ym });
  if (r && r.fehler && !r.daten) { toast(r.fehler); return null; }
  if (r && r.daten) { V = r; zeichne(); }
  return r;
}

// ---------- Hauptansicht ----------
function zeichne() {
  const d = V.daten, m = V.monat; ym = V.ym;
  document.body.classList.toggle('verborgen', !!d.verbergen);
  $('auge').classList.toggle('on', !!d.verbergen); $('auge').setAttribute('aria-pressed', d.verbergen ? 'true' : 'false');
  $('auge').querySelector('span').textContent = d.verbergen ? 'Beträge zeigen' : 'Beträge verbergen';
  const [y, mo] = ym.split('-').map(Number);
  $('monName').textContent = MONATE[mo - 1] + ' ' + y;
  $('heuteBtn').classList.toggle('hidden', V.heute.startsWith(ym));
  $('fehler').classList.toggle('hidden', !V.fehler); if (V.fehler) $('fehler').textContent = 'Das Haushaltsbuch liess sich mit dem Schlüsselbund dieses Macs nicht öffnen. Lumen ändert nichts an der Datei. Ein Neustart des Macs hilft oft.';
  // Kennzahlen
  $('kEin').replaceChildren(el('i', '', W()), document.createTextNode(fmt(m.ein)));
  const quellen = Object.entries(m.einQuellen).sort((a, b) => b[1] - a[1]).map(([k]) => kat(k).name);
  $('kEinD').textContent = quellen.length ? quellen.slice(0, 3).join(', ') : 'Noch keine Einnahmen';
  $('kAus').replaceChildren(el('i', '', W()), document.createTextNode(fmt(m.aus)));
  if (m.budget) { $('kAusD').textContent = 'von ' + fmt(m.budget) + ' Budget'; $('kAusBar').classList.remove('hidden'); const p = Math.min(100, m.aus / m.budget * 100); const b = $('kAusBar').firstChild; b.style.width = p + '%'; b.style.background = m.aus > m.budget ? '#c2614c' : ''; }
  else { $('kAusD').textContent = m.anzahl ? m.anzahl + ' Buchungen' : 'Budget festlegen unter «Kategorien und Budgets»'; $('kAusBar').classList.add('hidden'); }
  $('kUebrigL').textContent = V.heute.startsWith(ym) ? 'Übrig diesen Monat' : 'Übrig im ' + MONATE[mo - 1];
  $('kUebrig').replaceChildren(el('i', '', W()), document.createTextNode(fmt(m.uebrig)));
  $('kUebrig').classList.toggle('minus', m.uebrig < 0);
  const z = V.ziele.find(x => x.ziel && x.stand < x.ziel) || V.ziele[0];
  $('kUebrigD').replaceChildren();
  if (m.gespart) $('kUebrigD').append(document.createTextNode('davon gespart: '), geldEl(m.gespart), document.createTextNode(z ? ' · ' : ''));
  if (z && z.ziel) { $('kUebrigD').append(document.createTextNode('«' + z.name + '»: '), geldEl(z.stand), document.createTextNode(' von ' + fmtKurz(z.ziel))); $('kZielBar').classList.remove('hidden'); $('kZielBar').firstChild.style.width = Math.min(100, Math.max(0, z.stand / z.ziel * 100)) + '%'; }
  else { $('kZielBar').classList.add('hidden'); if (!m.gespart) $('kUebrigD').textContent = m.ein ? Math.round(Math.max(0, m.uebrig) / m.ein * 100) + ' % der Einnahmen' : ''; }
  // Hinweise
  const tp = $('tipps'); tp.replaceChildren();
  for (const h of V.hinweise) { const t = el('div', 'tipp ' + h.art + (h.art === 'spende' ? ' nur-glaube' : '') + (/\d/.test(h.text) ? ' geld' : ''), h.text); tp.append(t); }
  // Kategorien im Formular
  katListe($('aKat'), art, $('aKat').value);
  const texte = [...new Set(d.buchungen.slice(-400).reverse().map(b => b.text).filter(Boolean))].slice(0, 120);
  $('texte').replaceChildren(...texte.map(t => { const o = el('option'); o.value = t; return o; }));
  if (!$('aDatum').value || !$('aDatum').value.startsWith(ym)) $('aDatum').value = V.heute.startsWith(ym) ? V.heute : ym + '-01';
  liste(); donut(); ziele(); jahr();
}
function katListe(sel, a, wert) {
  sel.replaceChildren();
  for (const k of V.daten.kategorien.filter(k => k.art === a && (a === 'ein' || k.id !== 'sparen'))) { const o = el('option', '', k.name); o.value = k.id; sel.append(o); }
  const std = wert || (a === 'ein' ? 'lohn' : 'lebensmittel');
  if ([...sel.options].some(o => o.value === std)) sel.value = std;
}
function zeileBuchung(b) {
  const k = kat(b.kat), r = el('div', 'e'); r.tabIndex = 0; r.setAttribute('role', 'button');
  const ic = el('div', 'ic'); ic.innerHTML = svg(k.sym); ic.style.background = k.farbe + '22'; ic.style.color = k.farbe;
  const t = el('div', 't'), tt = el('div', '', b.text || k.name);
  if (b.wdh) { const w = V.daten.wiederkehrend.find(x => x.id === b.wdh); if (w) tt.append(el('span', 'tag', RHYTHMUS[w.rhythmus])); }
  if (b.ziel) tt.append(el('span', 'tag', 'Sparziel'));
  t.append(tt, el('small', '', [k.name, b.zahlart ? ZAHLART[b.zahlart] : '', b.notiz ? 'Notiz' : ''].filter(Boolean).join(' · ')));
  const bb = el('div', 'b ' + (b.art === 'ein' ? 'plus' : b.kat === 'sparen' ? '' : 'minus')); bb.append(geldEl(b.betrag)); bb.firstChild.prepend(b.art === 'ein' ? '+ ' : '− ');
  r.append(ic, t, bb);
  r.setAttribute('aria-label', (b.text || k.name) + ', ' + (b.art === 'ein' ? 'plus ' : 'minus ') + fmt(b.betrag) + ' ' + W() + ', ' + k.name);
  r.onclick = () => bearbeiten(b); r.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); bearbeiten(b); } };
  return r;
}
function liste() {
  const box = $('liste'); box.replaceChildren();
  let l = V.daten.buchungen.filter(b => b.datum.startsWith(ym));
  if (filterKat) l = l.filter(b => b.kat === filterKat);
  $('filter').classList.toggle('hidden', !filterKat);
  if (filterKat) { $('filter').replaceChildren(document.createTextNode('Nur ' + kat(filterKat).name + ' · ')); const a = el('button', 'pill', 'Alle zeigen'); a.onclick = () => { filterKat = ''; zeichne(); }; $('filter').append(a); }
  if (!l.length) { box.append(el('div', 'leer', filterKat ? 'Keine Buchungen in dieser Kategorie.' : 'Noch nichts eingetragen in diesem Monat.\nTipp: Mit «Kontoauszug importieren» übernimmst du den Monat von deiner Bank auf einmal.')); return; }
  l.sort((a, b) => b.datum.localeCompare(a.datum) || (b.id > a.id ? 1 : -1));
  let tag = '';
  for (const b of l) {
    if (b.datum !== tag) {
      tag = b.datum;
      const summe = l.filter(x => x.datum === tag && x.kat !== 'sparen').reduce((s, x) => s + (x.art === 'ein' ? x.betrag : -x.betrag), 0);
      const dt = datumText(tag), name = tag === V.heute ? 'Heute, ' + dt.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { weekday: 'long', day: 'numeric', month: 'long' }) : dt.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { weekday: 'long', day: 'numeric', month: 'long' });
      const h = el('div', 'day', name), s = el('span', 'geld', (summe >= 0 ? '+ ' : '− ') + fmt(Math.abs(summe))); h.append(s); box.append(h);
    }
    box.append(zeileBuchung(b));
  }
}
function donut() {
  const m = V.monat, box = $('donut'); box.replaceChildren();
  const teile = Object.entries(m.proKat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (!teile.length) { box.append(el('div', 'leer', 'Sobald du Ausgaben einträgst, siehst du hier, wohin das Geld geht.')); $('bud').replaceChildren(); budgets(); return; }
  const gesamt = teile.reduce((a, [, v]) => a + v, 0), haupt = teile.slice(0, 6), rest = teile.slice(6).reduce((a, [, v]) => a + v, 0);
  const segs = haupt.map(([k, v]) => ({ k, v, farbe: kat(k).farbe, name: kat(k).name })); if (rest) segs.push({ k: '', v: rest, farbe: '#c9b48c', name: 'Weitere' });
  let off = 25, kreise = '';
  for (const s of segs) { const p = s.v / gesamt * 100; kreise += `<circle cx="21" cy="21" r="15.9" fill="none" stroke="${s.farbe}" stroke-width="6" stroke-dasharray="${Math.max(0, p - 0.6)} ${100 - Math.max(0, p - 0.6)}" stroke-dashoffset="${off}"/>`; off -= p; }
  const wrap = el('div', 'donut');
  wrap.innerHTML = `<svg width="150" height="150" viewBox="0 0 42 42" role="img" aria-label="Ausgaben nach Kategorie"><circle cx="21" cy="21" r="15.9" fill="none" stroke="var(--track)" stroke-width="6"/>${kreise}<text class="geld" x="21" y="20.5" text-anchor="middle" font-family="Fraunces" font-size="5" fill="currentColor" font-weight="600">${fmtKurz(gesamt)}</text><text x="21" y="25.5" text-anchor="middle" font-family="Nunito" font-size="2.6" fill="#857a6a">${W()} ausgegeben</text></svg>`;
  const leg = el('div', 'leg');
  for (const s of segs) {
    const r = el('div', s.k && s.k === filterKat ? 'on' : ''), i = el('i'); i.style.background = s.farbe;
    r.append(i, el('span', '', s.name), geldEl(s.v)); r.lastChild.style.fontWeight = '700';
    r.title = Math.round(s.v / gesamt * 100) + ' %';
    if (s.k) { r.tabIndex = 0; r.onclick = () => { filterKat = filterKat === s.k ? '' : s.k; zeichne(); }; }
    leg.append(r);
  }
  wrap.append(leg); box.append(wrap); budgets();
}
function budgets() {
  const box = $('bud'); box.replaceChildren();
  const mitBudget = V.daten.kategorien.filter(k => k.art === 'aus' && k.budget && k.id !== 'sparen');
  if (!mitBudget.length) { const p = el('div', 'leer'); p.style.padding = '10px 0 0'; p.textContent = 'Lege Budgets fest, dann siehst du hier, wie viel noch übrig ist.'; const b = el('button', 'pill', 'Budgets festlegen'); b.style.marginTop = '8px'; b.onclick = kategorienBlatt; p.append(el('br'), b); box.append(p); return; }
  for (const k of mitBudget.sort((a, b) => (V.monat.proKat[b.id] || 0) / b.budget - (V.monat.proKat[a.id] || 0) / a.budget)) {
    const v = V.monat.proKat[k.id] || 0, r = el('div', 'r'), kopf = el('div'); kopf.append(el('b', '', k.name));
    const sp = el('span', 'geld', fmtKurz(v) + ' von ' + fmtKurz(k.budget)); if (v > k.budget) { sp.append(' · '); sp.append(el('b', 'minus', fmtKurz(v - k.budget) + ' drüber')); }
    kopf.append(sp); kopf.firstChild.style.fontWeight = '600';
    const bar = el('div', 'bar'), b = el('b'); b.style.width = Math.min(100, v / k.budget * 100) + '%'; b.style.background = v > k.budget ? '#c2614c' : k.farbe; bar.append(b);
    r.append(kopf, bar); box.append(r);
  }
}
function ziele() {
  const box = $('ziele'); box.replaceChildren();
  if (!V.ziele.length) { box.append(el('div', 'leer', 'Ein Ziel, auf das du hinsparst, z. B. ein Velo, Ferien oder ein Notgroschen.')); return; }
  for (const z of V.ziele) {
    const w = el('div', 'ziel'), kopf = el('div', 'kopf'), dot = el('i'); dot.style.cssText = `width:10px;height:10px;border-radius:3px;background:${z.farbe}`;
    const info = el('span', 'geld', fmt(z.stand) + (z.ziel ? ' von ' + fmt(z.ziel) : '') + (z.bis ? ' · bis ' + MONATE[+z.bis.slice(5) - 1] + ' ' + z.bis.slice(0, 4) : ''));
    kopf.append(dot, el('span', '', z.name), info); kopf.children[1].style.cssText = 'margin:0;color:var(--fg);font-weight:700;font-size:14px';
    w.append(kopf);
    if (z.ziel) {
      const bar = el('div', 'bar'), b = el('b'); b.style.width = Math.min(100, Math.max(0, z.stand / z.ziel * 100)) + '%'; b.style.background = z.farbe; bar.append(b); w.append(bar);
      if (z.stand >= z.ziel) w.append(el('div', 'tipp gut', 'Erreicht. Herzlichen Glückwunsch!'));
      else if (z.bis) { const [by, bm] = z.bis.split('-').map(Number), [y, m] = V.heute.split('-').map(Number), monate = (by - y) * 12 + (bm - m) + 1; if (monate > 0) { const t = el('div', 'geld'); t.style.cssText = 'font-size:12.5px;color:var(--mut);margin-top:4px'; t.textContent = 'Noch ' + fmt(Math.ceil((z.ziel - z.stand) / monate)) + ' pro Monat, dann klappt es.'; w.append(t); } }
    }
    const akt = el('div', 'akt'), inp = el('input'); inp.placeholder = 'Betrag'; inp.setAttribute('aria-label', 'Betrag für ' + z.name); inp.inputMode = 'decimal';
    const rein = el('button', '', '+ Einzahlen'), raus = el('button', 'sec', 'Entnehmen'), ed = el('button', 'sec', 'Ändern');
    const geld = async entnehmen => { const c = await H('rechnen', inp.value); if (!c || c <= 0) { inp.focus(); toast('Bitte einen Betrag eingeben.'); return; } await tun('einzahlen', { ziel: z.id, betrag: c, entnehmen }); toast(entnehmen ? 'Entnommen.' : 'Gespart. Schön!'); };
    rein.onclick = () => geld(false); raus.onclick = () => geld(true); ed.onclick = () => zielBlatt(z);
    inp.onkeydown = e => { if (e.key === 'Enter') geld(false); };
    akt.append(inp, rein, raus, ed); w.append(akt); box.append(w);
  }
}
function jahr() {
  const y = ym.slice(0, 4), j = V.jahr; $('jahrTitel').textContent = 'Das Jahr ' + y;
  const max = Math.max(1, ...j.map(m => Math.max(m.ein, m.aus)));
  const box = $('yr'); box.replaceChildren();
  for (const m of j) {
    const d = el('div', m.ym === ym ? 'akt' : ''), e1 = el('i', 'e1'), a1 = el('i', 'a1');
    e1.style.height = (m.ein / max * 100) + '%'; a1.style.height = (m.aus / max * 100) + '%';
    d.title = MONATE[+m.ym.slice(5) - 1] + (V.daten.verbergen ? '' : ': +' + fmt(m.ein) + ' / −' + fmt(m.aus));
    d.onclick = () => { ym = m.ym; laden(); }; d.append(e1, a1); box.append(d);
  }
  const mitDaten = j.filter(m => m.ein || m.aus);
  $('jahrSchnitt').replaceChildren();
  if (mitDaten.length) { $('jahrSchnitt').append('Ø übrig pro Monat: '); const b = el('b', 'geld', fmt(Math.round(mitDaten.reduce((a, m) => a + m.ein - m.aus, 0) / mitDaten.length))); b.style.color = 'var(--fg)'; $('jahrSchnitt').append(b); }
}

// ---------- Eintragen ----------
document.querySelectorAll('#add .seg button').forEach(b => b.onclick = () => {
  art = b.dataset.a; document.querySelectorAll('#add .seg button').forEach(x => x.classList.toggle('on', x === b));
  katManuell = false; katListe($('aKat'), art); vorschlagen();
});
$('aKat').onchange = () => { katManuell = true; };
let vT = null;
function vorschlagen() { clearTimeout(vT); vT = setTimeout(async () => { if (katManuell) return; const k = await H('vorschlag', { text: $('aText').value, art }); if (k && [...$('aKat').options].some(o => o.value === k)) $('aKat').value = k; }, 200); }
$('aText').oninput = () => {
  vorschlagen();
  // Bekannter Text aus der Liste: Kategorie und letzten Betrag übernehmen
  const t = $('aText').value, alt = V && [...V.daten.buchungen].reverse().find(b => b.text === t);
  if (alt) { if (alt.art !== art) document.querySelector(`#add .seg button[data-a=${alt.art}]`).click(); setTimeout(() => { $('aKat').value = alt.kat; katManuell = true; }, 250); if (!$('aBetrag').value) { $('aBetrag').value = (alt.betrag / 100).toFixed(2); rechnen(); } }
};
async function rechnen() {
  const v = $('aBetrag').value.trim(); rechenWert = v ? await H('rechnen', v) : null;
  $('rechnung').textContent = rechenWert != null && /[+\-*/×:()]/.test(v.replace(/^-/, '')) ? '= ' + fmt(rechenWert) + ' ' + W() : (v && rechenWert == null ? 'Bitte eine Zahl eingeben, Rechnen geht auch: 12.50+8' : '');
}
$('aBetrag').oninput = rechnen;
async function eintragen() {
  await rechnen();
  if (!rechenWert || rechenWert <= 0) { $('aBetrag').focus(); toast('Bitte einen Betrag eingeben.'); return; }
  const r = await tun('buchen', { b: { datum: $('aDatum').value || V.heute, betrag: rechenWert, art, text: $('aText').value, kat: $('aKat').value } });
  if (!r) return;
  $('aBetrag').value = ''; $('aText').value = ''; $('rechnung').textContent = ''; katManuell = false; rechenWert = null;
  katListe($('aKat'), art); $('aBetrag').focus(); toast('Eingetragen.');
}
$('aGo').onclick = eintragen;
for (const id of ['aBetrag', 'aText', 'aKat', 'aDatum']) $(id).addEventListener('keydown', e => { if (e.key === 'Enter' && !(id === 'aText' && e.isComposing)) { e.preventDefault(); eintragen(); } });

// ---------- Blätter (Dialoge) ----------
let blattZurueck = null;
function blatt(titel, untertitel) {
  const b = $('blattIn'); b.replaceChildren();
  const x = el('button', 'x', '×'); x.setAttribute('aria-label', 'Schliessen'); x.onclick = zu;
  b.append(x, el('h3', '', titel)); if (untertitel) b.append(el('p', '', untertitel));
  blattZurueck = document.activeElement; $('blatt').classList.remove('hidden'); setTimeout(() => { const f = b.querySelector('input,select,button:not(.x)'); if (f) f.focus(); }, 30);
  return b;
}
function zu() { $('blatt').classList.add('hidden'); if (blattZurueck && blattZurueck.focus) blattZurueck.focus(); }
$('blatt').onclick = e => { if (e.target === $('blatt')) zu(); };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('blatt').classList.contains('hidden')) zu(); });
function feld(f, label, input) { const l = el('label', '', label); const idx = 'f' + Math.random().toString(36).slice(2, 8); input.id = idx; l.htmlFor = idx; f.append(l, input); return input; }
const inp = (v, typ) => { const i = el('input'); i.type = typ || 'text'; if (v != null) i.value = v; return i; };
const sel = (opts, v) => { const s = el('select'); for (const [k, n] of opts) { const o = el('option', '', n); o.value = k; s.append(o); } if (v != null) s.value = v; return s; };
const knopfe = (b, ...l) => { const k = el('div', 'knopfe'); k.append(...l); b.append(k); return k; };
const btn = (t, cls, fn) => { const b = el('button', cls || '', t); b.onclick = fn; return b; };

function bearbeiten(b) {
  const x = blatt('Buchung ändern'), f = el('div', 'f'); x.append(f);
  const a = feld(f, 'Art', sel([['aus', 'Ausgabe'], ['ein', 'Einnahme']], b.art));
  const betrag = feld(f, 'Betrag (' + W() + ')', inp((b.betrag / 100).toFixed(2)));
  const text = feld(f, 'Wofür', inp(b.text));
  const k = feld(f, 'Kategorie', el('select')); katListe(k, b.art, b.kat); if (b.kat === 'sparen') { const o = el('option', '', 'Sparen'); o.value = 'sparen'; k.append(o); k.value = 'sparen'; }
  a.onchange = () => katListe(k, a.value);
  const datum = feld(f, 'Datum', inp(b.datum, 'date'));
  const za = feld(f, 'Bezahlt mit', sel(Object.entries(ZAHLART), b.zahlart || ''));
  const notiz = feld(f, 'Notiz', el('textarea')); notiz.value = b.notiz || '';
  let wdh = null;
  if (!b.wdh && !b.ziel) wdh = feld(f, 'Wiederholen', sel([['', 'nein'], ...Object.entries(RHYTHMUS)], ''));
  else if (b.wdh) { const w = V.daten.wiederkehrend.find(y => y.id === b.wdh); f.append(el('label', '', 'Wiederholen'), el('div', '', w ? RHYTHMUS[w.rhythmus] + ' (ändern unter «Wiederkehrende und Abos»)' : '–')); }
  knopfe(x,
    btn('Löschen', 'weg', async () => { await tun('loeschen', { id: b.id }); zu(); toast('Gelöscht.'); }),
    btn('Abbrechen', 'sec', zu),
    btn('Speichern', '', async () => {
      const c = await H('rechnen', betrag.value); if (!c || c <= 0) { betrag.focus(); toast('Bitte einen Betrag eingeben.'); return; }
      const r = await tun('buchen', { b: { id: b.id, art: a.value, betrag: c, text: text.value, kat: k.value, datum: datum.value, zahlart: za.value, notiz: notiz.value }, wiederholen: wdh && wdh.value });
      if (r) { zu(); toast('Gespeichert.'); }
    }));
}

function suchenBlatt() {
  const x = blatt('Alle Buchungen', 'Suche nach Text, Kategorie oder Betrag, über alle Monate.');
  const f = el('div'); f.style.cssText = 'display:flex;gap:8px;margin-top:10px;flex-wrap:wrap';
  const q = inp(''); q.placeholder = 'Suchen, z. B. Migros oder 49.90'; q.style.flex = '1'; q.setAttribute('aria-label', 'Suchen');
  const a = sel([['', 'Alle'], ['aus', 'Ausgaben'], ['ein', 'Einnahmen']], ''); a.setAttribute('aria-label', 'Art'); a.style.width = 'auto';
  const k = sel([['', 'Alle Kategorien'], ...V.daten.kategorien.map(c => [c.id, c.name])], ''); k.setAttribute('aria-label', 'Kategorie'); k.style.width = 'auto';
  const j = sel([['', 'Alle Jahre'], ...[...new Set(V.daten.buchungen.map(b => b.datum.slice(0, 4)))].sort().reverse().map(y => [y, y])], ''); j.setAttribute('aria-label', 'Jahr'); j.style.width = 'auto';
  f.append(q, a, k, j); x.append(f);
  const summe = el('div', 'summe'), box = el('div'); box.style.cssText = 'max-height:460px;overflow:auto;margin-top:4px'; x.append(summe, box);
  const zeig = () => {
    const t = q.value.trim().toLowerCase(), zahl = t.replace(',', '.');
    let l = V.daten.buchungen.filter(b => (!a.value || b.art === a.value) && (!k.value || b.kat === k.value) && (!j.value || b.datum.startsWith(j.value)) &&
      (!t || (b.text || '').toLowerCase().includes(t) || (b.notiz || '').toLowerCase().includes(t) || kat(b.kat).name.toLowerCase().includes(t) || (b.betrag / 100).toFixed(2).includes(zahl)));
    l = l.sort((p, r) => r.datum.localeCompare(p.datum));
    const ein = l.filter(b => b.art === 'ein').reduce((s, b) => s + b.betrag, 0), aus = l.filter(b => b.art === 'aus').reduce((s, b) => s + b.betrag, 0);
    summe.replaceChildren(el('span', '', l.length + ' Buchungen'), el('span', 'geld', 'Einnahmen: ' + fmt(ein)), el('span', 'geld', 'Ausgaben: ' + fmt(aus)));
    box.replaceChildren();
    let mon = '';
    for (const b of l.slice(0, 400)) {
      if (b.datum.slice(0, 7) !== mon) { mon = b.datum.slice(0, 7); box.append(el('div', 'day', MONATE[+mon.slice(5) - 1] + ' ' + mon.slice(0, 4))); }
      const z = zeileBuchung(b); z.querySelector('small').textContent = datumText(b.datum).toLocaleDateString((window.LUMEN_LOCALE || 'de-CH')) + ' · ' + kat(b.kat).name; box.append(z);
    }
    if (!l.length) box.append(el('div', 'leer', 'Nichts gefunden.'));
  };
  q.oninput = a.onchange = k.onchange = j.onchange = zeig; zeig();
}

function wdhBlatt() {
  const x = blatt('Wiederkehrende und Abos', 'Lumen trägt diese Buchungen am Fälligkeitstag selbst ein, z. B. Lohn, Miete, Krankenkasse oder ein Abo.');
  const fk = V.feste;
  const s = el('div', 'summe'); s.append(el('span', 'geld', 'Feste Kosten pro Monat: ' + fmt(fk.proMonat) + ' ' + W()), el('span', 'geld', 'pro Jahr: ' + fmt(fk.proJahr) + ' ' + W())); x.append(s);
  const heute = V.heute;
  for (const w of [...V.daten.wiederkehrend].sort((a, b) => a.art.localeCompare(b.art) || b.betrag - a.betrag)) {
    const z = el('div', 'zeile'), k = kat(w.kat), ic = el('div', 'ic'); ic.innerHTML = svg(k.sym); ic.style.background = k.farbe + '22'; ic.style.color = k.farbe;
    const n = el('div', 'n'); n.append(el('b', '', w.text));
    const naechster = naechsterTermin(w, heute);
    n.append(el('small', '', RHYTHMUS[w.rhythmus] + ' · ' + k.name + (w.pause ? ' · pausiert' : naechster ? ' · nächstes Mal ' + datumText(naechster).toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { day: 'numeric', month: 'long', year: 'numeric' }) : ' · beendet')));
    const b = el('b', 'geld ' + (w.art === 'ein' ? 'plus' : 'minus'), (w.art === 'ein' ? '+ ' : '− ') + fmt(w.betrag));
    const p = btn(w.pause ? 'Fortsetzen' : 'Pausieren', 'pill', async () => { await tun('wiederkehrend', { w: { ...w, pause: !w.pause } }); wdhBlatt(); });
    const ed = btn('Ändern', 'pill', () => wdhForm(w));
    const weg = btn('×', 'mini', async () => { await tun('wiederkehrend', { w: { id: w.id, weg: true } }); wdhBlatt(); }); weg.setAttribute('aria-label', w.text + ' entfernen'); weg.title = 'Entfernen (bisherige Buchungen bleiben)';
    z.append(ic, n, b, p, ed, weg); x.append(z);
  }
  if (!V.daten.wiederkehrend.length) x.append(el('div', 'leer', 'Noch keine. Tipp: Beim Ändern einer Buchung kannst du «Wiederholen» wählen.'));
  knopfe(x, btn('Schliessen', 'sec', zu), btn('+ Neu', '', () => wdhForm(null)));
}
function naechsterTermin(w, heute) {
  if (w.pause) return '';
  const [y, m, d] = w.start.split('-').map(Number);
  for (let n = 0; n < 3000; n++) {
    let dt;
    if (w.rhythmus === 'woche') dt = new Date(y, m - 1, d + 7 * n);
    else { const mon = w.rhythmus === 'jahr' ? 12 * n : w.rhythmus === 'quartal' ? 3 * n : n; const letzter = new Date(y, m - 1 + mon + 1, 0).getDate(); dt = new Date(y, m - 1 + mon, Math.min(d, letzter)); }
    const k = tagKey(dt); if (w.ende && k > w.ende) return ''; if (k > heute) return k;
  }
  return '';
}
function wdhForm(w) {
  const x = blatt(w ? 'Wiederkehrende Buchung ändern' : 'Neue wiederkehrende Buchung'), f = el('div', 'f'); x.append(f);
  const a = feld(f, 'Art', sel([['aus', 'Ausgabe'], ['ein', 'Einnahme']], w ? w.art : 'aus'));
  const text = feld(f, 'Wofür', inp(w ? w.text : '')); text.placeholder = 'z. B. Miete, Krankenkasse, Lohn';
  const betrag = feld(f, 'Betrag (' + W() + ')', inp(w ? (w.betrag / 100).toFixed(2) : ''));
  const k = feld(f, 'Kategorie', el('select')); katListe(k, w ? w.art : 'aus', w && w.kat); a.onchange = () => katListe(k, a.value);
  text.oninput = async () => { const v = await H('vorschlag', { text: text.value, art: a.value }); if (v) k.value = v; };
  const r = feld(f, 'Rhythmus', sel(Object.entries(RHYTHMUS), w ? w.rhythmus : 'monat'));
  const start = feld(f, 'Erstes Mal am', inp(w ? w.start : V.heute, 'date'));
  const ende = feld(f, 'Letztes Mal (leer = offen)', inp(w ? w.ende : '', 'date'));
  const za = feld(f, 'Bezahlt mit', sel(Object.entries(ZAHLART), w ? w.zahlart || '' : ''));
  let nachtragen = null;
  if (!w) { nachtragen = feld(f, 'Vergangene Termine', sel([['ja', 'auch nachtragen, falls das Startdatum vorbei ist'], ['nein', 'nur ab heute eintragen']], 'ja')); }
  knopfe(x, btn('Zurück', 'sec', wdhBlatt), btn('Speichern', '', async () => {
    const c = await H('rechnen', betrag.value); if (!c || c <= 0) { betrag.focus(); toast('Bitte einen Betrag eingeben.'); return; }
    if (!start.value) { start.focus(); return; }
    const res = await tun('wiederkehrend', { w: { id: w && w.id, art: a.value, text: text.value, betrag: c, kat: k.value, rhythmus: r.value, start: start.value, ende: ende.value, zahlart: za.value, pause: w ? w.pause : false, nurKuenftig: nachtragen && nachtragen.value === 'nein' } });
    if (res) { wdhBlatt(); toast('Gespeichert.'); }
  }));
}

function kategorienBlatt() {
  const x = blatt('Kategorien und Budgets', 'Ein Budget ist der Betrag, den du pro Monat höchstens ausgeben möchtest. Leer lassen heisst: kein Budget.');
  const d = V.daten;
  const top = el('div', 'f'); x.append(top);
  const w = feld(top, 'Währung', sel(['CHF', 'EUR', 'USD', 'GBP'].map(c => [c, c]), d.waehrung)); w.onchange = async () => { await tun('einstellung', { waehrung: w.value }); };
  const gb = feld(top, 'Gesamtbudget pro Monat', inp(d.gesamtBudget ? (d.gesamtBudget / 100).toFixed(2) : '')); gb.placeholder = 'leer = Summe der Kategorien';
  gb.onchange = async () => { const c = gb.value.trim() ? await H('rechnen', gb.value) : 0; await tun('einstellung', { gesamtBudget: c || 0 }); toast('Gespeichert.'); };
  for (const [artK, titel] of [['aus', 'Ausgaben'], ['ein', 'Einnahmen']]) {
    x.append(el('div', 'lab', titel));
    for (const k of d.kategorien.filter(k => k.art === artK)) {
      const z = el('div', 'zeile'), f = el('button', 'farbe'); f.style.background = k.farbe; f.title = 'Farbe wechseln'; f.setAttribute('aria-label', 'Farbe von ' + k.name + ' wechseln');
      f.onclick = async () => { const i = V.farben.indexOf(k.farbe); await tun('kategorie', { k: { id: k.id, farbe: V.farben[(i + 1) % V.farben.length] } }); kategorienBlatt(); };
      const ic = el('button', 'ic'); ic.innerHTML = svg(k.sym); ic.style.cssText = `background:${k.farbe}22;color:${k.farbe};border:0;padding:0`; ic.title = 'Symbol wählen'; ic.setAttribute('aria-label', 'Symbol von ' + k.name + ' wählen');
      ic.onclick = () => symbolWahl(k);
      const name = inp(k.name); name.style.flex = '1'; name.setAttribute('aria-label', 'Name'); name.onchange = async () => { await tun('kategorie', { k: { id: k.id, name: name.value } }); };
      z.append(f, ic, name);
      if (artK === 'aus' && k.id !== 'sparen') {
        const b = inp(k.budget ? (k.budget / 100).toFixed(2) : ''); b.placeholder = 'Budget'; b.style.width = '110px'; b.style.textAlign = 'right'; b.setAttribute('aria-label', 'Budget für ' + k.name);
        b.onchange = async () => { const c = b.value.trim() ? await H('rechnen', b.value) : 0; await tun('kategorie', { k: { id: k.id, budget: c || 0 } }); toast('Budget gespeichert.'); };
        z.append(b);
      }
      if (!['uebriges', 'uebriges_ein', 'sparen'].includes(k.id)) { const weg = btn('×', 'mini', async () => { await tun('kategorie', { k: { id: k.id, weg: true } }); kategorienBlatt(); toast('Gelöscht. Buchungen sind jetzt unter «Übriges».'); }); weg.setAttribute('aria-label', k.name + ' löschen'); z.append(weg); }
      x.append(z);
    }
    const neu = el('div', 'zeile'), n = inp(''); n.placeholder = 'Neue Kategorie für ' + titel; n.style.flex = '1'; n.setAttribute('aria-label', n.placeholder);
    const add = btn('Hinzufügen', 'sec', async () => { if (!n.value.trim()) return n.focus(); await tun('kategorie', { k: { name: n.value.trim(), art: artK, sym: artK === 'ein' ? 'plus' : 'punkte' } }); kategorienBlatt(); });
    n.onkeydown = e => { if (e.key === 'Enter') add.click(); };
    neu.append(n, add); x.append(neu);
  }
  knopfe(x, btn('Fertig', '', zu));
}
function symbolWahl(k) {
  const x = blatt('Symbol für ' + k.name), box = el('div', 'symwahl'); box.style.marginTop = '12px';
  for (const s of V.symbole) { const b = el('button', s === k.sym ? 'on' : ''); b.innerHTML = svg(s); b.setAttribute('aria-label', s); b.onclick = async () => { await tun('kategorie', { k: { id: k.id, sym: s } }); kategorienBlatt(); }; box.append(b); }
  x.append(box); knopfe(x, btn('Zurück', 'sec', kategorienBlatt));
}

function zielBlatt(z) {
  const x = blatt(z ? 'Sparziel ändern' : 'Neues Sparziel', 'Gespartes zählt nicht als Ausgabe, sondern wird beim Ziel gesammelt.'), f = el('div', 'f'); x.append(f);
  const name = feld(f, 'Wofür', inp(z ? z.name : '')); name.placeholder = 'z. B. Velo, Ferien, Notgroschen';
  const ziel = feld(f, 'Zielbetrag (' + W() + ')', inp(z && z.ziel ? (z.ziel / 100).toFixed(2) : ''));
  const bis = feld(f, 'Bis (optional)', inp(z ? z.bis : '', 'month'));
  const farbe = feld(f, 'Farbe', sel(V.farben.map((c, i) => [c, ['Türkis', 'Salbei', 'Gold', 'Terra', 'Lila', 'Blau', 'Rosa', 'Ocker', 'Grün', 'Braun', 'Grau', 'Sand'][i] || c]), z ? z.farbe : V.farben[1]));
  knopfe(x, z ? btn('Löschen', 'weg', async () => { await tun('ziel', { z: { id: z.id, weg: true } }); zu(); toast('Sparziel gelöscht. Die Buchungen bleiben.'); }) : el('span'), btn('Abbrechen', 'sec', zu), btn('Speichern', '', async () => {
    if (!name.value.trim()) return name.focus();
    const c = ziel.value.trim() ? await H('rechnen', ziel.value) : 0;
    await tun('ziel', { z: { id: z && z.id, name: name.value, ziel: c || 0, bis: bis.value, farbe: farbe.value } }); zu(); toast('Gespeichert.');
  }));
}

async function importBlatt() {
  const r = await H('importWaehlen'); if (!r) return; if (r.fehler) return toast(r.fehler);
  const x = blatt('Kontoauszug importieren', 'Aus «' + r.name + '». Prüfe die Spalten und Kategorien, dann übernimmt Lumen die Buchungen. Bereits vorhandene sind abgewählt.');
  const sp = el('div', 'spalten'); x.append(sp);
  const opts = [[-1, '–'], ...r.kopf.map((k, i) => [i, k || 'Spalte ' + (i + 1)])];
  const map = { ...r.map }; const wahl = {};
  for (const [key, label] of [['datum', 'Datum'], ['text', 'Text'], ['betrag', 'Betrag (mit Vorzeichen)'], ['soll', 'Belastung / Ausgang'], ['haben', 'Gutschrift / Eingang']]) {
    const l = el('label', '', label), s = sel(opts, map[key]); s.onchange = async () => { map[key] = +s.value; const v = await H('importSpalten', { map }); liste2(v.vorschau); }; wahl[key] = s; l.append(s); sp.append(l);
  }
  const info = el('div', 'summe'), box = el('div', 'impscroll'); x.append(info, box);
  let zeilen = [];
  function liste2(v) {
    zeilen = v.map(z => ({ ...z, an: !z.doppelt }));
    const t = el('table', 'imp'); t.innerHTML = '<tr><th></th><th>Datum</th><th>Text</th><th>Kategorie</th><th style="text-align:right">Betrag</th></tr>';
    for (const z of zeilen.slice(0, 1500)) {
      const tr = el('tr', z.doppelt ? 'doppelt' : ''), cb = el('input'); cb.type = 'checkbox'; cb.checked = z.an; cb.setAttribute('aria-label', 'Übernehmen: ' + z.text); cb.onchange = () => { z.an = cb.checked; zaehle(); };
      const s = el('select'); katListe(s, z.art, z.kat); s.onchange = () => { z.kat = s.value; };
      const td = (c) => { const d = el('td'); if (c instanceof Node) d.append(c); else d.textContent = c; return d; };
      const bt = td((z.art === 'ein' ? '+ ' : '− ') + fmt(z.betrag)); bt.style.cssText = 'text-align:right;font-weight:700;white-space:nowrap;color:' + (z.art === 'ein' ? 'var(--ein)' : 'var(--aus)');
      const tx = td(z.text || '–'); tx.title = z.doppelt ? 'Schon im Haushaltsbuch' : '';
      tr.append(td(cb), td(datumText(z.datum).toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'))), tx, td(s), bt); t.append(tr);
    }
    box.replaceChildren(t); if (!zeilen.length) box.replaceChildren(el('div', 'leer', 'Keine Buchungen erkannt. Wähle oben die passenden Spalten.')); zaehle();
  }
  function zaehle() { const n = zeilen.filter(z => z.an).length, d = zeilen.filter(z => z.doppelt).length; info.replaceChildren(el('span', '', zeilen.length + ' erkannt'), el('span', '', d + ' schon vorhanden'), el('b', '', n + ' werden übernommen')); go.disabled = !n; go.textContent = n + ' übernehmen'; }
  const go = btn('Übernehmen', '', async () => { const res = await tun('importUebernehmen', { liste: zeilen.filter(z => z.an).map(({ an, doppelt, ...z }) => z) }); if (res) { zu(); toast(res.importiert + ' Buchungen übernommen.'); } });
  knopfe(x, btn('Abbrechen', 'sec', zu), go);
  liste2(r.vorschau);
}

function exportBlatt() {
  const x = blatt('Als Tabelle sichern', 'Eine CSV-Datei, die sich mit Numbers oder Excel öffnen lässt. Sie wird nicht verschlüsselt, bewahre sie gut auf.'), f = el('div', 'f'); x.append(f);
  const y = ym.slice(0, 4);
  const w = feld(f, 'Zeitraum', sel([['monat', MONATE[+ym.slice(5) - 1] + ' ' + y], ['jahr', 'Ganzes Jahr ' + y], ['alles', 'Alle Buchungen']], 'monat'));
  knopfe(x, btn('Abbrechen', 'sec', zu), btn('Sichern …', '', async () => {
    const arg = w.value === 'monat' ? { von: ym, bis: ym, name: MONATE[+ym.slice(5) - 1] + ' ' + y } : w.value === 'jahr' ? { von: y, bis: y, name: y } : { name: 'alle' };
    const ok = await H('export', arg); if (ok) { zu(); toast('Gesichert.'); }
  }));
}

// ---------- Knöpfe ----------
$('vor').onclick = () => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 2, 1); ym = tagKey(d).slice(0, 7); filterKat = ''; laden(); };
$('nach').onclick = () => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m, 1); ym = tagKey(d).slice(0, 7); filterKat = ''; laden(); };
$('heuteBtn').onclick = () => { ym = V.heute.slice(0, 7); filterKat = ''; laden(); };
$('auge').onclick = () => tun('einstellung', { verbergen: !V.daten.verbergen });
$('suchenBtn').onclick = suchenBlatt; $('wdhBtn').onclick = wdhBlatt; $('katBtn').onclick = kategorienBlatt;
$('impBtn').onclick = importBlatt; $('expBtn').onclick = exportBlatt; $('zielNeu').onclick = () => zielBlatt(null);
document.addEventListener('keydown', e => {
  if (!$('blatt').classList.contains('hidden') || /INPUT|SELECT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) return;
  if (e.key === 'ArrowLeft' && e.altKey) $('vor').click(); else if (e.key === 'ArrowRight' && e.altKey) $('nach').click();
  else if (e.key === 'n' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); $('aBetrag').focus(); }
});
async function laden() { const r = await H('ansicht', { ym }); if (r) { V = r; zeichne(); } }
laden();
// Um Mitternacht und beim Zurückkehren neu laden (fällige wiederkehrende Buchungen)
document.addEventListener('visibilitychange', () => { if (!document.hidden) laden(); });

// Abgleich zwischen Geräten: Buchungen vom anderen Gerät sofort zeigen
window.lumen.on('abgleich', d => { if (d && (d.geaendert || []).includes('haushalt')) laden(); });
