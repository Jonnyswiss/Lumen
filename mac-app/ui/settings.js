const k = window.lumen;
const $ = id => document.getElementById(id);
const BOOL = ['enabled', 'blockDomains', 'blockExtended', 'blockKeywords', 'safeSearch', 'imageFilter', 'videoFilter', 'textFilter', 'systemWide', 'focusGuard', 'riskLearning', 'shopMode', 'youtubeRuhig'];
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
  $('main').classList.toggle('hidden', !s.unlocked);
  if (!s.unlocked) { summary(s); $('unlockPin').focus(); return; }
  for (const b of BOOL) $(b).checked = !!s[b];
  $('strictness').value = s.strictness;
  $('blockedApps').value = s.blockedApps.join('\n');
  loadApps();
  remoteRender(s);
  $('browserMinutes').value = s.browserMinutes || 0;
  $('quietFrom').value = s.quietFrom || '';
  $('quietTo').value = s.quietTo || '';
  $('appLimits').value = s.appLimits.map(l => `${l.app} = ${l.minutes}`).join('\n');
  const ma = s.messenger || []; $('mWhatsapp').checked = ma.includes('whatsapp'); $('mTelegram').checked = ma.includes('telegram'); $('mThreema').checked = ma.includes('threema'); $('mZoom').checked = ma.includes('zoom');
  $('telegramNurKontakte').checked = s.telegramNurKontakte !== false;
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
  $('unprotect').classList.toggle('hidden', !prot);
}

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
  patch.appLimits = lines('appLimits').map(l => { const [app, min] = l.split('='); return { app: (app || '').trim(), minutes: +(min || '').trim() || 0 }; }).filter(l => l.app);
  const arg = { patch };
  const a = $('newPin').value, b = $('newPin2').value;
  if (a || b) {
    if (a !== b) return say($('saveMsg'), 'Die beiden Passwörter stimmen nicht überein.', true);
    arg.newPin = a;
  }
  say($('saveMsg'), 'Speichere …');
  const r = await k.settings('save', arg);
  if (r.ok) { $('newPin').value = $('newPin2').value = ''; say($('saveMsg'), 'Gespeichert.'); render(); }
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
  if (modus === 'limit') lim.set(key, [a.name, Math.max(5, minuten || 60)]);
  $('blockedApps').value = list.join('\n'); setLimits(lim); renderApps();
  say($('saveMsg'), 'Noch nicht gespeichert. Unten auf „Speichern“ klicken.');
}
function renderApps() {
  const q = $('appSearch').value.trim().toLowerCase();
  const blocked = new Set(currentBlocked().map(x => x.toLowerCase())), lim = currentLimits();
  const box = $('apps'); box.innerHTML = '';
  let nb = 0, nl = 0;
  for (const a of APPS) {
    const key = a.name.toLowerCase(), isB = blocked.has(key), L = !isB && lim.get(key);
    if (isB) nb++; if (L) nl++;
    if (q && !a.label.toLowerCase().includes(q) && !a.name.toLowerCase().includes(q)) continue;
    if (appFilter === 'blocked' && !isB) continue;
    if (appFilter === 'limit' && !L) continue;
    if (appFilter === 'allowed' && (isB || L)) continue;
    const el = document.createElement('div'); el.className = 'appi' + (isB ? ' blocked' : L ? ' limit' : '');
    const ic = a.icon ? Object.assign(document.createElement('img'), { src: a.icon, alt: '' }) : Object.assign(document.createElement('span'), { className: 'ph' });
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = a.label;
    const sm = document.createElement('small'); sm.textContent = a.locked ? 'immer erlaubt' : a.missing ? 'nicht installiert' : isB ? 'ganz gesperrt' : L ? `${L[1]} Min. pro Tag` : 'erlaubt'; nm.append(sm);
    const sel = document.createElement('select'); sel.className = 'amod'; sel.disabled = !!a.locked; sel.title = 'Erlauben, Zeitlimit oder ganz sperren';
    for (const [v, t] of [['erlaubt', 'Erlaubt'], ['limit', 'Zeitlimit'], ['gesperrt', 'Gesperrt']]) sel.append(new Option(t, v));
    sel.value = isB ? 'gesperrt' : L ? 'limit' : 'erlaubt';
    sel.onchange = () => appModus(a, sel.value, 60);
    el.append(ic, nm, sel);
    if (L) {
      const z = document.createElement('div'); z.className = 'alim';
      const inp = Object.assign(document.createElement('input'), { type: 'number', min: 5, max: 600, step: 5, value: L[1] });
      inp.onchange = () => appModus(a, 'limit', +inp.value);
      z.append(inp, ' Minuten pro Tag'); el.append(z);
    }
    box.append(el);
  }
  $('appCount').textContent = `${APPS.length} Apps, ${nb} gesperrt, ${nl} mit Zeitlimit`;
  if (!box.children.length) box.innerHTML = '<p>Keine passende App.</p>';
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
}
$('remoteSetup').onclick = async () => {
  $('remoteMsg').textContent = 'Einen Moment …';
  const r = await k.settings('remoteSetup');
  if (!r || !r.ok) { $('remoteMsg').textContent = (r && r.error) || 'Nicht möglich.'; return; }
  $('remoteMsg').textContent = '';
  $('remoteShow').classList.remove('hidden'); $('remoteKey').textContent = r.key;
  window.lumenQR($('remoteQR'), r.uri);
  remoteRender({ remoteCodes: true });
};
const hideRemote = () => { $('remoteShow').classList.add('hidden'); $('remoteKey').textContent = ''; const c = $('remoteQR'); c.getContext('2d').clearRect(0, 0, c.width, c.height); };
$('remoteDone').onclick = hideRemote;
window.addEventListener('blur', hideRemote);
$('remoteRemove').onclick = async () => { const r = await k.settings('remoteRemove'); $('remoteMsg').textContent = r && r.ok ? 'Entfernt.' : ((r && r.error) || ''); if (r && r.ok) remoteRender({ remoteCodes: false }); };

// ---------- Antrag zum Entfernen ----------
const rmFmt = ms => new Date(ms).toLocaleString('de-CH', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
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
  say($('saveMsg'), neu.length ? 'Messenger-Apps werden gesperrt. Unten auf „Speichern“ klicken.' : 'Sie sind schon gesperrt.');
};
