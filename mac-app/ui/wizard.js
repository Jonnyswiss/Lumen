const k = window.lumen;
const steps = [...document.querySelectorAll('.step')];
const $ = id => document.getElementById(id);
let i = 0, platform = 'darwin', protectedNow = false, remoteDone = false;
const BROWSERS = ['Safari', 'Google Chrome', 'Firefox', 'Microsoft Edge', 'Opera', 'Brave Browser', 'Vivaldi', 'Arc', 'Tor Browser', 'Orion', 'DuckDuckGo', 'Chromium', 'Zen Browser', 'Min'];
const STREAMING = ['TV', 'Prime Video', 'Disney+', 'Netflix', 'Plex', 'Infuse', 'VLC', 'IINA', 'Movist', 'Kodi', 'QuickTime Player'];
const MSG_APPS = { whatsapp: ['WhatsApp'], telegram: ['Telegram', 'Telegram Desktop'], threema: ['Threema', 'Threema Beta'], zoom: ['zoom.us'] };

// Linien-Symbole (Strich 1.7, 24er Raster, wie im Rest von Lumen)
const ICONS = {
  kacheln: '<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><path d="M16.75 14v5.5M14 16.75h5.5"/>',
  schloss: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><path d="M12 14.5v2.5"/>',
  auge: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  augeZu: '<path d="M3 3l18 18"/><path d="M10.6 5.6A9.8 9.8 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.9 3.7M6.4 6.5C3.9 8.2 2.5 12 2.5 12S6 18.5 12 18.5c1.7 0 3.2-.5 4.5-1.2"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  fenster: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M3 9h18"/><circle cx="6.2" cy="6.8" r=".6" fill="currentColor"/><circle cx="8.4" cy="6.8" r=".6" fill="currentColor"/><path d="M9 14.5l2 2 4-4"/>',
  sprechblase: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 3.5V17A1.5 1.5 0 0 1 4 15.5z"/><path d="M8.5 9.5h7M8.5 12.5h4.5"/>',
  mond: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/><path d="M16.5 4v3M15 5.5h3"/>',
  schild: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6z"/><path d="M12 8v7.5M9.3 10.6h5.4"/>',
  handy: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/><rect x="9.5" y="7" width="5" height="5" rx="1"/><path d="M12 9.5h0"/>',
  haken: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".9" fill="currentColor" stroke="none"/>',
  links: '<path d="M15 5l-7 7 7 7"/>',
  weg: '<path d="M12 3v18M8 7.5h8"/><path d="M5 21c2-3 4.5-4.5 7-4.5s5 1.5 7 4.5"/>'
};
const svg = (n, w = 1.7) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${n === 'haken' ? 2.2 : w}" stroke-linecap="round" stroke-linejoin="round">${ICONS[n]}</svg>`;
document.querySelectorAll('[data-i]').forEach(el => { el.innerHTML = svg(el.dataset.i); });
document.querySelectorAll('[data-s]').forEach(el => { el.innerHTML = window.lumenSvg ? window.lumenSvg(el.dataset.s, 30) : ''; });

const val = g => document.querySelector(`[data-group="${g}"] .sel`).dataset.value;
document.querySelectorAll('[data-group]').forEach(g => g.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  g.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b));
}));
const msgGewaehlt = () => [...document.querySelectorAll('#msgWahl .m.sel')].map(b => b.dataset.m);
document.querySelectorAll('#msgWahl .m').forEach(b => b.onclick = () => { b.classList.toggle('sel'); $('tgZeile').classList.toggle('hidden', !msgGewaehlt().includes('telegram')); });

// Passwort: Stärke und Auge
function staerke(p) {
  if (!p) return 0;
  let s = p.length >= 10 ? 2 : 1;
  if (p.length >= 14) s++;
  if ((/[a-zäöü]/.test(p) && /[A-ZÄÖÜ]/.test(p)) || /[\d\W_]/.test(p)) s++;
  if (/^(.)\1+$/.test(p) || /^(1234|abcd|passwort|password|qwert)/i.test(p)) s = 1;
  return Math.min(4, p.length < 10 ? 1 : s);
}
const STXT = ['Tipp: Drei Wörter, die nur sie kennt, sind stark und leicht zu merken.', 'Noch zu kurz. Bitte mindestens 10 Zeichen.', 'Geht. Etwas länger wäre besser.', 'Gut.', 'Sehr gut.'];
$('pin1').addEventListener('input', () => { const s = staerke($('pin1').value); $('staerke').className = 'staerke s' + s; $('stxt').textContent = STXT[s]; $('pinMsg').textContent = ''; });
let offen = false;
$('auge').innerHTML = svg('auge');
$('auge').onclick = () => { offen = !offen; for (const f of ['pin1', 'pin2']) $(f).type = offen ? 'text' : 'password'; $('auge').innerHTML = svg(offen ? 'augeZu' : 'auge'); };

