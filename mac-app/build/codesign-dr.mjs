// Feste «Designated Requirement» für Lumen: identifier "ch.lumen.app" and certificate leaf = H"<sha1 des Zertifikats>".
// Damit bleibt Lumen für macOS nach jedem Update «dieselbe App»: Schlüsselbund (gespeicherte Passwörter, Mail)
// und Freigaben fragen nicht bei jedem Update erneut nach dem Passwort. Aufruf: node codesign-dr.mjs cert.pem out.bin
import fs from 'fs';
import crypto from 'crypto';
const [, , certFile, out] = process.argv;
const der = new crypto.X509Certificate(fs.readFileSync(certFile)).raw;
const h = crypto.createHash('sha1').update(der).digest();
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; };
const data = b => Buffer.concat([u32(b.length), b, Buffer.alloc((4 - b.length % 4) % 4)]);
const expr = Buffer.concat([u32(6), u32(2), data(Buffer.from('ch.lumen.app')), u32(4), u32(0), data(h)]);
fs.writeFileSync(out, Buffer.concat([u32(0xfade0c00), u32(12 + expr.length), u32(1), expr]));
console.log('DR: certificate leaf = H"' + h.toString('hex') + '"');
