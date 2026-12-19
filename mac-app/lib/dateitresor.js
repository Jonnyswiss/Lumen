// Dateitresor (ab 1.96): wichtige Dokumente (Ausweis, Versicherung, Verträge …) verschlüsselt auf diesem Gerät.
//
// Aufbau im Lumen-Ordner (userData/dateitresor/):
//   schluessel      zufälliger 256-Bit-Schlüssel, selbst verschlüsselt mit dem Lumen-Tresor (Mac, lib/tresor.js)
//                   bzw. der Windows-Datenverschlüsselung (safeStorage). Nie im Klartext auf der Platte.
//   index.bin       Liste der Dokumente (Titel, Kategorie, Ablaufdatum, erkannter Text …), AES-256-GCM
//   d/<fid>.bin     die Datei selbst (PDF oder Bild), AES-256-GCM, mit der Datei-ID als Zusatzdaten (AAD)
//   v/<fid>.bin     kleines Vorschaubild (JPEG), ebenso verschlüsselt
// Dateinamen verraten nichts: die IDs sind zufällig, Titel und Kategorien stehen nur verschlüsselt im Index.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAGIC = Buffer.from('LDT1'); // Lumen-Dateitresor, Format 1
const KATEGORIEN = ['ausweise', 'versicherungen', 'vertraege', 'finanzen', 'gesundheit', 'zeugnisse', 'wohnen', 'sonstiges'];
const SYMBOLE = ['ausweis', 'schild', 'vertrag', 'bank', 'herz', 'hut', 'haus', 'ordner', 'auto', 'stern', 'tier', 'kreuz'];
const TYPEN = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg' };
const ERINNERN = [0, 30, 60, 90];
const MAX_DATEI = 200 * 1024 * 1024, MAX_DOKUMENTE = 5000, MAX_TEXT = 200000;

const istDatum = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(new Date(s + 'T00:00'));
const neueId = () => crypto.randomBytes(12).toString('hex');
const istId = s => typeof s === 'string' && /^[a-f0-9]{24}$/.test(s);
const text = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, n);
const zeile = (s, n) => text(s, n).replace(/[\r\n\t]+/g, ' ').trim();
const p2 = n => String(n).padStart(2, '0');
const tagKey = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());

// ---- Verschlüsselung: MAGIC | IV (12) | Tag (16) | Daten ----
function zu(key, klar, aad) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(aad));
  const data = Buffer.concat([c.update(klar), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), data]);
}
function auf(key, buf, aad) {
  if (!Buffer.isBuffer(buf) || buf.length < 32 || !buf.subarray(0, 4).equals(MAGIC)) throw new Error('Kein Lumen-Dateitresor-Format');
  const dc = crypto.createDecipheriv('aes-256-gcm', key, buf.subarray(4, 16));
  dc.setAAD(Buffer.from(aad)); dc.setAuthTag(buf.subarray(16, 32));
  return Buffer.concat([dc.update(buf.subarray(32)), dc.final()]);
}
function schreibenSicher(datei, buf) {
  fs.mkdirSync(path.dirname(datei), { recursive: true });
  const tmp = datei + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, buf, { mode: 0o600 });
  fs.renameSync(tmp, datei);
}
// Vor dem Löschen mit Zufall überschreiben (auf SSDs nicht garantiert, aber die Datei war ohnehin verschlüsselt)
function wegwerfen(datei) {
  try { const n = fs.statSync(datei).size; const fd = fs.openSync(datei, 'r+'); try { fs.writeSync(fd, crypto.randomBytes(Math.min(n, 1 << 20)), 0, Math.min(n, 1 << 20), 0); } finally { fs.closeSync(fd); } } catch {}
  try { fs.unlinkSync(datei); } catch {}
}

