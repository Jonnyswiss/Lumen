// Kontakte (1.96): eigenes Adressbuch mit Geburtstagen. Reine Logik ohne Electron, damit sie sich testen lässt.
// Gespeichert wird verschlüsselt (lib/tagebuch-datei.js mit dem Lumen-Tresor), nichts verlässt den Mac.
// Verknüpfung mit den Apple-Kontakten (Kontakte-App, also auch iPhone über iCloud) über JavaScript for Automation,
// Android und Google über vCard-Dateien (.vcf). Geburtstage gehen in den Lumen-Kalender und erinnern mit einer Mitteilung.
const crypto = require('crypto');

const GRUPPEN = ['Familie', 'Freunde', 'Pfarrei', 'Arbeit'];
const ARTEN_TEL = ['mobil', 'privat', 'arbeit', 'andere'];
const ARTEN_MAIL = ['privat', 'arbeit', 'andere'];
const ERIN_TAGE = [0, 1, 2, 7];
const MAX = 5000;

const p2 = n => String(n).padStart(2, '0');
const tagKey = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const id = () => Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
const txt = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
const zeile = (s, n) => txt(s, n).replace(/[\r\n]+/g, ' ');
const istZeit = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || '');

// Geburtstag: 'JJJJ-MM-TT' oder ohne Jahr '--MM-TT'
function gebSauber(s) {
  s = String(s || '').trim();
  let m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s);
  if (m) { const d = new Date(+m[1], m[2] - 1, +m[3]); return d.getMonth() === m[2] - 1 && +m[1] > 1800 && +m[1] <= new Date().getFullYear() ? s : (d.getMonth() === m[2] - 1 && +m[1] <= 1800 ? '--' + m[2] + '-' + m[3] : ''); }
  m = /^--(\d\d)-(\d\d)$/.exec(s);
  if (m && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= new Date(2024, +m[1], 0).getDate()) return s;
  return '';
}
const ntSauber = s => { const m = /^(\d\d)-(\d\d)$/.exec(String(s || '')); return m && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= new Date(2024, +m[1], 0).getDate() ? s : ''; };
const listeSauber = (l, arten, n, len) => (Array.isArray(l) ? l : []).map(x => ({ a: arten.includes(x && x.a) ? x.a : arten[0], w: zeile(x && x.w, len), ...(x && x.al ? { al: zeile(x.al, 60) } : {}) })).filter(x => x.w).slice(0, n);
const adrSauber = l => (Array.isArray(l) ? l : []).map(x => x && ({ a: ['privat', 'arbeit', 'andere'].includes(x.a) ? x.a : 'privat', strasse: txt(x.strasse, 200), plz: zeile(x.plz, 20), ort: zeile(x.ort, 80), land: zeile(x.land, 60), ...(x.al ? { al: zeile(x.al, 60) } : {}) })).filter(x => x && (x.strasse || x.plz || x.ort || x.land)).slice(0, 5);

function kontaktSauber(k, gruppen = GRUPPEN) {
  if (!k || typeof k !== 'object') return null;
  const x = {
    id: /^[a-z0-9]{6,40}$/.test(k.id || '') ? k.id : id(),
    vn: zeile(k.vn, 80), nn: zeile(k.nn, 80), firma: zeile(k.firma, 120), rel: zeile(k.rel, 60),
    gruppe: gruppen.includes(k.gruppe) ? k.gruppe : '',
    tel: listeSauber(k.tel, ARTEN_TEL, 8, 40), mail: listeSauber(k.mail, ARTEN_MAIL, 8, 200).filter(m => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.w)),
    adr: adrSauber(k.adr), geb: gebSauber(k.geb), nt: ntSauber(k.nt), notiz: txt(k.notiz, 4000), fav: !!k.fav,
    erstellt: +k.erstellt || Date.now(), geaendert: +k.geaendert || Date.now()
  };
  if (k.apple && typeof k.apple === 'string') { x.apple = k.apple.slice(0, 200); x.appleT = +k.appleT || 0; x.syncT = +k.syncT || 0; }
  if (!x.vn && !x.nn && !x.firma) return null;
  return x;
}

