// Abgleich zwischen Geräten (ab 1.82): pro Bereich eine verschlüsselte Datei in einem Cloud-Ordner (iCloud Drive).
// Kein eigener Server. Der Tresor-Schlüssel ist zufällig (32 Byte) und liegt in der Cloud nur verpackt mit dem
// Abgleich-Satz der Person (scrypt + AES-256-GCM). Jede Bereichsdatei ist mit dem Tresor-Schlüssel verschlüsselt
// (AES-256-GCM, Bereich und Tresor-ID als zusätzliche Daten, damit Dateien nicht vertauscht werden können).
// Zusammenführen: Drei-Wege-Vergleich je Eintrag mit dem Stand des letzten Abgleichs (nur HMAC-Prüfwerte lokal),
// so gehen Löschungen und Änderungen auf beiden Seiten richtig durch. Gleichzeitige Änderung: neuere gewinnt.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const KDF = { N: 1 << 15, r: 8, p: 1, maxmem: 64 << 20 };
const ENDUNG = '.lumen';
const BEREICHE = ['tagebuch', 'notizen', 'passwoerter', 'aufgaben', 'kalender', 'haushalt', 'kontakte', 'lesezeichen', 'webapps', 'profil', 'darstellung', 'dateitresor'];

const b64 = b => Buffer.from(b).toString('base64');
const unb64 = s => Buffer.from(String(s || ''), 'base64');

function aesZu(key, klartext, aad) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  if (aad) c.setAAD(Buffer.from(aad));
  const data = Buffer.concat([c.update(klartext), c.final()]);
  return { iv: b64(iv), tag: b64(c.getAuthTag()), data: b64(data) };
}
function aesAuf(key, f, aad) {
  const dc = crypto.createDecipheriv('aes-256-gcm', key, unb64(f.iv));
  if (aad) dc.setAAD(Buffer.from(aad));
  dc.setAuthTag(unb64(f.tag));
  return Buffer.concat([dc.update(unb64(f.data)), dc.final()]);
}

// ---- Tresor: zufälliger Schlüssel, mit dem Abgleich-Satz verpackt ----
function satzSchluessel(satz, salt) { return crypto.scryptSync(String(satz).normalize('NFC'), salt, 32, KDF); }
function tresorNeu(satz) {
  const key = crypto.randomBytes(32), salt = crypto.randomBytes(16), id = crypto.randomBytes(9).toString('base64url');
  return { key, meta: tresorVerpacken(key, id, satz, salt) };
}
function tresorVerpacken(key, id, satz, salt = crypto.randomBytes(16)) {
  return { lumen: 'tresor', v: 2, id, salt: b64(salt), kdf: { N: KDF.N, r: KDF.r, p: KDF.p }, ...aesZu(satzSchluessel(satz, salt), key, 'lumen-tresor:' + id), t: Date.now() };
}
function tresorOeffnen(meta, satz) {
  if (!meta || meta.lumen !== 'tresor' || !meta.id) throw new Error('kein Tresor');
  const key = aesAuf(satzSchluessel(satz, unb64(meta.salt)), meta, 'lumen-tresor:' + meta.id);
  if (key.length !== 32) throw new Error('Schlüssel ungültig');
  return key;
}

// ---- Bereichsdateien ----
function verschluesseln(key, tresorId, bereich, obj) {
  const z = aesZu(key, Buffer.from(JSON.stringify(obj)), 'lumen-abgleich:' + tresorId + ':' + bereich);
  return JSON.stringify({ lumen: 'abgleich', v: 2, tresor: tresorId, bereich, ...z });
}
function entschluesseln(key, tresorId, bereich, text) {
  const f = JSON.parse(text);
  if (!f || f.lumen !== 'abgleich' || f.bereich !== bereich) throw new Error('falsche Datei');
  if (f.tresor !== tresorId) { const e = new Error('anderer Tresor'); e.code = 'TRESOR'; throw e; }
  return JSON.parse(aesAuf(key, f, 'lumen-abgleich:' + tresorId + ':' + bereich).toString('utf8'));
}

