// Kontakte (1.96): eigenes Adressbuch mit Geburtstagen, Namenstagen, Verknüpfung mit Apple-Kontakten und vCard-Dateien
const $ = id => document.getElementById(id);
const K = (c, a) => window.lumen.kontakte(c, a);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const LOC = () => window.LUMEN_LOCALE || 'de-CH';
const ar = () => window.lumenAusrichtung || (V && V.ar) || 'katholisch';
const SVG = {
  mail: '<path d="M4 6h16v12H4z"/><path d="m4 7 8 6 8-6"/>',
  tel: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  karte: '<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  torte: '<path d="M4 21h16v-8H4zM4 16c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 4 0M12 13V9M12 6a1.5 1.5 0 0 1-1.5-2.5L12 2l1.5 1.5A1.5 1.5 0 0 1 12 6z"/>',
  herz: '<path d="M12 21C7 17 4 13.5 4 10a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 3.5-3 7-8 11z"/>',
  stern: '<path d="m12 3.5 2.6 5.3 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/>',
  schloss: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  apple: '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M8 17c1-2 2.4-3 4-3s3 1 4 3"/>',
  datei: '<path d="M14 3H7.5A1.5 1.5 0 0 0 6 4.5v15A1.5 1.5 0 0 0 7.5 21h9a1.5 1.5 0 0 0 1.5-1.5V7z"/><path d="M14 3v4h4M12 11v6m0 0-2.5-2.5M12 17l2.5-2.5"/>',
  sync: '<path d="M4 12a8 8 0 0 1 14-5l2 2M20 12a8 8 0 0 1-14 5l-2-2"/><path d="M20 4v5h-5M4 20v-5h5"/>',
  runter: '<path d="M12 4v11m-5-5 5 5 5-5M5 20h14"/>',
  kalender: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>'
};
const svg = (k, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24">${SVG[k]}</svg>`;
const FARBEN = ['#a8781f', '#8aa67a', '#7d93b5', '#b98a5e', '#9a7bb0', '#c47a6a', '#6fa3a0', '#b8796f', '#7f9c6b', '#c9973a'];
const TEL_ART = { mobil: 'Mobil', privat: 'Privat', arbeit: 'Arbeit', andere: 'Andere' };
const MAIL_ART = { privat: 'Privat', arbeit: 'Arbeit', andere: 'Andere' };
const MONATE = Array.from({ length: 12 }, (_, i) => new Date(2024, i, 1).toLocaleDateString(LOC(), { month: 'long' }));

const tr = s => (window.t ? window.t(s) : s);
let V = null, gewaehlt = '', gruppe = '', such = '', bearbeiten = null, gebetAuf = false;
const D = () => V.daten;
const name = k => [k.vn, k.nn].filter(Boolean).join(' ') || k.firma || '';
const initialen = k => { const a = (k.vn || '').trim(), b = (k.nn || '').trim(); return ((a[0] || '') + (b[0] || '') || (k.firma || '?').slice(0, 2)).toUpperCase(); };
const farbe = k => { let h = 0; for (const c of k.id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return FARBEN[h % FARBEN.length]; };
const avatar = (k, cls = 'av') => { const a = el('div', cls, initialen(k)); a.style.background = farbe(k); a.setAttribute('aria-hidden', 'true'); return a; };
const sortKey = k => ((k.nn || k.vn || k.firma) + ' ' + k.vn).toLocaleLowerCase(LOC());
const heute0 = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
function toast(t) { const x = $('toast'); x.textContent = t; x.classList.add('an'); clearTimeout(toast.t); toast.t = setTimeout(() => x.classList.remove('an'), 2800); }

// ---------- Geburtstag und Namenstag ----------
function naechster(k) {
  if (!k.geb) return null;
  const h = heute0(), m = +k.geb.slice(-5, -3), t = +k.geb.slice(-2);
  const am = j => new Date(j, m - 1, Math.min(t, new Date(j, m, 0).getDate()));
  let d = am(h.getFullYear()); if (d < h) d = am(h.getFullYear() + 1);
  const j = /^\d{4}/.test(k.geb) ? +k.geb.slice(0, 4) : 0;
  return { datum: d, tage: Math.round((d - h) / 864e5), alter: j ? d.getFullYear() - j : 0 };
}
// Namenstag: eigener Eintrag oder Fest des Heiligen mit diesem Vornamen (aus der Patronen-Liste)
function namenstag(k) {
  if (ar() === 'ohne' || !D().namenstage) return null;
  if (k.nt) return { md: k.nt, heilig: '' };
  return window.lumenNamenstag ? window.lumenNamenstag(k.vn) : null;
}
const ntNaechster = n => { const h = heute0(), [m, t] = n.md.split('-').map(Number); let d = new Date(h.getFullYear(), m - 1, t); if (d < h) d = new Date(h.getFullYear() + 1, m - 1, t); return { datum: d, tage: Math.round((d - h) / 864e5) }; };
const tageText = n => n === 0 ? 'heute' : n === 1 ? 'morgen' : 'in ' + n + ' Tagen';
const datumLang = d => d.toLocaleDateString(LOC(), { weekday: 'short', day: 'numeric', month: 'short' });
function gebText(k) { // «22. Dezember 1968» oder «22. Dezember»
  const m = +k.geb.slice(-5, -3), t = +k.geb.slice(-2), j = /^\d{4}/.test(k.geb) ? +k.geb.slice(0, 4) : 0;
  return new Date(j || 2024, m - 1, t).toLocaleDateString(LOC(), j ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' });
}

// ---------- Laden ----------
async function laden(r) {
  V = r || await K('ansicht'); if (!V) return;
  $('fehler').classList.toggle('hidden', !V.fehler); if (V.fehler) $('fehler').textContent = 'Die Kontakte liessen sich auf diesem Mac nicht entschlüsseln. Lumen ändert nichts daran.';
  if (V.oeffne && D().kontakte.some(k => k.id === V.oeffne)) { gewaehlt = V.oeffne; bearbeiten = null; }
  if (gewaehlt && !D().kontakte.some(k => k.id === gewaehlt)) gewaehlt = '';
  if (!gewaehlt && !bearbeiten && D().kontakte.length) { const l = gefiltert(), f = l.find(k => k.fav) || l[0]; gewaehlt = f ? f.id : ''; }
  if (gruppe && !D().gruppen.includes(gruppe) && gruppe !== '*fav') gruppe = '';
  zeichne();
}
function gefiltert() {
  const q = such.trim().toLocaleLowerCase(LOC()), qz = q.replace(/\D/g, '');
  return D().kontakte.filter(k => {
    if (gruppe === '*fav' ? !k.fav : gruppe && k.gruppe !== gruppe) return false;
    if (!q) return true;
    const t = [k.vn, k.nn, k.firma, k.rel, k.notiz, ...k.mail.map(m => m.w), ...k.adr.map(a => a.ort + ' ' + a.strasse)].join(' ').toLocaleLowerCase(LOC());
    return t.includes(q) || (qz.length >= 3 && k.tel.some(x => x.w.replace(/\D/g, '').includes(qz)));
  }).sort((a, b) => sortKey(a).localeCompare(sortKey(b), LOC()));
}

// ---------- Zeichnen ----------
function zeichne() { gruppenLeiste(); liste(); syncZeile(); baldStreifen(); inhalt(); }
function gruppenLeiste() {
  const w = $('gruppen'); w.textContent = '';
  const knopf = (wert, text) => { const b = el('button', 'pill' + (gruppe === wert ? ' on' : ''), text); b.setAttribute('aria-pressed', gruppe === wert); b.onclick = () => { gruppe = gruppe === wert && wert ? '' : wert; zeichne(); }; w.append(b); };
  knopf('', 'Alle ' + D().kontakte.length);
  if (D().kontakte.some(k => k.fav)) knopf('*fav', 'Favoriten');
  for (const g of D().gruppen) if (D().kontakte.some(k => k.gruppe === g) || gruppe === g) knopf(g, g);
}
function zeile(k) {
  const b = el('button', 'p' + (k.id === gewaehlt && !bearbeiten ? ' on' : '')); b.setAttribute('role', 'listitem');
  const n = el('div', 'n'); n.append(el('b', '', name(k)), el('small', '', [k.rel, k.gruppe ? tr(k.gruppe) : k.firma].filter(Boolean).join(' · ') || (k.tel[0] || k.mail[0] || {}).w || ''));
  b.append(avatar(k), n);
  const x = naechster(k); if (x && x.tage <= 14) b.append(el('span', 'k', x.tage <= 1 ? tageText(x.tage) : x.tage <= 7 ? 'in ' + x.tage + ' Tagen' : x.datum.toLocaleDateString(LOC(), { day: 'numeric', month: 'numeric' }) + '.'));
  b.onclick = () => { gewaehlt = k.id; bearbeiten = null; gebetAuf = false; zeichne(); };
  return b;
}
function liste() {
  const w = $('liste'), st = w.scrollTop; w.textContent = '';
  const l = gefiltert();
  if (!l.length) { w.append(el('div', 'hinweis', D().kontakte.length ? 'Keine Kontakte gefunden.' : 'Noch keine Kontakte.')); return; }
  const fav = !such && !gruppe ? l.filter(k => k.fav) : [];
  if (fav.length) { w.append(el('div', 'bu', 'Favoriten')); for (const k of fav) w.append(zeile(k)); }
  let bu = null;
  for (const k of l) {
    const b = (sortKey(k)[0] || '#').toLocaleUpperCase(LOC()).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const c = /[A-Z]/.test(b) ? b : '#';
    if (c !== bu) { bu = c; w.append(el('div', 'bu', c)); }
    w.append(zeile(k));
  }
  w.scrollTop = st;
}
function syncZeile() {
  const w = $('sync'), a = D().apple; w.textContent = '';
  const i = el('i', !a.an ? 'aus' : a.fehler ? 'fehler' : '');
  let t;
  if (!V.mac) t = 'Kontakte nur in Lumen';
  else if (!a.an) t = 'Nicht mit Apple-Kontakten verknüpft';
  else if (V.laeuft) t = 'Gleicht mit Apple-Kontakten ab …';
  else if (a.fehler) t = 'Apple-Kontakte: ' + a.fehler;
  else t = 'Mit Apple-Kontakten verknüpft · ' + wann(a.zuletzt);
  const s = el('span', '', t); s.style.minWidth = '0'; if (a.fehler) s.title = a.fehler;
  w.append(i, s);
  if (V.mac && a.an && !V.laeuft) { const b = el('button', '', 'Jetzt'); b.title = 'Jetzt abgleichen'; b.onclick = abgleichen; w.append(b); }
  else if (V.mac && !a.an) { const b = el('button', '', 'Verknüpfen'); b.onclick = verknuepfen; w.append(b); }
}
const wann = t => { if (!t) return 'noch nie'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'gerade eben' : m < 60 ? 'vor ' + m + ' Min.' : new Date(t).toLocaleString(LOC(), { dateStyle: 'short', timeStyle: 'short' }); };
function baldStreifen() {
  const w = $('bald'); w.textContent = '';
  const l = [];
  for (const k of D().kontakte) {
    const x = naechster(k); if (x && x.tage <= 60) l.push({ k, tage: x.tage, text: (x.alter ? 'wird ' + x.alter + ' · ' : 'Geburtstag · ') + datumLang(x.datum) });
    const n = namenstag(k); if (n) { const y = ntNaechster(n); if (y.tage <= 14) l.push({ k, tage: y.tage, text: tr('Namenstag') + ' · ' + datumLang(y.datum), nt: true }); }
  }
  l.sort((a, b) => a.tage - b.tage || (a.nt - b.nt));
  w.classList.toggle('hidden', !l.length || !!bearbeiten);
  for (const x of l.slice(0, 3)) {
    const c = el('button', 'c'), n = el('div', 'n'); n.append(el('b', '', name(x.k)), el('small', '', x.text));
    const tg = el('div', 'tg' + (x.tage <= 1 ? ' heute' : ''));
    if (x.tage <= 1) tg.textContent = x.tage === 0 ? 'Heute' : 'Morgen'; else { tg.textContent = x.tage; tg.append(el('span', '', 'Tage')); }
    c.append(avatar(x.k), n, tg); c.onclick = () => { gewaehlt = x.k.id; bearbeiten = null; zeichne(); };
    w.append(c);
  }
}
function inhalt() {
  const w = $('inhalt'); w.textContent = '';
  if (bearbeiten) return w.append(formular(bearbeiten));
  if (!D().kontakte.length) return w.append(leer());
  const k = D().kontakte.find(x => x.id === gewaehlt);
  if (!k) { w.append(el('div', 'hinweis', 'Wähle links einen Kontakt.')); return; }
  w.append(detail(k));
}
function leer() {
  const b = el('div', 'leerbox');
  const s = el('div', 'sym'); s.innerHTML = svg('apple', '');
  b.append(s, el('h2', '', 'Dein eigenes Adressbuch'), el('p', '', 'Lumen merkt sich Adressen, Nummern und Geburtstage, zeigt die Geburtstage im Kalender und erinnert dich rechtzeitig. Alles bleibt verschlüsselt auf diesem Mac.'));
  const k = el('div', 'knoepfe');
  if (V.mac) { const a = el('button', '', 'Mit Apple-Kontakten verknüpfen'); a.onclick = verknuepfen; k.append(a); }
  const d = el('button', 'sec', 'Kontakte-Datei importieren'); d.onclick = () => importieren(); k.append(d);
  const n = el('button', 'sec', 'Kontakt von Hand erfassen'); n.onclick = neu; k.append(n);
  b.append(k);
  return b;
}
function detail(k) {
  const det = el('div', 'det'), links = el('div', 'c'), rechts = el('div');
  const kart = el('div', 'kart'), info = el('div'), h = el('h2', '', name(k));
  const st = el('button', 'stern' + (k.fav ? ' on' : '')); st.innerHTML = `<svg viewBox="0 0 24 24" fill="${k.fav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round">${SVG.stern}</svg>`;
  st.title = k.fav ? 'Aus den Favoriten nehmen' : 'Zu den Favoriten'; st.setAttribute('aria-label', st.title); st.setAttribute('aria-pressed', k.fav);
  st.onclick = async () => { const r = await K('speichern', { k: { ...k, fav: !k.fav } }); if (r && !r.fehler) laden(r); };
  h.append(st); info.append(h);
  const rel = [k.rel, k.gruppe && tr(k.gruppe), k.nn || k.vn ? k.firma : ''].filter(Boolean).join(' · '); if (rel) info.append(el('div', 'rel', rel));
  const akt = el('div', 'akt');
  const knopf = (ico, text, fn, aus) => { const b = el('button'); b.innerHTML = svg(ico); b.append(text); b.disabled = !!aus; b.onclick = fn; akt.append(b); };
  knopf('mail', 'Mail', () => K('mail', { adresse: k.mail[0].w }), !k.mail.length);
  knopf('tel', 'Anrufen', () => K('anrufen', { nummer: k.tel[0].w }), !k.tel.length);
  knopf('karte', 'Karte', () => K('karte', { adresse: adrText(k.adr[0]) }), !k.adr.length);
  info.append(akt); kart.append(avatar(k), info); links.append(kart);
  const f = el('div', 'f');
  const z = (lab, wert, fn) => { const r = el('div', 'z'), w = el('div', 'w'); r.append(el('small', '', lab)); if (fn) { const a = el('a', '', wert); a.tabIndex = 0; a.onclick = fn; a.onkeydown = e => { if (e.key === 'Enter') fn(); }; w.append(a); } else w.textContent = wert; r.append(w); f.append(r); };
  for (const t of k.tel) z(TEL_ART[t.a] || 'Telefon', t.w, () => K('anrufen', { nummer: t.w }));
  for (const m of k.mail) z({ privat: 'E-Mail', arbeit: 'E-Mail Arbeit' }[m.a] || 'E-Mail andere', m.w, () => K('mail', { adresse: m.w }));
  for (const a of k.adr) z(a.a === 'arbeit' ? 'Adresse Arbeit' : 'Adresse', [a.strasse, [a.plz, a.ort].filter(Boolean).join(' '), a.land].filter(Boolean).join('\n'), () => K('karte', { adresse: adrText(a) }));
  if (k.geb) z('Geburtstag', gebText(k));
  if (k.notiz) z('Notiz', k.notiz);
  if (!f.childNodes.length) f.append(el('div', 'hinweis', 'Noch keine Angaben. Tippe auf «Bearbeiten».'));
  links.append(f);
  const kz = el('div', 'knopfzeile');
  const be = el('button', 'sec', 'Bearbeiten'); be.onclick = () => { bearbeiten = JSON.parse(JSON.stringify(k)); zeichne(); };
  const ex = el('button', 'sec', 'Als Datei teilen'); ex.onclick = async () => { if (await K('export', { ids: [k.id] })) toast('Gesichert.'); };
  kz.append(be, ex);
  if (k.apple) { const s = el('span', 'klein', 'Mit Apple-Kontakte verknüpft'); s.style.alignSelf = 'center'; s.style.marginLeft = 'auto'; kz.append(s); }
  links.append(kz);
  // Geburtstag
  const g = el('div', 'c box geb');
  g.innerHTML = `<h3>${svg('torte')}Geburtstag</h3>`;
  const x = naechster(k), e = D().erin;
  if (x) {
    const big = el('div', 'big', x.tage === 0 ? 'Heute' : x.tage === 1 ? 'Morgen' : 'in ' + x.tage + ' Tagen');
    if (x.alter) big.append(el('i', '', ' · ' + (x.tage === 0 ? 'wird heute ' : 'wird ') + x.alter));
    g.append(big);
    const row = (a, b) => { const r = el('div', 'row'); r.append(el('span', '', a), el('b', '', b)); g.append(r); };
    row('Im Kalender', 'jedes Jahr, ganztags');
    row('Erinnerung', !e.an ? 'aus' : [e.tage ? (e.tage === 1 ? '1 Tag vorher' : e.tage + ' Tage vorher') : '', e.amTag ? 'am Tag' : ''].filter(Boolean).join(' und ') + ', ' + e.zeit);
    const n = namenstag(k);
    if (n) { const [m, t] = n.md.split('-').map(Number); row('Namenstag', new Date(2024, m - 1, t).toLocaleDateString(LOC(), { day: 'numeric', month: 'long' }) + (n.heilig ? ' (' + n.heilig + ')' : '')); }
  } else {
    g.append(el('p', '', 'Noch kein Geburtstag eingetragen. Mit Geburtstag erscheint er im Kalender und Lumen erinnert dich.'));
    const b = el('button', 'sec', 'Geburtstag eintragen'); b.onclick = () => { bearbeiten = JSON.parse(JSON.stringify(k)); zeichne(); setTimeout(() => $('eGebT') && $('eGebT').focus(), 30); }; g.append(b);
    const n = namenstag(k); if (n) { const [m, t] = n.md.split('-').map(Number); const r = el('div', 'row'); r.append(el('span', '', 'Namenstag'), el('b', '', new Date(2024, m - 1, t).toLocaleDateString(LOC(), { day: 'numeric', month: 'long' }) + (n.heilig ? ' (' + n.heilig + ')' : ''))); g.append(r); }
  }
  rechts.append(g);
  rechts.append(denken(k));
  det.append(links, rechts);
  return det;
}
const adrText = a => a ? [a.strasse.replace(/\n/g, ' '), [a.plz, a.ort].filter(Boolean).join(' '), a.land].filter(Boolean).join(', ') : '';
// «An … denken»: Gebet und Segenswunsch (Glaube) oder Glückwunsch (ohne Konfession)
const WUENSCHE_GLAUBE = [
  'Alles Liebe zum Geburtstag! Ich wünsche dir Gottes reichen Segen, Gesundheit und viel Freude im neuen Lebensjahr.',
  'Herzlichen Glückwunsch! Möge Gott dich behüten und dir ein Jahr voller Licht, Frieden und guter Begegnungen schenken.',
  'Happy Birthday! Ich danke Gott, dass es dich gibt. Er segne dich und begleite dich durch dieses neue Jahr.',
  'Zum Geburtstag wünsche ich dir Gottes Nähe in allem, was kommt, und Menschen, die dir guttun. Fühl dich umarmt!'
];
const WUENSCHE = [
  'Alles Liebe zum Geburtstag! Ich wünsche dir Gesundheit, viel Freude und ein wunderbares neues Lebensjahr.',
  'Herzlichen Glückwunsch! Auf ein Jahr voller schöner Momente, guter Begegnungen und Dinge, die dich glücklich machen.',
  'Happy Birthday! Schön, dass es dich gibt. Ich wünsche dir einen fröhlichen Tag und ein grossartiges Jahr.'
];
function denken(k) {
  const vn = k.vn || name(k), b = el('div', 'c box fur'), glaube = ar() !== 'ohne';
  b.innerHTML = `<h3>${svg('herz')}</h3>`; b.firstChild.append('An ' + vn + ' denken');
  b.append(el('p', '', glaube ? (D().erin.beten ? 'Lumen erinnert dich am Geburtstag daran, für ' + vn + ' zu beten, und hat einen Segenswunsch für deine Nachricht bereit.' : 'Ein Segenswunsch für deine Nachricht liegt bereit.') : 'Ein Glückwunsch für deine Nachricht liegt bereit.'));
  const l = glaube ? WUENSCHE_GLAUBE : WUENSCHE, nr = (new Date().getFullYear() + k.id.length) % l.length;
  if (glaube) { const c = el('button', 'chip', 'Für ' + vn + ' beten'); c.setAttribute('aria-expanded', gebetAuf); c.onclick = () => { gebetAuf = !gebetAuf; inhalt(); }; b.append(c); }
  const w = el('button', 'chip', glaube ? 'Segenswunsch kopieren' : 'Glückwunsch kopieren');
  w.onclick = async () => { try { await navigator.clipboard.writeText(l[nr]); toast('Kopiert. Du kannst ihn in deine Nachricht einfügen.'); } catch { toast(l[nr]); } };
  b.append(w);
  if (k.mail.length) { const m = el('button', 'chip', 'Mail schreiben'); m.onclick = () => K('mail', { adresse: k.mail[0].w }); b.append(m); }
  if (glaube && gebetAuf) b.append(el('div', 'gebet', 'Guter Gott, ich danke dir für ' + vn + '. Segne ' + vn + ' im neuen Lebensjahr, schenke Gesundheit, Freude und Frieden, und lass ' + vn + ' deine Nähe spüren in allem, was kommt. Amen.'));
  return b;
}

// ---------- Bearbeiten ----------
function neu() { bearbeiten = { vn: '', nn: '', firma: '', rel: '', gruppe: gruppe && gruppe !== '*fav' ? gruppe : '', tel: [{ a: 'mobil', w: '' }], mail: [{ a: 'privat', w: '' }], adr: [], geb: '', nt: '', notiz: '', fav: false }; zeichne(); setTimeout(() => $('eVn') && $('eVn').focus(), 30); }
function formular(k) {
  const c = el('div', 'c ed'), fg = el('div', 'fg');
  c.append(el('h2', '', k.id ? name(k) || 'Kontakt bearbeiten' : 'Neuer Kontakt'));
  const inp = (id, wert, ph, typ = 'text') => { const i = el('input'); i.id = id; i.type = typ; i.value = wert || ''; if (ph) i.placeholder = ph; i.autocomplete = 'off'; return i; };
  const lab = (t, f) => { const l = el('label', '', t); if (f && f.id) l.htmlFor = f.id; fg.append(l); };
  const zwei = el('div', 'zwei'); const vn = inp('eVn', k.vn, 'Vorname'), nn = inp('eNn', k.nn, 'Nachname'); vn.setAttribute('aria-label', 'Vorname'); nn.setAttribute('aria-label', 'Nachname'); zwei.append(vn, nn);
  lab('Name', vn); fg.append(zwei);
  const firma = inp('eFirma', k.firma, 'Firma oder Pfarrei'); lab('Firma', firma); fg.append(firma);
  const z2 = el('div', 'zwei'); const rel = inp('eRel', k.rel, 'z. B. Mama, Pate, Nachbarin'); rel.setAttribute('aria-label', 'Beziehung');
  const gr = el('select'); gr.id = 'eGruppe'; gr.setAttribute('aria-label', 'Gruppe'); gr.append(new Option('Keine Gruppe', '')); for (const g of D().gruppen) gr.append(new Option(g, g)); gr.value = k.gruppe || '';
  z2.append(rel, gr); lab('Beziehung', rel); fg.append(z2);
  // Telefon und E-Mail (mehrere)
  const mehrfach = (titel, feld, arten, ph, typ) => {
    const box = el('div', 'mehr'); lab(titel); fg.append(box);
    const zeichneM = () => {
      box.textContent = '';
      k[feld].forEach((x, i) => {
        const r = el('div', 'r'), s = el('select'); for (const [v, t] of Object.entries(arten)) s.append(new Option(t, v)); s.value = x.a; s.setAttribute('aria-label', titel + ' Art');
        s.onchange = () => { x.a = s.value; };
        const w = inp('', x.w, ph, typ); w.setAttribute('aria-label', titel); w.oninput = () => { x.w = w.value; }; w.dataset.feld = feld;
        const weg = el('button', '', '×'); weg.title = 'Entfernen'; weg.setAttribute('aria-label', titel + ' entfernen'); weg.onclick = () => { k[feld].splice(i, 1); zeichneM(); };
        r.append(s, w, weg); box.append(r);
      });
      if (k[feld].length < 8) { const p = el('button', 'plus', '+ ' + titel + ' hinzufügen'); p.onclick = () => { k[feld].push({ a: Object.keys(arten)[k[feld].length ? Math.min(1, Object.keys(arten).length - 1) : 0], w: '' }); zeichneM(); const l = box.querySelectorAll('input'); if (l.length) l[l.length - 1].focus(); }; box.append(p); }
    };
    zeichneM();
  };
  mehrfach('Telefon', 'tel', TEL_ART, '+41 79 123 45 67', 'tel');
  mehrfach('E-Mail', 'mail', MAIL_ART, 'name@beispiel.ch', 'email');
  // Adressen
  const ab = el('div', 'mehr'); lab('Adresse'); fg.append(ab);
  const zeichneA = () => {
    ab.textContent = '';
    k.adr.forEach((a, i) => {
      const r = el('div', 'adr'), s = el('select'); for (const [v, t] of Object.entries({ privat: 'Privat', arbeit: 'Arbeit', andere: 'Andere' })) s.append(new Option(t, v)); s.value = a.a; s.onchange = () => { a.a = s.value; }; s.setAttribute('aria-label', 'Adresse Art');
      const plz = inp('', a.plz, 'PLZ'), ort = inp('', a.ort, 'Ort'); plz.oninput = () => { a.plz = plz.value; }; ort.oninput = () => { a.ort = ort.value; }; plz.setAttribute('aria-label', 'Postleitzahl'); ort.setAttribute('aria-label', 'Ort');
      const str = el('textarea'); str.value = a.strasse; str.placeholder = 'Strasse und Nummer'; str.setAttribute('aria-label', 'Strasse'); str.oninput = () => { a.strasse = str.value; };
      const land = inp('', a.land, 'Land'); land.oninput = () => { a.land = land.value; }; land.setAttribute('aria-label', 'Land'); land.style.gridColumn = '2/4';
      const weg = el('button', 'x', 'Entfernen'); weg.onclick = () => { k.adr.splice(i, 1); zeichneA(); };
      s.style.gridRow = '1'; r.append(s, str, weg, plz, ort, land); ab.append(r);
    });
    if (k.adr.length < 5) { const p = el('button', 'plus', '+ Adresse hinzufügen'); p.onclick = () => { k.adr.push({ a: k.adr.length ? 'arbeit' : 'privat', strasse: '', plz: '', ort: '', land: '' }); zeichneA(); }; ab.append(p); }
  };
  zeichneA();
  // Geburtstag: Tag, Monat, Jahr (Jahr freiwillig)
  const gz = el('div', 'gebz'), gm = /^(\d{4}|-)-?(\d\d)-(\d\d)$/.exec(k.geb || '');
  const gt = el('select'); gt.id = 'eGebT'; gt.setAttribute('aria-label', 'Geburtstag Tag'); gt.append(new Option('Tag', '')); for (let i = 1; i <= 31; i++) gt.append(new Option(i + '.', String(i).padStart(2, '0')));
  const gmo = el('select'); gmo.setAttribute('aria-label', 'Geburtstag Monat'); gmo.append(new Option('Monat', '')); MONATE.forEach((m, i) => gmo.append(new Option(m, String(i + 1).padStart(2, '0'))));
  const gj = inp('eGebJ', gm && gm[1] !== '-' ? gm[1] : '', 'Jahr', 'text'); gj.inputMode = 'numeric'; gj.maxLength = 4; gj.setAttribute('aria-label', 'Geburtsjahr (freiwillig)');
  if (gm) { gt.value = gm[3]; gmo.value = gm[2]; }
  gz.append(gt, gmo, gj); lab('Geburtstag', gt); fg.append(gz);
  // Namenstag (nur mit Glauben): automatisch oder eigener
  let ntT = null, ntM = null;
  if (ar() !== 'ohne') {
    const nz = el('div', 'gebz'), nm = /^(\d\d)-(\d\d)$/.exec(k.nt || '');
    ntT = el('select'); ntT.setAttribute('aria-label', 'Namenstag Tag'); ntT.append(new Option('automatisch', '')); for (let i = 1; i <= 31; i++) ntT.append(new Option(i + '.', String(i).padStart(2, '0')));
    ntM = el('select'); ntM.setAttribute('aria-label', 'Namenstag Monat'); ntM.append(new Option('', '')); MONATE.forEach((m, i) => ntM.append(new Option(m, String(i + 1).padStart(2, '0'))));
    if (nm) { ntT.value = nm[2]; ntM.value = nm[1]; }
    const hin = el('span', 'klein'); hin.style.alignSelf = 'center';
    const auto = () => { const n = namenstag({ ...k, vn: vn.value, nt: '' }); hin.textContent = !ntT.value && n ? 'Lumen nimmt ' + n.heilig : !ntT.value ? 'Kein Namenspatron gefunden' : ''; ntM.classList.toggle('hidden', !ntT.value); };
    ntT.onchange = auto; vn.addEventListener('input', auto); auto();
    nz.append(ntT, ntM, hin); lab('Namenstag', ntT); fg.append(nz);
  }
  const no = el('textarea'); no.id = 'eNotiz'; no.value = k.notiz || ''; no.placeholder = 'z. B. Lieblingsblumen, Kinder, worüber ihr zuletzt gesprochen habt'; lab('Notiz', no); fg.append(no);
  c.append(fg);
  const err = el('div', 'err'); err.setAttribute('role', 'alert');
  const kn = el('div', 'knoepfe');
  if (k.id) {
    const weg = el('button', 'weg', 'Kontakt löschen');
    weg.onclick = async () => {
      if (weg.dataset.sicher !== '1') { weg.dataset.sicher = '1'; weg.textContent = k.apple && D().apple.an && D().apple.modus === 'beide' ? 'Auch in Apple-Kontakten löschen?' : 'Wirklich löschen?'; setTimeout(() => { weg.dataset.sicher = ''; weg.textContent = 'Kontakt löschen'; }, 4000); return; }
      const r = await K('loeschen', { id: k.id }); bearbeiten = null; gewaehlt = ''; if (r && !r.fehler) laden(r); toast('Gelöscht.');
    };
    kn.append(weg);
  } else kn.append(el('span', '', '')).style.marginRight = 'auto';
  const ab2 = el('button', 'sec', 'Abbrechen'); ab2.onclick = () => { bearbeiten = null; zeichne(); };
  const ok = el('button', '', 'Speichern');
  ok.onclick = async () => {
    let geb = '';
    if (gt.value || gmo.value) {
      if (!gt.value || !gmo.value) { err.textContent = 'Bitte beim Geburtstag Tag und Monat wählen.'; return; }
      const j = gj.value.trim();
      if (j && !/^\d{4}$/.test(j)) { err.textContent = 'Das Jahr bitte mit vier Ziffern, z. B. 1968, oder leer lassen.'; return; }
      const max = new Date(j ? +j : 2024, +gmo.value, 0).getDate(); if (+gt.value > max) { err.textContent = 'Diesen Tag gibt es in dem Monat nicht.'; return; }
      if (j && (+j < 1850 || new Date(+j, +gmo.value - 1, +gt.value) > new Date())) { err.textContent = 'Das Geburtsjahr stimmt nicht.'; return; }
      geb = (j || '-') + '-' + gmo.value + '-' + gt.value;
    }
    let nt = '';
    if (ntT && ntT.value) { if (!ntM.value) { err.textContent = 'Bitte beim Namenstag auch den Monat wählen.'; return; } nt = ntM.value + '-' + ntT.value; }
    const x = { ...k, vn: vn.value, nn: nn.value, firma: firma.value, rel: rel.value, gruppe: gr.value, notiz: no.value, geb, nt,
      tel: k.tel.filter(t => t.w.trim()), mail: k.mail.filter(m => m.w.trim()), adr: k.adr.filter(a => (a.strasse + a.plz + a.ort + a.land).trim()) };
    const falsch = x.mail.find(m => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.w.trim())); if (falsch) { err.textContent = '«' + falsch.w + '» ist keine gültige E-Mail-Adresse.'; return; }
    if (!(x.vn + x.nn + x.firma).trim()) { err.textContent = 'Bitte mindestens einen Namen oder eine Firma eingeben.'; vn.focus(); return; }
    ok.disabled = true;
    const r = await K('speichern', { k: x }); ok.disabled = false;
    if (!r || r.fehler) { err.textContent = (r && r.fehler) || 'Konnte nicht gespeichert werden.'; return; }
    bearbeiten = null; gewaehlt = r.id; laden(r);
  };
  kn.append(ab2, ok); c.append(err, kn);
  c.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); ok.click(); } if (e.key === 'Escape') { e.preventDefault(); ab2.click(); } });
  return c;
}

