// Lumen – QR-Codes lesen (Kamera, Bild, Zwischenablage, offene Webseite) und erstellen. Alles lokal.
const $ = id => document.getElementById(id);
const Q = (c, a) => window.lumen.qr(c, a);
const LS = { get: (k, d) => { try { const v = JSON.parse(localStorage.getItem('qr.' + k)); return v == null ? d : v; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('qr.' + k, JSON.stringify(v)); } catch {} } };
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
let kopT = null;
const meldung = (t = 'Kopiert') => { $('kopiert').textContent = t; $('kopiert').classList.add('an'); clearTimeout(kopT); kopT = setTimeout(() => $('kopiert').classList.remove('an'), 1400); };
const kopiere = t => { navigator.clipboard.writeText(t).then(() => meldung()).catch(() => {}); };

// ---------- Tabs ----------
function zeigeTab(n) {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === n));
  $('t-lesen').classList.toggle('hidden', n !== 'lesen'); $('t-erstellen').classList.toggle('hidden', n !== 'erstellen');
  if (n !== 'lesen') kameraAus();
  if (n === 'erstellen') zeichne();
  LS.set('tab', n);
}
document.querySelectorAll('.tabs button').forEach(b => b.onclick = () => zeigeTab(b.dataset.t));

// ---------- Inhalt eines Codes verstehen ----------
const ent = s => String(s || '').replace(/\\([\\;,:"])/g, '$1');
function teile(body) { // KEY:wert;KEY:wert;; mit \-Maskierung
  const out = {}; let k = '', v = '', inK = true;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '\\' && i + 1 < body.length) { (inK ? (k += body[++i]) : (v += body[++i])); continue; }
    if (inK && c === ':') { inK = false; continue; }
    if (!inK && c === ';') { if (k) out[k.toUpperCase()] = v; k = ''; v = ''; inK = true; continue; }
    inK ? (k += c) : (v += c);
  }
  if (k && !inK) out[k.toUpperCase()] = v;
  return out;
}
function deute(t) {
  const s = String(t || '').trim();
  if (/^WIFI:/i.test(s)) { const f = teile(s.slice(5)); return { art: 'wlan', titel: 'WLAN', felder: [['Netzwerk', f.S || ''], ['Passwort', f.P || '(ohne Passwort)'], ['Sicherheit', (f.T || 'offen').replace('nopass', 'offen')]], pw: f.P || '' }; }
  if (/^BEGIN:VCARD/i.test(s)) {
    const z = s.replace(/\r?\n[ \t]/g, '').split(/\r?\n/), get = k => z.filter(l => new RegExp('^' + k + '[;:]', 'i').test(l)).map(l => ent(l.slice(l.indexOf(':') + 1)));
    const name = get('FN')[0] || (get('N')[0] || '').split(';').reverse().join(' ').trim();
    return { art: 'kontakt', titel: 'Kontakt', felder: [['Name', name], ...get('ORG').map(x => ['Firma', x.replace(/;/g, ' ')]), ...get('TEL').map(x => ['Telefon', x]), ...get('EMAIL').map(x => ['E-Mail', x]), ...get('ADR').map(x => ['Adresse', x.split(';').filter(Boolean).join(', ')]), ...get('URL').map(x => ['Webseite', x])].filter(x => x[1]) };
  }
  if (/^MECARD:/i.test(s)) { const f = teile(s.slice(7)); return { art: 'kontakt', titel: 'Kontakt', felder: [['Name', (f.N || '').split(',').reverse().join(' ').trim()], ['Telefon', f.TEL], ['E-Mail', f.EMAIL], ['Adresse', f.ADR], ['Webseite', f.URL]].filter(x => x[1]) }; }
  if (/^MATMSG:/i.test(s)) { const f = teile(s.slice(7)); return { art: 'mail', titel: 'E-Mail', felder: [['An', f.TO], ['Betreff', f.SUB], ['Text', f.BODY]].filter(x => x[1]) }; }
  if (/^mailto:/i.test(s)) { try { const u = new URL(s); return { art: 'mail', titel: 'E-Mail', felder: [['An', decodeURIComponent(u.pathname)], ['Betreff', u.searchParams.get('subject')], ['Text', u.searchParams.get('body')]].filter(x => x[1]) }; } catch {} }
  if (/^tel:/i.test(s)) return { art: 'tel', titel: 'Telefonnummer', felder: [['Nummer', s.slice(4)]] };
  if (/^(sms|smsto):/i.test(s)) { const [n, ...m] = s.replace(/^smsto:|^sms:/i, '').split(/[:?]/); return { art: 'tel', titel: 'SMS', felder: [['Nummer', n], ['Text', m.join(':').replace(/^body=/i, '')]].filter(x => x[1]) }; }
  if (/^geo:/i.test(s)) { const [la, lo] = s.slice(4).split(/[,;?]/); return { art: 'ort', titel: 'Ort', felder: [['Koordinaten', la + ', ' + lo]], url: `https://www.openstreetmap.org/?mlat=${encodeURIComponent(la)}&mlon=${encodeURIComponent(lo)}#map=16/${encodeURIComponent(la)}/${encodeURIComponent(lo)}` }; }
  if (/^BEGIN:VEVENT|^BEGIN:VCALENDAR/i.test(s)) { const g = k => ((s.match(new RegExp('^' + k + '[^:]*:(.*)$', 'im')) || [])[1] || '').trim(); const d = x => /^\d{8}/.test(x) ? x.slice(6, 8) + '.' + x.slice(4, 6) + '.' + x.slice(0, 4) + (x.length > 10 ? ' ' + x.slice(9, 11) + ':' + x.slice(11, 13) : '') : x; return { art: 'termin', titel: 'Termin', felder: [['Titel', ent(g('SUMMARY'))], ['Beginn', d(g('DTSTART'))], ['Ende', d(g('DTEND'))], ['Ort', ent(g('LOCATION'))]].filter(x => x[1]) }; }
  if (/^https?:\/\/\S+$/i.test(s)) return { art: 'link', titel: 'Link', text: s, url: s };
  if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i.test(s)) return { art: 'link', titel: 'Link', text: s, url: 'https://' + s };
  return { art: 'text', titel: 'Text', text: s };
}

