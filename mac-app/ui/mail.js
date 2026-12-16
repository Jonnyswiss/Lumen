const $ = id => document.getElementById(id), M = window.lumen.mail;
let fach = 'post', list = [], cur = null, reply = null, gefiltert = 0;
const fmt = d => { const x = new Date(d), n = new Date(); return x.toDateString() === n.toDateString() ? x.toTimeString().slice(0, 5) : x.toLocaleDateString('de-CH', { day: 'numeric', month: 'short' }); };
async function start() {
  const k = await M('konto');
  if (!k || !k.ok) { $('setup').classList.remove('hidden'); $('main').classList.add('hidden'); if (k) $('sUser').value = k.user; return; }
  $('setup').classList.add('hidden'); $('main').classList.remove('hidden');
  laden();
}
async function laden() {
  $('liste').innerHTML = '<div class="info">Lade Mails …</div>';
  const r = await M('liste', { folder: 'INBOX' });
  if (!r || !r.ok) { $('liste').innerHTML = ''; const d = document.createElement('div'); d.className = 'info'; d.textContent = (r && r.error) || 'Mails konnten nicht geladen werden.'; $('liste').append(d); return; }
  list = r.list; gefiltert = r.gefiltert; zeigeListe();
}
function zeigeListe() {
  const box = $('liste'); box.innerHTML = '';
  const l = list.filter(m => fach === 'werbung' ? m.werbung : !m.werbung);
  for (const m of l) {
    const el = document.createElement('div'); el.className = 'm' + (m.seen ? '' : ' neu') + (cur === m.uid ? ' on' : '');
    el.innerHTML = '<div class="r1"><b></b><span></span></div><div class="su"></div>';
    el.querySelector('b').textContent = m.von; el.querySelector('span').textContent = fmt(m.date); el.querySelector('.su').textContent = m.subject || '(ohne Betreff)';
    el.onclick = () => lesen(m, el); box.append(el);
  }
  const info = document.createElement('div'); info.className = 'info';
  info.textContent = (l.length ? '' : (fach === 'werbung' ? 'Keine Werbung. ' : 'Keine Mails. ')) + (gefiltert ? `${gefiltert} unangemessene Mail${gefiltert > 1 ? 's' : ''} ausgeblendet.` : '');
  box.append(info);
}
async function lesen(m, el) {
  cur = m.uid; m.seen = true; document.querySelectorAll('.m.on').forEach(x => x.classList.remove('on')); el.classList.add('on'); el.classList.remove('neu');
  const box = $('lesen'); box.innerHTML = '<div class="leer">Lade und prüfe Bilder …</div>';
  const r = await M('lesen', { folder: 'INBOX', uid: m.uid });
  box.innerHTML = '';
  if (!r || !r.ok) { box.innerHTML = '<div class="leer"></div>'; box.firstChild.textContent = (r && r.error) || 'Fehler beim Laden.'; return; }
  if (r.gesperrt) { box.innerHTML = '<div class="leer">Diese Mail enthält unangemessene Inhalte und wird nicht angezeigt.</div>'; return; }
  const h = document.createElement('h2'); h.textContent = r.subject || '(ohne Betreff)';
  const meta = document.createElement('div'); meta.className = 'meta'; meta.textContent = `${r.from} · ${new Date(r.date).toLocaleString('de-CH', { dateStyle: 'medium', timeStyle: 'short' })}`;
  const act = document.createElement('div'); act.style.margin = '0 0 12px';
  const rb = document.createElement('button'); rb.className = 'sec'; rb.textContent = 'Antworten';
  rb.onclick = () => compose({ to: m.adresse, subject: /^(re|aw):/i.test(r.subject) ? r.subject : 'Re: ' + r.subject, text: '\n\n' + (r.text ? r.text.split('\n').map(l => '> ' + l).join('\n') : ''), inReplyTo: r.messageId, references: [...(r.references || []), r.messageId].filter(Boolean) });
  act.append(rb);
  box.append(h, meta, act);
  if (r.hidden) { const n = document.createElement('div'); n.className = 'hinweis'; n.textContent = `${r.hidden} Bild${r.hidden > 1 ? 'er' : ''} wurde${r.hidden > 1 ? 'n' : ''} ausgeblendet.`; box.append(n); }
  if (r.html) {
    const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-same-origin');
    f.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><style>body{font:14.5px/1.55 -apple-system,Helvetica,sans-serif;color:#26304f;margin:14px;word-wrap:break-word}img{max-width:100%;height:auto}a{color:#a8781f;pointer-events:none}</style></head><body>${r.html}</body></html>`;
    f.onload = () => { try { f.style.height = (f.contentDocument.documentElement.scrollHeight + 20) + 'px'; } catch {} };
    box.append(f);
  } else { const p = document.createElement('pre'); p.className = 'text'; p.textContent = r.text; box.append(p); }
  if (r.links && r.links.length) {
    const l = document.createElement('details'); l.className = 'links'; const s = document.createElement('summary'); s.className = 'small'; s.textContent = `Links in dieser Mail (${r.links.length}), öffnen im gefilterten Browser`; l.append(s);
    for (const x of r.links) { const b = document.createElement('button'); b.textContent = `${x.text} (${x.host})`; b.onclick = () => window.lumen.ui('openLink', x.url); l.append(b); }
    box.append(l);
  }
}
function compose(o) {
  reply = o || {}; $('compose').classList.add('show'); $('cErr').textContent = '';
  $('cTitle').textContent = o && o.inReplyTo ? 'Antworten' : 'Neue Mail';
  $('cTo').value = reply.to || ''; $('cSub').value = reply.subject || ''; $('cText').value = reply.text || '';
  (reply.to ? $('cText') : $('cTo')).focus();
}
$('neu').onclick = () => compose(null);
$('cCancel').onclick = () => $('compose').classList.remove('show');
$('cSend').onclick = async () => {
  $('cErr').textContent = 'Sende …'; $('cSend').disabled = true;
  const r = await M('senden', { to: $('cTo').value, subject: $('cSub').value, text: $('cText').value, inReplyTo: reply.inReplyTo, references: reply.references });
  $('cSend').disabled = false;
  if (r && r.ok) { $('compose').classList.remove('show'); } else $('cErr').textContent = (r && r.error) || 'Senden fehlgeschlagen.';
};
$('reload').onclick = laden;
for (const b of document.querySelectorAll('#seg button')) b.onclick = () => { fach = b.dataset.v; document.querySelectorAll('#seg button').forEach(x => x.classList.toggle('on', x === b)); zeigeListe(); };
$('sUser').onchange = async () => { const p = await M('preset', $('sUser').value); if (p) { $('sImap').value = p.imapHost; $('sImapP').value = p.imapPort; $('sSmtp').value = p.smtpHost; $('sSmtpP').value = p.smtpPort; } else $('sMore').open = true; };
$('sSave').onclick = async () => {
  if (!$('sImap').value) await $('sUser').onchange();
  $('sErr').textContent = 'Verbinde …'; $('sSave').disabled = true;
  const r = await M('setKonto', { name: $('sName').value, user: $('sUser').value, pass: $('sPass').value, imapHost: $('sImap').value, imapPort: $('sImapP').value, smtpHost: $('sSmtp').value, smtpPort: $('sSmtpP').value });
  $('sSave').disabled = false;
  if (r && r.ok) { $('sPass').value = ''; $('sErr').textContent = ''; start(); } else $('sErr').textContent = (r && r.error) || 'Verbindung fehlgeschlagen.';
};
start();