// ---------- Verknüpfen, Import, Export, Erinnerungen ----------
const zu = () => $('blatt').classList.add('hidden');
function verknuepfen() {
  const b = $('blattIn'); b.textContent = '';
  const x = el('button', 'x', '×'); x.setAttribute('aria-label', 'Schliessen'); x.onclick = zu; b.append(x);
  const h = el('h2', '', 'Kontakte verknüpfen'); h.id = 'bTitel'; b.append(h, el('div', 'sub', 'Lumen holt deine Kontakte von dort, wo sie schon sind, und hält sie auf Wunsch gleich.'));
  const a = D().apple;
  const opt = (ico, titel, text, status, statusCls, on) => { const o = el('div', 'o' + (on ? ' on' : '')), i = el('div', 'oi'), t = el('div', 't'); i.innerHTML = svg(ico, ''); t.append(el('b', '', titel), el('p', '', text)); o.append(i, t); if (status) o.append(el('span', 'st ' + statusCls, status)); b.append(o); return t; };
  if (V.mac) {
    const t = opt('apple', 'Apple-Kontakte (iPhone, iCloud)', 'Alle Kontakte aus der Kontakte-App dieses Macs, also auch die deines iPhones über iCloud.',
      !a.an ? 'Nicht verknüpft' : a.fehler ? 'Problem' : 'Verknüpft · ' + D().kontakte.filter(k => k.apple).length, !a.an ? 'grau' : a.fehler ? 'rot' : 'gruen', a.an);
    const w = el('div', 'wahl');
    const modus = (m, text) => { const p = el('button', 'pill' + (a.an && a.modus === m ? ' on' : ''), text); p.onclick = async () => { p.textContent = 'Verbinde …'; const r = await K('apple', { an: true, modus: m }); ergebnis(r); verknuepfen(); }; w.append(p); };
    modus('beide', 'In beide Richtungen abgleichen'); modus('holen', 'Nur nach Lumen holen');
    if (a.an) { const s = el('button', 'pill', 'Verknüpfung lösen'); s.onclick = async () => { const r = await K('apple', { an: false }); laden(r); verknuepfen(); toast('Verknüpfung gelöst. Deine Kontakte bleiben in Lumen.'); }; w.append(s); }
    t.append(w);
    if (a.an && a.fehler) { const p = el('p', '', a.fehler); p.style.color = '#a2412f'; t.append(p); }
    if (a.an) t.append(el('p', 'klein', a.modus === 'beide' ? 'Änderungen in Lumen gehen auch in die Apple-Kontakte und umgekehrt. Zuletzt abgeglichen: ' + wann(a.zuletzt) : 'Lumen übernimmt neue und geänderte Apple-Kontakte, ändert dort aber nichts. Zuletzt abgeglichen: ' + wann(a.zuletzt)));
  }
  const t2 = opt('datei', 'Android, Google und andere', 'Exportiere deine Kontakte auf dem Handy (Kontakte-App → Exportieren) oder unter contacts.google.com als Datei (.vcf) und wähl sie hier oder zieh sie ins Fenster. Lumen erkennt Doppelte.', 'Datei-Import', 'grau');
  const w2 = el('div', 'wahl'), imp = el('button', 'pill', 'Datei wählen …'); imp.onclick = () => importieren(); w2.append(imp); t2.append(w2);
  opt('sync', 'Lumen auf deinen anderen Geräten', 'Über den verschlüsselten Lumen-Abgleich, als eigener Bereich «Kontakte». Einschalten unter Einstellungen → Abgleich zwischen Geräten.', '', '');
  const t4 = opt('runter', 'Als Datei sichern', 'Alle Kontakte als .vcf, die jedes Handy und jede Kontakte-App lesen kann.', '', '');
  const w4 = el('div', 'wahl'), ex = el('button', 'pill', 'Alle sichern …'); ex.disabled = !D().kontakte.length; ex.onclick = async () => { if (await K('export', {})) toast('Gesichert.'); }; w4.append(ex); t4.append(w4);
  // Erinnerungen
  b.append(el('div', 'lab', 'Geburtstage'));
  const e = D().erin, ei = el('div', 'einst');
  const setze = async v => { const r = await K('einstellung', v); if (r && !r.fehler) { V = r; zeichne(); } };
  const zeileE = (titel, klein, feld) => { const l = el('div'); l.append(document.createTextNode(titel)); if (klein) l.append(el('small', '', klein)); ei.append(l, feld); };
  const vor = el('select'); [['', 'Aus'], ['0', 'Nur am Tag'], ['1', '1 Tag vorher und am Tag'], ['2', '2 Tage vorher und am Tag'], ['7', '1 Woche vorher und am Tag']].forEach(([v, t]) => vor.append(new Option(t, v)));
  vor.value = !e.an || (!e.amTag && !e.tage) ? '' : String(e.tage); vor.setAttribute('aria-label', 'Erinnerung');
  vor.onchange = () => setze({ erin: vor.value === '' ? { an: false } : { an: true, amTag: true, tage: +vor.value } });
  zeileE('Erinnerung', 'Mit einer Mitteilung, solange Lumen läuft', vor);
  const zt = el('input'); zt.type = 'time'; zt.value = e.zeit; zt.setAttribute('aria-label', 'Uhrzeit der Erinnerung'); zt.onchange = () => zt.value && setze({ erin: { zeit: zt.value } });
  zeileE('Uhrzeit', '', zt);
  if (ar() !== 'ohne') {
    const be = el('input'); be.type = 'checkbox'; be.checked = e.beten; be.setAttribute('aria-label', 'Ans Beten erinnern'); be.onchange = () => setze({ erin: { beten: be.checked } });
    zeileE('Am Geburtstag ans Beten erinnern', 'Ein kurzer Hinweis in der Mitteilung', be);
    const nt = el('input'); nt.type = 'checkbox'; nt.checked = D().namenstage; nt.setAttribute('aria-label', 'Namenstage zeigen'); nt.onchange = () => setze({ namenstage: nt.checked });
    zeileE('Namenstage zeigen', 'Aus den Festen der Heiligen, im Kalender und hier', nt);
  }
  b.append(ei);
  // Gruppen
  b.append(el('div', 'lab', 'Gruppen'));
  const gw = el('div', 'gruppen');
  for (const g of D().gruppen) { const s = el('span', 'g', g), x2 = el('button', '', '×'); x2.title = 'Gruppe entfernen'; x2.setAttribute('aria-label', g + ' entfernen'); x2.onclick = async () => { const r = await K('gruppen', D().gruppen.filter(y => y !== g)); if (r) { V = r; zeichne(); verknuepfen(); } }; s.append(x2); gw.append(s); }
  const gi = el('input'); gi.placeholder = '+ Neue Gruppe'; gi.setAttribute('aria-label', 'Neue Gruppe'); gi.maxLength = 40;
  gi.onkeydown = async ev => { if (ev.key === 'Enter' && gi.value.trim()) { const r = await K('gruppen', [...D().gruppen, gi.value.trim()]); if (r) { V = r; zeichne(); verknuepfen(); setTimeout(() => { const n = $('blattIn').querySelector('.gruppen input'); if (n) n.focus(); }, 20); } } };
  gw.append(gi); b.append(gw);
  const hin = el('div', 'hin'); hin.innerHTML = svg('schloss'); hin.append(el('span', '', 'Alles bleibt auf deinen Geräten. Lumen schickt keine Kontakte an fremde Dienste.' + (V.mac ? ' macOS fragt einmal, ob Lumen die Kontakte-App steuern darf.' : '')));
  b.append(hin);
  $('blatt').classList.remove('hidden');
}
function ergebnis(r) {
  if (!r) return;
  if (r.daten) laden(r);
  const e = r.ergebnis;
  if (e && e.ok && e.stat) { const s = e.stat; toast(s.neu + s.aktualisiert + s.entfernt + s.nachApple ? 'Abgeglichen: ' + (s.neu + s.aktualisiert) + ' neu oder geändert, ' + s.entfernt + ' entfernt, ' + s.nachApple + ' nach Apple.' : 'Alles schon gleich.'); }
  else if (e && e.error) toast(e.error);
  else if (r.fehler) toast(r.fehler);
}
async function abgleichen() { V.laeuft = true; syncZeile(); ergebnis(await K('appleJetzt')); }
async function importieren(text) {
  const r = await K('import', text ? { text } : {}); if (!r) return;
  if (r.fehler) return toast(r.fehler);
  const s = r.importiert || {}; laden(r); zu();
  toast('Importiert: ' + (s.neu || 0) + ' neu, ' + (s.ergaenzt || 0) + ' ergänzt, ' + (s.gleich || 0) + ' schon vorhanden.');
}

