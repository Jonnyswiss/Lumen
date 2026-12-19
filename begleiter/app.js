// Lumen Begleiter – App für das Handy der Vertrauensperson.
// Kein Server: Alles, was hier ankommt, steckt im #-Teil eines Links (wird nie an eine Webseite gesendet),
// und alles, was hier gespeichert wird, bleibt im Speicher dieses Browsers auf diesem Handy.
'use strict';
(() => {
const BASE = location.origin + location.pathname;
const $ = id => document.getElementById(id);
const app = $('app');
const ICON = 'icon-192.png';

// ---------- Speicher ----------
const KEY = 'lumenBegleiter';
let S = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } })();
S.berichte ||= []; S.anfragen ||= []; S.erm ||= [];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// ---------- Hilfsfunktionen ----------
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const enc = new TextEncoder();
function b64uToBytes(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const b = atob(s); return Uint8Array.from(b, c => c.charCodeAt(0)); }
function bytesToB64u(u) { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
const decJson = s => { try { return JSON.parse(new TextDecoder().decode(b64uToBytes(s))); } catch { return null; } };
const encJson = o => bytesToB64u(enc.encode(JSON.stringify(o)));
function base32ToBytes(s) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; s = String(s).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0, val = 0; const out = [];
  for (const ch of s) { val = (val << 5) | A.indexOf(ch); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  return new Uint8Array(out);
}
async function hmac(hash, keyBytes, data) {
  const k = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data));
}
function kuerzen(h) { const o = h[h.length - 1] & 15; const v = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]; return String(v % 1e6).padStart(6, '0'); }
const schluessel = () => S.key ? base32ToBytes(S.key) : null;
async function totpJetzt(t = Date.now()) {
  const k = schluessel(); if (!k) return null;
  const w = Math.floor(t / 30000), m = new Uint8Array(8); let x = w;
  for (let i = 7; i >= 0; i--) { m[i] = x & 255; x = Math.floor(x / 256); }
  return kuerzen(await hmac('SHA-1', k, m));
}
async function anfrageCode(a, z, dauer) { const k = schluessel(); return k ? kuerzen(await hmac('SHA-1', k, enc.encode(`lumen-anfrage|${a}|${z}|${dauer}`))) : null; }
async function siegelOk(p, s) { const k = schluessel(); if (!k || !s) return false; const h = await hmac('SHA-256', k, enc.encode('lumen-bericht|' + p)); return bytesToB64u(h).slice(0, 22) === s; }
const zeigCode = c => c ? c.slice(0, 3) + ' ' + c.slice(3) : '';
const datum = (k, o = { day: 'numeric', month: 'long' }) => { try { return new Date(k + 'T12:00:00').toLocaleDateString('de-CH', o); } catch { return k; } };
const vor = t => { const d = Math.floor((Date.now() - t) / 86400000); return d <= 0 ? 'heute' : d === 1 ? 'gestern' : `vor ${d} Tagen`; };
const name = () => S.name || 'deine Person';
let toastT = null;
function toast(t) { const e = $('toast'); e.textContent = t; e.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.add('hidden'), 2600); }
async function kopieren(t) { try { await navigator.clipboard.writeText(t); toast('Kopiert'); } catch { prompt('Zum Kopieren:', t); } }
function teilenKnoepfe(text, betreff) {
  const t = encodeURIComponent(text);
  return `<div class="row"><a class="btn pri" href="https://wa.me/?text=${t}" target="_blank" rel="noopener">WhatsApp</a><a class="btn" href="sms:?&body=${t}">SMS</a></div>
  <div class="row"><a class="btn" href="mailto:?subject=${encodeURIComponent(betreff)}&body=${t}">E-Mail</a><button class="btn" data-kopie="${esc(text)}">Kopieren</button></div>
  ${navigator.share ? `<button class="btn" data-teilen="${esc(text)}">Anders teilen …</button>` : ''}`;
}
document.addEventListener('click', e => {
  const k = e.target.closest('[data-kopie]'); if (k) return kopieren(k.dataset.kopie);
  const s = e.target.closest('[data-teilen]'); if (s) navigator.share({ text: s.dataset.teilen }).catch(() => {});
});
const SVG = {
  schild: '<svg viewBox="0 0 24 24"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  uhr: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>',
  herz: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.3-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.7-7 10-7 10z"/></svg>',
  bericht: '<svg viewBox="0 0 24 24"><path d="M5 20V10M12 20V4M19 20v-7"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/></svg>',
  pfeil: '<svg class="ic" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>'
};
const kopf = (titel, unter) => `<div class="hd"><img src="${ICON}" alt=""><div><h1>${esc(titel)}</h1>${unter ? `<span>${esc(unter)}</span>` : ''}</div></div>`;