// ---- Einträge prüfen (auch was von einem anderen Gerät kommt) ----
function kategorieSauber(k) {
  if (!k || typeof k.id !== 'string' || !/^[a-z0-9_-]{2,40}$/.test(k.id)) return null;
  return { id: k.id, name: zeile(k.name, 40), sym: SYMBOLE.includes(k.sym) ? k.sym : 'ordner' };
}
function dokumentSauber(d, katIds) {
  if (!d || !istId(d.id) || !istId(d.fid) || !TYPEN[d.typ]) return null;
  return {
    id: d.id, fid: d.fid, vid: istId(d.vid) ? d.vid : '', typ: d.typ,
    titel: zeile(d.titel, 120) || 'Dokument', name: zeile(d.name, 160), kat: katIds.has(d.kat) ? d.kat : 'sonstiges',
    groesse: Math.max(0, Math.min(MAX_DATEI, Math.round(+d.groesse) || 0)), seiten: Math.max(1, Math.min(2000, Math.round(+d.seiten) || 1)),
    text: text(d.text, MAX_TEXT), ablauf: istDatum(d.ablauf) ? d.ablauf : '', erinnern: ERINNERN.includes(+d.erinnern) ? +d.erinnern : 60,
    kalender: !!d.kalender, nummer: zeile(d.nummer, 80), notiz: text(d.notiz, 4000), gescannt: !!d.gescannt, nurHier: !!d.nurHier,
    erstellt: +d.erstellt || Date.now(), geaendert: +d.geaendert || +d.erstellt || Date.now()
  };
}
function bereinigen(j) {
  j = j && typeof j === 'object' ? j : {};
  const eigene = (Array.isArray(j.kategorien) ? j.kategorien : []).map(kategorieSauber).filter(k => k && !KATEGORIEN.includes(k.id)).slice(0, 40);
  const ids = new Set([...KATEGORIEN, ...eigene.map(k => k.id)]);
  const gesehen = new Set();
  const dokumente = (Array.isArray(j.dokumente) ? j.dokumente : []).map(d => dokumentSauber(d, ids)).filter(d => d && !gesehen.has(d.id) && gesehen.add(d.id)).slice(0, MAX_DOKUMENTE);
  const l = j.lokal && typeof j.lokal === 'object' ? j.lokal : {};
  const obj = o => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
  return { v: 1, kategorien: eigene, dokumente, lokal: { termine: obj(l.termine), gemeldet: obj(l.gemeldet), erledigt: obj(l.erledigt) } };
}

// Tage bis zum Ablauf (negativ: abgelaufen)
function tageBis(ablauf, heute = new Date()) {
  if (!istDatum(ablauf)) return null;
  const a = new Date(ablauf + 'T00:00'), h = new Date(tagKey(heute) + 'T00:00');
  return Math.round((a - h) / 864e5);
}
// Dokumente, die bald ablaufen (innerhalb ihrer Erinnerungsfrist) oder schon abgelaufen sind
function baldFaellig(daten, heute = new Date()) {
  const out = [];
  for (const d of daten.dokumente) {
    const t = tageBis(d.ablauf, heute); if (t == null || !d.erinnern) continue;
    if (t <= d.erinnern) out.push({ id: d.id, titel: d.titel, ablauf: d.ablauf, tage: t, erledigt: daten.lokal.erledigt[d.id] === d.ablauf });
  }
  return out.sort((a, b) => a.tage - b.tage);
}
// Erinnerungen, die jetzt gezeigt werden sollen: einmal beim Erreichen der Frist, einmal 7 Tage vorher, einmal am Ablauftag
function faelligeMeldungen(daten, heute = new Date()) {
  const out = [];
  for (const d of daten.dokumente) {
    const t = tageBis(d.ablauf, heute); if (t == null || !d.erinnern || t < 0 || daten.lokal.erledigt[d.id] === d.ablauf) continue;
    const stufe = t === 0 ? 'heute' : t <= 7 ? 'woche' : t <= d.erinnern ? 'frist' : '';
    if (!stufe) continue;
    const k = d.ablauf + '|' + stufe, alt = daten.lokal.gemeldet[d.id] || '';
    if (alt.split(',').includes(k)) continue;
    daten.lokal.gemeldet[d.id] = [alt, k].filter(Boolean).join(',').split(',').filter(x => x.startsWith(d.ablauf + '|')).join(',');
    out.push({ id: d.id, titel: d.titel, ablauf: d.ablauf, tage: t, stufe });
  }
  return out;
}
// Einfache Suche: alle Wörter müssen vorkommen (Titel, Kategorie, Notiz, Nummer, erkannter Text); Umlaute egal
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
function suchen(daten, q, katNamen = {}) {
  const w = norm(q).split(/\s+/).filter(Boolean); if (!w.length) return daten.dokumente.map(d => d.id);
  return daten.dokumente.filter(d => { const h = norm([d.titel, katNamen[d.kat] || d.kat, d.notiz, d.nummer, d.name, d.text].join(' ')); return w.every(x => h.includes(x)); }).map(d => d.id);
}