const sichtbar = () => steps.filter(s => !(!['darwin', 'win32'].includes(platform) && ['protect', 'remote'].includes(s.dataset.step)));
function show(richtung = 1) {
  const st = steps[i], name = st.dataset.step;
  steps.forEach((s, n) => { s.classList.toggle('on', n === i); s.classList.toggle('gone', richtung > 0 ? n < i : false); });
  const v = sichtbar().filter(s => s.dataset.step !== 'welcome' && s.dataset.step !== 'done');
  const pos = v.indexOf(st) + 1;
  $('prog').style.visibility = name === 'welcome' ? 'hidden' : 'visible';
  $('barI').style.width = name === 'done' ? '100%' : (pos / (v.length + 1) * 100) + '%';
  $('stepTxt').textContent = name === 'done' ? 'Fertig' : `Schritt ${pos} von ${v.length}`;
  $('back').style.visibility = i > 0 && name !== 'done' && name !== 'remote' && !(name === 'protect' && protectedNow) ? 'visible' : 'hidden';
  $('next').textContent = { welcome: 'Einrichtung beginnen', protect: 'Jetzt schützen', remote: remoteDone ? 'Gescannt, weiter' : 'QR-Code anzeigen', done: 'Lumen starten' }[name] || 'Weiter';
  $('skip').classList.toggle('hidden', !(name === 'protect' || (name === 'remote' && !remoteDone)));
  if (name === 'done') zusammenfassung();
  if (name === 'pin') setTimeout(() => $('pin1').focus(), 250);
  if (name === 'leiste') leisteZeigen();
  if (name === 'privat') privatZeigen();
}
function weiter() { const v = sichtbar(); i = steps.indexOf(v[v.indexOf(steps[i]) + 1]); show(1); }
function zurueck() { const v = sichtbar(); const j = v.indexOf(steps[i]); if (j > 0) { i = steps.indexOf(v[j - 1]); show(-1); } }

function zusammenfassung() {
  const q = val('quiet'), m = +val('minutes'), msg = msgGewaehlt();
  const N = { whatsapp: 'WhatsApp', telegram: 'Telegram', threema: 'Threema', zoom: 'Zoom' };
  const rows = [
    ['Ausrichtung', { katholisch: 'Katholisch', christlich: 'Christlich', ohne: 'Ohne Konfession' }[val('ausrichtung')]],
    ['Lumen für', val('modus') === 'glaube' ? 'Sicher surfen und Glauben' : 'Kampf gegen Unreinheit'],
    ['Filter', val('strictness') === 'strict' ? 'Streng' : 'Normal'],
    ['Andere Browser', val('blockBrowsers') === 'yes' ? 'Gesperrt' : 'Erlaubt'],
    ['Film- und Video-Apps', val('streaming') === 'block' ? 'Gesperrt' : 'Erlaubt'],
    ['Messenger und Zoom', msg.length ? msg.map(x => N[x]).join(', ') : 'Keine'],
    ['Seitenleiste', leisteW ? leisteW.wahl().length + ' Werkzeuge' : null],
    [pvTouch ? 'Touch ID schützt' : 'Dein Code schützt', pvGew ? pvGew.length + ' Bereiche' : null],
    ['Nachtruhe', q ? q.split('-').map(x => +x.split(':')[0]).join(' bis ') + ' Uhr' : 'Keine'],
    ['Surfzeit pro Tag', m ? (m / 60) + (m === 60 ? ' Stunde' : ' Stunden') : 'Unbegrenzt']
  ];
  if (['darwin', 'win32'].includes(platform)) {
    rows.push(['Schutz gegen Entfernen', protectedNow ? 'Eingerichtet' : null]);
    rows.push(['Freigabe-Code', remoteDone ? 'Eingerichtet' : null]);
  }
  $('sum').innerHTML = rows.map(([a, b]) => `<li><span>${a}</span>${b ? `<b>${b}</b>` : '<b class="offen">Später in den Einstellungen</b>'}</li>`).join('');
}

