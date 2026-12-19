const k = window.lumen;
const $ = id => document.getElementById(id);
const BOOL = ['zuhauseSchutz', 'enabled', 'blockDomains', 'blockExtended', 'blockKeywords', 'safeSearch', 'imageFilter', 'videoFilter', 'textFilter', 'systemWide', 'focusGuard', 'riskLearning', 'shopMode', 'youtubeRuhig', 'vpnSperren', 'fremdeBrowserSperren'];
const say = (el, text, err) => { el.textContent = text; el.classList.toggle('err', !!err); };

function summary(s) {
  const lines = [
    s.enabled ? 'Filter ist eingeschaltet.' : 'Filter ist ausgeschaltet.',
    `Gesperrte Apps: ${s.blockedApps.length ? s.blockedApps.join(', ') : 'keine'}.`,
    s.browserMinutes ? `Tageslimit Browser: ${s.browserMinutes} Minuten (heute genutzt: ${s.usage.used}).` : 'Kein Tageslimit für den Browser.',
    s.focusGuard ? `Fokus-Wächter: nach ${s.focusMinutes} Minuten Ablenkung.` : 'Fokus-Wächter ist aus.',
    s.eveningFrom ? `Abendruhe ab ${s.eveningFrom} Uhr.` : 'Keine Abendruhe.',
    s.reportEmail ? 'Wochenbericht geht an die Vertrauensperson.' : 'Kein Wochenbericht eingerichtet.',
    s.quietFrom && s.quietTo ? `Sperrzeit: ${s.quietFrom} bis ${s.quietTo} Uhr.` : 'Keine Sperrzeit.'
  ];
  const box = $('summary'); box.textContent = '';
  for (const l of lines) { const p = document.createElement('p'); p.textContent = l; p.style.margin = '0 0 4px'; box.append(p); }
}

