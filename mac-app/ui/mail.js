const $ = id => document.getElementById(id), M = window.lumen.mail;
let fach = 'post', list = [], cur = null, reply = null, gefiltert = 0;
const fmt = d => { const x = new Date(d), n = new Date(); return x.toDateString() === n.toDateString() ? x.toTimeString().slice(0, 5) : x.toLocaleDateString('de-CH', { day: 'numeric', month: 'short' }); };
async function start() {
  const k = await M('konto');
  if (!k || !k.ok) { setupZeigen(k ? k.user : ''); return; }
  $('setup').classList.add('hidden'); $('main').classList.remove('hidden'); document.querySelectorAll('.top button').forEach(b => b.classList.remove('hidden'));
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
  const db = document.createElement('button'); db.className = 'sec'; db.textContent = 'Löschen'; db.style.marginLeft = '6px';
  db.onclick = async () => { db.disabled = true; const x = await M('loeschen', { folder: 'INBOX', uid: m.uid }); if (x && x.ok) { list = list.filter(y => y.uid !== m.uid); cur = null; zeigeListe(); box.innerHTML = '<div class="leer">In den Papierkorb gelegt.</div>'; } else { db.disabled = false; alert((x && x.error) || 'Löschen ging nicht.'); } };
  act.append(rb, db);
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
// Einrichtung in zwei Schritten: Anbieter wählen, dann eine kurze Anleitung nur für diesen Anbieter (Wunsch 17.12.: für iCloud ganz einfach)
const ANBIETER = {
  icloud: { name: 'iCloud', klein: '@icloud.com, @me.com', domain: 'icloud.com', pw: 'App-Passwort von Apple', ph: 'abcd-efgh-ijkl-mnop',
    schritte: ['Das App-Passwort findest du <b>nicht</b> in der Mail-App und <b>nicht</b> in den Systemeinstellungen, nur auf der Webseite von Apple. Klicke dafür auf <b>«account.apple.com öffnen»</b> und melde dich mit deiner Apple-ID an.', 'Wähle <b>«Anmeldung und Sicherheit»</b> und dann <b>«App-spezifische Passwörter»</b>.', 'Klicke auf <b>«+»</b>, gib als Namen <code>Lumen</code> ein und kopiere das Passwort, das erscheint (sieht so aus: <code>abcd-efgh-ijkl-mnop</code>). Komm dann hierher zurück (links in der Seitenleiste auf Mail) und füge es unten ein.'],
    knopf: ['account.apple.com öffnen', 'https://account.apple.com'], hinweis: 'Fehlt dort der Punkt «App-spezifische Passwörter», ist bei dir die Zwei-Faktor-Authentifizierung noch nicht eingeschaltet. Schalte sie zuerst ein (iPhone: Einstellungen → dein Name → Anmelden und Sicherheit). Gib nie dein normales Apple-Passwort ein, das lehnt Apple ab.' },
  gmail: { name: 'Gmail', klein: '@gmail.com', domain: 'gmail.com', pw: 'App-Passwort von Google', ph: '16 Buchstaben',
    schritte: ['Klicke auf <b>«App-Passwort bei Google holen»</b> und melde dich an.', 'Falls Google es verlangt: zuerst die <b>Bestätigung in zwei Schritten</b> einschalten.', 'Gib als Namen <code>Lumen</code> ein und klicke auf <b>Erstellen</b>.', 'Kopiere das Passwort mit 16 Buchstaben, komm hierher zurück und füge es unten ein.'],
    knopf: ['App-Passwort bei Google holen', 'https://myaccount.google.com/apppasswords'] },
  bluewin: { name: 'Bluewin', klein: '@bluewin.ch', domain: 'bluewin.ch', pw: 'Passwort', ph: 'dein Bluewin-Passwort',
    schritte: ['Gib unten deine Bluewin-Adresse und dein normales Passwort ein.', 'Klicke auf <b>Verbinden</b>.'] },
  gmx: { name: 'GMX', klein: '@gmx.ch, @gmx.net', domain: 'gmx.ch', pw: 'Passwort', ph: 'dein GMX-Passwort',
    schritte: ['Bei GMX einmal den Abruf erlauben: anmelden → <b>E-Mail</b> → <b>Einstellungen</b> → <b>POP3 &amp; IMAP Abruf</b> → «erlauben» ankreuzen und speichern.', 'Dann unten Adresse und GMX-Passwort eingeben und auf <b>Verbinden</b> klicken.'],
    knopf: ['GMX öffnen', 'https://www.gmx.ch/'] },
  yahoo: { name: 'Yahoo', klein: '@yahoo.com', domain: 'yahoo.com', pw: 'App-Passwort von Yahoo', ph: '16 Buchstaben',
    schritte: ['Klicke auf <b>«App-Passwort bei Yahoo holen»</b> und melde dich an.', 'Unter <b>App-Passwort generieren</b> den Namen <code>Lumen</code> eingeben.', 'Passwort kopieren, hierher zurückkommen und unten einfügen.'],
    knopf: ['App-Passwort bei Yahoo holen', 'https://login.yahoo.com/account/security'] },
  outlook: { name: 'Outlook / Hotmail', klein: 'zurzeit nicht möglich', aus: true },
  andere: { name: 'Anderer Anbieter', klein: 'Server selbst eingeben', pw: 'Passwort', ph: '', andere: true,
    schritte: ['Gib Adresse und Passwort ein. Die Serverangaben findest du auf der Hilfeseite deines Anbieters (Stichwort «IMAP»).', 'Eingang ist meist Port <code>993</code>, Ausgang <code>587</code> oder <code>465</code>.'] }
};
let gewaehlt = null;
function zeigeAnbieter() {
  $('schritt1').classList.remove('hidden'); $('schritt2').classList.add('hidden');
  const box = $('anbieter'); box.innerHTML = '';
  for (const [id, a] of Object.entries(ANBIETER)) {
    const b = document.createElement('button'); if (a.aus) b.className = 'aus';
    b.innerHTML = '<span></span><small></small>'; b.firstChild.textContent = a.name; b.lastChild.textContent = a.klein;
    b.onclick = () => a.aus ? alleinHinweis() : waehle(id); box.append(b);
  }
}
function alleinHinweis() { if (document.getElementById('olHinweis')) return; $('anbieter').insertAdjacentHTML('afterend', '<p id="olHinweis" class="hinweis" style="margin-top:12px">Microsoft (Outlook, Hotmail, Live) lässt fremde Mail-Programme nur noch mit einer eigenen Microsoft-Anmeldung zu. Das kann Lumen noch nicht. Öffne Outlook so lange im Browser: <b>outlook.live.com</b>.</p>'); }
function waehle(id, adresse) {
  gewaehlt = id; const a = ANBIETER[id]; try { localStorage.setItem('mailAnbieter', id); } catch {}
  $('schritt1').classList.add('hidden'); $('schritt2').classList.remove('hidden');
  $('aTitel').textContent = a.name + ' verbinden';
  $('aSchritte').innerHTML = a.schritte.map(x => '<li>' + x + '</li>').join('');
  $('aKnopf').innerHTML = '';
  if (a.knopf) { const b = document.createElement('button'); b.className = 'kn'; b.textContent = a.knopf[0] + ' ↗'; b.onclick = () => { merke(); window.lumen.ui('openLink', a.knopf[1]); }; $('aKnopf').append(b); }
  if (a.hinweis) $('aKnopf').insertAdjacentHTML('beforeend', '<p class="hinweis">' + a.hinweis + '</p>');
  $('sPassL').textContent = a.pw; $('sPass').placeholder = a.ph || '';
  $('sUser').placeholder = a.domain ? 'name@' + a.domain : 'name@anbieter.ch';
  if (adresse) $('sUser').value = adresse; else { try { const m = JSON.parse(localStorage.getItem('mailMerk') || '{}'); if (m.user) $('sUser').value = m.user; if (m.name) $('sName').value = m.name; } catch {} }
  $('sMore').classList.toggle('hidden', !a.andere); $('sMore').open = !!a.andere;
  $('sErr').textContent = '';
}
const merke = () => { try { localStorage.setItem('mailMerk', JSON.stringify({ user: $('sUser').value, name: $('sName').value })); } catch {} };
$('sZur').onclick = zeigeAnbieter;
$('sUser').oninput = merke; $('sName').oninput = merke;
function setupZeigen(user) {
  $('setup').classList.remove('hidden'); $('main').classList.add('hidden'); document.querySelectorAll('.top button').forEach(b => b.classList.add('hidden'));
  let id = null; try { id = localStorage.getItem('mailAnbieter'); } catch {}
  const d = String(user || '').split('@')[1] || '';
  if (/^(icloud|me|mac)\.com$/i.test(d)) id = 'icloud'; else if (/^(gmail|googlemail)\.com$/i.test(d)) id = 'gmail'; else if (/^bluewin\.ch$/i.test(d)) id = 'bluewin'; else if (/^gmx\./i.test(d)) id = 'gmx';
  if (id && ANBIETER[id] && !ANBIETER[id].aus) waehle(id, user); else zeigeAnbieter();
}
$('sSave').onclick = async () => {
  const user = $('sUser').value.trim(), pass = $('sPass').value.trim();
  if (!user.includes('@')) { $('sErr').textContent = 'Bitte die ganze E-Mail-Adresse eingeben.'; return; }
  if (!pass) { $('sErr').textContent = 'Bitte das ' + $('sPassL').textContent + ' einfügen.'; return; }
  let srv = { imapHost: $('sImap').value, imapPort: $('sImapP').value, smtpHost: $('sSmtp').value, smtpPort: $('sSmtpP').value };
  if (!ANBIETER[gewaehlt] || !ANBIETER[gewaehlt].andere) {
    const p = await M('preset', user) || await M('preset', 'x@' + ANBIETER[gewaehlt].domain);
    srv = { imapHost: p.imapHost, imapPort: p.imapPort, smtpHost: p.smtpHost, smtpPort: p.smtpPort };
  } else if (!srv.imapHost || !srv.smtpHost) { $('sErr').textContent = 'Bitte die Server für Eingang und Ausgang eintragen.'; return; }
  $('sErr').textContent = 'Verbinde … (kann bis zu einer halben Minute dauern)'; $('sSave').disabled = true;
  const r = await M('setKonto', { name: $('sName').value, user, pass, ...srv });
  $('sSave').disabled = false;
  if (r && r.ok) { $('sPass').value = ''; $('sErr').textContent = ''; try { localStorage.removeItem('mailMerk'); } catch {} start(); } else $('sErr').textContent = (r && r.error) || 'Verbindung fehlgeschlagen.';
};
$('konto').onclick = async () => {
  const k = await M('konto');
  if (confirm(`Verbunden mit ${k ? k.user : 'deinem Konto'}.\n\nMöchtest du dieses Konto von Lumen trennen? Deine Mails bleiben beim Anbieter, nichts wird gelöscht.`)) { await M('abmelden'); setupZeigen(''); }
};
start();
