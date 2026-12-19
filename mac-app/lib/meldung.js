// Sofort-Meldungen an die Vertrauensperson (läuft im Wächter, root).
// Kein eigener Server: Der Wächter schickt die Meldung direkt an den Mitteilungsdienst des Handys
// (Apple, Google oder Mozilla) als Web-Push. Der Inhalt ist nach RFC 8291 verschlüsselt, nur der Lumen Begleiter
// auf dem Handy der Vertrauensperson kann ihn lesen. Der Inhalt ist absichtlich klein: Art, Uhrzeit, Gerät,
// nie eine Adresse oder ein Bild.
//
// Kopplung: Der Begleiter erzeugt auf dem Handy selbst ein Schlüsselpaar (VAPID) und ein Mitteilungs-Abo und schickt
// beides als Link (#m=…) an Lumen. Der Link ist mit dem Freigabe-Schlüssel verschlüsselt und so auch beglaubigt:
// Nur ein echter, mit diesem Mac verbundener Begleiter kann ihn erzeugen. Abo und Schlüssel liegen danach nur für
// root lesbar im Systembereich, die App selbst kann sie weder lesen noch ändern.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const KONTAKT = 'mailto:kontakt.lumen@icloud.com';
// Nur bekannte Mitteilungsdienste der Browser (sonst könnte ein Link den Wächter an beliebige Adressen schicken lassen)
const DIENSTE = [/(^|\.)push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];
const MAX_ABOS = 5;
const MIN = 60000, STD = 60 * MIN, TAG = 24 * STD;
// Wie oft dieselbe Art höchstens gemeldet wird (sonst stumpft die Vertrauensperson ab)
const PAUSE = { umgehung: 30 * MIN, sperren: 30 * MIN, hilfe: 2 * MIN, leben: 0, zurueck: 0, test: 0, verbunden: 0 };
const SPERREN_ANZAHL = 3, SPERREN_FENSTER = 10 * MIN;
const LEBEN_AB = 9;               // Lebenszeichen einmal am Tag, sobald der Mac nach 9 Uhr läuft
const WAECHTER_AUS_AB = 3 * MIN;  // so lange darf der Wächter ohne Neustart des Macs fehlen (Updates dauern Sekunden)
const ZURUECK_AB = TAG;           // längere Pause (Mac aus oder im Ruhezustand) melden
const TTL = 7 * 24 * 3600;        // so lange hält der Mitteilungsdienst eine Meldung, wenn das Handy aus ist
const UMGEHUNG = ['geloescht', 'kopie', 'vpn', 'browser', 'proxy', 'pin', 'antrag', 'antragGesendet', 'schutzAus', 'waechterAus'];

const b64u = b => Buffer.from(b).toString('base64url');
const unb64u = s => Buffer.from(String(s || ''), 'base64url');
const hkdf = (salt, ikm, info, len) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, len));

