// Lumen Begleiter: kleine Web-App für das Handy der Vertrauensperson (Ordner begleiter/ im Repository,
// veröffentlicht auf GitHub Pages). Es gibt keinen Server: Daten reisen nur im #-Teil von Links, die Jonathan
// und die Vertrauensperson sich selbst schicken. Der #-Teil wird nie an eine Webseite gesendet.
// Diese Datei enthält die Teile, die Lumen (App und Wächter) und der Begleiter gleich rechnen müssen.
const crypto = require('crypto');

// Neue Adresse seit dem Umzug zur Organisation «Lumen App» (19.12.2026). Die Startseite der Website leitet
// Begleiter-Links (#k=, #a=, …) an /begleiter/ weiter; so funktionieren die Links mit und ohne Website.
const BASE = 'https://lumenapp-ch.github.io/Lumen/';

// 6-stelliger Code aus einem Text (wie TOTP, nur mit Text statt Zeitfenster)
function code(key, text) {
  const h = crypto.createHmac('sha1', key).update(String(text)).digest();
  const o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, '0');
}
// Antwort-Code für eine Anfrage: gilt nur für diese Anfrage, dieses Ziel und diese Dauer
const anfrageText = (id, ziel, dauer) => `lumen-anfrage|${id}|${ziel}|${dauer}`;
const DAUERN = ['stunde', 'immer'];
function anfrageCode(key, id, ziel, dauer) { return code(key, anfrageText(id, ziel, dauer)); }

// Siegel für den Wochenbericht (der Wächter rechnet es, der Begleiter prüft es)
function siegel(key, payload) { return crypto.createHmac('sha256', key).update('lumen-bericht|' + payload).digest('base64url').slice(0, 22); }

const enc = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
function dec(s) { try { return JSON.parse(Buffer.from(String(s), 'base64url').toString('utf8')); } catch { return null; } }
const link = (art, wert) => `${BASE}#${art}=${wert}`;

// Ermutigung aus einem geöffneten Link lesen (nur Text, kurz)
function ermutigungAus(url) {
  if (!String(url).startsWith(BASE)) return null;
  const m = /#e=([A-Za-z0-9_-]{4,3000})/.exec(url);
  const o = m && dec(m[1]);
  if (!o || typeof o.t !== 'string' || !o.t.trim()) return null;
  return { t: o.t.trim().slice(0, 600), v: typeof o.v === 'string' ? o.v.slice(0, 40) : '', d: Number(o.d) || Date.now() };
}

module.exports = { BASE, code, anfrageCode, anfrageText, DAUERN, siegel, enc, dec, link, ermutigungAus };
