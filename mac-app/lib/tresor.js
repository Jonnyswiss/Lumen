// Eigener Ersatz für Electron safeStorage auf dem Mac, ohne Schlüsselbund-Abfrage nach Updates.
//
// Warum: macOS merkt sich im Schlüsselbund, welche App einen Eintrag angelegt hat. Ohne Apple-Entwicklerkonto
// (Team-ID) ist das der Code-Hash der App, und der ändert sich mit jedem Update. Darum fragte macOS nach
// jedem Update nach dem Mac-Passwort («Lumen möchte auf den Schlüssel „Lumen Safe Storage“ zugreifen»),
// auch mit fester Code-Signatur.
//
// Lösung: Lumen holt das Geheimnis des Eintrags «Lumen Safe Storage» ein letztes Mal aus dem Schlüsselbund
// und legt es in einer nur für dich lesbaren Datei im Lumen-Ordner ab. Ver- und Entschlüsselt wird danach
// genau wie bisher (gleiches Format «v10», AES-128-CBC, Schlüssel per PBKDF2 wie in Chromium), nur ohne
// Schlüsselbund. Alle bisher gespeicherten Daten bleiben lesbar, nichts muss umgeschrieben werden.
// Neue Installationen bekommen ein neues Zufallsgeheimnis und berühren den Schlüsselbund nie.
//
// Gleiche Schnittstelle wie safeStorage: isEncryptionAvailable(), encryptString(s) → Buffer, decryptString(buf) → String.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const PREFIX = Buffer.from('v10');
const SALT = Buffer.from('saltysalt');
const IV = Buffer.alloc(16, ' ');

function schluesselAus(pw) { return crypto.pbkdf2Sync(Buffer.from(pw, 'utf8'), SALT, 1003, 16, 'sha1'); }

function encryptMit(key, s) {
  const c = crypto.createCipheriv('aes-128-cbc', key, IV);
  return Buffer.concat([PREFIX, c.update(Buffer.from(String(s), 'utf8')), c.final()]);
}
function decryptMit(key, buf) {
  buf = Buffer.from(buf);
  // Wie Chromium: ohne Präfix ist der Wert nicht verschlüsselt
  if (buf.length < 3 || !buf.subarray(0, 3).equals(PREFIX)) return buf.toString('utf8');
  const d = crypto.createDecipheriv('aes-128-cbc', key, IV);
  return Buffer.concat([d.update(buf.subarray(3)), d.final()]).toString('utf8');
}

// Standard-Aufruf an /usr/bin/security. Eigene Funktion, damit sich der Ablauf ohne Mac testen lässt.
function securityAufruf(args, timeout) {
  const r = spawnSync('/usr/bin/security', args, { encoding: 'utf8', timeout });
  return { code: r.error ? -1 : r.status, out: (r.stdout || '').trim() };
}

function create(dir, { name = 'Lumen', fallback = null, security = securityAufruf, platform = process.platform } = {}) {
  const datei = path.join(dir, '.tresor-schluessel');
  const dienst = name + ' Safe Storage';
  let key = null, aufAlt = false;

  function lesen() {
    try { const j = JSON.parse(fs.readFileSync(datei, 'utf8')); if (j && typeof j.pw === 'string' && j.pw) return j.pw; } catch {}
    return null;
  }
  function speichern(pw, herkunft) {
    fs.mkdirSync(dir, { recursive: true });
    const tmp = datei + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify({ v: 1, pw, herkunft, seit: new Date().toISOString() }), { mode: 0o600 });
    fs.renameSync(tmp, datei);
    try { fs.chmodSync(datei, 0o600); } catch {}
  }

  function laden() {
    if (key || aufAlt) return;
    let pw = lesen();
    if (!pw && platform === 'darwin') {
      // Gibt es den alten Schlüsselbund-Eintrag? (Nur Merkmale, ohne Geheimnis: keine Abfrage.)
      const da = security(['find-generic-password', '-s', dienst], 10000).code === 0;
      if (da) {
        // Ein letztes Mal: das Geheimnis holen. macOS fragt dabei einmal nach dem Passwort.
        const r = security(['find-generic-password', '-s', dienst, '-w'], 180000);
        if (r.code === 0 && r.out) { pw = r.out; speichern(pw, 'schluesselbund'); }
        else {
          // Abgelehnt oder Zeitüberschreitung: nichts überschreiben (sonst wären alte Daten verloren),
          // für diese Sitzung wie bisher über den Schlüsselbund arbeiten, beim nächsten Start erneut versuchen.
          if (fallback) { aufAlt = true; return; }
          return;
        }
      }
    }
    if (!pw) { pw = crypto.randomBytes(16).toString('base64'); speichern(pw, 'neu'); }
    key = schluesselAus(pw);
  }

  return {
    isEncryptionAvailable() {
      try { laden(); } catch { return false; }
      if (aufAlt) { try { return fallback.isEncryptionAvailable(); } catch { return false; } }
      return !!key;
    },
    encryptString(s) {
      laden();
      if (aufAlt) return fallback.encryptString(s);
      if (!key) throw new Error('Verschlüsselung nicht verfügbar');
      return encryptMit(key, s);
    },
    decryptString(buf) {
      laden();
      if (aufAlt) return fallback.decryptString(buf);
      if (!key) throw new Error('Verschlüsselung nicht verfügbar');
      return decryptMit(key, buf);
    },
    // Für Tests und Anzeige
    _datei: datei,
    _quelle: () => (aufAlt ? 'schluesselbund' : key ? 'datei' : 'keine')
  };
}

module.exports = { create, encryptMit, decryptMit, schluesselAus };
