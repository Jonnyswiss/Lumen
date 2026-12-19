// Notizen (1.79): Ordner, Anheften, Suche, Checklisten, Zitate, Bilder (vom Bildfilter geprüft), Sichern als PDF/Text. Alles bleibt lokal.
const $ = id => document.getElementById(id);
const N = (c, a) => window.lumen.notizen(c, a);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const SVG = { alle: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 12h7M9 16h5"/>', pin: '<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>', zuletzt: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>', papier: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', ohne: '<rect x="4" y="5" width="16" height="14" rx="3"/><path d="M4 10h16"/>' };
const svg = k => `<svg viewBox="0 0 24 24">${SVG[k]}</svg>`;
let D = { ordner: [], notizen: [], farben: [] }, ansicht = 'alle', aktiv = null, suche = '', saveT = null, offen = null, linkRange = null;
const text = $('text'), titel = $('titel');
document.execCommand('defaultParagraphSeparator', false, 'p');

// ---------- Hilfen ----------
const tagKey = t => { const d = new Date(t); return d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate(); };
function wann(t, lang) {
  if (!t) return ''; const d = new Date(t), h = new Date(), g = new Date(); g.setDate(h.getDate() - 1);
  const zeit = d.toLocaleTimeString((window.LUMEN_LOCALE || 'de-CH'), { hour: '2-digit', minute: '2-digit' });
  if (tagKey(t) === tagKey(h)) return 'Heute, ' + zeit;
  if (tagKey(t) === tagKey(g)) return 'Gestern' + (lang ? ', ' + zeit : '');
  if (h - d < 6 * 864e5) return d.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { weekday: 'long' }) + (lang ? ', ' + zeit : '');
  return d.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), lang ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short', year: h.getFullYear() === d.getFullYear() ? undefined : 'numeric' });
}
const parse = h => new DOMParser().parseFromString('<body>' + (h || '') + '</body>', 'text/html').body; // lädt keine Bilder, führt nichts aus
function vorschau(n) { const b = parse(n.html); b.querySelectorAll('li,p,div,h2,h3,blockquote,br').forEach(x => x.append(' ')); return b.textContent.replace(/\s+/g, ' ').trim(); }
function checkZahl(n) { const b = parse(n.html), li = b.querySelectorAll('ul.ck li'); return li.length ? [b.querySelectorAll('ul.ck li[data-c="1"]').length, li.length] : null; }
const ordnerVon = id => D.ordner.find(o => o.id === id);
const lebend = () => D.notizen.filter(n => !n.geloescht);
const notiz = () => D.notizen.find(n => n.id === aktiv);
function toast(t) { const x = $('toast'); x.textContent = t; x.classList.add('an'); clearTimeout(toast.t); toast.t = setTimeout(() => x.classList.remove('an'), 2600); }