async function render() {
  const s = await k.settings('get');
  $('lock').classList.toggle('hidden', s.unlocked);
  $('lockOuter').classList.toggle('hidden', s.unlocked);
  $('main').classList.toggle('hidden', !s.unlocked);
  (s.unlocked ? $('rmSlot') : $('rmHome')).append($('rmCard'));
  $('rmCard').classList.toggle('card', !s.unlocked);
  if (!s.unlocked) { summary(s); $('unlockPin').focus(); return; }
  sauber();
  if (location.hash && !window.__sprung) { const z = document.getElementById(location.hash.slice(1)); if (z) { window.__sprung = 1; setTimeout(() => z.scrollIntoView({ block: 'start' }), 80); } } // aus der Schnellsuche (⌘K)
  const prot0 = s.protected && s.daemon;
  $('stProt').textContent = prot0 ? 'Geschützt' : 'Noch nicht geschützt'; $('stProt').className = prot0 ? 'ok' : 'warn';
  $('stProtS').textContent = prot0 ? 'Wächter läuft' : 'Schutz unten einrichten';
  $('stProtIc').className = 't ' + (prot0 ? 'salbei' : 'terra');
  $('stStr').textContent = !s.enabled ? 'Filter aus' : s.strictness === 'strict' ? 'Streng' : 'Normal';
  $('stStrS').textContent = [s.imageFilter && 'Bilder', s.videoFilter && 'Videos', s.textFilter && 'Texte'].filter(Boolean).join(', ') || 'nur Adressen';
  for (const b of BOOL) $(b).checked = !!s[b];
  $('strictness').value = s.strictness;
  $('blockedApps').value = s.blockedApps.join('\n');
  $('appAusnahmen').value = (s.appAusnahmen || []).join('\n');
  const ART = { browser: 'unbekannter Browser', vpn: 'VPN', proxy: 'Proxy' };
  $('erkanntListe').textContent = (s.erkannt || []).length
    ? s.erkannt.map(x => `${x.name} (${ART[x.art] || x.art}, ${new Date(x.t).toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'))} ${new Date(x.t).toLocaleTimeString((window.LUMEN_LOCALE || 'de-CH'), { hour: '2-digit', minute: '2-digit' })})`).join(' · ')
    : 'Bisher nichts.';
  loadApps();
  remoteRender(s);
  webappsRender(s);
  $('browserMinutes').value = s.browserMinutes || 0;
  $('quietFrom').value = s.quietFrom || '';
  $('quietTo').value = s.quietTo || '';
  $('appLimits').value = s.appLimits.map(l => `${l.app} = ${l.minutes}`).join('\n');
  const ma = s.messenger || []; $('mWhatsapp').checked = ma.includes('whatsapp'); $('mTelegram').checked = ma.includes('telegram'); $('mThreema').checked = ma.includes('threema'); $('mZoom').checked = ma.includes('zoom');
  $('telegramNurKontakte').checked = s.telegramNurKontakte !== false;
  $(s.modus === 'glaube' ? 'modusGlaube' : 'modusKampf').checked = true;
  $('blocklist').value = s.blocklist.join('\n');
  $('allowlist').value = s.allowlist.join('\n');
  $('eveningFrom').value = s.eveningFrom || ''; $('eveningTo').value = s.eveningTo || '06:00';
  $('reportEmail').value = s.reportEmail || ''; $('reportDay').value = String(s.reportDay ?? 1);
  k.settings('report').then(r => { if (!r || !r.ok) return; $('reportPreview').textContent = r.text;
    $('riskInfo').textContent = r.risk.length ? 'Bisher gelernt: schwierig ist es oft ' + r.risk.join(' und ') + '.' : 'Bisher noch keine wiederkehrenden schwierigen Zeiten erkannt.'; });
  $('focusMinutes').value = s.focusMinutes ?? 15; $('focusLongMinutes').value = s.focusLongMinutes ?? 60; $('focusSites').value = (s.focusSites || []).join('\n');
  $('pinInfo').textContent = s.hasPin
    ? 'Ein Passwort ist gesetzt. Zum Ändern hier ein neues eingeben.'
    : 'Noch kein Passwort gesetzt. Die Vertrauensperson sollte jetzt eines festlegen und für sich behalten.';
  $('lockNow').classList.toggle('hidden', !s.hasPin);
  const prot = s.protected && s.daemon;
  $('protStatus').className = 'status' + (prot ? '' : ' off');
  $('protStatus').textContent = prot ? '✓ Geschützt: Einstellungen und Wächter-Dienst sind im System verankert.' : '⚠︎ Noch nicht geschützt';
  $('protText').textContent = prot
    ? 'Änderungen brauchen ab jetzt zusätzlich das Administrator-Passwort des Macs. Der Wächter-Dienst setzt App-Sperren und Zeitlimits durch, auch wenn Lumen geschlossen ist.'
    : 'Legt die Einstellungen geschützt im System ab und startet den Wächter-Dienst für App-Sperren und Zeitlimits. macOS fragt dabei nach dem Administrator-Passwort. Damit der Schutz wirkt, sollte das tägliche Benutzerkonto ein Standardkonto sein und nur die Vertrauensperson das Administrator-Passwort kennen.';
  $('protect').classList.toggle('hidden', prot);
  // Festplatten-Verschlüsselung (FileVault bzw. BitLocker)
  const win = s.platform === 'win32', fv = win ? 'BitLocker (Geräteverschlüsselung)' : 'FileVault';
  $('fvBox').classList.toggle('hidden', s.festplatte == null);
  $('fvTitel').textContent = s.festplatte ? '✓ ' + fv + ' ist eingeschaltet' : '⚠︎ ' + fv + ' ist ausgeschaltet';
  $('fvText').textContent = s.festplatte
    ? 'Die Festplatte ist verschlüsselt. Das Tagebuch ist zusätzlich von Lumen verschlüsselt.'
    : 'Das Tagebuch ist von Lumen verschlüsselt. Damit auch alle übrigen Daten sicher sind, falls das Gerät verloren geht, sollte ' + fv + ' eingeschaltet werden. Das braucht das Administrator-Passwort.';
  $('fvOeffnen').classList.toggle('hidden', !!s.festplatte);
  $('unprotect').classList.toggle('hidden', !prot);
}

$('fvOeffnen').onclick = () => k.settings('openFileVault');
$('unlockForm').onsubmit = async e => {
  e.preventDefault();
  say($('unlockMsg'), 'Prüfe …');
  const r = await k.settings('unlock', $('unlockPin').value);
  $('unlockPin').value = '';
  if (r.ok) { say($('unlockMsg'), ''); render(); } else say($('unlockMsg'), r.error || 'Falsches Passwort.', true);
};

