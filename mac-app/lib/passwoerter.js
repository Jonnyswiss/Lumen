// Eigener Passwortspeicher: Passwörter werden verschlüsselt (am Mac mit lib/tresor.js, unter Windows mit safeStorage/DPAPI).
// Die Datei enthält nie ein Passwort im Klartext. Fremde Seiten bekommen nur Passwörter ihrer eigenen Adresse.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const GETEILT = new Set(['github.io', 'gitlab.io', 'blogspot.com', 'wordpress.com', 'netlify.app', 'vercel.app', 'pages.dev', 'workers.dev', 'herokuapp.com',
  'web.app', 'firebaseapp.com', 'appspot.com', 'azurewebsites.net', 'cloudfront.net', 'amazonaws.com', 'glitch.me', 'repl.co', 'onrender.com',
  'fly.dev', 'surge.sh', 'neocities.org', 'wixsite.com', 'weebly.com', 'jimdofree.com', 'tumblr.com', 'substack.com', 'ngrok.io', 'ngrok-free.app']);
function baseDomain(host) {
  host = String(host || '').toLowerCase().replace(/^www\./, '');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || !host.includes('.')) return host;
  const p = host.split('.');
  const two = p.slice(-2).join('.');
  // Gemeinsame Adressen, unter denen jeder eigene Seiten anlegen kann: jede Unterseite gilt als eigene Seite
  if (p.length > 2 && GETEILT.has(two)) return p.slice(-3).join('.');
  // co.uk, com.au, admin.ch bleiben einfach: bei kurzen Endungen drei Teile nehmen
  if (p.length > 2 && p[p.length - 1].length === 2 && ['co', 'com', 'org', 'net', 'ac', 'gov', 'edu'].includes(p[p.length - 2])) return p.slice(-3).join('.');
  return two;
}
function hostOf(url) { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.hostname.toLowerCase().replace(/^www\./, '') : ''; } catch { return ''; } }

function create(dir, safeStorage) {
  const file = path.join(dir, 'passwoerter.json');
  let db = null;
  const load = () => {
    if (db) return db;
    try { db = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { db = {}; }
    if (!Array.isArray(db.items)) db.items = [];
    if (!Array.isArray(db.never)) db.never = [];
    return db;
  };
  const save = () => { try { fs.writeFileSync(file, JSON.stringify(db), { mode: 0o600 }); } catch {} };
  const enc = pw => safeStorage.encryptString(String(pw)).toString('base64');
  const dec = b => { try { return safeStorage.decryptString(Buffer.from(b, 'base64')); } catch { return null; } };
  const pub = i => ({ id: i.id, host: i.host, user: i.user, notiz: i.notiz || '', t: i.t, u: i.u || i.t });
  const api = {
    available: () => { try { return safeStorage.isEncryptionAvailable(); } catch { return false; } },
    list: () => load().items.map(pub).sort((a, b) => a.host.localeCompare(b.host) || a.user.localeCompare(b.user)),
    forHost(host) { const b = baseDomain(host); return load().items.filter(i => baseDomain(i.host) === b).map(i => ({ id: i.id, user: i.user })); },
    get(id) { const i = load().items.find(x => x.id === id); return i ? dec(i.pw) : null; },
    getForHost(id, host) { const i = load().items.find(x => x.id === id); return i && baseDomain(i.host) === baseDomain(host) ? dec(i.pw) : null; },
    state(host, user, pw) {
      const d = load(), b = baseDomain(host);
      if (d.never.includes(b)) return 'never';
      const i = d.items.find(x => baseDomain(x.host) === b && x.user === user);
      if (!i) return 'new';
      return dec(i.pw) === pw ? 'same' : 'changed';
    },
    put({ host, user, pw, notiz }) {
      host = String(host || '').toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
      user = String(user || '').slice(0, 200); pw = String(pw || '');
      if (!host || !pw || pw.length > 1000 || !api.available()) return null;
      const d = load(), b = baseDomain(host), now = Date.now();
      let i = d.items.find(x => baseDomain(x.host) === b && x.user === user);
      if (i) { i.pw = enc(pw); i.u = now; if (notiz != null) i.notiz = String(notiz).slice(0, 1000); }
      else { i = { id: crypto.randomBytes(6).toString('hex'), host, user, pw: enc(pw), notiz: String(notiz || '').slice(0, 1000), t: now }; d.items.push(i); }
      d.never = d.never.filter(n => n !== b);
      save(); return pub(i);
    },
    edit(id, { user, pw, notiz, host }) {
      const i = load().items.find(x => x.id === id); if (!i) return null;
      if (user != null) i.user = String(user).slice(0, 200);
      if (host) i.host = String(host).toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
      if (pw) i.pw = enc(pw);
      if (notiz != null) i.notiz = String(notiz).slice(0, 1000);
      i.u = Date.now(); save(); return pub(i);
    },
    // IDs der Anmeldungen, deren Passwort auch bei einer anderen Anmeldung steht (nur Vergleich im Speicher)
    mehrfach() {
      const nach = new Map();
      for (const i of load().items) { const pw = dec(i.pw); if (pw == null) continue; const h = crypto.createHash('sha256').update(pw).digest('hex'); nach.set(h, (nach.get(h) || []).concat(i.id)); }
      return [...nach.values()].filter(v => v.length > 1).flat();
    },
    remove(id) { const d = load(); d.items = d.items.filter(x => x.id !== id); save(); return true; },
    never(host) { const d = load(), b = baseDomain(host); if (!d.never.includes(b)) d.never.push(b); save(); return true; },
    importCsv(text) {
      const rows = parseCsv(String(text || ''));
      if (rows.length < 2) return { ok: false, n: 0 };
      const h = rows[0].map(x => x.trim().toLowerCase());
      const col = (...names) => h.findIndex(x => names.includes(x));
      const cU = col('url', 'website', 'login_uri'), cN = col('username', 'login_username', 'benutzername'), cP = col('password', 'login_password', 'passwort'),
        cT = col('notes', 'note', 'notizen'), cTi = col('title', 'name');
      if (cP < 0 || (cU < 0 && cTi < 0)) return { ok: false, n: 0, error: 'Unbekanntes Format' };
      let n = 0;
      for (const r of rows.slice(1)) {
        const url = (cU >= 0 && r[cU]) || (cTi >= 0 && r[cTi]) || '';
        const host = hostOf(/^https?:/.test(url) ? url : 'https://' + url) || '';
        if (!host || !r[cP]) continue;
        if (api.put({ host, user: cN >= 0 ? r[cN] : '', pw: r[cP], notiz: cT >= 0 ? r[cT] : '' })) n++;
      }
      return { ok: true, n };
    }
  };
  return api;
}
function parseCsv(t) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => x !== ''));
}
function generate() {
  const a = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const part = () => Array.from(crypto.randomBytes(6), b => a[b % a.length]).join('');
  return [part(), part(), part()].join('-');
}
module.exports = { create, baseDomain, hostOf, generate, parseCsv };