async function saveAll() {
  const quiet = val('quiet').split('-');
  const patch = {
    strictness: val('strictness'),
    blockedApps: [...(val('blockBrowsers') === 'yes' ? BROWSERS : []), ...(val('streaming') === 'block' ? STREAMING : []), ...msgGewaehlt().flatMap(m => MSG_APPS[m])],
    messenger: msgGewaehlt(), telegramNurKontakte: $('tgKontakte').checked,
    modus: val('modus'),
    quietFrom: quiet[0] || '', quietTo: quiet[1] || '',
    browserMinutes: +val('minutes'),
    setupDone: true
  };
  return k.settings('save', { patch, newPin: $('pin1').value });
}

// Touch ID / Code: selbst wählen, was geschützt ist (19.12.). Passwörter immer, nicht abwählbar.
let pvGew = null, pvTouch = true;
const PV_STANDARD = ['tagebuch', 'notizen', 'haushalt', 'passwoerter', 'profil', 'mail', 'verlauf', 'sicherung'];
async function privatZeigen() {
  if (pvGew) return;
  let info = null; try { info = await k.privatWahl('get'); } catch {}
  if (!info) { $('pvWahl').textContent = ''; return; }
  pvTouch = info.touchId; if (!pvTouch) { $('pvTitel').textContent = 'Was soll dein Code schützen?'; $('pvLead').textContent = 'Diese Bereiche gehen erst mit deinem eigenen Code oder dem Passwort deines Mac-Kontos auf, damit niemand am Mac hineinschaut. Du kannst das jederzeit ändern.'; }
  pvGew = info.bereiche.filter(b => b.fest || PV_STANDARD.includes(b.k)).map(b => b.k);
  const box = $('pvWahl'); box.textContent = '';
  const zahl = () => { $('pvZahl').textContent = `${pvGew.length} gewählt · Passwörter sind immer geschützt`; };
  for (const b of info.bereiche) {
    const el = document.createElement('button'); el.type = 'button'; el.className = 'pv' + (b.fest ? ' fest' : '');
    el.setAttribute('aria-pressed', String(pvGew.includes(b.k))); el.append(b.t);
    if (b.fest) { const sm = document.createElement('small'); sm.textContent = 'immer'; el.append(sm); el.setAttribute('aria-disabled', 'true'); }
    else el.onclick = () => { pvGew = pvGew.includes(b.k) ? pvGew.filter(x => x !== b.k) : [...pvGew, b.k]; el.setAttribute('aria-pressed', String(pvGew.includes(b.k))); zahl(); };
    box.append(el);
  }
  zahl();
}
// Seitenleiste wählen (Aufräumen 19.12.): Messenger aus dem Schritt davor kommen dazu
let leisteW = null;
function leisteZeigen() {
  const m = msgGewaehlt();
  if (!leisteW) leisteW = window.lumenLeisteWahl($('leisteWahl'), { messenger: m, gewaehlt: [...window.LUMEN_LEISTE_STANDARD, ...m], onChange: l => { $('leisteZahl').textContent = `${l.length} gewählt · jederzeit änderbar`; } });
  else leisteW.messenger(m);
}
$('next').onclick = async () => {
  const name = steps[i].dataset.step;
  if (name === 'welcome' && $('vorname').value.trim()) k.look('set', { name: $('vorname').value.trim() });
  if (name === 'ausrichtung') {
    const ar = val('ausrichtung'); k.look('set', { ausrichtung: ar });
    $('mGlaubeT').textContent = ar === 'ohne' ? 'Sicher surfen und gut durch den Tag' : 'Sicher surfen und im Glauben wachsen';
    $('mGlaubeS').textContent = 'Gefilterter Browser, Apps und Zeiten, ' + (ar === 'katholisch' ? 'Tagesheiliger, Bibel' : ar === 'christlich' ? 'Bibellese, Bibel' : 'Gedanke für jeden Tag') + ', Kalender, Werkzeuge und ein Tagebuch für jeden Tag.';
  }
  if (name === 'pin') {
    const a = $('pin1').value, b = $('pin2').value;
    if (a.length < 10) return ($('pinMsg').textContent = 'Bitte mindestens 10 Zeichen.');
    if (a !== b) return ($('pinMsg').textContent = 'Die beiden Eingaben stimmen nicht überein.');
    $('pinMsg').textContent = '';
  }
  if (name === 'time') {
    $('next').disabled = true;
    const r = await saveAll();
    $('next').disabled = false;
    if (!r.ok) { $('pinMsg').textContent = r.error || 'Konnte nicht speichern.'; i = steps.findIndex(s => s.dataset.step === 'pin'); return show(-1); }
  }
  if (name === 'protect') {
    $('next').disabled = true; $('protMsg').style.color = '#857a6a'; $('protMsg').textContent = 'Warte auf das Administrator-Passwort …';
    const r = await k.settings('protect');
    $('next').disabled = false;
    if (!r.ok) { $('protMsg').style.color = ''; $('protMsg').textContent = r.error; return; }
    $('protMsg').textContent = ''; protectedNow = true;
  }
  if (name === 'remote' && !remoteDone) {
    $('next').disabled = true; $('remoteMsg').textContent = '';
    const r = await k.settings('remoteSetup');
    $('next').disabled = false;
    if (!r || !r.ok) { $('remoteMsg').textContent = (r && r.error) || 'Nicht möglich. Das geht auch später in den Einstellungen.'; return; }
    window.lumenQR($('qr'), r.begleiter || r.uri); $('qrKey').textContent = r.key;
    $('qrWechsel').onclick = ev => {
      ev.preventDefault();
      const app = $('qrWechsel').dataset.app !== '1'; $('qrWechsel').dataset.app = app ? '1' : '';
      window.lumenQR($('qr'), app ? r.uri : (r.begleiter || r.uri));
      $('qrSchritte').innerHTML = app ? '<li>Auf dem Handy eine Code-App öffnen, z. B. Google Authenticator oder Microsoft Authenticator.</li><li>«Code hinzufügen» wählen und diesen QR-Code scannen.</li><li>Fertig. Der Eintrag heisst «Lumen».</li>'
        : '<li>Die Vertrauensperson öffnet die Kamera ihres Handys und richtet sie auf diesen QR-Code.</li><li>Sie tippt auf den Link. Es öffnet sich der <b>Lumen Begleiter</b>, eine kleine App für ihr Handy.</li><li>Fertig. Dort sieht sie den Code, deine Anfragen und den Wochenbericht.</li>';
      $('qrWechsel').textContent = app ? 'Lieber den Lumen Begleiter?' : 'Lieber eine Code-App wie Google Authenticator?';
    };
    $('qrBox').classList.remove('hidden'); remoteDone = true; return show(0);
  }
  if (name === 'leiste' && leisteW) { try { await k.leiste('setzen', leisteW.wahl()); } catch {} }
  if (name === 'privat' && pvGew) { try { await k.privatWahl('setzen', pvGew); } catch {} }
  if (name === 'done') return k.ui('closeWizard');
  weiter();
};
$('skip').onclick = () => {
  const name = steps[i].dataset.step;
  if (name === 'protect') $('doneText').textContent = 'Lumen filtert ab jetzt. Den Schutz gegen Entfernen kannst du später beim Zahnrad oben in der Leiste einrichten.';
  i = steps.findIndex(s => s.dataset.step === 'done'); show(1);
};
$('back').onclick = zurueck;
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !$('next').disabled && document.activeElement.tagName !== 'BUTTON') $('next').click(); });
k.settings('get').then(s => {
  platform = s.platform;
  if (s.festplatte === false) { $('fvHint').classList.remove('hidden'); if (s.platform === 'win32') $('fvName').textContent = 'BitLocker'; }
  show();
});
$('fvLink').onclick = e => { e.preventDefault(); k.settings('openFileVault'); };
show();

// Sprache gleich auf der Willkommensseite wählen; Lumen lädt die Seite danach in der neuen Sprache
(function () {
  const box = $('sprache'); if (!box) return;
  const markieren = l => box.querySelectorAll('button').forEach(b => b.classList.toggle('sel', b.dataset.v === l));
  markieren(window.LUMEN_LANG || 'de');
  box.addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b || b.dataset.v === (window.LUMEN_LANG || 'de')) return; markieren(b.dataset.v); k.look('set', { sprache: b.dataset.v }); });
})();