$('save').onclick = async () => {
  const lines = id => $(id).value.split('\n').map(x => x.trim()).filter(Boolean);
  const patch = { strictness: $('strictness').value };
  for (const b of BOOL) patch[b] = $(b).checked;
  patch.blockedApps = lines('blockedApps');
  patch.appAusnahmen = lines('appAusnahmen');
  patch.blocklist = lines('blocklist');
  patch.allowlist = lines('allowlist');
  patch.browserMinutes = +$('browserMinutes').value || 0;
  patch.eveningFrom = $('eveningFrom').value.trim(); patch.eveningTo = $('eveningTo').value.trim() || '06:00';
  patch.reportEmail = $('reportEmail').value.trim(); patch.reportDay = +$('reportDay').value;
  patch.focusMinutes = +$('focusMinutes').value || 15; patch.focusLongMinutes = +$('focusLongMinutes').value || 0; patch.focusSites = lines('focusSites');
  patch.quietFrom = $('quietFrom').value.trim();
  patch.quietTo = $('quietTo').value.trim();
  patch.messenger = [['mWhatsapp', 'whatsapp'], ['mTelegram', 'telegram'], ['mThreema', 'threema'], ['mZoom', 'zoom']].filter(([id]) => $(id).checked).map(([, m]) => m);
  patch.telegramNurKontakte = $('telegramNurKontakte').checked;
  patch.dienstRegeln = {}; for (const sel of document.querySelectorAll('#waRegeln select')) patch.dienstRegeln[sel.dataset.k] = sel.value;
  const waAn = [...document.querySelectorAll('#waListe input[data-k]')].filter(x => x.checked && !x.dataset.da).map(x => x.dataset.k), waWeg = [...document.querySelectorAll('#waListe input[data-id]')].filter(x => !x.checked && x.dataset.da).map(x => x.dataset.id);
  if (waAn.length || waWeg.length) { say($('saveMsg'), 'Web-Apps werden eingerichtet …'); const w = await k.settings('webapps', { an: waAn, weg: waWeg }); if (w && w.fehler) say($('saveMsg'), w.fehler, true); }
  patch.modus = $('modusGlaube').checked ? 'glaube' : 'kampf';
  patch.appLimits = lines('appLimits').map(l => { const [app, min] = l.split('='); return { app: (app || '').trim(), minutes: +(min || '').trim() || 0 }; }).filter(l => l.app);
  const arg = { patch };
  const a = $('newPin').value, b = $('newPin2').value;
  if (a || b) {
    if (a !== b) return say($('saveMsg'), 'Die beiden Passwörter stimmen nicht überein.', true);
    arg.newPin = a;
  }
  say($('saveMsg'), 'Speichere …');
  const r = await k.settings('save', arg);
  if (r.ok) { $('newPin').value = $('newPin2').value = ''; await render(); say($('saveMsg'), 'Gespeichert ✓'); }
  else say($('saveMsg'), r.error || 'Nicht gespeichert.', true);
};
$('lockNow').onclick = async () => { await k.settings('lock'); render(); };
$('protect').onclick = async () => {
  say($('protMsg'), 'Richte ein …');
  const r = await k.settings('protect');
  say($('protMsg'), r.ok ? 'Schutz eingerichtet.' : r.error, !r.ok); render();
};
$('unprotect').onclick = async () => {
  const r = await k.settings('unprotect');
  say($('protMsg'), r.ok ? 'Schutz aufgehoben.' : r.error, !r.ok); render();
};
k.on('settings-changed', render);
render();

$('sendReport').onclick = async () => { const r = await k.settings('sendReport'); $('sendReport').textContent = r.ok ? 'E-Mail ist vorbereitet ✓' : 'Bitte zuerst E-Mail eintragen und speichern'; };

