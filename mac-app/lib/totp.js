// Freigabe-Codes aus der Ferne (TOTP nach RFC 6238, 30 s, 6 Stellen, SHA-1 – wie Apple Passwörter / Google Authenticator).
// Der Schlüssel liegt nur root-lesbar im Systemordner. Der Wächter schreibt alle paar Sekunden nur
// langsame Hashes der gerade gültigen Codes in eine lesbare Datei; Lumen prüft eingegebene Codes dagegen.
const crypto = require('crypto');
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32(buf) {
  let bits = 0, val = 0, out = '';
  for (const b of buf) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
function code(secret, w) {
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(w));
  const h = crypto.createHmac('sha1', secret).update(msg).digest();
  const o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
const windowNow = (t = Date.now()) => Math.floor(t / 30000);
const KDF = { N: 1 << 14, r: 8, p: 1 };
const hashCode = (c, salt, w) => crypto.scryptSync(String(c), salt + ':' + w, 32, KDF).toString('base64');
module.exports = { base32, code, windowNow, hashCode };