// ---------- Linke Spalte ----------
function zeichneSeite() {
  const s = $('side'); s.innerHTML = ''; s.append(el('h1', '', 'Notizen'));
  const l = lebend(), woche = Date.now() - 7 * 864e5;
  const eintrag = (key, name, ico, zahl, dot) => {
    const r = el('div', 'it' + (ansicht === key ? ' on' : ''));
    if (dot) { const d = el('span', 'dot'); d.style.background = dot; r.append(d); } else r.insertAdjacentHTML('beforeend', svg(ico));
    r.append(el('span', 'nm', name)); const b = el('b', 'zahl', zahl ? String(zahl) : ''); r.append(b);
    r.onclick = () => { ansicht = key; suche = ''; const erste = gefiltert()[0]; waehle(erste ? erste.id : null); };
    return r;
  };
  s.append(eintrag('alle', 'Alle Notizen', 'alle', l.length), eintrag('pin', 'Angeheftet', 'pin', l.filter(n => n.pin).length), eintrag('zuletzt', 'Zuletzt', 'zuletzt', l.filter(n => (n.geaendert || 0) > woche).length));
  s.append(el('div', 'lab', 'Ordner'));
  for (const o of D.ordner) {
    const r = eintrag('o:' + o.id, o.name, null, l.filter(n => n.ordner === o.id).length, o.farbe);
    const m = el('span', 'mehr', '⋯'); m.title = 'Ordner bearbeiten'; m.onclick = ev => { ev.stopPropagation(); ordnerMenue(o, r); }; r.append(m);
    r.ondragover = ev => { ev.preventDefault(); r.classList.add('drop'); }; r.ondragleave = () => r.classList.remove('drop');
    r.ondrop = async ev => { ev.preventDefault(); r.classList.remove('drop'); const id = ev.dataTransfer.getData('text/lumen-notiz'); if (id) { await speichereFeld(id, { ordner: o.id }); toast('In «' + o.name + '» verschoben.'); } };
    s.append(r);
  }
  const ohne = l.filter(n => !n.ordner).length; if (ohne && D.ordner.length) s.append(eintrag('o:', 'Ohne Ordner', 'ohne', ohne));
  const plus = el('div', 'plus', '+ Neuer Ordner'); plus.onclick = () => ordnerEingabe(plus, '', async name => { D = await N('ordner', { name }); const o = D.ordner[D.ordner.length - 1]; ansicht = 'o:' + o.id; alles(); });
  s.append(plus);
  s.append(el('div', 'lab', 'Mehr'));
  s.append(eintrag('papier', 'Papierkorb', 'papier', D.notizen.filter(n => n.geloescht).length));
}
function ordnerEingabe(vor, wert, fertig) {
  const i = el('input'); i.type = 'text'; i.value = wert; i.placeholder = 'Name des Ordners'; i.maxLength = 40;
  vor.replaceWith(i); i.focus(); i.select(); let fertigt = false;
  const ok = () => { if (fertigt) return; fertigt = true; const v = i.value.trim(); if (v && v !== wert) fertig(v); else zeichneSeite(); };
  i.onkeydown = ev => { if (ev.key === 'Enter') ok(); if (ev.key === 'Escape') { fertigt = true; zeichneSeite(); } }; i.onblur = ok;
}
function ordnerMenue(o, zeile) {
  menue(zeile, [
    ['Umbenennen', () => ordnerEingabe(zeile, o.name, async name => { D = await N('ordner', { id: o.id, name }); alles(); })],
    ['farben', D.farben.map(f => [f, f === o.farbe, async () => { D = await N('ordner', { id: o.id, farbe: f }); alles(); }])],
    '-',
    ['Ordner löschen', async () => { D = await N('ordner', { id: o.id, weg: true }); if (ansicht === 'o:' + o.id) ansicht = 'alle'; alles(); toast('Ordner gelöscht. Die Notizen bleiben unter «Alle Notizen».'); }, 'rot']
  ], 'rechts');
}