// ---------- Apps mit Schaltern ----------
let APPS = [], appFilter = 'all';
async function loadApps() {
  const r = await k.settings('apps');
  if (!r || !r.ok) return;
  APPS = r.apps; renderApps();
}
function currentBlocked() { return $('blockedApps').value.split('\n').map(x => x.trim()).filter(Boolean); }
// Pro App: erlaubt, mit Tageslimit oder ganz gesperrt (Wunsch 17.12.). Schreibt in «Apps sperren» und «Tageslimits».
function currentLimits() { return new Map($('appLimits').value.split('\n').map(l => l.split('=')).filter(x => x[0] && x[0].trim()).map(([a, m]) => [a.trim().toLowerCase(), [a.trim(), Math.max(0, Math.round(+(m || '').trim() || 0))]])); }
function setLimits(map) { $('appLimits').value = [...map.values()].map(([a, m]) => `${a} = ${m}`).join('\n'); }
function appModus(a, modus, minuten) {
  const key = a.name.toLowerCase();
  const list = currentBlocked().filter(x => x.toLowerCase() !== key), lim = currentLimits(); lim.delete(key);
  if (modus === 'gesperrt') list.push(a.name);
  if (modus === 'limit') lim.set(key, [a.name, Math.min(600, Math.max(5, minuten || 60))]);
  $('blockedApps').value = list.join('\n'); setLimits(lim); renderApps();
  geaendert('app:' + key);
}
let zuOffen = false;
const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
function appZeile(a, isB, L) {
  const el = mk('div', 'app' + (isB ? ' gesperrt' : L ? ' limit' : ''));
  const ic = a.icon ? Object.assign(mk('img', 'ic'), { src: a.icon, alt: '' }) : mk('span', 'ic');
  const nm = mk('div', 'nm'); nm.append(mk('b', '', a.label), mk('small', '', a.locked ? 'Immer erlaubt' : (isB ? 'Ganz gesperrt' : L ? `${L[1]} Minuten pro Tag` : 'Erlaubt') + (a.missing ? ' · nicht installiert' : '')));
  el.append(ic, nm);
  if (L) {
    const st = mk('div', 'step'), minus = mk('button', '', '−'), plus = mk('button', '', '+');
    minus.title = '15 Minuten weniger'; plus.title = '15 Minuten mehr';
    minus.onclick = () => appModus(a, 'limit', L[1] - (L[1] > 15 ? 15 : 5));
    plus.onclick = () => appModus(a, 'limit', L[1] + 15);
    st.append(minus, `${L[1]} Min.`, plus); el.append(st);
  }
  const seg = mk('div', 'seg3' + (a.locked ? ' fest' : ''));
  for (const [v, c, t] of [['erlaubt', 'a', 'Erlaubt'], ['limit', 'l', 'Zeitlimit'], ['gesperrt', 'g', 'Gesperrt']]) {
    const on = v === (isB ? 'gesperrt' : L ? 'limit' : 'erlaubt');
    const b = mk('button', c + (on ? ' on' : ''), t); b.disabled = !!a.locked;
    if (!on) b.onclick = () => appModus(a, v, 60);
    seg.append(b);
  }
  el.append(seg); return el;
}
function renderApps() {
  const q = $('appSearch').value.trim().toLowerCase();
  const blocked = new Set(currentBlocked().map(x => x.toLowerCase())), lim = currentLimits();
  const box = $('apps'); box.innerHTML = '';
  let nb = 0, nl = 0; const weg = [];
  for (const a of APPS) {
    const key = a.name.toLowerCase(), isB = blocked.has(key), L = !isB && lim.get(key);
    if (isB) nb++; if (L) nl++;
    if (q && !a.label.toLowerCase().includes(q) && !a.name.toLowerCase().includes(q)) continue;
    if (appFilter === 'blocked' && !isB) continue;
    if (appFilter === 'limit' && !L) continue;
    if (appFilter === 'allowed' && (isB || L)) continue;
    if (a.missing && !q) { weg.push([a, isB, L]); continue; }
    box.append(appZeile(a, isB, L));
  }
  if (weg.length) {
    const nG = weg.filter(x => x[1]).length;
    const z = mk('div', 'zu', `${zuOffen ? '▾' : '▸'} ${weg.length} weitere App${weg.length > 1 ? 's' : ''} ${nG === weg.length ? 'vorsorglich gesperrt, aber' : ''} nicht installiert`.replace(/\s+/g, ' '));
    z.onclick = () => { zuOffen = !zuOffen; renderApps(); };
    box.append(z);
    if (zuOffen) for (const w of weg) box.append(appZeile(...w));
  }
  const chips = { all: 'Alle', blocked: `Gesperrt ${nb}`, limit: `Zeitlimit ${nl}`, allowed: 'Erlaubt' };
  document.querySelectorAll('#appFilter button').forEach(b => b.textContent = chips[b.dataset.f]);
  $('stApps').textContent = `${nb} gesperrt · ${nl} Zeitlimit`;
  $('navApps').textContent = nb + nl || '';
  if (!box.children.length) box.append(mk('p', 'leer', 'Keine passende App.'));
}
$('appLimits').addEventListener('input', renderApps);
$('appSearch').oninput = renderApps;
$('blockedApps').addEventListener('input', renderApps);
document.querySelectorAll('#appFilter button').forEach(b => b.onclick = () => { appFilter = b.dataset.f; document.querySelectorAll('#appFilter button').forEach(x => x.classList.toggle('on', x === b)); renderApps(); });
$('openST').onclick = () => k.settings('openScreenTime');

