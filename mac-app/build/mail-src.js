// Mail-Zugang (IMAP lesen, SMTP senden). Wird mit esbuild nach lib/mail-bundle.js gebündelt.
const { ImapFlow } = require('imapflow');
const nodemailer = require('nodemailer');
const { simpleParser } = require('mailparser');

function client(a, user) {
  return new ImapFlow({ host: a.imapHost, port: a.imapPort || 993, secure: true, auth: { user: user || a.imapUser || a.user, pass: a.pass }, logger: false, socketTimeout: 60000 });
}
const authFehler = e => !!(e && (e.authenticationFailed || /AUTHENTICATIONFAILED|authentication failed|invalid credentials|login failed|\b535\b/i.test(String(e.responseText || e.response || e.message || ''))));
const stufe = (e, s) => { try { e.stufe = s; } catch {} return e; };
async function withBox(a, folder, fn) {
  const c = client(a); await c.connect();
  try { const lock = await c.getMailboxLock(folder || 'INBOX'); try { return await fn(c); } finally { lock.release(); } }
  finally { try { await c.logout(); } catch {} }
}
async function folders(a) {
  const c = client(a); await c.connect();
  try { const l = await c.list(); return l.map(f => ({ path: f.path, name: f.name, special: f.specialUse || '' })); }
  finally { try { await c.logout(); } catch {} }
}
async function list(a, folder, limit = 60) {
  return withBox(a, folder, async c => {
    const total = c.mailbox.exists; if (!total) return [];
    const from = Math.max(1, total - limit + 1), out = [];
    for await (const m of c.fetch(`${from}:*`, { uid: true, envelope: true, flags: true, headers: ['list-unsubscribe', 'precedence', 'list-id', 'x-spam-flag', 'x-spam-status', 'auto-submitted'], bodyStructure: false })) {
      const h = m.headers ? m.headers.toString('utf8').toLowerCase() : '';
      out.push({ uid: m.uid, subject: m.envelope.subject || '', from: (m.envelope.from || [])[0] || {}, date: m.envelope.date, seen: m.flags.has('\\Seen'),
        werbung: /list-unsubscribe:|precedence:\s*(bulk|list)|list-id:/.test(h), spam: /x-spam-flag:\s*yes|x-spam-status:\s*yes/.test(h) });
    }
    return out.reverse();
  });
}
async function get(a, folder, uid) {
  return withBox(a, folder, async c => {
    const m = await c.fetchOne(String(uid), { source: true }, { uid: true });
    if (!m) return null;
    try { await c.messageFlagsAdd(String(uid), ['\\Seen'], { uid: true }); } catch {}
    const p = await simpleParser(m.source);
    return { subject: p.subject || '', from: p.from ? p.from.text : '', to: p.to ? p.to.text : '', date: p.date, html: p.html || '', text: p.text || '',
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
  return withBox(a, 'INBOX', async c => {
    const uids = (await c.search({ seen: false }, { uid: true })) || [];
    const neu = uids.slice(-40), out = [];
    if (neu.length) for await (const m of c.fetch(neu.join(','), { uid: true, envelope: true, headers: ['list-unsubscribe', 'precedence', 'list-id', 'x-spam-flag', 'x-spam-status'] }, { uid: true })) {
      const h = m.headers ? m.headers.toString('utf8').toLowerCase() : '';
      out.push({ uid: m.uid, subject: m.envelope.subject || '', from: (m.envelope.from || [])[0] || {}, date: m.envelope.date,
        werbung: /list-unsubscribe:|precedence:\s*(bulk|list)|list-id:/.test(h) || /x-spam-flag:\s*yes|x-spam-status:\s*yes/.test(h) });
    }
    return { total: uids.length, list: out };
  });
}
async function loeschen(a, folder, uid) {
  return withBox(a, folder, async c => {
    const l = await c.list(); const papierkorb = l.find(f => f.specialUse === '\\Trash');
    if (papierkorb && papierkorb.path !== (folder || 'INBOX')) await c.messageMove(String(uid), papierkorb.path, { uid: true });
    else await c.messageFlagsAdd(String(uid), ['\\Deleted'], { uid: true });
    return true;
  });
}
async function send(a, m) {
  const t = nodemailer.createTransport({ host: a.smtpHost, port: a.smtpPort || 587, secure: (a.smtpPort || 587) === 465, auth: { user: a.user, pass: a.pass } });
  return t.sendMail({ from: a.name ? `"${a.name.replace(/"/g, '')}" <${a.user}>` : a.user, to: m.to, subject: m.subject, text: m.text, inReplyTo: m.inReplyTo || undefined, references: m.references || undefined });
}
module.exports = { folders, list, get, test, send, ungelesen, loeschen };