// ---------- Mittlere Spalte ----------
function gefiltert() {
  let l = ansicht === 'papier' ? D.notizen.filter(n => n.geloescht) : lebend();
  if (ansicht === 'pin') l = l.filter(n => n.pin);
  else if (ansicht === 'zuletzt') l = l.filter(n => (n.geaendert || 0) > Date.now() - 7 * 864e5);
  else if (ansicht.startsWith('o:')) l = l.filter(n => (n.ordner || '') === ansicht.slice(2));
  if (suche) { const q = suche.toLowerCase(); l = l.filter(n => ((n.titel || '') + ' ' + vorschau(n)).toLowerCase().includes(q)); }
  return l.sort((a, b) => (b.geaendert || 0) - (a.geaendert || 0));
}
function zeichneListe() {
  const box = $('list'), hatFokus = document.activeElement && document.activeElement.id === 'such';
  box.innerHTML = '';
  const s = el('div', 'search'), i = el('input'); i.id = 'such'; i.type = 'text'; i.placeholder = 'Notizen durchsuchen'; i.value = suche;
  i.oninput = () => { suche = i.value; zeichneListe(); };
  const neu = el('button', 'neu', '+'); neu.title = 'Neue Notiz'; neu.onclick = neueNotiz; if (ansicht === 'papier') neu.style.display = 'none';
  s.append(i, neu); box.append(s);
  if (hatFokus) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  const l = gefiltert();
  if (ansicht === 'papier' && l.length) { const a = el('div', 'plus', 'Papierkorb leeren'); a.style.textAlign = 'right'; a.onclick = async () => { await N('papierkorbLeeren'); D = await N('liste'); aktiv = null; alles(); toast('Papierkorb geleert.'); }; box.append(a); }
  if (!l.length) { box.append(el('div', 'leer', suche ? 'Nichts gefunden.' : ansicht === 'papier' ? 'Der Papierkorb ist leer.' : ansicht === 'pin' ? 'Noch nichts angeheftet. Wichtige Notizen heftest du mit der Nadel oben an.' : 'Hier ist noch nichts. Mit + legst du eine neue Notiz an.')); return; }
  const gruppen = [], g = (name, arr) => { if (arr.length) gruppen.push([name, arr]); };
  if (ansicht !== 'papier' && ansicht !== 'pin' && !suche) {
    const rest = l.filter(n => !n.pin); g('Angeheftet', l.filter(n => n.pin));
    const h = new Date(); h.setHours(0, 0, 0, 0); const t0 = h.getTime();
    g('Heute', rest.filter(n => n.geaendert >= t0)); g('Gestern', rest.filter(n => n.geaendert < t0 && n.geaendert >= t0 - 864e5));
    g('Diese Woche', rest.filter(n => n.geaendert < t0 - 864e5 && n.geaendert >= t0 - 6 * 864e5)); g('Diesen Monat', rest.filter(n => n.geaendert < t0 - 6 * 864e5 && n.geaendert >= t0 - 30 * 864e5));
    g('Älter', rest.filter(n => !(n.geaendert >= t0 - 30 * 864e5)));
  } else g('', l);
  for (const [name, arr] of gruppen) {
    if (name) box.append(el('div', 'grp', name));
    for (const n of arr) box.append(karte(n));
  }
}
function karte(n) {
  const c = el('div', 'n' + (n.id === aktiv ? ' on' : '')), o = ordnerVon(n.ordner);
  if (o) { const b = el('span', 'bar'); b.style.background = o.farbe; c.append(b); }
  const t = el('div', 't'); if (n.pin) t.insertAdjacentHTML('beforeend', '<svg class="pin" viewBox="0 0 24 24">' + SVG.pin + '</svg>');
  t.append(document.createTextNode(n.titel || 'Ohne Titel')); c.append(t);
  c.append(el('div', 'p', vorschau(n) || ' '));
  const z = checkZahl(n); c.append(el('div', 'm', [wann(n.geaendert), z ? z[0] + ' von ' + z[1] + ' erledigt' : '', ansicht !== 'alle' || !o ? '' : ''].filter(Boolean).join(' · ')));
  c.onclick = () => waehle(n.id);
  if (!n.geloescht) { c.draggable = true; c.ondragstart = ev => ev.dataTransfer.setData('text/lumen-notiz', n.id); }
  return c;
}