// ---------- Freigabe aus der Ferne ----------
function remoteRender(s) {
  $('remoteState').textContent = s.remoteCodes ? '✓ Eingerichtet. Freigaben per Code sind möglich.' : 'Noch nicht eingerichtet.';
  $('remoteSetup').textContent = s.remoteCodes ? 'Neu einrichten (alter Code wird ungültig)' : 'Freigabe-Codes einrichten';
  $('remoteRemove').classList.toggle('hidden', !s.remoteCodes);
  $('begleiterBtn').classList.toggle('hidden', !s.remoteCodes);
  meldungRender();
}
// QR-Code: zuerst für den Lumen Begleiter (Handy-Kamera öffnet den Link), auf Wunsch für eine Code-App
let remoteQ = null;
function remoteZeigen(r, art = 'begleiter') {
  remoteQ = r; $('remoteShow').classList.remove('hidden'); $('remoteKey').textContent = r.key;
  const b = art === 'begleiter' && r.begleiter;
  window.lumenQR($('remoteQR'), b ? r.begleiter : r.uri);
  $('remoteHow').textContent = b ? 'Mit der Kamera des Handys scannen und den Link öffnen. Der Begleiter ist dann eingerichtet. Tipp: danach «Zum Home-Bildschirm» wählen.'
    : 'iPhone: Kamera auf den Code richten → «Passwörter» öffnen → Bestätigungscode hinzufügen.';
  $('remoteSwitch').textContent = b ? 'Lieber eine Code-App? QR-Code für Code-App zeigen' : 'QR-Code für den Lumen Begleiter zeigen';
  $('remoteSwitch').parentElement.classList.toggle('hidden', !(r.uri && r.begleiter));
  $('remoteSwitch').dataset.art = b ? 'app' : 'begleiter';
}
$('remoteSwitch').onclick = e => { e.preventDefault(); if (remoteQ) remoteZeigen(remoteQ, $('remoteSwitch').dataset.art); };
$('begleiterBtn').onclick = async () => {
  $('remoteMsg').textContent = 'Einen Moment … macOS fragt nach dem Administrator-Passwort.';
  const r = await k.settings('begleiterLink');
  if (!r || !r.ok) { $('remoteMsg').textContent = (r && r.error) || 'Nicht möglich.'; return; }
  $('remoteMsg').textContent = 'Der bisherige Code in der Code-App bleibt gültig.';
  remoteZeigen(r);
};
$('remoteSetup').onclick = async () => {
  $('remoteMsg').textContent = 'Einen Moment …';
  const r = await k.settings('remoteSetup');
  if (!r || !r.ok) { $('remoteMsg').textContent = (r && r.error) || 'Nicht möglich.'; return; }
  $('remoteMsg').textContent = '';
  remoteZeigen(r);
  remoteRender({ remoteCodes: true });
};
const hideRemote = () => { remoteQ = null; $('remoteShow').classList.add('hidden'); $('remoteKey').textContent = ''; const c = $('remoteQR'); c.getContext('2d').clearRect(0, 0, c.width, c.height); };
$('remoteDone').onclick = hideRemote;
window.addEventListener('blur', hideRemote);
$('remoteRemove').onclick = async () => { const r = await k.settings('remoteRemove'); $('remoteMsg').textContent = r && r.ok ? 'Entfernt.' : ((r && r.error) || ''); if (r && r.ok) remoteRender({ remoteCodes: false }); };

