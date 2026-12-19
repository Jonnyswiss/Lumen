// Kurs «Gemeinsam unterwegs»: Lektionen aus kurs-daten.js, Stand über window.lumen.kurs (dd.kurs im Tagebuch, verschlüsselt).
'use strict';
const $ = id => document.getElementById(id);
const K = window.LUMEN_KURS;
const T = s => (window.t ? window.t(s) : s);
const P = (cmd, arg) => window.lumen.kurs(cmd, arg);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const datum = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(window.LUMEN_LOCALE || 'de-CH', { weekday: 'long', day: 'numeric', month: 'long' }); };
const ICON = {
  mail: '<path d="M4 6h16v12H4z"/><path d="m4 7 8 6 8-6"/>',
  druck: '<path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M7 14h10v7H7z"/>'
};
const ico = n => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
let stand = null, sel = null;
const ohne = () => stand && stand.ar === 'ohne';

function intro() {
  $('intro').classList.remove('hidden'); $('aktiv').classList.add('hidden'); $('fort').textContent = '';
  const ol = $('introListe'); ol.innerHTML = '';
  for (const l of K.lektionen) ol.append(el('li', '', T(l.t)));
}

function liste() {
  const nav = $('liste'); nav.innerHTML = '';
  stand.lektionen.forEach((s, i) => {
    const l = K.lektionen[i];
    const b = el('button', 'le' + (s.done ? ' ok' : '') + (!s.frei ? ' zu' : '') + (sel === s.n ? ' on' : ''));
    const nr = el('b', '', s.done ? '✓' : String(s.n));
    const tx = el('div', '', T(l.t));
    if (!s.done && s.frei && sel !== s.n) tx.append(el('small', '', T('jetzt dran')));
    if (sel === s.n && !s.done) tx.append(el('small', '', T('diese Woche')));
    if (!s.frei) b.setAttribute('aria-disabled', 'true');
    b.setAttribute('aria-current', sel === s.n ? 'true' : 'false');
    b.append(nr, tx);
    b.onclick = () => { if (!s.frei) return; sel = s.n; zeichne(); };
    nav.append(b);
  });
}

function fragenText(l, n) {
  const zeilen = [T('Lektion {n}: {t}').replace('{n}', n).replace('{t}', T(l.t)), '', T(l.kurz), '', T('Fragen für unser Gespräch:')];
  l.vp.forEach((f, i) => zeilen.push(`${i + 1}. ${T(f)}`));
  zeilen.push('', T('Im Lumen Begleiter findest du unter «Hilfe» den Leitfaden zu dieser Lektion.'));
  return zeilen.join('\n');
}