// ---------- Ankommende Links verarbeiten (#k= Einrichtung, #a= Anfrage, #b= Bericht, #e= Ermutigung, #x= Antrag) ----------
let ziel = location.hash.slice(1) || 'heute', angekommen = null;
function eingang() {
  const h = location.hash.slice(1); if (!/^[kabex]=/.test(h)) return;
  const q = new URLSearchParams(h);
  if (q.get('k')) {
    const key = q.get('k').toUpperCase().replace(/[^A-Z2-7]/g, '');
    if (base32ToBytes(key).length >= 10) angekommen = { art: 'k', key, n: (q.get('n') || '').slice(0, 40) };
    ziel = 'einrichten';
  } else if (q.get('a')) {
    const a = decJson(q.get('a'));
    if (a && /^[0-9a-f]{16}$/.test(a.a) && typeof a.z === 'string') {
      const alt = S.anfragen.find(x => x.a === a.a);
      if (!alt) { S.anfragen.unshift({ a: a.a, z: a.z.slice(0, 300), u: String(a.u || '').slice(0, 120), k: String(a.k || '').slice(0, 80), g: String(a.g || '').slice(0, 200), n: String(a.n || '').slice(0, 40), t: +a.t || Date.now(), at: Date.now() }); S.anfragen = S.anfragen.slice(0, 30); save(); }
      ziel = 'anfrage/' + a.a;
    } else ziel = 'heute';
  } else if (q.get('b')) {
    const [p, s] = q.get('b').split('.'); const d = decJson(p);
    if (d && d.von && d.bis) {
      S.berichte = S.berichte.filter(x => !(x.d.von === d.von && x.d.bis === d.bis));
      S.berichte.unshift({ p, s: s || '', d, at: Date.now() }); S.berichte.sort((x, y) => y.d.bis.localeCompare(x.d.bis)); S.berichte = S.berichte.slice(0, 60);
      if (d.n && !S.name) S.name = d.n;
      save(); ziel = 'bericht/' + d.bis;
    } else ziel = 'berichte';
  } else if (q.get('e')) {
    const e = decJson(q.get('e')); angekommen = e && typeof e.t === 'string' ? { art: 'e', t: e.t.slice(0, 600), v: String(e.v || '').slice(0, 40) } : null; ziel = 'fuerdich';
  } else if (q.get('x')) {
    const x = decJson(q.get('x')); if (x && x.n && !S.name) { S.name = String(x.n).slice(0, 40); save(); }
    ziel = 'entfernen';
  }
  history.replaceState(null, '', '#' + ziel); // Daten aus der Adresszeile nehmen
}

// ---------- PIN-Sperre ----------
async function pinHash(pin, salt) { return bytesToB64u(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(salt + '|' + pin)))); }
const entsperrt = () => !S.pin || sessionStorage.getItem('lbOffen') === '1';
function sperrBild() {
  $('tab').classList.add('hidden');
  app.innerHTML = `<div class="lock"><img src="${ICON}" alt=""><h1>Lumen Begleiter</h1><p class="small">Bitte deine PIN eingeben.</p>
    <input type="password" inputmode="numeric" autocomplete="off" id="pinIn" maxlength="8"><div class="err" id="pinErr"></div><button class="btn pri" id="pinOk">Öffnen</button></div>`;
  let fehl = 0;
  const go = async () => {
    if (await pinHash($('pinIn').value, S.pin.salt) === S.pin.hash) { sessionStorage.setItem('lbOffen', '1'); $('tab').classList.remove('hidden'); zeige(); }
    else { fehl++; $('pinErr').textContent = 'Die PIN stimmt nicht.'; $('pinIn').value = ''; if (fehl >= 5) { $('pinOk').disabled = true; setTimeout(() => { $('pinOk').disabled = false; fehl = 0; }, 30000); $('pinErr').textContent = 'Zu viele Versuche. Bitte 30 Sekunden warten.'; } }
  };
  $('pinOk').onclick = go; $('pinIn').onkeydown = e => { if (e.key === 'Enter') go(); }; $('pinIn').focus();
}

// ---------- Seiten ----------
let codeTimer = null;
function codeLaufen(elCode, elBar, elRest) {
  clearInterval(codeTimer);
  const tick = async () => {
    if (!document.body.contains(elCode)) return clearInterval(codeTimer);
    const c = await totpJetzt(); const rest = 30 - Math.floor(Date.now() / 1000) % 30;
    elCode.textContent = zeigCode(c); elBar.style.width = (rest / 30 * 100) + '%'; elRest.textContent = `gilt noch ${rest} Sekunden`;
  };
  tick(); codeTimer = setInterval(tick, 1000);
}
const letzterBericht = () => S.berichte[0] && S.berichte[0].d;