// ---------- Ergebnis zeigen ----------
let zuletzt = LS.get('zuletzt', []);
async function zeigeErgebnis(roh, quelle) {
  const d = deute(roh), box = $('erg'); box.textContent = '';
  const p = await Q('pruefen', { text: roh, url: d.url || '' }) || {};
  const e = el('div', 'erg'), art = el('div', 'art', d.titel);
  if (p.gesperrt) { art.append(el('span', 'nein', 'In Lumen gesperrt')); e.append(art, el('div', 'inh', 'Der Inhalt dieses Codes wurde vom Filter ausgeblendet.')); box.append(e); return; }
  if (d.url) art.append(el('span', 'ok', 'Öffnet mit allen Schutzregeln'));
  e.append(art);
  if (d.text) e.append(el('div', 'inh', d.text));
  if (d.felder) { const dl = el('dl'); for (const [k, v] of d.felder) { dl.append(el('dt', '', k), el('dd', '', v)); } e.append(dl); }
  const b = el('div', 'btns');
  const knopf = (t, fn, sek) => { const x = el('button', sek ? 'sec' : '', t); x.onclick = fn; b.append(x); };
  if (d.url) knopf(d.art === 'ort' ? 'Auf der Karte zeigen' : 'Im Lumen-Browser öffnen', () => window.lumen.ui('openLink', d.url));
  if (d.art === 'wlan' && d.pw) knopf('Passwort kopieren', () => kopiere(d.pw));
  if (d.art === 'kontakt') knopf('Als Kontakt sichern', async () => { const r = await Q('vcf', roh.startsWith('BEGIN:VCARD') ? roh : null); if (r) meldung('Gesichert'); }, true);
  knopf(d.url ? 'Link kopieren' : 'Kopieren', () => kopiere(d.url || d.text || (d.felder || []).map(x => x[0] + ': ' + x[1]).join('\n')), !!d.url || d.art === 'wlan');
  e.append(b);
  if (d.art === 'wlan') e.append(el('p', 'hinweis', 'Mit dem Passwort kannst du dich oben rechts im WLAN-Menü des Mac verbinden.'));
  if (quelle) e.append(el('p', 'hinweis', quelle));
  box.append(e);
  zuletzt = [{ t: roh, z: Date.now() }].concat(zuletzt.filter(x => x.t !== roh)).slice(0, 15); LS.set('zuletzt', zuletzt); zeigeZuletzt();
}
function zeigeZuletzt() {
  const z = $('zuletzt'); z.textContent = ''; $('zlKarte').classList.toggle('hidden', !zuletzt.length);
  for (const x of zuletzt) {
    const d = deute(x.t), b = el('button'); b.append(el('span', '', d.text || (d.felder && d.felder[0] && d.felder[0][1]) || d.titel), el('small', '', d.titel + ' · ' + new Date(x.z).toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'))));
    b.onclick = () => zeigeErgebnis(x.t); z.append(b);
  }
}
$('zlLeer').onclick = () => { zuletzt = []; LS.set('zuletzt', zuletzt); zeigeZuletzt(); };

// ---------- Lesen aus Bildern ----------
const arbeit = document.createElement('canvas'), actx = arbeit.getContext('2d', { willReadFrequently: true });
function lies(quelle, w, h, max = 1400) {
  const f = Math.min(1, max / Math.max(w, h)); arbeit.width = Math.round(w * f); arbeit.height = Math.round(h * f);
  actx.drawImage(quelle, 0, 0, arbeit.width, arbeit.height);
  const d = actx.getImageData(0, 0, arbeit.width, arbeit.height); const r = window.lumenQRLesen(d.data, d.width, d.height);
  return r && r.data ? r.data : null;
}
function liesBild(src, quelle) {
  return new Promise(res => {
    const img = new Image();
    img.onload = () => { let r = lies(img, img.naturalWidth, img.naturalHeight); if (!r) r = lies(img, img.naturalWidth, img.naturalHeight, 800); if (!r) r = lies(img, img.naturalWidth, img.naturalHeight, 2600); if (r) zeigeErgebnis(r, quelle); res(r); };
    img.onerror = () => res(null); img.src = src;
  });
}
const keinCode = t => { const box = $('erg'); box.textContent = ''; box.append(el('div', 'leer', t)); };
async function liesDatei(file, quelle) {
  if (!file || !/^image\//.test(file.type)) return;
  const url = URL.createObjectURL(file); const r = await liesBild(url, quelle); URL.revokeObjectURL(url);
  if (!r) keinCode('In diesem Bild wurde kein QR-Code gefunden. Versuche einen schärferen oder grösseren Ausschnitt.');
}
$('wBild').onclick = () => $('datei').click();
$('datei').onchange = () => { liesDatei($('datei').files[0], 'Aus einem Bild gelesen.'); $('datei').value = ''; };
const kam = $('kam');
kam.addEventListener('dragover', e => { e.preventDefault(); kam.classList.add('drueber'); });
kam.addEventListener('dragleave', () => kam.classList.remove('drueber'));
kam.addEventListener('drop', e => { e.preventDefault(); kam.classList.remove('drueber'); liesDatei(e.dataTransfer.files[0], 'Aus einem Bild gelesen.'); });
document.addEventListener('paste', e => {
  if ($('t-lesen').classList.contains('hidden')) return;
  const it = [...(e.clipboardData || {}).items || []].find(i => i.type.startsWith('image/'));
  if (it) { e.preventDefault(); liesDatei(it.getAsFile(), 'Aus der Zwischenablage gelesen.'); }
  else { const t = e.clipboardData.getData('text'); if (t && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); zeigeErgebnis(t.trim()); } }
});
$('wSeite').onclick = async () => {
  keinCode('Die offene Webseite wird nach einem Code abgesucht …');
  const r = await Q('seite');
  if (!r || r.fehler) return keinCode((r && r.fehler) || 'Das ging nicht.');
  const gefunden = await liesBild(r.bild, 'Von der offenen Webseite gelesen: ' + (r.titel || ''));
  if (!gefunden) keinCode('Auf dem sichtbaren Teil der offenen Webseite wurde kein QR-Code gefunden. Scrolle so, dass der Code ganz zu sehen ist, und versuche es nochmals.');
};

// ---------- Kamera ----------
let strom = null, schleife = 0, letzter = '', letzterZ = 0, ohneT = null;
async function kameraAn() {
  if (window.lumenIOS) { const r = await Q('scannen'); if (r && r.text) zeigeErgebnis(r.text, 'Mit der Kamera gelesen.'); else if (r && r.fehler) keinCode(r.fehler); return; }
  const ok = await Q('kamera');
  if (ok === false) return keinCode('Lumen hat keinen Zugriff auf die Kamera. Du kannst ihn in den Systemeinstellungen unter «Datenschutz & Sicherheit» › «Kamera» erlauben.');
  try { strom = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); }
  catch { return keinCode('Die Kamera konnte nicht eingeschaltet werden. Ist sie in einer anderen App in Gebrauch?'); }
  const v = $('video'); v.srcObject = strom; await v.play().catch(() => {});
  v.classList.remove('hidden'); $('kRahmen').classList.remove('hidden'); $('kStopp').classList.remove('hidden'); $('kInfo').classList.add('hidden'); $('kStart').classList.add('hidden');
  let t0 = 0;
  const tick = ts => {
    schleife = requestAnimationFrame(tick);
    if (ts - t0 < 160 || v.readyState < 2) return; t0 = ts;
    const r = lies(v, v.videoWidth, v.videoHeight, 720);
    if (r && (r !== letzter || Date.now() - letzterZ > 4000)) {
      letzter = r; letzterZ = Date.now(); $('kRahmen').classList.add('treffer'); setTimeout(() => $('kRahmen').classList.remove('treffer'), 700);
      zeigeErgebnis(r, 'Mit der Kamera gelesen.'); weiter();
    }
  };
  schleife = requestAnimationFrame(tick); weiter();
}
function weiter() { clearTimeout(ohneT); ohneT = setTimeout(kameraAus, 120000); } // nach 2 Minuten ohne Code von selbst aus
function kameraAus() {
  cancelAnimationFrame(schleife); clearTimeout(ohneT);
  if (strom) { strom.getTracks().forEach(t => t.stop()); strom = null; }
  $('video').classList.add('hidden'); $('kRahmen').classList.add('hidden'); $('kStopp').classList.add('hidden'); $('kInfo').classList.remove('hidden'); $('kStart').classList.remove('hidden');
}
$('kStart').onclick = kameraAn; $('kStopp').onclick = kameraAus;
document.addEventListener('visibilitychange', () => { if (document.hidden) kameraAus(); });
window.addEventListener('pagehide', kameraAus);

// ---------- Erstellen ----------
const ARTEN = {
  link: ['Link', [['url', 'Webadresse', 'https://', 'text']]],
  text: ['Text', [['text', 'Text', 'Was soll im Code stehen?', 'area']]],
  wlan: ['WLAN', [['ssid', 'WLAN-Name', 'z. B. Familie Zuhause', 'text'], ['pw', 'Passwort', '', 'text'], ['sich', 'Sicherheit', '', 'sel:WPA=WPA/WPA2/WPA3,WEP=WEP,nopass=Ohne Passwort'], ['versteckt', 'Verstecktes Netzwerk', '', 'chk']]],
  kontakt: ['Kontakt', [['vor', 'Vorname', '', 'text', 1], ['nach', 'Nachname', '', 'text', 1], ['tel', 'Telefon', '+41 …', 'text'], ['mail', 'E-Mail', '', 'text'], ['firma', 'Firma', '', 'text'], ['web', 'Webseite', '', 'text']]],
  mail: ['E-Mail', [['an', 'An', 'name@beispiel.ch', 'text'], ['betreff', 'Betreff', '', 'text'], ['text', 'Text', '', 'area']]],
  tel: ['Telefon', [['tel', 'Telefonnummer', '+41 …', 'text']]],
  termin: ['Termin', [['titel', 'Titel', 'z. B. Pfarreifest', 'text'], ['ort', 'Ort', '', 'text'], ['von', 'Beginn', '', 'datetime-local', 1], ['bis', 'Ende', '', 'datetime-local', 1]]]
};
const FARBEN = [['#26304f', 'Nachtblau'], ['#111111', 'Schwarz'], ['#7a5615', 'Gold'], ['#3f5a36', 'Salbei'], ['#8f3a2c', 'Rot']];
let art = LS.get('art', 'link'), werte = LS.get('werte', {}), farbe = LS.get('farbe', '#26304f');
if (!ARTEN[art]) art = 'link';
function artenZeigen() {
  const a = $('arten'); a.textContent = '';
  for (const [k, [n]] of Object.entries(ARTEN)) { const b = el('button', k === art ? 'on' : '', n); b.onclick = () => { art = k; LS.set('art', k); artenZeigen(); felderZeigen(); zeichne(); }; a.append(b); }
}
function felderZeigen() {
  const f = $('felder'); f.textContent = ''; let zwei = null;
  for (const [id, lab, ph, typ, paar] of ARTEN[art][1]) {
    const w = (werte[art] ||= {});
    let feld;
    if (typ === 'chk') { const l = el('label', 'chk'); const c = el('input'); c.type = 'checkbox'; c.checked = !!w[id]; c.onchange = () => { w[id] = c.checked; spar(); }; l.append(c, document.createTextNode(lab)); f.append(l); continue; }
    const l = el('label', 'fl', lab);
    if (typ === 'area') { feld = el('textarea'); }
    else if (typ.startsWith('sel:')) { feld = el('select'); for (const o of typ.slice(4).split(',')) { const [v, n] = o.split('='); const op = el('option', '', n); op.value = v; feld.append(op); } }
    else { feld = el('input'); feld.type = typ; }
    feld.placeholder = ph || ''; feld.value = w[id] != null ? w[id] : (typ.startsWith('sel:') ? 'WPA' : ''); feld.oninput = () => { w[id] = feld.value; spar(); };
    l.append(feld);
    if (paar) { if (!zwei) { zwei = el('div', 'zwei'); f.append(zwei); } zwei.append(l); if (zwei.children.length === 2) zwei = null; } else f.append(l);
  }
}
let sparT = null;
function spar() { clearTimeout(sparT); sparT = setTimeout(() => LS.set('werte', werte), 400); zeichne(); }
const esc = s => String(s || '').replace(/([\\;,:"])/g, '\\$1');
const vEsc = s => String(s || '').replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
const ics = v => v ? v.replace(/[-:]/g, '').slice(0, 13) + '00' : '';
function inhalt() {
  const w = werte[art] || {};
  switch (art) {
    case 'link': { const u = (w.url || '').trim(); return !u || u === 'https://' ? '' : /^[a-z]+:/i.test(u) ? u : 'https://' + u; }
    case 'text': return (w.text || '').trim();
    case 'wlan': return w.ssid ? `WIFI:T:${w.sich || 'WPA'};S:${esc(w.ssid)};${w.sich === 'nopass' ? '' : 'P:' + esc(w.pw) + ';'}${w.versteckt ? 'H:true;' : ''};` : '';
    case 'kontakt': return (w.vor || w.nach || w.tel || w.mail) ? ['BEGIN:VCARD', 'VERSION:3.0', `N:${vEsc(w.nach)};${vEsc(w.vor)};;;`, `FN:${vEsc([w.vor, w.nach].filter(Boolean).join(' '))}`, w.firma && 'ORG:' + vEsc(w.firma), w.tel && 'TEL;TYPE=CELL:' + w.tel, w.mail && 'EMAIL:' + w.mail, w.web && 'URL:' + w.web, 'END:VCARD'].filter(Boolean).join('\n') : '';
    case 'mail': { if (!w.an && !w.betreff) return ''; const p = new URLSearchParams(); if (w.betreff) p.set('subject', w.betreff); if (w.text) p.set('body', w.text); const q = p.toString().replace(/\+/g, '%20'); return 'mailto:' + (w.an || '') + (q ? '?' + q : ''); }
    case 'tel': return w.tel ? 'tel:' + w.tel.replace(/[^\d+]/g, '') : '';
    case 'termin': return w.titel && w.von ? ['BEGIN:VEVENT', 'SUMMARY:' + vEsc(w.titel), w.ort && 'LOCATION:' + vEsc(w.ort), 'DTSTART:' + ics(w.von), w.bis && 'DTEND:' + ics(w.bis), 'END:VEVENT'].filter(Boolean).join('\n') : '';
  }
  return '';
}
function farbenZeigen() {
  const f = $('farben'); f.textContent = 'Farbe';
  for (const [c, n] of FARBEN) { const b = el('button', c === farbe ? 'on' : ''); b.style.background = c; b.title = n; b.setAttribute('aria-label', n); b.onclick = () => { farbe = c; LS.set('farbe', c); farbenZeigen(); zeichne(); }; f.append(b); }
}
let aktuell = '';
async function zeichne() {
  if ($('t-erstellen').classList.contains('hidden')) return;
  const t = inhalt(), cv = $('qr'); aktuell = t;
  $('unterZ').textContent = $('unter').value; LS.set('unter', $('unter').value);
  const ctx = cv.getContext('2d');
  if (!t) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.fillStyle = '#b9ab93'; ctx.font = '600 26px Nunito, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('Fülle links etwas aus', cv.width / 2, cv.height / 2); $('qrInfo').textContent = ''; ['sichern', 'kopie', 'drucken'].forEach(id => $(id).disabled = true); return; }
  try {
    await window.lumenQRCode.toCanvas(cv, t, { width: 520, margin: 2, errorCorrectionLevel: t.length > 600 ? 'L' : 'M', color: { dark: farbe, light: '#ffffff' } });
    cv.style.width = ''; cv.style.height = '';
    $('qrInfo').textContent = art === 'wlan' ? 'Gäste halten die Handy-Kamera darauf und sind sofort im WLAN.' : t.length > 300 ? 'Viel Inhalt macht den Code feiner. Kurz gehalten lässt er sich leichter lesen.' : '';
    ['sichern', 'kopie', 'drucken'].forEach(id => $(id).disabled = false);
  } catch { $('qrInfo').textContent = 'Das ist zu viel Inhalt für einen QR-Code. Kürze den Text.'; ['sichern', 'kopie', 'drucken'].forEach(id => $(id).disabled = true); }
}
function bildMitText() { // Code mit Beschriftung als Bild
  const qr = $('qr'), txt = $('unter').value.trim(), c = document.createElement('canvas'), x = c.getContext('2d'), rand = 40;
  c.width = qr.width + rand * 2; c.height = qr.height + rand * 2 + (txt ? 70 : 0);
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(qr, rand, rand);
  if (txt) { x.fillStyle = farbe; x.font = '600 34px Fraunces, Georgia, serif'; x.textAlign = 'center'; x.fillText(txt, c.width / 2, qr.height + rand + 46, c.width - rand * 2); }
  return c.toDataURL('image/png');
}
const dateiname = () => 'QR-Code ' + (($('unter').value.trim() || ARTEN[art][0]).replace(/[\\/:*?"<>|]/g, '').slice(0, 40)) + '.png';
$('sichern').onclick = async () => { if (!aktuell) return; const r = await Q('sichern', { bild: bildMitText(), name: dateiname() }); if (r) meldung('Gesichert'); };
$('kopie').onclick = async () => { if (!aktuell) return; if (await Q('bildKopieren', bildMitText())) meldung('Bild kopiert'); };
$('drucken').onclick = () => { if (!aktuell) return; $('druckBild').src = $('qr').toDataURL('image/png'); $('druckText').textContent = $('unter').value; setTimeout(() => window.print(), 80); };
$('unter').value = LS.get('unter', ''); $('unter').oninput = zeichne;

// ---------- Start ----------
artenZeigen(); felderZeigen(); farbenZeigen(); zeigeZuletzt();
Q('start').then(r => { if (r && r.q) { zeigeTab('erstellen'); art = /^https?:/.test(r.q) ? 'link' : 'text'; (werte[art] ||= {})[art === 'link' ? 'url' : 'text'] = r.q; artenZeigen(); felderZeigen(); zeichne(); } else zeigeTab(LS.get('tab', 'lesen')); });
window.lumenQRDeute = deute; // für Tests
