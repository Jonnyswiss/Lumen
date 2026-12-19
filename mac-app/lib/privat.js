// Touch ID und eigener Code für die privaten Bereiche (ab 1.87, 18.12.)
// Schützt nur die eigenen Daten der Person (Tagebuch, Notizen, Passwörter …) vor Blicken anderer am Mac.
// Ersetzt NIE das Passwort oder die Freigabe-Codes der Vertrauensperson: Schutz und Filter bleiben davon unberührt.
// opt.nurMitCode (Windows, ohne Touch ID): ohne eigenen Code bleibt alles offen, damit sich niemand aussperrt.
// Der eigene Code liegt nur als scrypt-Prüfwert in privat.json, der Fingerabdruck bleibt im Mac (Lumen sieht ihn nie).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BEREICHE = [
  ['tagebuch', 'Tagebuch'], ['notizen', 'Notizen'], ['haushalt', 'Haushaltsbuch'], ['aufgaben', 'Aufgaben'], ['passwoerter', 'Passwörter'],
  ['profil', 'Mein Profil'], ['kalender', 'Kalender'], ['mail', 'Mail'], ['statistik', 'Meine Statistik'], ['verlauf', 'Verlauf'], ['sicherung', 'Umzug und Sicherung']
];
const NAMEN = new Map(BEREICHE);
// Immer geschützt, nicht abwählbar (Wunsch 19.12.): gespeicherte Passwörter
const FEST = ['passwoerter'];
const KDF = { N: 16384, r: 8, p: 1 };
const LEERLAUF = 5 * 60; // Sekunden ohne Benutzung, dann wieder zu
const MAX_FEHLER = 5, SPERRE_MS = 5 * 60000;

function create(dir, opt = {}) {
  const file = path.join(dir, 'privat.json');
  const jetzt = opt.jetzt || Date.now;
  let db = null, offen = false, fehler = [];
  const load = () => {
    if (db) return db;
    try { db = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { db = {}; }
    if (typeof db.an !== 'boolean') db.an = true;
    if (!db.bereiche || typeof db.bereiche !== 'object') db.bereiche = {};
    for (const [k] of BEREICHE) if (typeof db.bereiche[k] !== 'boolean') db.bereiche[k] = true;
    return db;
  };
  const save = () => { try { fs.writeFileSync(file, JSON.stringify(db), { mode: 0o600 }); } catch {} };
  const hash = (code, salt) => crypto.scryptSync(String(code), salt, 32, KDF).toString('base64');

  return {
    BEREICHE,
    titel: name => name === 'touchid' ? 'Touch ID und Code' : NAMEN.get(name) || 'Privat',
    // Gilt dieser Bereich als privat (Sperre eingeschaltet)?
    geschuetzt(name) { const d = load(); if (opt.nurMitCode && !d.code) return false; if (name === 'touchid') return d.an; if (FEST.includes(name)) return true; return d.an && NAMEN.has(name) && d.bereiche[name] !== false; },
    istOffen: () => offen,
    gesperrt(name) { return this.geschuetzt(name) && !offen; },
    oeffnen() { offen = true; fehler = []; },
    schliessen() { offen = false; },
    leerlaufGrenze: LEERLAUF,
    // Einstellungen (nur für die Seite «Touch ID und Code»)
    einst() { const d = load(); return { an: d.an, bereiche: BEREICHE.map(([k, t]) => ({ k, t, an: FEST.includes(k) || d.bereiche[k] !== false, fest: FEST.includes(k) })), hatCode: !!d.code, gewaehlt: !!d.gewaehlt }; },
    setzen(arg) {
      const d = load();
      if (arg && typeof arg.an === 'boolean') d.an = arg.an;
      if (arg && NAMEN.has(arg.k) && !FEST.includes(arg.k) && typeof arg.wert === 'boolean') d.bereiche[arg.k] = arg.wert;
      save(); return this.einst();
    },
    // Auswahl bei der Einrichtung: genau diese Bereiche schützen (Passwörter immer)
    wahl(liste) {
      const d = load(), l = Array.isArray(liste) ? liste : [];
      for (const [k] of BEREICHE) d.bereiche[k] = FEST.includes(k) || l.includes(k);
      d.an = true; d.gewaehlt = true; save(); return this.einst();
    },
    hatCode: () => !!load().code,
    codeSetzen(code) {
      if (!/^\d{6}$/.test(String(code || ''))) return false;
      const d = load(), salt = crypto.randomBytes(16).toString('base64');
      d.code = { salt, hash: hash(code, salt) }; save(); return true;
    },
    codeLoeschen() { const d = load(); delete d.code; save(); },
    // Prüft den eigenen Code; nach 5 Fehlern 5 Minuten Pause
    codePruefen(code) {
      const d = load(), t = jetzt();
      fehler = fehler.filter(x => t - x < SPERRE_MS);
      if (fehler.length >= MAX_FEHLER) return { ok: false, pause: Math.ceil((SPERRE_MS - (t - fehler[0])) / 60000) };
      if (!d.code || !/^\d{6}$/.test(String(code || ''))) { fehler.push(t); return { ok: false }; }
      const a = Buffer.from(hash(code, d.code.salt), 'base64'), b = Buffer.from(d.code.hash, 'base64');
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) { this.oeffnen(); return { ok: true }; }
      fehler.push(t); return { ok: false, rest: MAX_FEHLER - fehler.length };
    },
    fehlerZaehlen() { fehler.push(jetzt()); },
    pausiert() { const t = jetzt(); fehler = fehler.filter(x => t - x < SPERRE_MS); return fehler.length >= MAX_FEHLER; }
  };
}

// Name der Lumen-Seite aus einer Adresse (lumen://app/notizen.html#x -> notizen)
function seiteVon(url) { const m = /^lumen:\/\/app\/([a-z0-9-]+)\.html/.exec(String(url || '')); return m ? m[1] : ''; }

module.exports = { create, seiteVon, BEREICHE, FEST };