// ---- Ordner in der Cloud: Platzhalter (ausgelagerte iCloud-Dateien) und Konfliktkopien erkennen ----
// iCloud legt ausgelagerte Dateien als «.name.icloud» ab; dann wird nichts geschrieben, bis die Datei geladen ist.
// Konfliktkopien heissen «notizen 2.lumen»: sie werden mit zusammengeführt und danach entfernt.
function dateienVon(ordner, bereich) {
  let liste = []; try { liste = fs.readdirSync(ordner); } catch { return { haupt: null, kopien: [], platzhalter: false }; }
  const haupt = liste.includes(bereich + ENDUNG) ? path.join(ordner, bereich + ENDUNG) : null;
  const re = new RegExp('^' + bereich + ' \\d+\\' + ENDUNG + '$');
  const kopien = liste.filter(n => re.test(n)).map(n => path.join(ordner, n));
  const platzhalter = liste.some(n => n === '.' + bereich + ENDUNG + '.icloud' || (n.startsWith('.' + bereich + ' ') && n.endsWith(ENDUNG + '.icloud')));
  return { haupt, kopien, platzhalter };
}
function schreibenSicher(datei, text) {
  fs.mkdirSync(path.dirname(datei), { recursive: true });
  const tmp = path.join(path.dirname(datei), '.' + path.basename(datei) + '.' + process.pid + '.tmp');
  fs.writeFileSync(tmp, text, { mode: 0o600 }); fs.renameSync(tmp, datei);
}

// ---- Drei-Wege-Zusammenführen ----
function stabil(v) {
  if (Array.isArray(v)) return '[' + v.map(stabil).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stabil(v[k])).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
// Prüfwert mit dem Tresor-Schlüssel: lokal gespeicherte Werte verraten nichts über den Inhalt (z. B. Passwörter)
const pruefwert = (key, v) => crypto.createHmac('sha256', key).update(stabil(v)).digest('base64').slice(0, 22);

// lokal/fern: Arrays von Einträgen, idVon(eintrag) -> Schlüssel. basis: { id: prüfwert } vom letzten Abgleich.
// opt.zeit(e) -> Zeitstempel für «neuere gewinnt»; opt.kopie(verlierer) -> Kopie mit neuer ID (oder null).
function dreiWege(key, lokal, fern, basis, idVon, opt = {}) {
  basis = basis || {};
  const L = new Map(), F = new Map();
  for (const e of lokal || []) { const id = idVon(e); if (id != null && !L.has(id)) L.set(id, e); }
  for (const e of fern || []) { const id = idVon(e); if (id != null && !F.has(id)) F.set(id, e); }
  // Reihenfolge: hier geänderte Listen behalten ihre Reihenfolge, sonst gilt die vom anderen Gerät (kein Hin und Her)
  const reihe = opt.fernZuerst ? [...F.keys(), ...[...L.keys()].filter(k => !F.has(k))] : [...L.keys(), ...[...F.keys()].filter(k => !L.has(k))];
  const raus = [], extra = []; let konflikte = 0;
  for (const id of reihe) {
    const l = L.get(id), f = F.get(id);
    const hl = l === undefined ? null : pruefwert(key, l), hf = f === undefined ? null : pruefwert(key, f), hb = basis[id] || null;
    let wahl;
    if (hl === hf) wahl = l;
    else if (hl === hb) wahl = f;            // nur fern geändert (oder dort gelöscht)
    else if (hf === hb) wahl = l;            // nur hier geändert (oder hier gelöscht)
    else if (l === undefined) wahl = f;      // hier gelöscht, dort geändert: Änderung bleibt
    else if (f === undefined) wahl = l;
    else {                                   // beide geändert
      konflikte++;
      const zl = opt.zeit ? +opt.zeit(l) || 0 : 0, zf = opt.zeit ? +opt.zeit(f) || 0 : 0;
      wahl = zf > zl ? f : l;
      const verlierer = wahl === l ? f : l;
      if (opt.kopie) { const k = opt.kopie(verlierer); if (k) extra.push(k); }
    }
    if (wahl !== undefined) raus.push(wahl);
  }
  const alle = raus.concat(extra);
  const neueBasis = {};
  for (const e of alle) neueBasis[idVon(e)] = pruefwert(key, e);
  return { liste: alle, basis: neueBasis, konflikte };
}
// Einzelne Werte (Darstellung, Profil): jeder Schlüssel ist ein Eintrag
function dreiWegeObjekt(key, lokal, fern, basis, fernZuerst) {
  const zuListe = o => Object.entries(o || {}).map(([k, v]) => ({ k, v }));
  const r = dreiWege(key, zuListe(lokal), zuListe(fern), basis, e => e.k, { fernZuerst });
  const obj = {}; for (const e of r.liste) obj[e.k] = e.v;
  return { obj, basis: r.basis };
}

function gleich(a, b) { return stabil(a) === stabil(b); }