// ---------- Editor ----------
function zeigeEditor() {
  const n = notiz(), ed = $('ed');
  ed.querySelector('.nichts')?.remove();
  for (const x of ed.children) if (x.id !== 'toast') x.classList.toggle('hidden', !n && true);
  if (!n) { const leer = el('div', 'nichts'); leer.innerHTML = '<div><b>Notizen</b>Gedanken, Listen und Ideen, sicher auf deinem iPhone.<br><br></div>'; const b = el('button', '', 'Neue Notiz'); b.onclick = neueNotiz; leer.firstChild.append(b); ed.append(leer); return; }
  $('papier').classList.toggle('hidden', !n.geloescht);
  $('tool').classList.toggle('hidden', !!n.geloescht);
  titel.textContent = n.titel || ''; text.innerHTML = n.html || '';
  titel.contentEditable = n.geloescht ? 'false' : 'plaintext-only'; text.contentEditable = n.geloescht ? 'false' : 'true';
  meta(); $('save').textContent = 'Gespeichert'; $('save').classList.remove('lauf');
  $('tool').querySelector('[data-f=pin]').classList.toggle('on', !!n.pin);
  document.querySelector('.scroll').scrollTop = 0;
}
function meta() {
  const n = notiz(); if (!n) return; const o = ordnerVon(n.ordner), c = $('chip');
  c.textContent = o ? o.name : 'Ohne Ordner'; c.style.background = o ? o.farbe + '26' : ''; c.style.color = o ? o.farbe : '';
  $('datum').textContent = n.geaendert ? 'Geändert ' + wann(n.geaendert, true).replace(/^Heute/, 'heute').replace(/^Gestern/, 'gestern') : '';
}
async function waehle(id) {
  await jetztSpeichern();
  const alt = notiz();
  if (alt && alt.id !== id && !alt.geloescht && !(alt.titel || '').trim() && !vorschau(alt) && !/<img/.test(alt.html || '')) { await N('endgueltig', alt.id); D.notizen = D.notizen.filter(n => n !== alt); } // leere Notiz nicht aufbewahren
  aktiv = id; alles();
}
async function neueNotiz() {
  await jetztSpeichern();
  const ordner = ansicht.startsWith('o:') ? ansicht.slice(2) : '';
  const n = await N('speichern', { titel: '', html: '', ordner, pin: ansicht === 'pin' });
  D.notizen.push(n); if (ansicht === 'papier' || ansicht === 'zuletzt') ansicht = 'alle'; suche = '';
  await waehle(n.id); titel.focus();
}
function geaendert() { const s = $('save'); s.textContent = 'Speichert …'; s.classList.add('lauf'); clearTimeout(saveT); saveT = setTimeout(jetztSpeichern, 500); }
async function jetztSpeichern() {
  if (!saveT) return; clearTimeout(saveT); saveT = null;
  const n = notiz(); if (!n || n.geloescht) return;
  const r = await N('speichern', { id: n.id, titel: titel.textContent.trim(), html: text.innerHTML });
  Object.assign(n, r); const s = $('save'); s.textContent = 'Gespeichert'; s.classList.remove('lauf');
  meta(); zeichneListe(); zeichneSeite();
}
async function speichereFeld(id, feld) { await jetztSpeichern(); const n = D.notizen.find(x => x.id === id); Object.assign(n, await N('speichern', { id, ...feld })); alles(true); }
function alles(ohneEditor) { zeichneSeite(); zeichneListe(); if (!ohneEditor) zeigeEditor(); else { meta(); $('tool').querySelector('[data-f=pin]').classList.toggle('on', !!(notiz() || {}).pin); } }

titel.addEventListener('input', geaendert);
titel.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); text.focus(); const r = document.createRange(); r.selectNodeContents(text); r.collapse(true); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } });
text.addEventListener('input', ev => {
  if (ev.inputType === 'insertText' && ev.data === ' ') kurzbefehl();
  if (ev.inputType === 'insertParagraph') { const li = blockVon('li'); if (li && li.closest('ul.ck')) li.setAttribute('data-c', '0'); }
  if (text.innerHTML === '<br>' || text.innerHTML === '<p><br></p>') text.innerHTML = '';
  geaendert(); werkzeugZustand();
});
document.addEventListener('selectionchange', werkzeugZustand);
window.addEventListener('beforeunload', () => { if (saveT) jetztSpeichern(); });