function bereinigen(d) {
  d = d && typeof d === 'object' ? d : {};
  const gruppen = (Array.isArray(d.gruppen) ? d.gruppen : GRUPPEN).map(g => zeile(g, 40)).filter(Boolean);
  const out = {
    v: 1, gruppen: [...new Set(gruppen)].slice(0, 20),
    kontakte: [],
    apple: { an: !!(d.apple && d.apple.an), modus: d.apple && d.apple.modus === 'holen' ? 'holen' : 'beide', zuletzt: +(d.apple && d.apple.zuletzt) || 0, fehler: zeile(d.apple && d.apple.fehler, 300), weg: Array.isArray(d.apple && d.apple.weg) ? d.apple.weg.filter(s => typeof s === 'string').slice(0, 500) : [] },
    erin: { an: !(d.erin && d.erin.an === false), tage: ERIN_TAGE.includes(d.erin && d.erin.tage) ? d.erin.tage : 1, zeit: istZeit(d.erin && d.erin.zeit) ? d.erin.zeit : '09:00', amTag: !(d.erin && d.erin.amTag === false), beten: !(d.erin && d.erin.beten === false) },
    namenstage: d.namenstage !== false,
    erinnert: d.erinnert && typeof d.erinnert === 'object' ? d.erinnert : {}
  };
  const ids = new Set();
  for (const k of Array.isArray(d.kontakte) ? d.kontakte : []) { const x = kontaktSauber(k, out.gruppen); if (x && !ids.has(x.id)) { ids.add(x.id); out.kontakte.push(x); } if (out.kontakte.length >= MAX) break; }
  return out;
}

const name = k => [k.vn, k.nn].filter(Boolean).join(' ') || k.firma || '';
const sortName = k => ((k.nn || k.vn || k.firma) + ' ' + k.vn).toLocaleLowerCase('de');
const ziffern = s => String(s || '').replace(/^\+/, '00').replace(/\D/g, '').replace(/^0041/, '0').slice(-9);

// ---------- Geburtstage ----------
function gebAm(k, jahr) { // Datum des Geburtstags im Jahr (29. Februar → 28. Februar, wenn kein Schaltjahr)
  if (!k.geb) return null;
  const m = +k.geb.slice(-5, -3), t = +k.geb.slice(-2), max = new Date(jahr, m, 0).getDate();
  return new Date(jahr, m - 1, Math.min(t, max));
}
const gebJahr = k => /^\d{4}/.test(k.geb || '') ? +k.geb.slice(0, 4) : 0;
function naechster(k, heute = new Date()) {
  if (!k.geb) return null;
  const h = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate());
  let d = gebAm(k, h.getFullYear()); if (d < h) d = gebAm(k, h.getFullYear() + 1);
  const j = gebJahr(k);
  return { datum: d, tage: Math.round((d - h) / 864e5), alter: j ? d.getFullYear() - j : 0 };
}
function bald(d, heute = new Date(), n = 6, tage = 366) {
  const out = [];
  for (const k of d.kontakte) { const x = naechster(k, heute); if (x && x.tage <= tage) out.push({ id: k.id, name: name(k), datum: tagKey(x.datum), tage: x.tage, alter: x.alter }); }
  return out.sort((a, b) => a.tage - b.tage || a.name.localeCompare(b.name, 'de')).slice(0, n);
}
// Geburtstage im Zeitraum [von, bis) für den Kalender
function vorkommen(d, von, bis) {
  const a = new Date(von + 'T00:00'), b = new Date(bis + 'T00:00'), out = [];
  for (const k of d.kontakte) {
    if (!k.geb) continue;
    for (let j = a.getFullYear(); j <= b.getFullYear(); j++) {
      const t = gebAm(k, j); if (t < a || t >= b) continue;
      const g = gebJahr(k); if (g && j < g) continue;
      out.push({ id: k.id, name: name(k), vn: k.vn, datum: tagKey(t), alter: g ? j - g : 0 });
    }
  }
  return out;
}
// Namen für die Namenstage im Kalender (die Zuordnung zum Heiligen macht das Fenster mit der Patronen-Liste)
const namenstagListe = d => d.namenstage ? d.kontakte.filter(k => k.vn || k.nt).map(k => ({ id: k.id, name: name(k), vn: k.vn, nt: k.nt })) : [];

