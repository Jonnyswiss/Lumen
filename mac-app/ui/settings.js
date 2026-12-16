const k = window.lumen;
const $ = id => document.getElementById(id);
const BOOL = ['enabled', 'blockDomains', 'blockExtended', 'blockKeywords', 'safeSearch', 'imageFilter', 'videoFilter', 'textFilter', 'systemWide', 'focusGuard', 'riskLearning'];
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
  $('browserMinutes').value = s.browserMinutes || 0;
  $('quietFrom').value = s.quietFrom || '';
  $('quietTo').value = s.quietTo || '';
  $('appLimits').value = s.appLimits.map(l => `${l.app} = ${l.minutes}`).join('\n');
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
  if (r.ok) { say($('unlockMsg'), ''); render(); } else say($('unlockMsg'), 'Falsches Passwort.', true);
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