function heute() {
  if (!S.key) return einrichtenLeer();
  const b = letzterBericht();
  const offen = S.anfragen.find(x => !x.antwort && Date.now() - x.at < 3 * 86400000);
  const erm = S.erm[0];
  let schutz;
  if (!b) schutz = `<div class="li">${SVG.schild}<div>Noch kein Wochenbericht<em>Er kommt per E-Mail mit einem Link. Tippe darauf, dann erscheint er hier.</em></div></div>`;
  else {
    const probleme = (b.g ? 1 : 0) + (b.wa ? 1 : 0) + (b.gl ? 1 : 0) + (b.gs ? 0 : 1);
    schutz = probleme ? `<div class="li warn">${SVG.warn}<div><span class="dot bad"></span>Bitte den Bericht ansehen<em>Bericht vom ${datum(b.bis)}: ${[b.g ? 'Lumen wurde gelöscht' : '', b.wa ? 'Wächter war aus' : '', b.gl ? 'Schutz gelockert' : '', b.gs ? '' : 'Schutz nicht eingerichtet'].filter(Boolean).join(', ')}</em></div></div>`
      : `<div class="li">${SVG.schild}<div><span class="dot"></span>Schutz lief die ganze Woche<em>laut Bericht vom ${datum(b.bis, { weekday: 'long', day: 'numeric', month: 'long' })}</em></div></div>`;
  }
  app.innerHTML = kopf('Begleiter', 'für ' + name()) +
    `<div class="card"><div class="lbl">Freigabe-Code</div><div class="code" id="c"></div><div class="bar"><i id="cb"></i></div><div class="small center" id="cr" style="margin-top:7px"></div>
      <p class="small center" style="margin:8px 0 0">Diesen Code nennst du ${esc(name())}, z. B. am Telefon, für eine Freigabe oder zum Entfernen von Lumen.</p></div>
     <div class="card"><div class="lbl">Auf einen Blick</div>${schutz}
      ${offen ? `<a class="li" href="#anfrage/${offen.a}" style="text-decoration:none;color:inherit">${SVG.uhr}<div>Offene Anfrage<em>${esc(offen.z.replace(/^kanal:/, 'Telegram '))}</em></div>${SVG.pfeil}</a>`
        : `<div class="li">${SVG.uhr}<div>Keine offene Anfrage<em>Anfragen kommen als Link per Nachricht</em></div></div>`}
      <div class="li">${SVG.herz}<div>${erm ? 'Letzte Ermutigung ' + vor(erm.at) : 'Noch keine Ermutigung geschickt'}<em>${erm && Date.now() - erm.at < 3 * 86400000 ? 'Schön, dass du da bist.' : 'Vielleicht heute ein kurzes Wort?'}</em></div></div></div>
     <a class="btn pri" href="#ermutigen">Ermutigung schreiben</a>`;
  codeLaufen($('c'), $('cb'), $('cr'));
}

function einrichtenLeer() {
  app.innerHTML = kopf('Lumen Begleiter', 'für Vertrauenspersonen') +
    `<div class="card"><h2>Willkommen</h2><p>Mit dieser kleinen App begleitest du jemanden, der Lumen auf dem Mac nutzt. Du gibst Seiten frei, liest den Wochenbericht und schickst Ermutigungen. Es braucht kein Konto, und alles bleibt auf deinem Handy.</p>
     <p><b>So richtest du sie ein:</b></p><ol style="padding-left:20px;margin:0 0 6px"><li>Öffne auf dem Mac in Lumen die Einstellungen (mit deinem Passwort).</li><li>Unter «Vertrauensperson» bei «Freigabe aus der Ferne» den QR-Code anzeigen.</li><li>Scanne ihn mit der Kamera dieses Handys und öffne den Link.</li></ol></div>
     <div class="card"><div class="lbl">Oder Schlüssel eintippen</div><input type="text" id="kIn" placeholder="z. B. ABCD EFGH …" autocomplete="off" autocapitalize="characters" spellcheck="false">
     <label for="nIn">Name der Person, die du begleitest</label><input type="text" id="nIn" maxlength="40" placeholder="z. B. Jonathan">
     <div class="err" id="kErr"></div><button class="btn pri" id="kOk">Einrichten</button></div>`;
  $('kOk').onclick = () => {
    const k = $('kIn').value.toUpperCase().replace(/[^A-Z2-7]/g, '');
    if (base32ToBytes(k).length < 10) { $('kErr').textContent = 'Der Schlüssel ist zu kurz. Bitte genau so eintippen, wie Lumen ihn zeigt.'; return; }
    S.key = k; S.name = $('nIn').value.trim().slice(0, 40) || S.name; save(); toast('Eingerichtet'); location.hash = 'heute';
  };
}