// ---------- Bedienung ----------
$('neuBtn').onclick = neu;
$('verkBtn').onclick = verknuepfen;
$('blatt').addEventListener('mousedown', e => { if (e.target === $('blatt')) zu(); });
let suchT; $('such').addEventListener('input', () => { clearTimeout(suchT); suchT = setTimeout(() => { such = $('such').value; const l = gefiltert(); if (l.length && !l.some(k => k.id === gewaehlt) && !bearbeiten) gewaehlt = l[0].id; zeichne(); }, 150); });
$('such').addEventListener('keydown', e => { if (e.key === 'Enter') { const l = gefiltert(); if (l[0]) { gewaehlt = l[0].id; bearbeiten = null; zeichne(); } } });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('blatt').classList.contains('hidden')) { e.preventDefault(); e.stopPropagation(); zu(); return; }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); $('such').focus(); $('such').select(); return; }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') { e.preventDefault(); neu(); return; }
  if (e.target.closest('input,textarea,select') || bearbeiten || !$('blatt').classList.contains('hidden')) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const l = gefiltert(); if (!l.length) return; e.preventDefault();
    const i = l.findIndex(k => k.id === gewaehlt), n = Math.max(0, Math.min(l.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
    gewaehlt = l[n].id; gebetAuf = false; zeichne();
    const on = $('liste').querySelector('.p.on'); if (on) on.scrollIntoView({ block: 'nearest' });
  }
});
// .vcf-Datei ins Fenster ziehen
let dragN = 0;
document.addEventListener('dragenter', e => { if ([...(e.dataTransfer.items || [])].some(i => i.kind === 'file')) { dragN++; $('drop').classList.remove('hidden'); } });
document.addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('drop').classList.add('hidden'); } });
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('drop', e => {
  e.preventDefault(); dragN = 0; $('drop').classList.add('hidden');
  const f = [...(e.dataTransfer.files || [])].find(x => /\.(vcf|vcard)$/i.test(x.name));
  if (!f) return toast('Bitte eine Kontakte-Datei (.vcf) hineinziehen.');
  if (f.size > 30e6) return toast('Die Datei ist zu gross.');
  const r = new FileReader(); r.onload = () => importieren(String(r.result || '')); r.readAsText(f);
});
window.lumen.on('kontakte-neu', () => { if (!bearbeiten) laden(); });
window.lumen.on('abgleich', () => { if (!bearbeiten) laden(); });
document.addEventListener('lumen-ausrichtung', () => zeichne());
laden();
