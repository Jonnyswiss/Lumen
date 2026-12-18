// Mail-Zugang (IMAP lesen, SMTP senden), mehrere Konten. Wird mit esbuild nach lib/mail-bundle.js gebündelt.
// Verbindungen bleiben einige Minuten offen und werden wiederverwendet: so erscheint die Liste viel schneller.
const { ImapFlow } = require('imapflow');
const nodemailer = require('nodemailer');
const { simpleParser } = require('mailparser');

function client(a, user) {
  return new ImapFlow({ host: a.imapHost, port: a.imapPort || 993, secure: true, auth: { user: user || a.imapUser || a.user, pass: a.pass }, logger: false, socketTimeout: 90000 });
}
const authFehler = e => !!(e && (e.authenticationFailed || /AUTHENTICATIONFAILED|authentication failed|invalid credentials|login failed|\b535\b/i.test(String(e.responseText || e.response || e.message || ''))));
const stufe = (e, s) => { try { e.stufe = s; } catch {} return e; };

// ---- Verbindungen je Konto (Schlüssel: id) ----
const pool = new Map(); // id -> { c, zuletzt, warte }
function schliessen(id) { const p = pool.get(id); pool.delete(id); if (p && p.c) { try { p.c.logout().catch(() => {}); } catch {} } }
async function verbindung(a) {
  const key = a.id || a.user;
  const p = pool.get(key);
  if (p && p.c && p.c.usable) { p.zuletzt = Date.now(); return p.c; }
  if (p && p.warte) return p.warte;
  const c = client(a);
  const eintrag = { c: null, zuletzt: Date.now(), warte: null };
  eintrag.warte = c.connect().then(() => { eintrag.c = c; eintrag.warte = null; return c; }, e => { pool.delete(key); throw e; });
  c.on('close', () => { if (pool.get(key) === eintrag) pool.delete(key); });
  c.on('error', () => {});
  pool.set(key, eintrag);
  return eintrag.warte;
}
setInterval(() => { for (const [id, p] of pool) if (p.c && Date.now() - p.zuletzt > 5 * 60000) schliessen(id); }, 60000).unref();
async function mitOrdner(a, folder, fn) {
  let c;
  try { c = await verbindung(a); } catch (e) { throw stufe(e, 'imap'); }
  let lock;
  try { lock = await c.getMailboxLock(folder || 'INBOX'); }
  catch (e) { if (!c.usable) { schliessen(a.id || a.user); c = await verbindung(a); lock = await c.getMailboxLock(folder || 'INBOX'); } else throw e; }
  try { return await fn(c); } finally { lock.release(); }
}

async function folders(a) {
  const c = await verbindung(a);
  const l = await c.list();
  return l.map(f => ({ path: f.path, name: f.name, special: f.specialUse || '' }));
}
// Sondernamen (Gesendet, Papierkorb) je Konto merken
const sonder = new Map();
async function ordnerFuer(a, art) {
  if (art === 'INBOX' || !art) return 'INBOX';
  const key = a.id || a.user;
  if (!sonder.has(key)) {
    const l = await folders(a), m = {};
    for (const f of l) { if (f.special === '\\Sent') m.sent = f.path; if (f.special === '\\Trash') m.trash = f.path; if (f.special === '\\Junk') m.junk = f.path; }
    if (!m.sent) { const f = l.find(f => /^(sent|gesendet|sent messages|sent items|gesendete objekte)$/i.test(f.name)); if (f) m.sent = f.path; }
    if (!m.trash) { const f = l.find(f => /^(trash|papierkorb|deleted messages|deleted items|gelöschte objekte)$/i.test(f.name)); if (f) m.trash = f.path; }
    sonder.set(key, m);
  }
  return sonder.get(key)[art] || null;
}