function einrichten() {
  const a = angekommen && angekommen.art === 'k' ? angekommen : null;
  if (!a) return einrichtenLeer();
  if (!S.key || S.key === a.key) { S.key = a.key; if (a.n) S.name = a.n; save(); angekommen = null; return fertig(); }
  app.innerHTML = kopf('Neuer Schlüssel') + `<div class="card"><p>Dieser Link enthält einen neuen Schlüssel${a.n ? ' für ' + esc(a.n) : ''}. Der bisherige Schlüssel wird ersetzt. Codes für den alten Mac gelten danach nicht mehr in dieser App.</p>
    <p class="small">Übernimm ihn nur, wenn du den QR-Code gerade selbst in Lumen gescannt hast.</p>
    <button class="btn pri" id="ja">Neuen Schlüssel übernehmen</button><a class="btn" href="#heute">Abbrechen</a></div>`;
  $('ja').onclick = () => { S.key = a.key; if (a.n) S.name = a.n; save(); angekommen = null; fertig(); };
  function fertig() {
    history.replaceState(null, '', '#heute');
    app.innerHTML = kopf('Eingerichtet', 'für ' + name()) + `<div class="card"><h2>Alles bereit</h2><p>Ab jetzt siehst du hier den Freigabe-Code. Anfragen, Wochenberichte und Antworten kommen als Links per Nachricht oder E-Mail. Ein Tipp darauf öffnet sie hier.</p>
      <div class="tip"><b>Tipp:</b> ${/iPhone|iPad/.test(navigator.userAgent) ? 'Tippe unten in Safari auf «Teilen» und dann «Zum Home-Bildschirm».' : 'Tippe im Browser-Menü auf «Zum Startbildschirm hinzufügen».'} So findest du den Begleiter wie eine App.</div>
      <div class="tip">Du kannst die App mit einer PIN schützen: unter «Hilfe» ganz unten.</div>
      <a class="btn pri" href="#heute">Weiter</a></div>`;
  }
}

async function anfrage(id) {
  const a = S.anfragen.find(x => x.a === id);
  if (!a) { location.hash = 'heute'; return; }
  const zielName = a.z.startsWith('kanal:') ? 'Telegram-Kanal ' + a.z.slice(6) : a.z;
  const wer = a.n || name();
  let html = `<a class="back" href="#heute">‹ Heute</a>` +
    `<div class="card"><div class="lbl">Anfrage von ${esc(wer)} · ${vor(a.t)}</div><p class="small">${esc(wer)} möchte ${a.z.startsWith('kanal:') ? 'diesem Kanal beitreten' : 'diese gesperrte Seite öffnen'}:</p>
      <div class="req">${esc(zielName)}</div>${a.u && a.u !== a.z && !a.u.startsWith('Telegram') ? `<p class="small">Genaue Adresse: ${esc(a.u)}</p>` : ''}
      ${a.k ? `<p class="small">Lumen sagt: «${esc(a.k)}».</p>` : ''}${a.g ? `<p class="small">Grund von ${esc(wer)}: «${esc(a.g)}»</p>` : '<p class="small">Ohne Grund angegeben.</p>'}</div>`;
  if (!S.key) { app.innerHTML = html + `<div class="card"><p>Der Begleiter ist auf diesem Handy noch nicht eingerichtet. Ohne Schlüssel kann er keinen Antwort-Code machen.</p><a class="btn pri" href="#einrichten">Einrichten</a></div>`; return; }
  if (a.antwort) {
    const dauer = a.antwort === 'immer' ? 'immer' : a.antwort === 'stunde' ? 'für 1 Stunde' : '';
    if (dauer) {
      const c = await anfrageCode(a.a, a.z, a.antwort);
      const text = `Mein Antwort-Code für ${zielName} (${dauer}): ${zeigCode(c)}`;
      html += `<div class="card"><div class="lbl">Deine Antwort: ${dauer} erlauben</div><div class="code">${zeigCode(c)}</div>
        <p class="small center">Schick ${esc(wer)} diesen Code. ${esc(wer)} gibt ihn auf der gesperrten Seite ein. Er gilt nur für diese Seite und bleibt gültig, bis er benutzt ist.</p>${teilenKnoepfe(text, 'Lumen: Antwort-Code')}
        <button class="btn" id="neu">Antwort ändern</button></div>`;
    } else {
      const text = `Ich möchte ${zielName} lieber nicht freigeben. Lass uns bei Gelegenheit kurz darüber reden.`;
      html += `<div class="card"><div class="lbl">Deine Antwort: lieber nicht</div><p>Du musst nichts weiter tun. Die Seite bleibt gesperrt. Wenn du magst, schreib ${esc(wer)} ein paar freundliche Worte dazu:</p>${teilenKnoepfe(text, 'Lumen: Anfrage')}<button class="btn" id="neu">Antwort ändern</button></div>`;
    }
    app.innerHTML = html;
    $('neu').onclick = () => { delete a.antwort; save(); anfrage(id); };
    return;
  }
  html += `<div class="card"><div class="lbl">Deine Antwort</div><button class="btn pri" data-d="stunde">1 Stunde erlauben</button><button class="btn" data-d="immer">Immer erlauben</button><button class="btn nein" data-d="nein">Lieber nicht</button>
    <p class="small" style="margin:12px 0 0">Du schickst ${esc(wer)} danach den Antwort-Code. Er gilt nur für diese eine Seite.</p></div>
    <div class="tip">Im Zweifel lieber nur für 1 Stunde. Wenn dir die Seite unklar ist, frag nach, bevor du antwortest.</div>`;
  app.innerHTML = html;
  app.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { a.antwort = b.dataset.d; save(); anfrage(id); });
}