function lektion() {
  const box = $('lek'); box.innerHTML = '';
  if (stand.fertig && sel == null) return abschluss(box);
  const s = stand.lektionen[sel - 1], l = K.lektionen[sel - 1];
  box.append(el('div', 'lab', T('Lektion ' + sel) + ' · ' + T('etwa 4 Minuten')));
  box.append(el('h2', '', T(l.t)));
  for (const p of l.p) box.append(el('p', 't', T(p)));
  if (!ohne()) box.append(el('p', 't gl', T(l.gl)));
  const v = el('div', 'vers');
  if (ohne()) v.textContent = T(l.g);
  else { v.textContent = '«' + T(l.v[0]) + '»'; v.append(el('cite', '', window.lumenStelle ? window.lumenStelle(l.v[1]) : l.v[1])); }
  box.append(v);
  const u = el('div', 'box'); u.append(el('div', 'lab', T('Übung für diese Woche')), document.createTextNode(T(l.u))); box.append(u);
  const g = el('div', 'box gf'); g.append(el('div', 'lab', T('Fürs Gespräch mit deiner Vertrauensperson')));
  const ol = el('ol'); for (const f of l.f) ol.append(el('li', '', T(f))); g.append(ol);
  const kn = el('div', 'knz');
  const b1 = el('button'); b1.innerHTML = ico('mail'); b1.append(document.createTextNode(T('Fragen an Vertrauensperson schicken')));
  b1.title = stand.vp ? T('Öffnet eine fertige Mail an deine Vertrauensperson in deinem Mail-Programm.') : T('Öffnet eine fertige Mail in deinem Mail-Programm.');
  b1.onclick = () => P('schicken', { betreff: T('Lumen-Kurs: {t}').replace('{t}', T(l.t)), text: fragenText(l, sel) });
  const b2 = el('button', 'sec'); b2.innerHTML = ico('druck'); b2.append(document.createTextNode(T('Drucken'))); b2.onclick = () => window.print();
  kn.append(b1, b2); g.append(kn); box.append(g);
  const lab = el('label', 'done'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!s.done;
  const naechste = stand.lektionen[sel];
  const txt = s.done ? T('Wir haben darüber gesprochen.') : naechste ? (stand.tempo === 'frei' ? T('Wir haben darüber gesprochen. Danach öffnet sich die nächste Lektion.') : T('Wir haben darüber gesprochen. Die nächste Lektion öffnet sich am {0}.').replace('{0}', datum(naechste.ab))) : T('Wir haben darüber gesprochen.');
  lab.append(cb, document.createTextNode(txt));
  cb.onchange = async () => { stand = await P('besprochen', { n: sel, wert: cb.checked }); if (cb.checked) { const n = stand.lektionen[sel]; if (n && n.frei) sel = n.n; else if (stand.fertig) sel = null; } zeichne(); };
  box.append(lab);
  if (s.done && naechste && !naechste.frei) box.append(el('div', 'gut', T('Gut gemacht. Die nächste Lektion öffnet sich am {0}.').replace('{0}', datum(naechste.ab))));
}

function abschluss(box) {
  box.classList.add('abschluss');
  box.append(el('div', 'lab', T('Geschafft')), el('h2', '', T('Zwölf Wochen gemeinsam unterwegs')));
  box.append(el('p', 'zu-text', T('Ihr habt euch zwölf Mal Zeit für ein ehrliches Gespräch genommen. Das ist ein grosser Schritt. Bleibt in Verbindung, zum Beispiel mit einem Gespräch pro Monat.')));
  const b = el('button', 'sec', T('Lektionen nochmals ansehen')); b.onclick = () => { sel = 1; zeichne(); }; box.append(b);
}

function zeichne() {
  $('intro').classList.add('hidden'); $('aktiv').classList.remove('hidden');
  $('lek').classList.remove('abschluss');
  const n = stand.lektionen.filter(x => x.done).length;
  $('fort').textContent = T(n + ' von 12 Lektionen');
  $('balken').style.width = (100 * n / 12) + '%';
  $('tempo').textContent = stand.tempo === 'frei' ? T('Zurück zum Wochentakt') : T('Im eigenen Tempo weitergehen');
  liste(); lektion();
}

async function laden() {
  stand = await P('stand');
  if (!stand || !stand.aktiv) return intro();
  if (sel == null && !stand.fertig) { const offen = stand.lektionen.filter(x => x.frei && !x.done); sel = (offen[0] || stand.lektionen.filter(x => x.frei).pop()).n; }
  zeichne();
}
$('los').onclick = async () => { stand = await P('beginnen', 'woche'); sel = 1; zeichne(); };
$('losFrei').onclick = async () => { stand = await P('beginnen', 'frei'); sel = 1; zeichne(); };
$('tempo').onclick = async () => { stand = await P('tempo', stand.tempo === 'frei' ? 'woche' : 'frei'); zeichne(); };
$('ende').onclick = () => $('best').classList.remove('hidden');
$('bestNein').onclick = () => $('best').classList.add('hidden');
$('bestJa').onclick = async () => { await P('beenden'); sel = null; $('best').classList.add('hidden'); laden(); };
document.addEventListener('lumen-ausrichtung', () => { if (stand) { stand.ar = window.lumenAusrichtung; if (stand.aktiv) zeichne(); } });
laden();