function create(dir, { safeStorage } = {}) {
  const ORD = path.join(dir, 'dateitresor');
  const fSchl = path.join(ORD, 'schluessel'), fIndex = path.join(ORD, 'index.bin');
  let key = null, daten = null, fehler = '';
  const verfuegbar = () => { try { return !!safeStorage && safeStorage.isEncryptionAvailable(); } catch { return false; } };

  function schluessel() {
    if (key) return key;
    if (!verfuegbar()) throw new Error('Die Verschlüsselung ist auf diesem Gerät gerade nicht verfügbar.');
    if (fs.existsSync(fSchl)) {
      let k; try { k = Buffer.from(safeStorage.decryptString(fs.readFileSync(fSchl)), 'base64'); } catch { k = null; }
      if (!k || k.length !== 32) throw new Error('Der Schlüssel des Dateitresors liess sich nicht öffnen. Lumen ändert nichts daran.');
      return (key = k);
    }
    if (fs.existsSync(fIndex)) throw new Error('Der Schlüssel des Dateitresors fehlt. Lumen ändert nichts daran.');
    const k = crypto.randomBytes(32);
    schreibenSicher(fSchl, safeStorage.encryptString(k.toString('base64')));
    return (key = k);
  }
  function laden() {
    if (daten) return daten;
    if (fehler) throw new Error(fehler);
    try {
      const k = schluessel();
      if (!fs.existsSync(fIndex)) daten = bereinigen({});
      else daten = bereinigen(JSON.parse(auf(k, fs.readFileSync(fIndex), 'index').toString('utf8')));
      return daten;
    } catch (e) { if (verfuegbar()) fehler = e.message || 'Der Dateitresor liess sich nicht öffnen.'; throw new Error(e.message || 'Der Dateitresor liess sich nicht öffnen.'); } // nur echte Lesefehler bleiben bestehen
  }
  function speichern() { schreibenSicher(fIndex, zu(schluessel(), Buffer.from(JSON.stringify(daten)), 'index')); }
  const dDatei = fid => path.join(ORD, 'd', fid + '.bin'), vDatei = fid => path.join(ORD, 'v', fid + '.bin');
  const katIds = () => new Set([...KATEGORIEN, ...laden().kategorien.map(k => k.id)]);

  return {
    KATEGORIEN, SYMBOLE, TYPEN,
    fehler: () => { try { laden(); return ''; } catch (e) { return e.message; } },
    daten: () => laden(),
    // Übersicht für die Seite: ohne die langen erkannten Texte (nur ein Ausschnitt), plus Fälligkeiten
    ansicht(heute = new Date()) {
      const a = laden();
      return {
        kategorien: a.kategorien, standard: KATEGORIEN,
        dokumente: a.dokumente.map(({ text: t, ...d }) => ({ ...d, hatText: !!t.trim(), auszug: zeile(t, 220), tage: tageBis(d.ablauf, heute) })),
        bald: baldFaellig(a, heute), heute: tagKey(heute)
      };
    },
    suchen: (q, katNamen) => suchen(laden(), q, katNamen),
    // Neues Dokument: daten = Buffer der Datei, vorschau = Buffer (JPEG) oder null
    hinzufuegen(x) {
      const a = laden();
      if (a.dokumente.length >= MAX_DOKUMENTE) throw new Error('Der Dateitresor ist voll.');
      if (!Buffer.isBuffer(x.daten) || !x.daten.length || x.daten.length > MAX_DATEI) throw new Error('Die Datei ist leer oder zu gross.');
      if (!TYPEN[x.typ]) throw new Error('Diese Dateiart nimmt der Tresor nicht.');
      const id = neueId(), fid = neueId(), vid = Buffer.isBuffer(x.vorschau) && x.vorschau.length ? neueId() : '';
      const k = schluessel();
      schreibenSicher(dDatei(fid), zu(k, x.daten, 'datei:' + fid));
      if (vid) schreibenSicher(vDatei(vid), zu(k, x.vorschau, 'vorschau:' + vid));
      const d = dokumentSauber({ ...x, id, fid, vid, groesse: x.daten.length, erstellt: Date.now(), geaendert: Date.now() }, katIds());
      a.dokumente.unshift(d); speichern(); return d;
    },
    aendern(id, felder) {
      const a = laden(), i = a.dokumente.findIndex(d => d.id === id); if (i < 0) return null;
      const erlaubt = ['titel', 'kat', 'ablauf', 'erinnern', 'kalender', 'nummer', 'notiz', 'nurHier', 'text', 'seiten'];
      const neu = { ...a.dokumente[i] };
      for (const f of erlaubt) if (felder && f in felder) neu[f] = felder[f];
      neu.geaendert = Date.now();
      const d = dokumentSauber(neu, katIds()); if (!d) return null;
      if (d.ablauf !== a.dokumente[i].ablauf) { delete a.lokal.gemeldet[id]; delete a.lokal.erledigt[id]; }
      a.dokumente[i] = d; speichern(); return d;
    },
    // Inhalt ersetzen (z. B. gedreht oder Seiten ergänzt): neue Datei-ID, alte Datei wird entfernt
    inhaltErsetzen(id, buf, vorschau, typ) {
      const a = laden(), d = a.dokumente.find(x => x.id === id); if (!d) return null;
      if (!Buffer.isBuffer(buf) || !buf.length || buf.length > MAX_DATEI) throw new Error('Die Datei ist leer oder zu gross.');
      const k = schluessel(), altF = d.fid, altV = d.vid;
      d.fid = neueId(); schreibenSicher(dDatei(d.fid), zu(k, buf, 'datei:' + d.fid));
      d.vid = Buffer.isBuffer(vorschau) && vorschau.length ? neueId() : '';
      if (d.vid) schreibenSicher(vDatei(d.vid), zu(k, vorschau, 'vorschau:' + d.vid));
      if (TYPEN[typ]) d.typ = typ;
      d.groesse = buf.length; d.geaendert = Date.now(); speichern();
      wegwerfen(dDatei(altF)); if (altV) wegwerfen(vDatei(altV));
      return d;
    },
    loeschen(id) {
      const a = laden(), d = a.dokumente.find(x => x.id === id); if (!d) return false;
      a.dokumente = a.dokumente.filter(x => x !== d);
      for (const m of ['gemeldet', 'erledigt']) delete a.lokal[m][id];
      speichern(); wegwerfen(dDatei(d.fid)); if (d.vid) wegwerfen(vDatei(d.vid));
      return true;
    },
    datei(id) { const d = laden().dokumente.find(x => x.id === id); if (!d) return null; return { doc: d, buf: auf(schluessel(), fs.readFileSync(dDatei(d.fid)), 'datei:' + d.fid) }; },
    vorschau(id) { const d = laden().dokumente.find(x => x.id === id); if (!d || !d.vid) return null; try { return auf(schluessel(), fs.readFileSync(vDatei(d.vid)), 'vorschau:' + d.vid); } catch { return null; } },
    hatDatei: fid => istId(fid) && fs.existsSync(dDatei(fid)),
    hatVorschau: vid => istId(vid) && fs.existsSync(vDatei(vid)),
    // Für den Abgleich: rohe Datei (entschlüsselt) holen bzw. eine vom anderen Gerät ablegen
    rohLesen(fid, art = 'd') { const f = art === 'v' ? vDatei(fid) : dDatei(fid); return auf(schluessel(), fs.readFileSync(f), (art === 'v' ? 'vorschau:' : 'datei:') + fid); },
    rohSchreiben(fid, buf, art = 'd') { if (!istId(fid)) return; schreibenSicher(art === 'v' ? vDatei(fid) : dDatei(fid), zu(schluessel(), buf, (art === 'v' ? 'vorschau:' : 'datei:') + fid)); },
    // Liste nach dem Abgleich übernehmen (lokale Angaben bleiben), nicht mehr benutzte Dateien entfernen
    uebernehmen(m) {
      const a = laden(), neu = bereinigen({ ...m, lokal: a.lokal });
      const benutzt = new Set(neu.dokumente.flatMap(d => [d.fid, d.vid]).filter(Boolean));
      const weg = a.dokumente.flatMap(d => [[d.fid, 'd'], [d.vid, 'v']]).filter(([f]) => f && !benutzt.has(f));
      daten = neu; speichern();
      for (const [f, art] of weg) wegwerfen(art === 'v' ? vDatei(f) : dDatei(f));
    },
    kategorie(k) {
      const a = laden();
      if (k && k.weg) {
        if (KATEGORIEN.includes(k.id)) return false;
        a.kategorien = a.kategorien.filter(x => x.id !== k.id);
        for (const d of a.dokumente) if (d.kat === k.id) d.kat = 'sonstiges';
      } else {
        const alt = a.kategorien.find(x => x.id === k.id);
        const neu = kategorieSauber({ ...(alt || { id: 'k' + neueId().slice(0, 10) }), ...(k.name != null ? { name: k.name } : {}), ...(k.sym ? { sym: k.sym } : {}) });
        if (!neu || !neu.name) return false;
        if (alt) Object.assign(alt, neu); else if (a.kategorien.length < 40) a.kategorien.push(neu); else return false;
      }
      speichern(); return true;
    },
    erledigt(id) { const a = laden(), d = a.dokumente.find(x => x.id === id); if (!d) return false; a.lokal.erledigt[id] = d.ablauf; speichern(); return true; },
    meldungen(heute) { const a = laden(), m = faelligeMeldungen(a, heute); if (m.length) speichern(); return m; },
    lokal: () => laden().lokal,
    lokalSpeichern: () => speichern(),
    // Für Umzug und Sicherung: alles entschlüsselt als ein Paket (wird dort mit dem Umzugs-Passwort verschlüsselt)
    paket() {
      const a = laden(), dateien = {};
      for (const d of a.dokumente) {
        try { dateien[d.fid] = auf(schluessel(), fs.readFileSync(dDatei(d.fid)), 'datei:' + d.fid).toString('base64'); } catch {}
        if (d.vid) try { dateien['v:' + d.vid] = auf(schluessel(), fs.readFileSync(vDatei(d.vid)), 'vorschau:' + d.vid).toString('base64'); } catch {}
      }
      return { kategorien: a.kategorien, dokumente: a.dokumente, dateien };
    },
    paketEinspielen(p) {
      const a = laden(), neu = bereinigen({ kategorien: p.kategorien, dokumente: p.dokumente, lokal: a.lokal });
      const k = schluessel(), da = new Set(a.dokumente.map(d => d.id));
      for (const d of neu.dokumente) {
        if (da.has(d.id)) continue;
        const b = p.dateien && p.dateien[d.fid]; if (!b) continue;
        schreibenSicher(dDatei(d.fid), zu(k, Buffer.from(b, 'base64'), 'datei:' + d.fid));
        const v = d.vid && p.dateien['v:' + d.vid]; if (v) schreibenSicher(vDatei(d.vid), zu(k, Buffer.from(v, 'base64'), 'vorschau:' + d.vid)); else d.vid = '';
        a.dokumente.push(d);
      }
      for (const kat of neu.kategorien) if (!a.kategorien.some(x => x.id === kat.id)) a.kategorien.push(kat);
      speichern(); return true;
    }
  };
}

module.exports = { create, bereinigen, dokumentSauber, kategorieSauber, tageBis, baldFaellig, faelligeMeldungen, suchen, zu, auf, KATEGORIEN, SYMBOLE, TYPEN, ERINNERN, MAX_DATEI, tagKey };