async function bericht(bis) {
  const e = S.berichte.find(x => x.d.bis === bis) || S.berichte[0];
  if (!e) { location.hash = 'berichte'; return; }
  const d = e.d, ok = await siegelOk(e.p, e.s), glaube = d.md === 'g', wer = d.n || name();
  const tageN = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'], start = new Date(d.von + 'T12:00:00').getDay();
  const tn = i => ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][(start + i) % 7];
  const zeile = (t, v, warn) => `<div class="num${warn ? ' warn' : ''}"><span>${t}</span><b>${v}</b></div>`;
  const std = m => `${Math.floor(m / 60)} Std. ${m % 60} Min.`;
  let html = `<a class="back" href="#berichte">‹ Berichte</a>` + kopf('Wochenbericht', `${datum(d.von)} bis ${datum(d.bis)} · ${wer}`);
  if (!glaube && d.tg) {
    html += `<div class="card"><div class="lbl">Die Woche</div><div class="days">${[...d.tg].map((c, i) => `<div><b class="${c === 'g' ? 'g' : c === 'f' ? 'f' : ''}"></b>${tn(i)}</div>`).join('')}</div>
      <div class="small">${d.r} von 7 Tagen gut${d.f ? ` · ${d.f} schwer` : ''}${d.o ? ` · ${d.o} nicht eingetragen` : ''} · aktueller Lauf ${d.st} ${d.st === 1 ? 'Tag' : 'Tage'}</div>
      ${Array.isArray(d.w) && d.w.length ? `<div class="weeks">${[...d.w, d.r].map((n, i, l) => `<div><i style="height:${Math.max(4, n / 7 * 64)}px"></i>${i === l.length - 1 ? 'diese' : '−' + (l.length - 1 - i)}</div>`).join('')}</div><div class="small center">gute Tage pro Woche</div>` : ''}</div>`;
  }
  html += `<div class="card" style="padding-top:8px">` +
    (glaube ? '' : zeile('Notfall-Knopf, davon widerstanden', `${d.nf} · ${d.nw}`)) +
    zeile('Fokus-Unterbrechungen', d.fo) + zeile('Bewegung statt Bildschirm', d.be + '-mal') +
    zeile('Gesperrte Seiten', d.p) + zeile('Verwischte Bilder', d.i) + zeile('Surfzeit', std(d.min || 0)) +
    zeile('Freigaben von dir', d.fr) + ((d.vg || d.ve) ? zeile('Verlauf gelöscht', `${d.vg}× ganz${d.ve ? `, ${d.ve} Einträge` : ''}`) : '') +
    zeile('Einstellungen geändert', d.ae) + zeile('Schutz gelockert', d.gl, d.gl > 0) +
    (d.g ? zeile('Lumen gelöscht (sofort wiederhergestellt)', d.g + '-mal', true) : '') +
    (d.an ? zeile('Antrag zum Entfernen gestellt', d.an + '-mal', true) : '') +
    (d.ao ? zeile('Antrag zum Entfernen', 'wartet auf dich', true) : '') +
    zeile('Lumen-Wächter', d.gs ? (d.wa ? `${d.wa} Min. aus` : 'lief immer') : 'nicht eingerichtet', !d.gs || d.wa > 0) +
    `<div class="seal ${ok ? 'ok' : 'no'}">${SVG.schild.replace('<svg', '<svg')}${ok ? 'Echt: versiegelt von Lumen auf dem Mac' : S.key ? 'Ohne gültiges Siegel. Im Zweifel nachfragen.' : 'Siegel kann ohne Einrichtung nicht geprüft werden.'}</div></div>`;
  const tips = [];
  if (d.g || d.wa || (!d.gs)) tips.push(`Der Schutz war nicht die ganze Zeit aktiv. Frag ${esc(wer)} ruhig und ohne Vorwurf, was passiert ist.`);
  if (d.gl) tips.push('Der Schutz wurde gelockert. Das geht nur mit deinem Passwort. Weisst du noch, wofür?');
  if (!glaube && d.f) tips.push(`Ein schwerer Tag ist kein Ende. Ein kurzes «Ich bin da, steh wieder auf» hilft oft mehr als jede Frage.`);
  if (!glaube && !d.f && d.r >= 5) tips.push(`Eine gute Woche. Sag es ${esc(wer)}. Anerkennung stärkt.`);
  if (!glaube && d.nw) tips.push(`${d.nw}-mal hat ${esc(wer)} im schwierigen Moment widerstanden. Das ist echte Stärke.`);
  if (tips.length) html += `<div class="card"><div class="lbl">Was jetzt?</div>${tips.map(t => `<p>${t}</p>`).join('')}<a class="btn pri" href="#ermutigen">Ermutigung schreiben</a></div>`;
  html += `<p class="small center">Der Bericht enthält nur Zahlen. Das Tagebuch bleibt immer privat.</p>`;
  app.innerHTML = html;
}