// Erinnerungen, die jetzt fällig sind: x Tage vorher und am Tag selbst, jeweils zur gewählten Zeit (höchstens 12 Stunden verspätet)
function faellig(d, jetzt = new Date()) {
  const e = d.erin, out = []; if (!e.an || !d.kontakte.length) return out;
  const [h, m] = e.zeit.split(':').map(Number);
  for (const k of d.kontakte) {
    const x = naechster(k, new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate())); if (!x) continue;
    const ziele = [];
    if (e.amTag) ziele.push(['t', 0]);
    if (e.tage) ziele.push(['v', e.tage]);
    for (const [art, vor] of ziele) {
      const wann = new Date(x.datum); wann.setDate(wann.getDate() - vor); wann.setHours(h, m, 0, 0);
      const key = k.id + '|' + tagKey(x.datum) + '|' + art;
      if (wann <= jetzt && jetzt - wann < 12 * 36e5 && !d.erinnert[key]) { d.erinnert[key] = Date.now(); out.push({ id: k.id, name: name(k), vn: k.vn || name(k), art, tage: vor, alter: x.alter, datum: tagKey(x.datum) }); }
    }
  }
  if (out.length) { const alt = Date.now() - 400 * 864e5; for (const [k, v] of Object.entries(d.erinnert)) if (v < alt) delete d.erinnert[k]; }
  return out;
}

// ---------- Doppelte erkennen und zusammenführen ----------
function finde(liste, k) {
  const n = name(k).toLocaleLowerCase('de'), mails = new Set(k.mail.map(m => m.w.toLowerCase())), tels = new Set(k.tel.map(t => ziffern(t.w)).filter(t => t.length >= 7));
  return liste.find(x => (n && name(x).toLocaleLowerCase('de') === n) && (!mails.size && !tels.size || !x.mail.length && !x.tel.length || x.mail.some(m => mails.has(m.w.toLowerCase())) || x.tel.some(t => tels.has(ziffern(t.w)))))
    || liste.find(x => x.mail.some(m => mails.has(m.w.toLowerCase())) && (!n || !name(x) || name(x).toLocaleLowerCase('de') === n || !x.vn || !k.vn || x.vn.toLowerCase() === k.vn.toLowerCase()));
}
function ergaenzen(ziel, neu) { // leere Felder füllen, neue Nummern und Adressen dazunehmen; true, wenn sich etwas geändert hat
  let g = false;
  for (const f of ['vn', 'nn', 'firma', 'geb', 'notiz', 'rel', 'nt']) if (!ziel[f] && neu[f]) { ziel[f] = neu[f]; g = true; }
  const dazu = (f, key, max) => { for (const x of neu[f]) if (!ziel[f].some(y => key(y) === key(x)) && ziel[f].length < max) { ziel[f].push(x); g = true; } };
  dazu('tel', t => ziffern(t.w), 8); dazu('mail', m => m.w.toLowerCase(), 8); dazu('adr', a => (a.strasse + a.plz).toLowerCase().replace(/\s/g, ''), 5);
  if (g) ziel.geaendert = Date.now();
  return g;
}
// Mehrere Kontakte (Import) hinzufügen: Doppelte werden ergänzt statt doppelt angelegt
function hinzufuegen(d, liste) {
  let neu = 0, ergaenzt = 0, gleich = 0;
  for (const roh of liste) {
    const k = kontaktSauber({ ...roh, id: undefined }, d.gruppen); if (!k) continue;
    const da = finde(d.kontakte, k);
    if (da) { if (ergaenzen(da, k)) ergaenzt++; else gleich++; continue; }
    if (d.kontakte.length >= MAX) break;
    d.kontakte.push(k); neu++;
  }
  return { neu, ergaenzt, gleich };
}

