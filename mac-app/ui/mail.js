// Mail in Lumen (neu 18.12.): mehrere Adressen, Liste sofort aus dem Speicher, genaue Prüfung erst beim Öffnen einer Mail
const $ = id => document.getElementById(id), M = window.lumen.mail;
let konten = [], sel = { konto: 'alle', fach: 'INBOX' }, aliasF = '', filter = 'alle', such = '', list = [], cur = null, reply = null, offenKonto = null, ladeNr = 0;
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const FARBEN = ['#3f6690', '#4f7a4a', '#b0602e', '#6c4f8e', '#a9503f', '#a8781f', '#26304f', '#5b7f86'];
const farbe = t => { let h = 0; for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return FARBEN[h % FARBEN.length]; };
const kuerzel = t => { const w = String(t || '?').replace(/["'<>@].*$/, '').trim().split(/[\s.\-_]+/).filter(Boolean); return ((w[0] || '?')[0] + (w.length > 1 ? w[w.length - 1][0] : (w[0] || '')[1] || '')).toUpperCase(); };
const kontoVon = id => konten.find(k => k.id === id) || {};
const zeit = d => { const x = new Date(d), n = new Date(); if (x.toDateString() === n.toDateString()) return x.toTimeString().slice(0, 5); const tage = (n - x) / 864e5; return tage < 6 ? x.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { weekday: 'short' }) : x.toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { day: 'numeric', month: 'short' }); };
const gruppe = d => { const x = new Date(d), n = new Date(); const h = new Date(n.getFullYear(), n.getMonth(), n.getDate()); if (x >= h) return 'Heute'; if (x >= new Date(h - 864e5)) return 'Gestern'; if (x >= new Date(h - 6 * 864e5)) return 'Diese Woche'; if (x >= new Date(h - 30 * 864e5)) return 'Dieser Monat'; return 'Früher'; };

async function start() {
  konten = (await M('konten')) || [];
  if (!konten.length) return setupZeigen('', false);
  document.body.classList.remove('einrichten'); $('setup').classList.add('hidden');
  for (const id of ['konten', 'listeBox', 'lesen']) $(id).classList.remove('hidden');
  if (sel.konto !== 'alle' && !konten.some(k => k.id === sel.konto)) sel = { konto: 'alle', fach: 'INBOX' };
  kontenZeigen(); laden();
  // Adressvorschläge aus den Lumen-Kontakten; aus «Kontakte» geöffnet: gleich eine neue Mail an diese Adresse
  const ad = (await M('adressen')) || [], dl = $('kontaktListe');
  if (dl) { dl.textContent = ''; for (const a of ad) { const o = document.createElement('option'); o.value = a.n ? a.n.replace(/[<>",]/g, '') + ' <' + a.m + '>' : a.m; dl.append(o); } }
  const an = await M('vorlage'); if (an) compose({ to: an });
}
function kontenZeigen() {
  const box = $('konten'); const summe = konten.reduce((a, k) => a + (k.ungelesen || 0), 0);
  let h = '<h1>Mail</h1><button class="schreib" id="neu">✎ Neue Mail</button>';
  h += `<div class="k${sel.konto === 'alle' ? ' an' : ''}" data-k="alle" data-f="INBOX"><span class="tx">Alle Posteingänge</span>${summe ? `<span class="z">${summe}</span>` : ''}</div>`;
  h += '<div class="grp">' + (konten.length > 1 ? 'Konten' : 'Konto') + '</div>';
  for (const k of konten) {
    const an = sel.konto === k.id;
    h += `<div class="k${an && sel.fach === 'INBOX' && filter !== 'werbung' ? ' an' : ''}" data-k="${esc(k.id)}" data-f="INBOX" title="${esc(k.user)}"><i class="dot" style="background:${esc(k.farbe)}"></i><span class="tx">${esc(k.titel)}</span><button class="mehr" data-mehr="${esc(k.id)}" title="Konto verwalten">⋯</button>${k.ungelesen ? `<span class="z">${k.ungelesen}</span>` : ''}${k.ok ? '' : ' ⚠︎'}</div>`;
    if (an) {
      for (const [f, t] of [['INBOX', 'Posteingang'], ['werbung', 'Werbung'], ['sent', 'Gesendet'], ['trash', 'Papierkorb']])
        h += `<div class="k sub${!aliasF && (f === 'werbung' ? filter === 'werbung' && sel.fach === 'INBOX' : sel.fach === f && (f !== 'INBOX' || filter !== 'werbung')) ? ' an' : ''}" data-k="${esc(k.id)}" data-f="${f}"><span class="tx">${t}</span></div>`;
      for (const al of (k.aliase || [])) h += `<div class="k sub${aliasF === al ? ' an' : ''}" data-k="${esc(k.id)}" data-f="INBOX" data-alias="${esc(al)}" title="Mails an ${esc(al)}"><span class="tx">✉ ${esc(al)}</span></div>`;
    }
  }
  h += '<button class="add" id="add">+ Weitere Adresse hinzufügen</button>';
  box.innerHTML = h;
  for (const el of box.querySelectorAll('.k[data-k]')) el.onclick = ev => {
    if (ev.target.dataset.mehr) return kontoVerwalten(ev.target.dataset.mehr);
    const f = el.dataset.f;
    sel = { konto: el.dataset.k, fach: f === 'werbung' ? 'INBOX' : f }; aliasF = el.dataset.alias || '';
    filter = f === 'werbung' ? 'werbung' : 'alle'; tabsZeigen(); cur = null; kontenZeigen(); laden();
  };
  $('neu').onclick = () => compose(null);
  $('add').onclick = () => setupZeigen('', true);
}
function tabsZeigen() { for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('an', b.dataset.v === filter); }
async function laden(still) {
  const nr = ++ladeNr;
  const c = await M('liste', { ...sel, cache: true });
  if (nr !== ladeNr) return;
  if (c && c.ok && c.list.length) { list = c.list; zeigeListe('Aktualisiere …'); }
  else if (!still) $('liste').innerHTML = '<div class="info">Lade Mails …</div>';
  const r = await M('liste', sel);
  if (nr !== ladeNr) return;
  if (!r || !r.ok) { zeigeListe((r && r.error) || 'Mails konnten nicht geladen werden.'); return; }
  list = r.list;
  const info = [r.gefiltert ? `${r.gefiltert} unangemessene Mail${r.gefiltert > 1 ? 's' : ''} ausgeblendet.` : '', ...(r.fehler || [])].filter(Boolean).join(' ');
  zeigeListe(info);
  konten = (await M('konten')) || konten; kontenZeigen();
}
function zeigeListe(info) {
  const box = $('liste'); const q = such.toLowerCase();
  let l = list.filter(m => sel.fach !== 'INBOX' ? true : filter === 'werbung' ? m.werbung : !m.werbung);
  if (filter === 'ungelesen') l = l.filter(m => !m.seen);
  if (aliasF) l = l.filter(m => String(m.an || '').toLowerCase() === aliasF);
  if (q) l = list.filter(m => (m.subject + ' ' + m.von + ' ' + m.adresse + ' ' + m.vorschau).toLowerCase().includes(q));
  let h = '', g = '';
  for (const m of l) {
    const gg = gruppe(m.date); if (gg !== g) { g = gg; h += `<div class="tag">${gg}</div>`; }
    const k = kontoVon(m.konto); const name = sel.fach === 'sent' ? (m.an || m.von) : m.von;
    h += `<div class="m${m.seen ? '' : ' ug'}${cur && cur.uid === m.uid && cur.konto === m.konto ? ' an' : ''}" data-i="${list.indexOf(m)}"><div class="av" style="background:${farbe(name)}">${esc(kuerzel(name))}</div><div class="mi"><div class="r1"><b>${esc(name)}</b><span>${esc(zeit(m.date))}</span></div><div class="su">${esc(m.subject || '(ohne Betreff)')}</div><div class="pv">${konten.length > 1 && sel.konto === 'alle' ? `<i class="kb" style="background:${esc(k.farbe || '#999')}" title="${esc(k.user || '')}"></i>` : ''}${esc(m.vorschau)}</div></div></div>`;
  }
  if (!l.length) h += `<div class="info">${aliasF ? 'Keine Mails an diese Adresse.' : q ? 'Nichts gefunden.' : filter === 'werbung' ? 'Keine Werbung.' : filter === 'ungelesen' ? 'Alles gelesen.' : 'Keine Mails.'}</div>`;
  if (info) h += `<div class="info">${esc(info)}</div>`;
  box.innerHTML = h;
  for (const el of box.querySelectorAll('.m[data-i]')) el.onclick = () => lesen(list[+el.dataset.i], el);
}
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
async function lesen(m, el) {
  cur = m; m.seen = true; offenKonto = null;
  document.querySelectorAll('.m.an').forEach(x => x.classList.remove('an')); el.classList.add('an'); el.classList.remove('ug');
  const box = $('lesen'); box.innerHTML = '<div class="leer">Öffne und prüfe die Mail …</div>';
  const r = await M('lesen', { konto: m.konto, ordner: m.ordner, uid: m.uid });
  if (cur !== m) return;
  box.innerHTML = '';
  if (!r || !r.ok) { box.innerHTML = `<div class="leer">${esc((r && r.error) || 'Fehler beim Laden.')}</div>`; return; }
  if (r.gesperrt) { box.innerHTML = '<div class="leer">Diese Mail enthält unangemessene Inhalte und wird nicht angezeigt.</div>'; return; }
  const name = String(r.from || '').replace(/<.*>/, '').replace(/"/g, '').trim() || r.fromAddr;
  const k = kontoVon(m.konto);
  box.innerHTML = `<h2>${esc(r.subject || '(ohne Betreff)')}</h2>
    <div class="kopf"><div class="av" style="background:${farbe(name)}">${esc(kuerzel(name))}</div><div><b>${esc(name)}</b>${r.fromAddr && r.fromAddr !== name ? ` <span class="small" style="color:var(--mut)">&lt;${esc(r.fromAddr)}&gt;</span>` : ''}<small>${konten.length > 1 ? 'an ' + esc(k.titel || r.kontoUser) + ' · ' : ''}${esc(new Date(r.date).toLocaleString((window.LUMEN_LOCALE || 'de-CH'), { dateStyle: 'medium', timeStyle: 'short' }))}</small></div></div>
    <div class="akt"><button id="rAnt">↩ Antworten</button><button id="rWei">↪ Weiterleiten</button><button id="rDel">🗑 Löschen</button></div>
    <div class="pruef${r.hidden ? ' aus' : ''}">${r.hidden ? `Beim Öffnen geprüft: ${r.hidden} Bild${r.hidden > 1 ? 'er' : ''} ausgeblendet` : r.shown ? `✓ Beim Öffnen geprüft: ${r.shown} Bild${r.shown > 1 ? 'er' : ''} unbedenklich` : '✓ Beim Öffnen geprüft'}</div>`;
  const zitat = (r.text || '').split('\n').map(l => '> ' + l).join('\n');
  const anAlias = (k.aliase || []).find(a => String(m.an || '').toLowerCase() === a);
  $('rAnt').onclick = () => compose({ konto: m.konto, von: anAlias, to: r.fromAddr || m.adresse, subject: /^(re|aw):/i.test(r.subject) ? r.subject : 'Re: ' + r.subject, text: '\n\n' + zitat, inReplyTo: r.messageId, references: [...(r.references || []), r.messageId].filter(Boolean) });
  $('rWei').onclick = () => compose({ konto: m.konto, to: '', subject: /^(fwd|wg):/i.test(r.subject) ? r.subject : 'Wg: ' + r.subject, text: `\n\n---------- Weitergeleitete Mail ----------\nVon: ${r.from}\nDatum: ${new Date(r.date).toLocaleString((window.LUMEN_LOCALE || 'de-CH'))}\nBetreff: ${r.subject}\n\n${r.text || ''}` });
  $('rDel').onclick = async () => { $('rDel').disabled = true; const x = await M('loeschen', { konto: m.konto, ordner: m.ordner, uid: m.uid }); if (x && x.ok) { list = list.filter(y => y !== m); cur = null; zeigeListe(); box.innerHTML = '<div class="leer">In den Papierkorb gelegt.</div>'; } else { $('rDel').disabled = false; alert((x && x.error) || 'Löschen ging nicht.'); } };
  if (r.html) {
    const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-same-origin');
    f.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'"><style>body{font:14.5px/1.55 -apple-system,Helvetica,sans-serif;color:#26304f;margin:14px;word-wrap:break-word}img{max-width:100%;height:auto}a{color:#a8781f;pointer-events:none}</style></head><body>${r.html}</body></html>`;
    f.onload = () => { try { f.style.height = (f.contentDocument.documentElement.scrollHeight + 20) + 'px'; } catch {} };
    box.append(f);
  } else { const d = document.createElement('div'); d.className = 'text'; const p = document.createElement('pre'); p.className = 'tx'; p.textContent = r.text; d.append(p); box.append(d); }
  if (r.links && r.links.length) {
    const l = document.createElement('details'); l.className = 'links'; const s = document.createElement('summary'); s.className = 'small'; s.textContent = `Links in dieser Mail (${r.links.length}), öffnen im gefilterten Browser`; l.append(s);
    for (const x of r.links) { const b = document.createElement('button'); b.textContent = `${x.text} (${x.host})`; b.onclick = () => window.lumen.ui('openLink', x.url); l.append(b); }
    box.append(l);
  }
}
// Konto verwalten: Name in der Liste ändern oder von Lumen trennen
function kontoVerwalten(id) {
  const k = kontoVon(id); offenKonto = id; cur = null;
  $('lesen').innerHTML = `<div class="kontoKarte card"><h2 class="sh"><i class="dot" style="display:inline-block;background:${esc(k.farbe)}"></i> ${esc(k.titel)}</h2><p class="small">${esc(k.user)}</p>
    <label>Name in der Liste</label><input id="kTitel" type="text" value="${esc(k.titel)}"><div style="margin-top:10px;display:flex;gap:8px"><button id="kSave">Speichern</button><button class="sec" id="kNeu">Passwort neu eingeben</button></div>
    <hr style="border:0;border-top:1px solid var(--bd);margin:18px 0"><b>Weitere Adressen dieses Kontos</b>
    <p class="small" style="margin:4px 0 8px">Zum Beispiel weitere iCloud-Adressen (Aliase) vom gleichen Apple-Konto. Sie brauchen kein eigenes Passwort. Du kannst damit schreiben und siehst links ihre Mails.</p>
    <div id="kAliase">${(k.aliase || []).map(a => `<div style="display:flex;align-items:center;gap:8px;margin:4px 0"><span style="flex:1">${esc(a)}</span><button class="sec" data-weg="${esc(a)}">Entfernen</button></div>`).join('')}</div>
    <div style="display:flex;gap:8px;margin-top:6px"><input id="kAlias" type="text" placeholder="weitere@icloud.com" autocomplete="off" spellcheck="false"><button id="kAliasAdd">Hinzufügen</button></div><div class="err" id="kErr"></div>
    <hr style="border:0;border-top:1px solid var(--bd);margin:18px 0"><p class="small">Trennen entfernt die Adresse nur aus Lumen. Deine Mails bleiben beim Anbieter, nichts wird gelöscht.</p><button class="sec" id="kWeg">Konto von Lumen trennen</button></div>`;
  $('kAliasAdd').onclick = async () => { const r = await M('alias', { id, adresse: $('kAlias').value }); if (r && r.ok) { konten = (await M('konten')) || konten; kontenZeigen(); kontoVerwalten(id); } else $('kErr').textContent = (r && r.error) || 'Ging nicht.'; };
  for (const b of document.querySelectorAll('[data-weg]')) b.onclick = async () => { await M('alias', { id, adresse: b.dataset.weg, weg: true }); if (aliasF === b.dataset.weg) aliasF = ''; konten = (await M('konten')) || konten; kontenZeigen(); kontoVerwalten(id); };
  $('kSave').onclick = async () => { await M('umbenennen', { id, titel: $('kTitel').value }); start(); };
  $('kNeu').onclick = () => setupZeigen(k.user, true);
  $('kWeg').onclick = async () => { if (!confirm(`${k.user} von Lumen trennen?`)) return; await M('abmelden', { id }); $('lesen').innerHTML = '<div class="leer">Konto getrennt.</div>'; start(); };
}
function compose(o) {
  reply = o || {}; $('compose').classList.add('show'); $('cErr').textContent = '';
  $('cTitle').textContent = o && o.inReplyTo ? 'Antworten' : o && /^Wg:/.test(o.subject || '') ? 'Weiterleiten' : 'Neue Mail';
  const opt = []; for (const k of konten) for (const a of [k.user, ...(k.aliase || [])]) opt.push([k.id + '|' + a, k.name ? `${k.name} <${a}>` : a]);
  $('cVon').innerHTML = opt.map(([v, t]) => `<option value="${esc(v)}">Von: ${esc(t)}</option>`).join('');
  const kid = reply.konto || (sel.konto !== 'alle' ? sel.konto : (konten[0] || {}).id), kk = kontoVon(kid);
  const wahl = reply.von || aliasF || kk.user; $('cVon').value = kid + '|' + wahl; if (!$('cVon').value && opt[0]) $('cVon').value = opt[0][0];
  $('cVon').classList.toggle('hidden', opt.length < 2);
  $('cTo').value = reply.to || ''; $('cSub').value = reply.subject || ''; $('cText').value = reply.text || '';
  (reply.to ? $('cText') : $('cTo')).focus();
  if (reply.to) $('cText').setSelectionRange(0, 0);
}
$('cCancel').onclick = () => $('compose').classList.remove('show');
$('cSend').onclick = async () => {
  $('cErr').textContent = 'Sende …'; $('cSend').disabled = true;
  const [vk, va] = $('cVon').value.split('|');
  const r = await M('senden', { konto: vk, von: va, to: $('cTo').value, subject: $('cSub').value, text: $('cText').value, inReplyTo: reply.inReplyTo, references: reply.references });
  $('cSend').disabled = false;
  if (r && r.ok) { $('compose').classList.remove('show'); } else $('cErr').textContent = (r && r.error) || 'Senden fehlgeschlagen.';
};
$('reload').onclick = () => laden();
$('such').oninput = () => { such = $('such').value.trim(); zeigeListe(); };
for (const b of document.querySelectorAll('#tabs button')) b.onclick = () => { filter = b.dataset.v; tabsZeigen(); kontenZeigen(); zeigeListe(); };
setInterval(() => { if (!document.hidden && !document.body.classList.contains('einrichten')) laden(true); }, 2 * 60000);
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
  $('sUser').value = ''; $('sName').value = '';
  if (adresse) $('sUser').value = adresse; else { try { const m = JSON.parse(localStorage.getItem('mailMerk') || '{}'); if (m.user) $('sUser').value = m.user; if (m.name) $('sName').value = m.name; } catch {} }
  if (!$('sName').value && konten[0] && konten[0].name) $('sName').value = konten[0].name;
  $('sMore').classList.toggle('hidden', !a.andere); $('sMore').open = !!a.andere;
  const gleich = a.domain ? konten.filter(k => ANBIETER[id] && new RegExp(id === 'icloud' ? '@(icloud|me|mac)\\.com$' : '@' + a.domain.replace('.', '\\.') + '$', 'i').test(k.user)) : [];
  $('sAlias').innerHTML = gleich.length && !adresse ? `<div class="hinweis"><b>Schon verbunden: ${gleich.map(k => esc(k.user)).join(', ')}.</b> Ist die neue Adresse eine weitere Adresse vom <b>gleichen</b> Konto (z. B. ein iCloud-Alias)? Dann brauchst du <b>kein Passwort</b>, gib sie nur hier ein:
    <div style="display:flex;gap:8px;margin-top:8px"><input id="sAliasAdr" type="text" placeholder="weitere@${esc(a.domain)}" autocomplete="off" spellcheck="false"><button id="sAliasBtn">Hinzufügen</button></div><div class="err" id="sAliasErr"></div>
    <span class="small">Ist es ein anderes Konto mit eigenem Passwort, folge den Schritten unten.</span></div>` : '';
  if ($('sAliasBtn')) $('sAliasBtn').onclick = async () => { const r = await M('alias', { id: gleich[0].id, adresse: $('sAliasAdr').value }); if (r && r.ok) { try { localStorage.removeItem('mailMerk'); } catch {} sel = { konto: gleich[0].id, fach: 'INBOX' }; aliasF = ''; start(); } else $('sAliasErr').textContent = (r && r.error) || 'Ging nicht.'; };
  $('sErr').textContent = '';
}
const merke = () => { try { localStorage.setItem('mailMerk', JSON.stringify({ user: $('sUser').value, name: $('sName').value, mehr: !!konten.length })); } catch {} };
$('sZur').onclick = zeigeAnbieter;
$('sAbbruch').onclick = () => { try { localStorage.removeItem('mailMerk'); } catch {} start(); };
$('sUser').oninput = merke; $('sName').oninput = merke;
function setupZeigen(user, weitere) {
  document.body.classList.add('einrichten'); $('setup').classList.remove('hidden');
  for (const id of ['konten', 'listeBox', 'lesen']) $(id).classList.add('hidden');
  $('sAbbruch').classList.toggle('hidden', !weitere); $('sTitel').textContent = weitere ? 'Weitere Adresse hinzufügen' : 'Mail einrichten';
  let id = null; try { id = user ? null : localStorage.getItem('mailMerk') && localStorage.getItem('mailAnbieter'); } catch {}
  const d = String(user || '').split('@')[1] || '';
  if (/^(icloud|me|mac)\.com$/i.test(d)) id = 'icloud'; else if (/^(gmail|googlemail)\.com$/i.test(d)) id = 'gmail'; else if (/^bluewin\.ch$/i.test(d)) id = 'bluewin'; else if (/^gmx\./i.test(d)) id = 'gmx'; else if (user) id = 'andere';
  if (id && ANBIETER[id] && !ANBIETER[id].aus) waehle(id, user); else zeigeAnbieter();
}
$('sSave').onclick = async () => {
  const user = $('sUser').value.trim(), pass = $('sPass').value.trim();
  if (!user.includes('@')) { $('sErr').textContent = 'Bitte die ganze E-Mail-Adresse eingeben.'; return; }
  if (!pass) { $('sErr').textContent = 'Bitte das ' + $('sPassL').textContent + ' einfügen.'; return; }
  let srv = { imapHost: $('sImap').value, imapPort: $('sImapP').value, smtpHost: $('sSmtp').value, smtpPort: $('sSmtpP').value };
  if (!ANBIETER[gewaehlt] || !ANBIETER[gewaehlt].andere) {
    const p = await M('preset', { user }) || await M('preset', { user: 'x@' + ANBIETER[gewaehlt].domain });
    srv = { imapHost: p.imapHost, imapPort: p.imapPort, smtpHost: p.smtpHost, smtpPort: p.smtpPort };
  } else if (!srv.imapHost || !srv.smtpHost) { $('sErr').textContent = 'Bitte die Server für Eingang und Ausgang eintragen.'; return; }
  $('sErr').textContent = 'Verbinde … (kann bis zu einer halben Minute dauern)'; $('sSave').disabled = true;
  const r = await M('setKonto', { name: $('sName').value, user, pass, ...srv });
  $('sSave').disabled = false;
  if (r && r.ok) { $('sPass').value = ''; $('sErr').textContent = ''; try { localStorage.removeItem('mailMerk'); } catch {} sel = { konto: 'alle', fach: 'INBOX' }; start(); } else $('sErr').textContent = (r && r.error) || 'Verbindung fehlgeschlagen.';
};
// War die Einrichtung angefangen (z. B. um das App-Passwort zu holen), geht es dort weiter
(async () => { let m = null; try { m = JSON.parse(localStorage.getItem('mailMerk') || 'null'); } catch {} konten = (await M('konten')) || []; if (m && m.user !== undefined && (m.mehr || !konten.length)) setupZeigen('', !!konten.length); else start(); })();
