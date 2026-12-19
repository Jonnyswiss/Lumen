// Umzug und Sicherung: alle persönlichen Lumen-Daten in einer Datei, mit eigenem Passwort verschlüsselt
// (AES-256-GCM, Schlüssel per scrypt). Passwörter, Profil und Mail-Passwort sind am Mac mit dem Lumen-Tresor (lib/tresor.js)
// verschlüsselt, der auf einem neuen Mac anders ist: Sie werden für die Datei entschlüsselt und dort neu verschlüsselt.
// Filter- und Schutzeinstellungen gehören der Vertrauensperson und sind absichtlich nicht dabei.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATEIEN = ['tagebuch.json', 'darstellung.json', 'werkzeuge.json', 'aufgaben.json', 'notizen.json', 'haushalt.json', 'bookmarks.json', 'fokuszeiten.json', 'karte.json', 'timer.json', 'wetter.json', 'uebersetzen.json', 'verlauf.json', 'bericht.json', 'mail.json', 'passwoerter.json', 'profil.json', 'privat.json', 'termine.json', 'kontakte.json'];
const KDF = { N: 1 << 15, maxmem: 64 << 20 };

const tagebuchDatei = require('./tagebuch-datei');
function lesen(dir, n, safeStorage) {
  if (n === 'tagebuch.json' || n === 'haushalt.json' || n === 'kontakte.json') { // verschlüsselt mit dem Lumen-Tresor (lib/tagebuch-datei.js)
    const r = tagebuchDatei.lesen(path.join(dir, n), safeStorage);
    if (r.fehler) throw new Error(n === 'haushalt.json' ? 'Das Haushaltsbuch liess sich nicht öffnen' : n === 'kontakte.json' ? 'Die Kontakte liessen sich nicht öffnen' : 'Das Tagebuch liess sich nicht öffnen');
    return r.daten;
  }
  try { return JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8')); } catch { return null; }
}

function packen(dir, safeStorage, pw) {
  const dec = b => { try { return safeStorage.decryptString(Buffer.from(b, 'base64')); } catch { return null; } };
  const files = {};
  for (const n of DATEIEN) { const j = lesen(dir, n, safeStorage); if (j != null) files[n] = j; }
  // Dateitresor (1.96): Dateien entschlüsselt nur innerhalb der Umzugsdatei
  if (fs.existsSync(path.join(dir, 'dateitresor', 'index.bin'))) {
    const T = require('./dateitresor').create(dir, { safeStorage }); if (T.fehler()) throw new Error('Der Dateitresor liess sich nicht öffnen');
    files.dateitresor = T.paket();
  }
  // Schlüsselbund-Geheimnisse im Klartext nur innerhalb der verschlüsselten Datei
  if (files['passwoerter.json'] && Array.isArray(files['passwoerter.json'].items)) files['passwoerter.json'] = { ...files['passwoerter.json'], items: files['passwoerter.json'].items.map(i => ({ ...i, pw: dec(i.pw), klar: true })).filter(i => i.pw != null) };
  if (files['profil.json']) { const p = files['profil.json']; files['profil.json'] = { klar: true, a: p.a ? dec(p.a) : null, z: p.z ? dec(p.z) : null }; }
  if (files['mail.json'] && files['mail.json'].pass) files['mail.json'] = { ...files['mail.json'], pass: dec(files['mail.json'].pass) };
  if (files['mail.json'] && Array.isArray(files['mail.json'].konten)) files['mail.json'] = { konten: files['mail.json'].konten.map(k => ({ ...k, pass: k.pass ? dec(k.pass) : null })).filter(k => k.pass != null) };
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.scryptSync(pw, salt, 32, KDF);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([c.update(JSON.stringify({ t: Date.now(), files })), c.final()]);
  return { lumen: 'umzug', v: 1, salt: salt.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64'), anzahl: Object.keys(files).length };
}

function oeffnen(f, pw) {
  if (!f || f.lumen !== 'umzug') throw new Error('keine Umzugsdatei');
  const key = crypto.scryptSync(pw, Buffer.from(f.salt, 'base64'), 32, KDF);
  const dc = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(f.iv, 'base64'));
  dc.setAuthTag(Buffer.from(f.tag, 'base64'));
  return JSON.parse(Buffer.concat([dc.update(Buffer.from(f.data, 'base64')), dc.final()]).toString('utf8'));
}

// Übernehmen: Tagebuch wird zusammengeführt, alles andere ersetzt. Geheimnisse mit dem Schlüsselbund dieses Macs neu verschlüsseln.
function einspielen(dir, safeStorage, inhalt) {
  const enc = s => safeStorage.encryptString(String(s)).toString('base64');
  const files = (inhalt && inhalt.files) || {}; const fertig = [];
  const schreiben = (n, j) => { fs.writeFileSync(path.join(dir, n), JSON.stringify(j), { mode: 0o600 }); fertig.push(n); };
  for (const [n, j] of Object.entries(files)) {
    if (n === 'dateitresor' && j && typeof j === 'object') { // dazunehmen, nichts Vorhandenes ersetzen
      try { require('./dateitresor').create(dir, { safeStorage }).paketEinspielen(j); fertig.push(n); } catch {}
      continue;
    }
    if (!DATEIEN.includes(n) || j == null || typeof j !== 'object') continue;
    if (n === 'tagebuch.json') {
      const cur = lesen(dir, n, safeStorage);
      if (cur && cur.days && Object.keys(cur.days).length) {
        for (const [k, v] of Object.entries(j.days || {})) if (!cur.days[k]) cur.days[k] = v;
        if (!cur.config || !Object.keys(cur.config).length) cur.config = j.config || {};
        cur.milestones = [...new Set([...(cur.milestones || []), ...(j.milestones || [])])];
        if (!cur.plaene && !cur.programm && (j.plaene || j.programm)) { if (j.plaene) cur.plaene = j.plaene; else cur.programm = j.programm; }
        tagebuchDatei.schreiben(path.join(dir, n), cur, safeStorage); fertig.push(n); continue;
      }
      tagebuchDatei.schreiben(path.join(dir, n), j, safeStorage); fertig.push(n); continue;
    }
    if (n === 'haushalt.json') { tagebuchDatei.schreiben(path.join(dir, n), j, safeStorage); fertig.push(n); continue; }
    if (n === 'kontakte.json') { // Verknüpfung mit Apple-Kontakten gilt nur auf dem alten Mac: auf dem neuen neu verknüpfen (Doppelte werden erkannt)
      const k = { ...j, kontakte: (j.kontakte || []).map(({ apple, appleT, syncT, ...x }) => x), apple: { ...(j.apple || {}), an: false, zuletzt: 0, weg: [] } };
      tagebuchDatei.schreiben(path.join(dir, n), k, safeStorage); fertig.push(n); continue;
    }
    if (n === 'passwoerter.json') { schreiben(n, { ...j, items: (j.items || []).filter(i => i.pw != null).map(({ klar, ...i }) => ({ ...i, pw: enc(i.pw) })) }); continue; }
    if (n === 'profil.json') { schreiben(n, { a: j.a ? enc(j.a) : undefined, z: j.z ? enc(j.z) : undefined, u: Date.now() }); continue; }
    if (n === 'mail.json') { schreiben(n, Array.isArray(j.konten) ? { konten: j.konten.map(k => ({ ...k, pass: enc(k.pass) })) } : j.pass ? { ...j, pass: enc(j.pass) } : j); continue; }
    schreiben(n, j);
  }
  return fertig;
}
module.exports = { packen, oeffnen, einspielen, DATEIEN };