// ---------- Web-Push: Inhalt verschlüsseln (RFC 8291, aes128gcm) ----------
function verschluesseln(klartext, p256dh, auth, fest = {}) {
  const uaPub = unb64u(p256dh), geheim = unb64u(auth);
  if (uaPub.length !== 65 || uaPub[0] !== 4 || geheim.length !== 16) throw new Error('Ungültiges Abo');
  const ecdh = crypto.createECDH('prime256v1');
  if (fest.privat) ecdh.setPrivateKey(unb64u(fest.privat)); else ecdh.generateKeys();
  const asPub = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPub);
  const ikm = hkdf(geheim, shared, Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub]), 32);
  const salt = fest.salt ? unb64u(fest.salt) : crypto.randomBytes(16);
  const cek = hkdf(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdf(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ct = Buffer.concat([c.update(Buffer.concat([Buffer.from(klartext), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPub.length]), asPub, ct]);
}

// ---------- VAPID: der Wächter weist sich beim Mitteilungsdienst mit dem Schlüssel aus dem Begleiter aus ----------
function vapidKopf(endpoint, vapidPub, vapidPriv, jetzt = Date.now()) {
  const pub = unb64u(vapidPub);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error('Ungültiger Schlüssel');
  const key = crypto.createPrivateKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33)), d: String(vapidPriv) } });
  const kopf = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const inhalt = b64u(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(jetzt / 1000) + 12 * 3600, sub: KONTAKT }));
  const sig = crypto.sign('sha256', Buffer.from(kopf + '.' + inhalt), { key, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${kopf}.${inhalt}.${b64u(sig)}, k=${vapidPub}`;
}

function dienstErlaubt(endpoint) {
  try { const u = new URL(endpoint); return u.protocol === 'https:' && !u.port && DIENSTE.some(r => r.test(u.hostname)); } catch { return false; }
}

// Kopplungs-Link aus dem Begleiter öffnen: AES-256-GCM, Schlüssel aus dem Freigabe-Schlüssel abgeleitet
function aboAusLink(blob, freigabeKey) {
  const roh = unb64u(blob);
  if (roh.length < 12 + 16 + 20 || roh.length > 3000) return null;
  const key = hkdf(Buffer.alloc(0), freigabeKey, Buffer.from('lumen-meldung-abo'), 32);
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key, roh.subarray(0, 12));
    d.setAuthTag(roh.subarray(roh.length - 16));
    const o = JSON.parse(Buffer.concat([d.update(roh.subarray(12, roh.length - 16)), d.final()]).toString('utf8'));
    if (!o || typeof o.e !== 'string' || !dienstErlaubt(o.e) || o.e.length > 1000) return null;
    if (unb64u(o.p).length !== 65 || unb64u(o.a).length !== 16 || unb64u(o.vp).length !== 65 || unb64u(o.vd).length !== 32) return null;
    return { e: o.e, p: o.p, a: o.a, vp: o.vp, vd: o.vd, g: String(o.g || '').replace(/[^\p{L}\p{N} .'-]/gu, '').slice(0, 30), t: +o.t || 0 };
  } catch { return null; }
}

// Für den Link im Begleiter (Gegenstück, in Tests und für den Begleiter-Code als Vorlage)
function linkVerschluesseln(obj, freigabeKey) {
  const key = hkdf(Buffer.alloc(0), freigabeKey, Buffer.from('lumen-meldung-abo'), 32), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  return b64u(Buffer.concat([iv, c.update(JSON.stringify(obj)), c.final(), c.getAuthTag()]));
}

// Kennung einer begleiteten Person: der Begleiter rechnet sie aus demselben Freigabe-Schlüssel
const personKennung = key => crypto.createHmac('sha256', key).update('lumen-person').digest('base64url').slice(0, 11);

// Name des Geräts für die Meldung (ohne «.local»)
function geraetName() { return (os.hostname() || 'Mac').replace(/\.local$/i, '').replace(/[-_]+/g, ' ').slice(0, 30); }

function defaultSenden(endpoint, kopf, body) {
  return new Promise(resolve => {
    const u = new URL(endpoint);
    const req = require('https').request({ method: 'POST', hostname: u.hostname, path: u.pathname + u.search, headers: { ...kopf, 'Content-Length': body.length }, timeout: 20000 }, res => {
      res.resume(); res.on('end', () => resolve({ status: res.statusCode }));
    });
    req.on('timeout', () => req.destroy(new Error('Zeitüberschreitung')));
    req.on('error', e => resolve({ status: 0, fehler: e.message }));
    req.end(body);
  });
}

function create(opts = {}) {
  const DIR = opts.dir || '/Library/Application Support/Lumen';
  const FILE = path.join(DIR, 'meldung.json');          // Abos mit Schlüsseln, Warteschlange: nur root
  const STATUS = path.join(DIR, 'meldung-status.json'); // für die App: nur Anzahl, Gerätenamen und Zeiten
  const KEY = path.join(DIR, 'freigabe.key');
  const now = opts.now || (() => Date.now());
  const log = opts.log || (() => {});
  const senden = opts.senden || defaultSenden;
  const uptime = opts.uptime || (() => os.uptime());
  const geraet = opts.geraet || geraetName;
  const privat = opts.privat || (() => {});
  const startAm = now();
  let st = laden(), gesendetGerade = false, letzterTick = 0;

  function laden() {
    let s = null; try { s = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {}
    s = s && typeof s === 'object' ? s : {};
    s.abos = Array.isArray(s.abos) ? s.abos : []; s.schlange = Array.isArray(s.schlange) ? s.schlange : [];
    s.zuletzt ||= {}; s.sperren = Array.isArray(s.sperren) ? s.sperren : [];
    return s;
  }
  function speichern() {
    try {
      fs.writeFileSync(FILE + '.tmp', JSON.stringify(st), { mode: 0o600 }); fs.chmodSync(FILE + '.tmp', 0o600); privat(FILE + '.tmp'); fs.renameSync(FILE + '.tmp', FILE);
      const pub = { abos: st.abos.map(a => ({ id: a.id, g: a.g, seit: a.seit, ok: a.ok || 0, fehler: a.fehler || '' })), letzte: st.letzte || 0, leben: st.leben || '', schlange: st.schlange.length, entfernt: st.entfernt || 0, at: now() };
      fs.writeFileSync(STATUS + '.tmp', JSON.stringify(pub)); fs.chmodSync(STATUS + '.tmp', 0o644); fs.renameSync(STATUS + '.tmp', STATUS);
    } catch (e) { log('meldung speichern', e.message); }
  }
  const schluessel = () => { try { const hex = fs.readFileSync(KEY, 'utf8').trim(); return /^[0-9a-f]{20,}$/i.test(hex) ? Buffer.from(hex, 'hex') : null; } catch { return null; } };
  const tag = (t = now()) => new Date(t).toLocaleDateString('sv-SE');

  // Eine Meldung vormerken und gleich versuchen zu senden
  function melden(t, k = '', d = 0) {
    if (!st.abos.length || !(t in PAUSE)) return false;
    const art = t + ':' + k, jetzt = now();
    if (PAUSE[t] && st.zuletzt[art] && jetzt - st.zuletzt[art] < PAUSE[t]) return false;
    st.zuletzt[art] = jetzt;
    st.schlange.push({ id: crypto.randomBytes(6).toString('hex'), t, k: String(k).slice(0, 20), d: Math.round(+d || 0), z: jetzt, an: st.abos.map(a => a.id) });
    if (st.schlange.length > 100) st.schlange = st.schlange.slice(-100);
    speichern(); abschicken().catch(e => log('meldung', e.message));
    return true;
  }

  let imGang = false, nochmal = false;
  async function abschicken() {
    if (imGang) { nochmal = true; return; } // läuft schon: danach gleich nochmals für neue Meldungen
    if (!st.schlange.length) return; imGang = true; nochmal = false;
    try {
      const jetzt = now();
      st.schlange = st.schlange.filter(m => jetzt - m.z < TTL * 1000); // was eine Woche nicht ankam, verfällt
      for (const m of [...st.schlange]) {
        // p: Kennung der Person (aus dem Freigabe-Schlüssel), damit ein Begleiter für mehrere Personen die Meldung zuordnet
        const key = schluessel(), p = key ? personKennung(key) : '';
        const inhalt = JSON.stringify({ v: 1, t: m.t, k: m.k, d: m.d, z: m.z, g: geraet(), p });
        for (const id of [...m.an]) {
          const a = st.abos.find(x => x.id === id);
          if (!a) { m.an = m.an.filter(x => x !== id); continue; }
          let r;
          try {
            r = await senden(a.e, {
              'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(TTL),
              Urgency: m.t === 'leben' ? 'normal' : 'high', Authorization: vapidKopf(a.e, a.vp, a.vd, now())
            }, verschluesseln(inhalt, a.p, a.a));
          } catch (e) { r = { status: 0, fehler: e.message }; }
          if (r.status >= 200 && r.status < 300) { a.ok = now(); a.fehler = ''; m.an = m.an.filter(x => x !== id); }
          else if (r.status === 404 || r.status === 410) { // Abo gibt es nicht mehr (Mitteilungen abgeschaltet oder Begleiter gelöscht)
            st.abos = st.abos.filter(x => x.id !== id); st.entfernt = now(); m.an = m.an.filter(x => x !== id);
            log('Sofort-Meldung: Abo ungültig, entfernt', a.g);
          } else if (r.status === 0 || r.status === 429 || r.status >= 500) { a.fehler = r.fehler || 'Dienst ' + r.status; } // später nochmals
          else { a.fehler = 'Abgelehnt ' + r.status; m.an = m.an.filter(x => x !== id); log('Sofort-Meldung abgelehnt', r.status); }
        }
        if (!m.an.length) { st.schlange = st.schlange.filter(x => x !== m); st.letzte = now(); }
      }
    } finally { imGang = false; speichern(); }
    if (nochmal) return abschicken();
  }

  // Aufträge aus dem Briefkasten (die App kann nur diese wenigen Dinge bitten)
  function auftrag(job, antworten, pinStimmt) {
    const id = String(job.id || '');
    const antwort = (e, mehr) => { if (/^[0-9a-f]{32}$/.test(id)) antworten(id, e, mehr); };
    switch (job.cmd) {
      case 'sperre': sperre(); return true;
      case 'hilfe': { const ok = melden('hilfe'); antwort(st.abos.length ? (ok ? 'ok' : 'gerade') : 'keinAbo'); return true; }
      case 'meldung-abo': {
        const key = schluessel(); if (!key) { antwort('keinSchluessel'); return true; }
        const a = aboAusLink(job.blob, key); if (!a) { antwort('falsch'); return true; }
        const neu = { id: crypto.randomBytes(6).toString('hex'), ...a, seit: now() };
        const alt = st.abos.find(x => x.e === a.e);
        if (alt) Object.assign(alt, { ...a, fehler: '' });
        else { if (st.abos.length >= MAX_ABOS) st.abos.shift(); st.abos.push(neu); }
        speichern(); melden('verbunden'); antwort('ok', { g: a.g });
        log('Sofort-Meldung: Handy verbunden', a.g);
        return true;
      }
      case 'meldung-test': { const ok = melden('test'); antwort(st.abos.length ? (ok ? 'ok' : 'gerade') : 'keinAbo'); return true; }
      case 'meldung-loeschen': {
        const r = pinStimmt(String(job.pin || '')); if (r !== 'ok') { antwort(r); return true; }
        const welche = String(job.abo || '');
        st.abos = welche === 'alle' ? [] : st.abos.filter(x => x.id !== welche);
        st.schlange.forEach(m => { m.an = m.an.filter(x => st.abos.some(a => a.id === x)); });
        st.schlange = st.schlange.filter(m => m.an.length);
        speichern(); antwort('ok'); log('Sofort-Meldung: Handy entfernt');
        return true;
      }
    }
    return false;
  }

  // Gesperrte Seite: erst mehrere in kurzer Zeit werden gemeldet (eine einzelne passiert oft ohne Absicht)
  function sperre() {
    const jetzt = now();
    st.sperren = st.sperren.filter(t => jetzt - t < SPERREN_FENSTER); st.sperren.push(jetzt);
    if (st.sperren.length >= SPERREN_ANZAHL && melden('sperren', '', st.sperren.length)) st.sperren = [];
    else speichern();
  }

  // Jede Minute: Lebenszeichen, Lücken erkennen, Warteschlange nachschicken
  function tick(settings) {
    const jetzt = now();
    const vorher = st.lebt || 0, gleicherLauf = letzterTick > 0;
    if (vorher && jetzt - vorher > WAECHTER_AUS_AB) {
      const boot = jetzt - uptime() * 1000;
      if (!gleicherLauf && boot < vorher - MIN) melden('umgehung', 'waechterAus', Math.round((jetzt - vorher) / MIN)); // Mac lief, Wächter nicht
      else if (jetzt - vorher >= ZURUECK_AB) melden('zurueck', '', Math.floor((jetzt - vorher) / TAG));             // Mac war aus oder schlief
    }
    letzterTick = jetzt; st.lebt = jetzt;
    const aus = !!(settings && settings.enabled === false);
    if (aus && !st.schutzAus) melden('umgehung', 'schutzAus');
    st.schutzAus = aus;
    if (st.abos.length && st.leben !== tag(jetzt) && new Date(jetzt).getHours() >= LEBEN_AB) { st.leben = tag(jetzt); melden('leben', '', aus ? 0 : 1); }
    speichern();
    if (st.schlange.length) abschicken().catch(e => log('meldung', e.message));
  }

  return { melden, auftrag, sperre, tick, abschicken, get zustand() { return st; }, FILE, STATUS, startAm };
}

module.exports = { create, personKennung, verschluesseln, vapidKopf, aboAusLink, linkVerschluesseln, dienstErlaubt, UMGEHUNG, PAUSE, SPERREN_ANZAHL };