function berichte() {
  const l = S.berichte;
  app.innerHTML = kopf('Berichte', l.length ? `${l.length} ${l.length === 1 ? 'Woche' : 'Wochen'} auf diesem Handy` : '') +
    (l.length ? `<div class="card list">${l.map(e => `<a href="#bericht/${e.d.bis}">${SVG.bericht.replace('<svg', '<svg class="ic"')}<div>${datum(e.d.von)} bis ${datum(e.d.bis)}<em>${e.d.md === 'g' ? `${e.d.p} gesperrte Seiten` : `${e.d.r} von 7 Tagen gut`}${e.d.g || e.d.wa || e.d.gl ? ' · bitte ansehen' : ''}</em></div>${SVG.pfeil}</a>`).join('')}</div>`
      : `<div class="card empty">Noch kein Bericht.<br>Der Wochenbericht kommt per E-Mail mit einem Link. Tippe darauf, dann erscheint er hier.</div>`);
}

const VORSCHLAEGE = ['Ich bete für dich.', 'Stark, diese Woche!', 'Ein schwerer Tag ist nicht das Ende. Steh wieder auf, ich bin da.', 'Ich bin stolz auf dich.', 'Du bist nicht allein.', 'Gott hat dich nicht aufgegeben. Ich auch nicht.'];
const WORTE = ['«Fürchte dich nicht, ich bin mit dir.» (Jes 41,10)', '«Meine Gnade genügt dir.» (2 Kor 12,9)', '«Alles vermag ich durch den, der mich stärkt.» (Phil 4,13)', '«Kommt alle zu mir, die ihr mühselig und beladen seid; ich will euch erquicken.» (Mt 11,28)', '«Der Herr ist mein Hirte, mir wird nichts mangeln.» (Ps 23,1)', '«Seid stark und unverzagt.» (Jos 1,9)'];
function ermutigen() {
  app.innerHTML = kopf('Ermutigen', 'erscheint auf der Lumen-Startseite') +
    `<div class="card"><div class="lbl">Vorschläge</div>${VORSCHLAEGE.map(v => `<button class="chip" data-v="${esc(v)}">${esc(v)}</button>`).join('')}<button class="chip" data-wort="1">Ein Bibelwort</button></div>
     <div class="card"><div class="lbl">Deine Worte an ${esc(name())}</div><textarea id="t" maxlength="500" placeholder="Ein paar Worte …"></textarea>
     <label for="v">Dein Name (freiwillig)</label><input type="text" id="v" maxlength="40" value="${esc(S.ich || '')}" placeholder="z. B. Paul">
     <button class="btn pri" id="los">Weiter zum Senden</button><div id="senden"></div></div>
     <p class="small center">Öffnet ${esc(name())} den Link in Lumen auf dem Mac, erscheint die Ermutigung still auf der Startseite.</p>`;
  app.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { const t = $('t'); t.value = (t.value.trim() ? t.value.trim() + ' ' : '') + b.dataset.v; b.classList.add('on'); });
  app.querySelector('[data-wort]').onclick = e => { const t = $('t'); t.value = (t.value.trim() ? t.value.trim() + '\n' : '') + WORTE[Math.floor(Math.random() * WORTE.length)]; e.target.classList.add('on'); };
  $('los').onclick = () => {
    const t = $('t').value.trim(); if (!t) { toast('Bitte zuerst ein paar Worte schreiben.'); return; }
    S.ich = $('v').value.trim().slice(0, 40); S.erm.unshift({ at: Date.now() }); S.erm = S.erm.slice(0, 50); save();
    const link = BASE + '#e=' + encJson({ t, v: S.ich, d: Date.now() });
    const text = `${t}${S.ich ? '\n– ' + S.ich : ''}\n\nFür deine Lumen-Startseite: ${link}`;
    $('senden').innerHTML = `<p class="small" style="margin-top:14px">Wie möchtest du es schicken?</p>${teilenKnoepfe(text, 'Ein Wort für dich')}`;
    $('los').classList.add('hidden');
  };
}

function fuerDich() {
  const e = angekommen && angekommen.art === 'e' ? angekommen : null;
  if (!e) { location.hash = 'heute'; return; }
  $('tab').classList.add('hidden');
  app.innerHTML = kopf('Ein Wort für dich', e.v ? 'von ' + e.v : 'von deiner Vertrauensperson') +
    `<div class="card"><p class="serif" style="font-size:21px;line-height:1.4;white-space:pre-wrap">${esc(e.t)}</p></div>
     <p class="small center">Öffnest du diesen Link in Lumen auf dem Mac, steht die Ermutigung auch auf deiner Startseite.</p>`;
}