const werbungAus = h => /list-unsubscribe:|precedence:\s*(bulk|list)|list-id:/.test(h);
const spamAus = h => /x-spam-flag:\s*yes|x-spam-status:\s*yes/.test(h);
// Erste Textzeilen für die Vorschau: aus den ersten 6 KB der Mail
async function vorschau(buf) {
  try {
    const p = await simpleParser(buf, { skipHtmlToText: false, skipImageLinks: true, skipTextLinks: true });
    let t = p.text || (p.html ? String(p.html).replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ') : '');
    t = t.replace(/\s+/g, ' ').trim();
    return /^[A-Za-z0-9+/=]{60,}/.test(t) ? '' : t.slice(0, 160);
  } catch { return ''; }
}
async function list(a, folder, limit = 60) {
  return mitOrdner(a, folder, async c => {
    const total = c.mailbox.exists; if (!total) return [];
    const from = Math.max(1, total - limit + 1), out = [];
    for await (const m of c.fetch(`${from}:*`, { uid: true, envelope: true, flags: true, headers: ['list-unsubscribe', 'precedence', 'list-id', 'x-spam-flag', 'x-spam-status'], source: { start: 0, maxLength: 6144 } })) {
      const h = m.headers ? m.headers.toString('utf8').toLowerCase() : '';
      out.push({ uid: m.uid, subject: m.envelope.subject || '', from: (m.envelope.from || [])[0] || {}, to: ((m.envelope.to || [])[0] || {}).address || '', date: m.envelope.date, seen: m.flags.has('\\Seen'),
        werbung: werbungAus(h), spam: spamAus(h), quelle: m.source });
    }
    for (const m of out) { m.vorschau = m.quelle ? await vorschau(m.quelle) : ''; delete m.quelle; }
    return out.reverse();
  });
}
async function get(a, folder, uid) {
  return mitOrdner(a, folder, async c => {
    const m = await c.fetchOne(String(uid), { source: true }, { uid: true });
    if (!m) return null;
    try { await c.messageFlagsAdd(String(uid), ['\\Seen'], { uid: true }); } catch {}
    const p = await simpleParser(m.source);
    return { subject: p.subject || '', from: p.from ? p.from.text : '', fromAddr: p.from && p.from.value && p.from.value[0] ? p.from.value[0].address || '' : '', to: p.to ? p.to.text : '', date: p.date, html: p.html || '', text: p.text || '',
      messageId: p.messageId || '', references: p.references || [],
      attachments: (p.attachments || []).map(x => ({ cid: x.cid || '', type: x.contentType, name: x.filename || '', size: x.size, data: /^image\//.test(x.contentType) && x.size < 4e6 ? x.content.toString('base64') : null })) };
  });
}
// Prüft Eingang (IMAP) und Ausgang (SMTP). iCloud will beim Eingang laut Apple oft nur den Namen vor dem @
// (z. B. «anna» statt «anna@icloud.com»), beim Ausgang die ganze Adresse. Darum beide Varianten probieren.
async function test(a) {
  const namen = [a.user];
  const [lokal, domain] = String(a.user).split('@');
  if (/^(icloud|me|mac)\.com$/i.test(domain || '') && lokal) namen.push(lokal);
  let imapUser = null, letzter = null;
  for (const n of namen) {
    const c = client(a, n);
    try { await c.connect(); imapUser = n; try { await c.logout(); } catch {} break; }
    catch (e) { letzter = e; try { c.close(); } catch {} if (!authFehler(e)) throw stufe(e, 'imap'); }
  }
  if (!imapUser) throw stufe(letzter || new Error('Anmeldung fehlgeschlagen'), 'imap');
  const t = nodemailer.createTransport({ host: a.smtpHost, port: a.smtpPort || 587, secure: (a.smtpPort || 587) === 465, auth: { user: a.user, pass: a.pass }, connectionTimeout: 30000 });
  try { await t.verify(); } catch (e) { throw stufe(e, 'smtp'); }
  return { imapUser };
}
// Ungelesene Mails im Posteingang (für Zähler und Mitteilungen): nur Kopfzeilen, höchstens 40
async function ungelesen(a) {
  return mitOrdner(a, 'INBOX', async c => {
    const uids = (await c.search({ seen: false }, { uid: true })) || [];
    const neu = uids.slice(-40), out = [];
    if (neu.length) for await (const m of c.fetch(neu.join(','), { uid: true, envelope: true, headers: ['list-unsubscribe', 'precedence', 'list-id', 'x-spam-flag', 'x-spam-status'] }, { uid: true })) {
      const h = m.headers ? m.headers.toString('utf8').toLowerCase() : '';
      out.push({ uid: m.uid, subject: m.envelope.subject || '', from: (m.envelope.from || [])[0] || {}, date: m.envelope.date, werbung: werbungAus(h) || spamAus(h) });
    }
    return { total: uids.length, list: out };
  });
}
async function loeschen(a, folder, uid) {
  const papierkorb = await ordnerFuer(a, 'trash').catch(() => null);
  return mitOrdner(a, folder, async c => {
    if (papierkorb && papierkorb !== (folder || 'INBOX')) await c.messageMove(String(uid), papierkorb, { uid: true });
    else await c.messageFlagsAdd(String(uid), ['\\Deleted'], { uid: true });
    return true;
  });
}
async function send(a, m) {
  const t = nodemailer.createTransport({ host: a.smtpHost, port: a.smtpPort || 587, secure: (a.smtpPort || 587) === 465, auth: { user: a.user, pass: a.pass } });
  const von = m.von || a.user;
  const r = await t.sendMail({ from: a.name ? `"${a.name.replace(/"/g, '')}" <${von}>` : von, to: m.to, subject: m.subject, text: m.text, inReplyTo: m.inReplyTo || undefined, references: m.references || undefined });
  return r;
}
module.exports = { folders, list, get, test, send, ungelesen, loeschen, ordnerFuer, schliessen };