// Eigene Termine des Kalenders: je Termin, bei gleichzeitiger Änderung gilt die neuere
function zusammenTermine(key, l, f, b, fernZuerst) {
  const r = dreiWege(key, l.termine, f.termine, b, x => x && x.id, { fernZuerst, zeit: x => x.geaendert || 0 });
  return { obj: { termine: r.liste }, basis: r.basis };
}
// Haushaltsbuch: Buchungen, Kategorien, Daueraufträge und Sparziele je Eintrag, die übrigen Werte einzeln
function zusammenHaushalt(key, l, f, b, fernZuerst) {
  b = b || {};
  const teil = n => dreiWege(key, l[n], f[n], b[n], x => x && x.id, { fernZuerst });
  const bu = teil('buchungen'), ka = teil('kategorien'), wi = teil('wiederkehrend'), zi = teil('ziele');
  const werte = x => ({ waehrung: x.waehrung, verbergen: x.verbergen, gesamtBudget: x.gesamtBudget, lernen: x.lernen });
  const ei = dreiWegeObjekt(key, werte(l), werte(f), b.e, fernZuerst);
  // Daueraufträge, die zwei Geräte vor dem Abgleich je selbst gebucht haben (ältere Buchungen mit zufälliger ID): nur einmal behalten
  const gesehen = new Set();
  const buchungen = bu.liste.filter(x => { if (!x || !x.wdh) return true; const k = x.wdh + '|' + x.datum; if (gesehen.has(k)) return false; gesehen.add(k); return true; });
  return { obj: { v: 1, ...ei.obj, kategorien: ka.liste, buchungen, wiederkehrend: wi.liste, ziele: zi.liste }, basis: { buchungen: bu.basis, kategorien: ka.basis, wiederkehrend: wi.basis, ziele: zi.basis, e: ei.basis } };
}

// Einen Bereich abgleichen. A = { lesen(), zusammen(key, lokal, fern, basis, fernZuerst) -> { obj, basis }, pruefen?(m, lokal), schreiben(m, lokal) }
// st = { tresor, basis: {}, stand: {} } (wird angepasst). Gibt true zurück, wenn sich hier etwas geändert hat.
function mtime(f) { try { return fs.statSync(f).mtimeMs; } catch { return 0; } }
async function bereichAbgleichen({ ordner, name, A, key, st, erzwingen, herunterladen }) {
  const d = dateienVon(ordner, name), ziel = path.join(ordner, name + ENDUNG);
  if (d.platzhalter && !d.haupt) { if (herunterladen) herunterladen(name); return false; }
  const lokal = A.lesen(), hLokal = pruefwert(key, lokal), stand = st.stand[name] || {};
  if (!erzwingen && d.haupt && !d.kopien.length && stand.lokal === hLokal && stand.fern === mtime(d.haupt)) return false;
  let m = lokal, basis = st.basis[name] || {}, fernHaupt = null;
  if (d.haupt) {
    fernHaupt = entschluesseln(key, st.tresor, name, fs.readFileSync(d.haupt, 'utf8'));
    const r = A.zusammen(key, m, fernHaupt, basis, stand.lokal === hLokal); m = r.obj; basis = r.basis;
  }
  for (const k of d.kopien) { // iCloud-Konfliktkopie: ohne Löschungen dazunehmen
    try { const r = A.zusammen(key, m, entschluesseln(key, st.tresor, name, fs.readFileSync(k, 'utf8')), {}); m = r.obj; } catch {}
  }
  let geaendert = false;
  if (!gleich(m, lokal)) {
    if (A.pruefen) await A.pruefen(m, lokal);
    A.schreiben(m, lokal); geaendert = true;
  }
  const jetzt = A.lesen();
  if (!fernHaupt || !gleich(jetzt, fernHaupt)) schreibenSicher(ziel, verschluesseln(key, st.tresor, name, jetzt));
  for (const k of d.kopien) { try { fs.unlinkSync(k); } catch {} }
  st.basis[name] = A.zusammen(key, jetzt, jetzt, {}).basis; // gleicher Stand hier und in der Cloud
  st.stand[name] = { lokal: pruefwert(key, jetzt), fern: mtime(ziel) };
  return geaendert;
}

module.exports = { zusammenTermine, zusammenHaushalt, bereichAbgleichen, BEREICHE, ENDUNG, KDF, tresorNeu, tresorVerpacken, tresorOeffnen, verschluesseln, entschluesseln, dateienVon, schreibenSicher, dreiWege, dreiWegeObjekt, pruefwert, stabil, gleich };