async function entfernen() {
  const wer = name();
  app.innerHTML = `<a class="back" href="#heute">‹ Heute</a>` + kopf('Antrag zum Entfernen', wer) +
    `<div class="card"><p>${esc(wer)} hat beantragt, Lumen vom Mac zu entfernen. Nach 24 Stunden Bedenkzeit wurde der Antrag nochmals bestätigt.</p>
      <p><b>Du entscheidest.</b> Wenn du nicht einverstanden bist, tu einfach nichts. Dann bleibt Lumen, und der Antrag verfällt nach 7 Tagen.</p>
      <div class="tip">Am besten sprecht ihr zuerst miteinander. Frag, was dahintersteht. Ist es ein schwerer Moment, oder eine überlegte Entscheidung?</div></div>` +
    (S.key ? `<div class="card"><div class="lbl">Wenn du zustimmst</div><p class="small">Ruf ${esc(wer)} an und nenn den aktuellen Code. Er gilt nur etwa eine Minute.</p><div class="code" id="c"></div><div class="bar"><i id="cb"></i></div><div class="small center" id="cr" style="margin-top:7px"></div></div>`
      : `<div class="card"><p>Der Begleiter ist auf diesem Handy noch nicht eingerichtet. Nimm deine Code-App oder richte den Begleiter ein.</p><a class="btn" href="#einrichten">Einrichten</a></div>`);
  if (S.key) codeLaufen($('c'), $('cb'), $('cr'));
}

// Kurs «Gemeinsam unterwegs»: Leitfaden je Lektion (Inhalt in kurs-daten.js, gleich wie in Lumen)
function kurs(arg) {
  const K = window.LUMEN_KURS; if (!K) { location.hash = 'hilfe'; return; }
  const n = Math.max(1, Math.min(K.lektionen.length, parseInt(arg, 10) || S.kursN || 1));
  S.kursN = n; save();
  const l = K.lektionen[n - 1];
  app.innerHTML = `<a class="back" href="#hilfe">‹ Hilfe</a>` + kopf('Gemeinsam unterwegs', 'Leitfaden für eure Gespräche') +
    `<p class="small">Wähle die Lektion, die gerade dran ist. ${esc(name().replace(/^./, c => c.toUpperCase()))} kann dir die Fragen auch per Mail schicken.</p>
     <div class="kurswahl">${K.lektionen.map((x, i) => `<a href="#kurs/${i + 1}" class="${i + 1 === n ? 'on' : ''}" aria-label="Lektion ${i + 1}: ${esc(x.t)}">${i + 1}</a>`).join('')}</div>
     <div class="card"><div class="lbl">Lektion ${n}</div><h2 class="kursh">${esc(l.t)}</h2>
      <p>Darum geht es: ${esc(l.kurz)}</p>
      <div class="lbl" style="margin-top:12px">Fragen, die du stellen kannst</div>
      <ol class="kursf">${l.vp.map(f => `<li>${esc(f)}</li>`).join('')}</ol>
      <div class="tip"><b>Für dich:</b> ${esc(l.tip)}</div>
      <details style="margin-top:8px"><summary>Was ${esc(name())} in dieser Lektion liest</summary>${l.p.map(p => `<p>${esc(p)}</p>`).join('')}<p><b>Übung:</b> ${esc(l.u)}</p></details>
     </div>
     <div class="card"><div class="lbl">Wenn es ernst wird</div><p>Bei Lebensgefahr 144 (in der Schweiz) oder 112 (in ganz Europa). Wer reden muss: Die Dargebotene Hand, Telefon 143, Tag und Nacht. In Lumen gibt es unter «Anlaufstellen» weitere Stellen, auch für Deutschland, Österreich, Frankreich und Italien.</p></div>
     <div class="nav2">${n > 1 ? `<a class="btn" href="#kurs/${n - 1}">‹ Lektion ${n - 1}</a>` : '<span></span>'}${n < K.lektionen.length ? `<a class="btn" href="#kurs/${n + 1}">Lektion ${n + 1} ›</a>` : ''}</div>`;
}