// ---------- vCard (.vcf) lesen und schreiben ----------
function qpDecode(s, charset) {
  const bytes = []; s = s.replace(/=\r?\n/g, '');
  for (let i = 0; i < s.length; i++) { if (s[i] === '=' && /^[0-9A-F]{2}$/i.test(s.substr(i + 1, 2))) { bytes.push(parseInt(s.substr(i + 1, 2), 16)); i += 2; } else bytes.push(...Buffer.from(s[i], 'utf8')); }
  return Buffer.from(bytes).toString(/^(iso-8859-1|latin1|windows-1252)$/i.test(charset || '') ? 'latin1' : 'utf8');
}
const vUnesc = s => String(s).replace(/\\n/gi, '\n').replace(/\\([,;\\:])/g, '$1');
const vTeile = s => { const out = []; let cur = ''; for (let i = 0; i < s.length; i++) { if (s[i] === '\\' && i + 1 < s.length) { cur += s[i] + s[i + 1]; i++; } else if (s[i] === ';') { out.push(cur); cur = ''; } else cur += s[i]; } out.push(cur); return out.map(vUnesc); };
function vGeb(s) {
  s = String(s || '').trim();
  let m = /^(\d{4})-?(\d\d)-?(\d\d)/.exec(s); if (m) return gebSauber(m[1] + '-' + m[2] + '-' + m[3]);
  m = /^--(\d\d)-?(\d\d)/.exec(s); if (m) return gebSauber('--' + m[1] + '-' + m[2]);
  return '';
}
const artVon = (typen, liste, std) => { const t = typen.join(',').toLowerCase(); if (/cell|mobile|iphone/.test(t) && liste.includes('mobil')) return 'mobil'; if (/work/.test(t)) return 'arbeit'; if (/home/.test(t)) return 'privat'; return std; };
function vcardLesen(text) {
  const zeilen = String(text || '').replace(/\r\n|\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
  // Quoted-Printable kann mit «=» am Zeilenende umbrechen
  for (let i = 0; i < zeilen.length; i++) while (/ENCODING=QUOTED-PRINTABLE/i.test(zeilen[i].split(':')[0]) && /=$/.test(zeilen[i]) && i + 1 < zeilen.length) zeilen[i] = zeilen[i].slice(0, -1) + zeilen.splice(i + 1, 1)[0];
  const out = []; let k = null;
  for (const z of zeilen) {
    if (/^BEGIN:VCARD/i.test(z)) { k = { vn: '', nn: '', firma: '', tel: [], mail: [], adr: [], geb: '', notiz: '', fn: '' }; continue; }
    if (/^END:VCARD/i.test(z)) { if (k) { if (!k.vn && !k.nn && k.fn) { const t = k.fn.trim().split(/\s+/); k.nn = t.length > 1 ? t.pop() : ''; k.vn = t.join(' '); } delete k.fn; out.push(k); } k = null; if (out.length >= MAX) break; continue; }
    if (!k) continue;
    const i = z.indexOf(':'); if (i < 0) continue;
    const kopf = z.slice(0, i).split(';'), prop = kopf[0].replace(/^item\d+\./i, '').toUpperCase(), params = kopf.slice(1);
    let wert = z.slice(i + 1);
    const qp = params.some(p => /ENCODING=QUOTED-PRINTABLE|^QUOTED-PRINTABLE$/i.test(p)), cs = (params.find(p => /^CHARSET=/i.test(p)) || '').split('=')[1];
    if (qp) wert = qpDecode(wert, cs);
    const typen = params.flatMap(p => /^TYPE=/i.test(p) ? p.slice(5).replace(/"/g, '').split(',') : /=/.test(p) ? [] : [p]);
    if (prop === 'N') { const t = vTeile(wert); k.nn = t[0] || ''; k.vn = [t[1], t[2]].filter(Boolean).join(' '); }
    else if (prop === 'FN') k.fn = vUnesc(wert);
    else if (prop === 'ORG') k.firma = vTeile(wert).filter(Boolean).join(', ');
    else if (prop === 'TEL') k.tel.push({ a: artVon(typen, ARTEN_TEL, 'mobil'), w: vUnesc(wert).replace(/^tel:/i, '') });
    else if (prop === 'EMAIL') k.mail.push({ a: artVon(typen, ARTEN_MAIL, 'privat'), w: vUnesc(wert).replace(/^mailto:/i, '') });
    else if (prop === 'ADR') { const t = vTeile(wert); k.adr.push({ a: artVon(typen, ['privat', 'arbeit', 'andere'], 'privat'), strasse: [t[1], t[2]].filter(Boolean).join('\n'), ort: t[3] || '', plz: t[5] || '', land: t[6] || '' }); }
    else if (prop === 'BDAY') k.geb = vGeb(wert);
    else if (prop === 'NOTE') k.notiz = vUnesc(wert);
  }
  return out;
}
const vEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
function vFalten(z) { const b = Buffer.from(z, 'utf8'); if (b.length <= 75) return z; const out = []; let cur = ''; for (const ch of z) { if (Buffer.byteLength(cur + ch) > (out.length ? 74 : 75)) { out.push(cur); cur = ''; } cur += ch; } out.push(cur); return out.join('\r\n '); }
function vcardSchreiben(liste) {
  const T = { mobil: 'CELL', privat: 'HOME', arbeit: 'WORK', andere: 'OTHER' };
  return liste.map(k => {
    const z = ['BEGIN:VCARD', 'VERSION:3.0', 'N:' + vEsc(k.nn) + ';' + vEsc(k.vn) + ';;;', 'FN:' + vEsc(name(k))];
    if (k.firma) z.push('ORG:' + vEsc(k.firma));
    for (const t of k.tel) z.push('TEL;TYPE=' + (T[t.a] || 'OTHER') + (t.a === 'mobil' ? ',VOICE' : '') + ':' + vEsc(t.w));
    for (const m of k.mail) z.push('EMAIL;TYPE=INTERNET,' + (T[m.a] || 'OTHER') + ':' + vEsc(m.w));
    for (const a of k.adr) z.push('ADR;TYPE=' + (T[a.a] || 'OTHER') + ':;;' + vEsc(a.strasse) + ';' + vEsc(a.ort) + ';;' + vEsc(a.plz) + ';' + vEsc(a.land));
    if (k.geb) z.push('BDAY:' + (k.geb.startsWith('--') ? '--' + k.geb.slice(2).replace('-', '') : k.geb));
    if (k.notiz) z.push('NOTE:' + vEsc(k.notiz));
    z.push('END:VCARD');
    return z.map(vFalten).join('\r\n');
  }).join('\r\n') + '\r\n';
}

// ---------- Apple-Kontakte: Zusammenführen (Drei-Wege mit dem Stand des letzten Abgleichs) ----------
// apple: [{ id, vn, nn, firma, tel, mail, adr, geb, notiz, t }] (t = Änderungszeit in Apple-Kontakte, ms)
// Ergebnis: Lumen-Daten sind angepasst; zurück kommt, was nach Apple geschrieben werden soll.
const APPLE_FELDER = ['vn', 'nn', 'firma', 'tel', 'mail', 'adr', 'geb', 'notiz'];
const vergl = k => JSON.stringify(APPLE_FELDER.map(f => Array.isArray(k[f]) ? k[f].map(x => ({ ...x, al: undefined })) : k[f] || ''));
function appleZusammen(d, apple, jetzt = Date.now()) {
  const beide = d.apple.modus === 'beide', perApple = new Map(), raus = { neu: [], aendern: [], loeschen: [] }, stat = { neu: 0, aktualisiert: 0, entfernt: 0, nachApple: 0 };
  for (const k of d.kontakte) if (k.apple) perApple.set(k.apple, k);
  const gesehen = new Set(), weg = new Set(d.apple.weg);
  for (const roh of apple) {
    if (!roh || typeof roh.id !== 'string') continue;
    gesehen.add(roh.id); if (weg.has(roh.id)) continue;
    const A = kontaktSauber({ ...roh, id: undefined }, d.gruppen); if (!A) continue;
    const t = +roh.t || 0;
    let L = perApple.get(roh.id);
    if (!L) { // noch nicht verknüpft: gleichen Kontakt ohne Verknüpfung suchen, sonst neu
      L = finde(d.kontakte.filter(k => !k.apple), A);
      if (L) { ergaenzen(L, A); L.apple = roh.id; L.appleT = t; L.geaendert = L.syncT = jetzt; if (beide && vergl(L) !== vergl(A)) { L.syncT = jetzt - 1; raus.aendern.push(L); } stat.aktualisiert++; }
      else if (d.kontakte.length < MAX) { A.apple = roh.id; A.appleT = t; A.syncT = jetzt; A.erstellt = A.geaendert = jetzt; d.kontakte.push(A); stat.neu++; }
      continue;
    }
    const appleNeu = t > (L.appleT || 0) + 1000, lumenNeu = L.geaendert > (L.syncT || 0);
    if (appleNeu && (!lumenNeu || !beide || t >= L.geaendert)) {
      if (vergl(L) !== vergl(A)) { for (const f of APPLE_FELDER) L[f] = A[f]; stat.aktualisiert++; }
      L.appleT = t; L.syncT = L.geaendert = jetzt;
    } else if (lumenNeu && beide) { if (vergl(L) !== vergl(A)) raus.aendern.push(L); else L.syncT = jetzt; }
    else if (appleNeu || lumenNeu) { L.appleT = t; L.syncT = jetzt; }
  }
  // In Apple-Kontakte gelöscht: hier auch entfernen, wenn seit dem letzten Abgleich nicht geändert, sonst nur die Verknüpfung lösen
  d.kontakte = d.kontakte.filter(k => {
    if (!k.apple || gesehen.has(k.apple) || weg.has(k.apple)) return true;
    if (beide && k.geaendert <= (k.syncT || 0)) { stat.entfernt++; return false; }
    delete k.apple; delete k.appleT; delete k.syncT; return true;
  });
  if (beide) {
    for (const k of d.kontakte) if (!k.apple) raus.neu.push(k);
    raus.loeschen = [...weg].filter(x => gesehen.has(x));
  }
  d.apple.weg = [];
  stat.nachApple = raus.neu.length + raus.aendern.length + raus.loeschen.length;
  return { raus, stat };
}
// Für das Skript: nur die Felder, die Apple-Kontakte kennt
const fuerApple = k => ({ id: k.apple || '', lid: k.id, vn: k.vn, nn: k.nn, firma: k.firma, notiz: k.notiz, geb: k.geb, tel: k.tel, mail: k.mail, adr: k.adr });

module.exports = { GRUPPEN, ARTEN_TEL, ARTEN_MAIL, ERIN_TAGE, bereinigen, kontaktSauber, gebSauber, name, sortName, naechster, bald, vorkommen, namenstagListe, faellig, finde, ergaenzen, hinzufuegen, vcardLesen, vcardSchreiben, appleZusammen, fuerApple, tagKey, id };