// Checkliste: Klick auf das Kästchen hakt ab
text.addEventListener('mousedown', ev => {
  const li = ev.target.closest && ev.target.closest('ul.ck > li');
  if (li && text.isContentEditable && ev.clientX - li.getBoundingClientRect().left < 26) { ev.preventDefault(); li.setAttribute('data-c', li.getAttribute('data-c') === '1' ? '0' : '1'); geaendert(); }
});
// Links: Klick zeigt «Öffnen» und «Link entfernen»
text.addEventListener('click', ev => {
  const a = ev.target.closest && ev.target.closest('a[href]'); if (!a) return;
  if (ev.metaKey) { N('link', a.href); return; }
  menue(a, [['Link öffnen', () => N('link', a.href)], ['Link entfernen', () => { const r = document.createRange(); r.selectNodeContents(a); const s = getSelection(); s.removeAllRanges(); s.addRange(r); document.execCommand('unlink'); geaendert(); }]]);
});

function blockVon(tag) { const s = getSelection(); if (!s.rangeCount) return null; let x = s.anchorNode; if (x && x.nodeType === 3) x = x.parentNode; if (!x || !text.contains(x)) return null; return x.closest(tag); }
function werkzeugZustand() {
  if (!text.contains(getSelection().anchorNode)) return;
  const on = (f, v) => $('tool').querySelector(`[data-f=${f}]`).classList.toggle('on', !!v);
  on('bold', document.queryCommandState('bold')); on('italic', document.queryCommandState('italic')); on('underline', document.queryCommandState('underline'));
  on('mark', blockVon('mark')); const ul = blockVon('ul'); on('ul', ul && !ul.classList.contains('ck')); on('ck', ul && ul.classList.contains('ck')); on('quote', blockVon('blockquote'));
}
// Kurzbefehle am Zeilenanfang: «# », «## », «- », «* », «1. », «[] », «> »
function kurzbefehl() {
  const s = getSelection(); if (!s.rangeCount || !s.isCollapsed) return;
  const node = s.anchorNode; if (!node || node.nodeType !== 3) return;
  const vor = node.textContent.slice(0, s.anchorOffset).replace(/\u00a0/g, ' ');
  const block = node.parentNode.closest('p,div,h2,h3,li,blockquote') || text;
  if (!block.textContent.replace(/\u00a0/g, ' ').startsWith(vor)) return;
  const m = /^(#{1,2}|[-*]|1\.|\[ ?\]|>) $/.exec(vor); if (!m) return;
  for (let i = 0; i < vor.length; i++) s.modify('extend', 'backward', 'character');
  document.execCommand('delete');
  const k = m[1];
  if (k === '#') document.execCommand('formatBlock', false, 'h2');
  else if (k === '##') document.execCommand('formatBlock', false, 'h3');
  else if (k === '-' || k === '*') { if (!blockVon('ul')) document.execCommand('insertUnorderedList'); }
  else if (k === '1.') { if (!blockVon('ol')) document.execCommand('insertOrderedList'); }
  else if (k === '>') document.execCommand('formatBlock', false, 'blockquote');
  else checkliste(true);
}
function checkliste(nurAn) {
  const ul = blockVon('ul');
  if (ul && ul.classList.contains('ck')) { if (!nurAn) document.execCommand('insertUnorderedList'); return; }
  if (!ul) document.execCommand('insertUnorderedList');
  const neu = blockVon('ul'); if (neu) { neu.classList.add('ck'); neu.querySelectorAll('li').forEach(li => li.hasAttribute('data-c') || li.setAttribute('data-c', '0')); }
}
function markieren() {
  const m = blockVon('mark');
  if (m) { const p = m.parentNode; while (m.firstChild) p.insertBefore(m.firstChild, m); m.remove(); geaendert(); return; }
  const s = getSelection(); if (!s.rangeCount || s.isCollapsed) { toast('Erst Text auswählen, dann markieren.'); return; }
  const d = document.createElement('div'); d.append(s.getRangeAt(0).cloneContents());
  document.execCommand('insertHTML', false, '<mark>' + d.innerHTML + '</mark>');
}

// ---------- Werkzeugleiste ----------
$('tool').addEventListener('mousedown', ev => { if (ev.target.closest('.tb')) ev.preventDefault(); }); // Auswahl im Text behalten
$('tool').addEventListener('click', ev => {
  const b = ev.target.closest('.tb'); if (!b) return; const f = b.dataset.f, n = notiz(); if (!n) return;
  const imText = text.contains(getSelection().anchorNode);
  const imTextNoetig = ['block', 'bold', 'italic', 'underline', 'mark', 'ul', 'ck', 'quote', 'link', 'bild'].includes(f);
  if (imTextNoetig && !imText) { text.focus(); const r = document.createRange(); r.selectNodeContents(text); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
  if (f === 'bold' || f === 'italic' || f === 'underline') document.execCommand(f);
  if (f === 'mark') markieren();
  if (f === 'ul') { const ul = blockVon('ul'); if (ul && ul.classList.contains('ck')) ul.classList.remove('ck'), ul.querySelectorAll('li').forEach(li => li.removeAttribute('data-c')), geaendert(); else document.execCommand('insertUnorderedList'); }
  if (f === 'ck') { checkliste(); geaendert(); }
  if (f === 'quote') document.execCommand('formatBlock', false, blockVon('blockquote') ? 'p' : 'blockquote');
  if (f === 'block') menue(b, [['<b style="font:600 20px Fraunces,Georgia,serif">Überschrift</b>', () => document.execCommand('formatBlock', false, 'h2')], ['<b style="font:600 16px Fraunces,Georgia,serif">Zwischentitel</b>', () => document.execCommand('formatBlock', false, 'h3')], ['Normaler Text', () => document.execCommand('formatBlock', false, 'p')], ['1. Nummerierte Liste', () => document.execCommand('insertOrderedList')]], null, true);
  if (f === 'bild') $('datei').click();
  if (f === 'link') linkMenue(b);
  if (f === 'pin') speichereFeld(n.id, { pin: !n.pin }).then(() => toast(n.pin ? 'Angeheftet.' : 'Nicht mehr angeheftet.'));
  if (f === 'export') menue(b, [['Als PDF sichern', () => sichern('pdf')], ['Als Text sichern', () => sichern('txt')]], 'rechts');
  if (f === 'mehr') menue(b, [
    [n.pin ? 'Nicht mehr anheften' : 'Anheften', () => speichereFeld(n.id, { pin: !n.pin })],
    ['Duplizieren', async () => { await jetztSpeichern(); const k = await N('speichern', { titel: (n.titel || 'Ohne Titel') + ' (Kopie)', html: n.html, ordner: n.ordner }); D.notizen.push(k); waehle(k.id); }],
    '-', ['In den Papierkorb', async () => { await speichereFeld(n.id, { geloescht: true }); const erste = gefiltert()[0]; aktiv = erste ? erste.id : null; alles(); toast('In den Papierkorb gelegt.'); }, 'rot']
  ], 'rechts');
  werkzeugZustand();
});
$('chip').onclick = () => { const n = notiz(); if (!n || n.geloescht) return; menue($('chip'), [['Ohne Ordner', () => speichereFeld(n.id, { ordner: '' })], ...D.ordner.map(o => [`<span class="dot" style="background:${o.farbe}"></span>` + o.name.replace(/[<&]/g, c => c === '<' ? '&lt;' : '&amp;'), () => speichereFeld(n.id, { ordner: o.id }), '', true])]); };
$('zurueck').onclick = async () => { const n = notiz(); await speichereFeld(n.id, { geloescht: false }); ansicht = 'alle'; alles(); toast('Wiederhergestellt.'); };
$('weg').onclick = async () => { const n = notiz(); await N('endgueltig', n.id); D.notizen = D.notizen.filter(x => x !== n); const erste = gefiltert()[0]; aktiv = erste ? erste.id : null; alles(); toast('Endgültig gelöscht.'); };
async function sichern(art) { await jetztSpeichern(); const ok = await N('export', { id: aktiv, art }); if (ok) toast(art === 'pdf' ? 'Als PDF gesichert.' : 'Als Text gesichert.'); }

// ---------- Menüs ----------
function menue(an, punkte, rechts, html) {
  schliesseMenue(); const m = el('div', 'menu'); offen = m;
  for (const p of punkte) {
    if (p === '-') { m.append(el('hr')); continue; }
    if (p[0] === 'farben') { const f = el('div', 'farben'); for (const [farbe, on, fn] of p[1]) { const s = el('span', on ? 'on' : ''); s.style.background = farbe; s.onclick = () => { schliesseMenue(); fn(); }; f.append(s); } m.append(f); continue; }
    const d = el('div', p[2] || ''); if (html || p[3]) d.innerHTML = p[0]; else d.textContent = p[0];
    d.onmousedown = ev => ev.preventDefault(); d.onclick = () => { schliesseMenue(); p[1](); if (text.contains(getSelection().anchorNode)) geaendert(); };
    m.append(d);
  }
  document.body.append(m); setzeMenue(m, an, rechts);
}
function setzeMenue(m, an, rechts) {
  const r = an.getBoundingClientRect(); m.style.top = Math.min(r.bottom + 6, innerHeight - m.offsetHeight - 10) + 'px';
  m.style.left = Math.max(10, Math.min(rechts ? r.right - m.offsetWidth : r.left, innerWidth - m.offsetWidth - 10)) + 'px';
}
function schliesseMenue() { if (offen) { offen.remove(); offen = null; } }
document.addEventListener('mousedown', ev => { if (offen && !offen.contains(ev.target)) schliesseMenue(); });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') schliesseMenue(); });
function linkMenue(an) {
  const s = getSelection(); linkRange = s.rangeCount ? s.getRangeAt(0).cloneRange() : null;
  schliesseMenue(); const m = el('div', 'menu'); offen = m; m.style.padding = '10px';
  const i = el('input'); i.type = 'text'; i.placeholder = 'https://…'; i.style.marginBottom = '8px';
  const b = el('button', '', 'Link setzen'); b.style.width = '100%';
  const ok = () => {
    let u = i.value.trim(); if (!u) return; if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    schliesseMenue(); text.focus(); const s = getSelection(); s.removeAllRanges(); if (linkRange) s.addRange(linkRange);
    if (s.isCollapsed) { const a = document.createElement('a'); a.href = u; a.textContent = u.replace(/^https?:\/\//, ''); document.execCommand('insertHTML', false, a.outerHTML + '&nbsp;'); }
    else document.execCommand('createLink', false, u);
    geaendert();
  };
  i.onkeydown = ev => { if (ev.key === 'Enter') ok(); }; b.onclick = ok;
  m.append(i, b); document.body.append(m); setzeMenue(m, an); i.focus();
}

// ---------- Bilder (der Bildfilter prüft jedes Bild, bevor es in die Notiz kommt) ----------
function bildLaden(file) {
  return new Promise(res => {
    if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type) || file.size > 30e6) { toast('Dieses Bild kann Lumen nicht einfügen.'); return res(); }
    const u = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      let d = file.type === 'image/png' ? c.toDataURL('image/png') : ''; if (!d || d.length > 1.5e6) d = c.toDataURL('image/jpeg', .86);
      res(d);
    };
    img.onerror = () => { URL.revokeObjectURL(u); toast('Dieses Bild liess sich nicht öffnen.'); res(); };
    img.src = u;
  });
}
async function bildEinfuegen(file, range) {
  const d = await bildLaden(file); if (!d) return;
  toast('Bild wird geprüft …');
  const r = await N('bild', d); if (!r || !r.ok) { toast((r && r.error) || 'Das Bild wurde nicht eingefügt.'); return; }
  text.focus(); if (range) { const s = getSelection(); s.removeAllRanges(); s.addRange(range); }
  document.execCommand('insertHTML', false, `<img src="${d}"><p><br></p>`); toast('Bild eingefügt.'); geaendert();
}
$('datei').onchange = async () => { const s = getSelection(), r = s.rangeCount && text.contains(s.anchorNode) ? s.getRangeAt(0).cloneRange() : null; for (const f of $('datei').files) await bildEinfuegen(f, r); $('datei').value = ''; };

// Einfügen: Formatierung bleibt, Fremdes (Skripte, Stile, Bilder aus dem Netz) fällt weg
const ERLAUBT = { P: 'p', DIV: 'p', BR: 'br', B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', MARK: 'mark', H1: 'h2', H2: 'h2', H3: 'h3', H4: 'h3', UL: 'ul', OL: 'ol', LI: 'li', BLOCKQUOTE: 'blockquote', A: 'a' };
function saubern(quelle) {
  const out = document.createDocumentFragment();
  const lauf = (von, nach) => {
    for (const k of von.childNodes) {
      if (k.nodeType === 3) { nach.append(k.textContent); continue; }
      if (k.nodeType !== 1 || /^(SCRIPT|STYLE|IMG|SVG|IFRAME|OBJECT|VIDEO|AUDIO|HEAD|META|LINK|TEMPLATE|NOSCRIPT)$/.test(k.tagName)) continue;
      const t = ERLAUBT[k.tagName];
      if (!t) { lauf(k, nach); continue; }
      const n = document.createElement(t);
      if (t === 'a') { const h = k.getAttribute('href') || ''; if (/^(https?:|mailto:)/i.test(h)) n.setAttribute('href', h); else { lauf(k, nach); continue; } }
      lauf(k, n); nach.append(n);
    }
  };
  lauf(quelle, out); const d = document.createElement('div'); d.append(out); return d.innerHTML;
}
text.addEventListener('paste', async ev => {
  const cd = ev.clipboardData; if (!cd) return; ev.preventDefault();
  const bilder = [...cd.files].filter(f => f.type.startsWith('image/'));
  if (bilder.length) { const s = getSelection(), r = s.rangeCount ? s.getRangeAt(0).cloneRange() : null; for (const f of bilder) await bildEinfuegen(f, r); return; }
  const h = cd.getData('text/html');
  if (h) document.execCommand('insertHTML', false, saubern(parse(h)));
  else document.execCommand('insertText', false, cd.getData('text/plain'));
});
text.addEventListener('drop', async ev => {
  const bilder = [...(ev.dataTransfer.files || [])].filter(f => f.type.startsWith('image/'));
  if (!bilder.length) { if (ev.dataTransfer.types.includes('text/html')) { ev.preventDefault(); document.execCommand('insertText', false, ev.dataTransfer.getData('text/plain')); } return; }
  ev.preventDefault(); const r = document.caretRangeFromPoint(ev.clientX, ev.clientY); for (const f of bilder) await bildEinfuegen(f, r);
});

// ---------- Start ----------
N('liste').then(r => { D = r; const erste = gefiltert()[0]; aktiv = erste ? erste.id : null; alles(); });
// Abgleich zwischen Geräten: Neues vom anderen Gerät übernehmen, ohne die gerade offene Notiz zu stören
window.lumen.on('abgleich', async d => {
  if (!d || !(d.geaendert || []).includes('notizen')) return;
  const schreibt = saveT || document.activeElement === text || document.activeElement === titel;
  D = await N('liste'); if (aktiv && !notiz()) aktiv = null; alles(!!schreibt && !!notiz());
});