function hilfe() {
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  app.innerHTML = kopf('Hilfe', 'gut begleiten') +
    `<div class="card">
      <a class="btn pri" href="#kurs">Kurs «Gemeinsam unterwegs»: Leitfaden</a>
     </div>
     <div class="card">
      <details open><summary>Deine Rolle</summary><p>Du bist kein Aufpasser, sondern ein Freund an der Seite. ${esc(name())} hat dich selbst gewählt. Lumen gibt dir nur das in die Hand, was ${esc(name())} mit dir teilen will: Freigaben, Zahlen und eine Verbindung für gute Worte.</p></details>
      <details><summary>Wenn eine Anfrage kommt</summary><ul><li>Schau dir die Seite in Ruhe an. Im Zweifel nur für 1 Stunde erlauben.</li><li>«Immer erlauben» nur, wenn die Seite wirklich harmlos ist.</li><li>Ablehnen ist in Ordnung. Sag kurz und freundlich, warum.</li></ul></details>
      <details><summary>Wenn der Bericht einen schweren Tag zeigt</summary><ul><li>Kein Vorwurf, keine Predigt. Scham macht es schlimmer.</li><li>Frag nach dem Moment davor: müde, allein, gestresst?</li><li>Erinnere an den Neuanfang. Jeder Tag zählt neu.</li></ul></details>
      <details><summary>Warnzeichen im Bericht</summary><p>Rot markiert ist, wenn Lumen gelöscht wurde, der Wächter aus war oder der Schutz gelockert wurde. Das kann harmlose Gründe haben (z. B. ein Mac-Update). Frag einfach nach.</p></details>
      <details><summary>Antrag zum Entfernen</summary><p>Lumen lässt sich nur mit deiner Zustimmung entfernen. Nach 24 Stunden Bedenkzeit bekommst du eine Nachricht. Stimmst du zu, nennst du den Code am Telefon. Tust du nichts, bleibt Lumen.</p></details>
      <details><summary>Datenschutz</summary><p>Es gibt keinen Server und kein Konto. Anfragen, Berichte und Ermutigungen reisen nur in den Links, die ihr euch selbst schickt. Der Teil des Links, der die Daten trägt, wird nie an eine Webseite gesendet. Alles bleibt im Speicher dieses Browsers auf deinem Handy.</p></details>
      <details><summary>Als App auf den Home-Bildschirm</summary><p>${ios ? 'In Safari unten auf «Teilen» tippen, dann «Zum Home-Bildschirm».' : 'Im Browser-Menü «Zum Startbildschirm hinzufügen» wählen.'} Öffne Links aus Nachrichten und E-Mails im selben Browser, dann landet alles hier.</p></details>
     </div>
     <div class="card"><div class="lbl">Einstellungen</div>
      <label for="nm">Name der Person, die du begleitest</label><input type="text" id="nm" maxlength="40" value="${esc(S.name || '')}">
      <button class="btn" id="nmOk">Speichern</button>
      <label>PIN für diese App</label><p class="small">${S.pin ? 'Die App ist mit einer PIN geschützt.' : 'Schützt den Begleiter, falls jemand anderes dein Handy in die Hand nimmt.'}</p>
      <input type="password" inputmode="numeric" id="pn" maxlength="8" placeholder="${S.pin ? 'Neue PIN' : '4 bis 8 Ziffern'}"><button class="btn" id="pnOk">${S.pin ? 'PIN ändern' : 'PIN festlegen'}</button>${S.pin ? '<button class="btn" id="pnWeg">PIN entfernen</button>' : ''}
      <label>Einrichtung</label><p class="small">${S.key ? 'Mit Lumen verbunden.' : 'Noch nicht verbunden.'}</p>${S.key ? '<button class="btn nein" id="reset">Begleiter auf diesem Handy zurücksetzen</button>' : '<a class="btn pri" href="#einrichten">Einrichten</a>'}
     </div><p class="small center">Lumen Begleiter · ohne Server · Daten bleiben auf diesem Handy</p>`;
  $('nmOk').onclick = () => { S.name = $('nm').value.trim().slice(0, 40); save(); toast('Gespeichert'); };
  $('pnOk').onclick = async () => {
    const p = $('pn').value; if (!/^\d{4,8}$/.test(p)) { toast('Bitte 4 bis 8 Ziffern.'); return; }
    const salt = bytesToB64u(crypto.getRandomValues(new Uint8Array(12))); S.pin = { salt, hash: await pinHash(p, salt) }; save(); sessionStorage.setItem('lbOffen', '1'); toast('PIN festgelegt'); hilfe();
  };
  if ($('pnWeg')) $('pnWeg').onclick = () => { delete S.pin; save(); toast('PIN entfernt'); hilfe(); };
  if ($('reset')) {
    let scharf = false;
    $('reset').onclick = () => {
      if (!scharf) { scharf = true; $('reset').textContent = 'Wirklich zurücksetzen? Nochmals tippen'; setTimeout(() => { scharf = false; if ($('reset')) $('reset').textContent = 'Begleiter auf diesem Handy zurücksetzen'; }, 5000); return; }
      S = { berichte: [], anfragen: [], erm: [] }; save(); toast('Zurückgesetzt'); location.hash = 'heute';
    };
  }
}

// ---------- Ablauf ----------
function zeige() {
  if (!entsperrt()) return sperrBild();
  const r = location.hash.slice(1) || 'heute';
  const [seite, arg] = r.split('/');
  $('tab').classList.remove('hidden');
  document.querySelectorAll('.tab a').forEach(a => a.classList.toggle('on', a.dataset.r === (seite === 'bericht' ? 'berichte' : seite === 'anfrage' || seite === 'entfernen' ? 'heute' : seite === 'kurs' ? 'hilfe' : seite)));
  clearInterval(codeTimer); window.scrollTo(0, 0);
  ({ heute, berichte, ermutigen, hilfe, einrichten, fuerdich: fuerDich, entfernen, kurs: () => kurs(arg), anfrage: () => anfrage(arg), bericht: () => bericht(arg) }[seite] || heute)();
}
window.addEventListener('hashchange', () => { eingang(); zeige(); });
eingang(); zeige();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