// ---------- Sofort-Meldungen ----------
const mlFmt = ms => new Date(ms).toLocaleString((window.LUMEN_LOCALE || 'de-CH'), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
async function meldungRender() {
  const m = await k.meldung('get'); if (!m) return;
  const st = $('meldungState'), liste = $('meldungAbos'); liste.textContent = '';
  if (!m.bereit) st.textContent = /Win/.test(navigator.platform) ? 'Sofort-Meldungen gibt es vorerst nur am Mac.' : 'Dafür muss zuerst der geschützte Modus eingerichtet sein (unten bei «Schutz und Passwort»).';
  else if (!m.codes) st.textContent = 'Zuerst die Freigabe-Codes einrichten und den Begleiter damit verbinden.';
  else if (!m.abos.length) st.textContent = m.entfernt ? 'Kein Handy mehr verbunden: Die Mitteilungen wurden auf dem Handy abgeschaltet oder der Begleiter gelöscht.' : 'Noch kein Handy verbunden.';
  else st.textContent = `✓ ${m.abos.length === 1 ? 'Ein Handy bekommt' : m.abos.length + ' Handys bekommen'} Sofort-Meldungen.` + (m.schlange ? ` ${m.schlange} Meldung${m.schlange === 1 ? '' : 'en'} warten auf Internet.` : '');
  for (const a of m.abos) {
    const li = document.createElement('li');
    li.textContent = `${a.g || 'Handy'} · verbunden seit ${mlFmt(a.seit)}` + (a.ok ? ` · zuletzt angekommen ${mlFmt(a.ok)}` : '') + (a.fehler ? ` · Problem: ${a.fehler}` : '');
    liste.append(li);
  }
  $('meldungTest').classList.toggle('hidden', !m.abos.length);
  $('meldungWeg').classList.toggle('hidden', !m.abos.length);
  for (const id of ['meldungLink', 'meldungLinkOk']) $(id).disabled = !m.bereit || !m.codes;
}
$('meldungLinkOk').onclick = async () => {
  say($('meldungMsg'), 'Einen Moment …');
  const r = await k.meldung('link', $('meldungLink').value);
  say($('meldungMsg'), r && r.ok ? `Verbunden${r.geraet ? ' mit ' + r.geraet : ''}. Eine erste Meldung ist unterwegs.` : (r && r.error) || 'Nicht möglich.', !(r && r.ok));
  if (r && r.ok) $('meldungLink').value = '';
  meldungRender();
};
$('meldungTest').onclick = async () => { const r = await k.meldung('test'); say($('meldungMsg'), r && r.ok ? 'Testmeldung ist unterwegs.' : (r && r.error) || 'Nicht möglich.', !(r && r.ok)); setTimeout(meldungRender, 3000); };
$('meldungWeg').onclick = () => { $('meldungWegBox').classList.toggle('hidden'); $('meldungPin').focus(); };
$('meldungWegOk').onclick = async () => {
  const r = await k.meldung('loeschen', { abo: 'alle', pin: $('meldungPin').value }); $('meldungPin').value = '';
  say($('meldungMsg'), r && r.ok ? 'Entfernt. Das Handy bekommt keine Sofort-Meldungen mehr.' : (r && r.error) || 'Nicht möglich.', !(r && r.ok));
  if (r && r.ok) $('meldungWegBox').classList.add('hidden');
  meldungRender();
};

// ---------- Antrag zum Entfernen ----------
const rmFmt = ms => new Date(ms).toLocaleString((window.LUMEN_LOCALE || 'de-CH'), { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const rmLeft = ms => { const m = Math.max(0, Math.ceil(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} Std. ${m % 60} Min.` : `${m} Min.`; };
function rmButton(label, fn, sec) { const b = document.createElement('button'); b.textContent = label; if (sec) b.className = 'sec'; b.onclick = fn; $('rmActions').append(b); return b; }
async function rmDo(cmd, arg) {
  say($('rmMsg'), 'Einen Moment …');
  const r = await k.settings(cmd, arg);
  if (!r || !r.ok) { say($('rmMsg'), (r && r.error) || 'Nicht möglich.', true); return null; }
  say($('rmMsg'), ''); rmRender(r); return r;
}
function rmRender(i) {
  const st = $('rmStatus'), a = $('rmActions'); a.textContent = ''; st.classList.remove('off');
  if (!i.protected) { st.classList.add('off'); st.textContent = 'Der Schutz vor dem Entfernen ist noch nicht eingerichtet. Im Moment lässt sich Lumen ohne Weiteres löschen. Deine Vertrauensperson richtet ihn mit ihrem Passwort hier in den Einstellungen ein.'; return; }
  const s = i.state;
  if (!s) { st.textContent = 'Geschützt. Ein gelöschtes Lumen legt der Wächter sofort wieder hin und vermerkt es im Wochenbericht.'; rmButton('Entfernen beantragen …', () => { $('rmActions').textContent = ''; st.textContent = 'Willst du wirklich beantragen, Lumen zu entfernen? Du kannst den Antrag jederzeit zurückziehen.'; rmButton('Ja, Antrag stellen', () => rmDo('removalStart')); rmButton('Doch nicht', () => rmRender(i), true); }, true); return; }
  if (s.status === 'wartet') {
    const left = s.readyAt - Date.now();
    if (left > 0) {
      st.textContent = `Antrag gestellt am ${rmFmt(s.seit)}. Bedenkzeit: noch ${rmLeft(left)} Ab ${rmFmt(s.readyAt)} kannst du ihn an deine Vertrauensperson senden.`;
      rmButton('Antrag zurückziehen', () => rmDo('removalCancel'));
      return;
    }
    st.textContent = 'Die 24 Stunden Bedenkzeit sind vorbei. Willst du den Antrag jetzt wirklich an deine Vertrauensperson senden?';
    rmButton(i.email ? 'Ja, E-Mail an Vertrauensperson vorbereiten' : 'Ja, Text für die Nachricht kopieren', () => rmDo('removalSend'));
    if (i.email) rmButton('Text kopieren (für iMessage)', () => rmDo('removalSend', 'copy'), true);
    rmButton('Nein, Antrag zurückziehen', () => rmDo('removalCancel'), true);
    return;
  }
  if (s.status === 'gesendet') {
    st.textContent = `Antrag am ${rmFmt(s.gesendetAm)} an deine Vertrauensperson gesendet. ` + (i.codes ? 'Wenn sie einverstanden ist, nennt sie dir ihren aktuellen 6-stelligen Lumen-Code. Gib ihn hier ein.' : 'Sie muss vorbeikommen und hier mit ihrem Passwort den Schutz aufheben (Freigabe-Codes sind nicht eingerichtet).') + ' Ohne Antwort verfällt der Antrag nach 7 Tagen.';
    if (i.codes) {
      const inp = document.createElement('input'); inp.placeholder = '6-stelliger Code'; inp.inputMode = 'numeric'; inp.maxLength = 7; inp.style.maxWidth = '160px'; a.append(inp);
      rmButton('Bestätigen und Lumen entfernen', async () => { if (await rmDo('removalCode', inp.value)) say($('rmMsg'), 'Code bestätigt. Lumen wird jetzt entfernt …'); });
    }
    rmButton(i.email ? 'Nachricht nochmals öffnen' : 'Text nochmals kopieren', () => rmDo('removalSend'), true);
    rmButton('Antrag zurückziehen', () => rmDo('removalCancel'), true);
    return;
  }
  st.textContent = 'Antrag bestätigt. Lumen wird entfernt …';
}
async function rmLoad() { try { rmRender(await k.settings('removalGet')); } catch {} }
rmLoad(); setInterval(() => { if (!document.activeElement || document.activeElement.tagName !== 'INPUT') rmLoad(); }, 30000);

// Normale Messenger-Apps sperren (wirkt nach «Speichern»)
$('mAppsSperren').onclick = () => {
  const list = currentBlocked(), neu = ['WhatsApp', 'Telegram', 'Telegram Desktop', 'Threema', 'Threema Beta', ...($('mZoom').checked ? ['zoom.us'] : [])].filter(a => !list.some(x => x.toLowerCase() === a.toLowerCase()));
  $('blockedApps').value = [...list, ...neu].join('\n'); renderApps();
  if (neu.length) geaendert('messengerApps'); else say($('saveMsg'), 'Sie sind schon gesperrt.');
};

// ---------- Ungespeicherte Änderungen zählen ----------
const offen = new Set();
function zeigeOffen() {
  $('saveBar').classList.toggle('dirty', offen.size > 0);
  say($('saveMsg'), offen.size ? `${offen.size} ${offen.size === 1 ? 'Änderung' : 'Änderungen'} noch nicht gespeichert` : 'Alles gespeichert.');
}
function geaendert(key) { offen.add(key); zeigeOffen(); }
function sauber() { offen.clear(); zeigeOffen(); }
$('main').addEventListener('input', e => { const t = e.target; if (t.id && !['appSearch', 'newPin2'].includes(t.id)) geaendert(t.id); });
$('main').addEventListener('change', e => { const t = e.target; if (t.id && t.id !== 'appSearch') geaendert(t.id); });

// ---------- Seitenleiste: springen und mitlaufen ----------
const navLinks = [...document.querySelectorAll('nav a[data-s]')];
navLinks.forEach(l => l.onclick = e => { e.preventDefault(); $(l.dataset.s).scrollIntoView({ behavior: 'smooth', block: 'start' }); });
document.querySelectorAll('a.st').forEach(l => l.onclick = e => { e.preventDefault(); $(l.getAttribute('href').slice(1)).scrollIntoView({ behavior: 'smooth', block: 'start' }); });
function navMit() {
  let cur = navLinks[0];
  for (const l of navLinks) if ($(l.dataset.s).getBoundingClientRect().top < 140) cur = l;
  if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) cur = navLinks[navLinks.length - 1];
  navLinks.forEach(l => l.classList.toggle('on', l === cur));
}
addEventListener('scroll', navMit, { passive: true });

// Web-Apps und Schutzregeln (18.12.): Stufe je Dienst, gängige Web-Apps an- und abhaken
function webappsRender(s) {
  const esc = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const R = s.dienstRegeln || {}, D = s.dienste || [], W = s.webApps || [], B = s.beliebt || [];
  const zeilen = D.map(d => ({ k: d.id, name: d.name, text: d.text, std: d.stufe, schutz: d.schutz }));
  for (const x of [...B, ...W]) if (!zeilen.some(z => z.k === x.key)) zeilen.push({ k: x.key, name: x.gruppe || x.name, text: x.host, std: 'offen', schutz: false });
  const OPT = [['offen', 'Offen, mit Lumen-Filter'], ['schutz', 'Schutzregeln'], ['freigabe', 'Nur mit Freigabe (je 30 Min.)'], ['zu', 'Gesperrt']];
  $('waRegeln').innerHTML = zeilen.map(z => { const v = R[z.k] || z.std;
    return `<label class="row" style="align-items:center"><span style="flex:1">${esc(z.name)}<small>${esc(z.text)}</small></span><select data-k="${esc(z.k)}" style="width:270px;flex:none">` +
      OPT.filter(([o]) => o !== 'schutz' || z.schutz).map(([o, n]) => `<option value="${o}"${o === v ? ' selected' : ''}>${n}${o === z.std ? ' (Standard)' : ''}</option>`).join('') + '</select></label>'; }).join('');
  const da = new Set(W.map(w => w.id));
  const eigene = W.filter(w => !B.some(b => 'w_' + b.k === w.id));
  $('waListe').innerHTML = B.map(b => `<label class="row"><input type="checkbox" data-k="${esc(b.k)}" data-id="w_${esc(b.k)}"${da.has('w_' + b.k) ? ' checked data-da="1"' : ''}><span>${esc(b.name)}<small>${esc(b.gruppe ? b.gruppe + ' · ' : '')}${esc(b.host)}</small></span></label>`).join('') +
    eigene.map(w => `<label class="row"><input type="checkbox" data-id="${esc(w.id)}" checked data-da="1"><span>${esc(w.name)}<small>Selbst hinzugefügt · ${esc(w.host)}</small></span></label>`).join('');
}

// «Schutz fürs ganze Zuhause»: Seite öffnen (nur wenn der Schalter gespeichert eingeschaltet ist, sonst bleibt man hier)
document.getElementById('zuhauseOeffnen')?.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); window.lumen.ui('seite', 'zuhause'); });
