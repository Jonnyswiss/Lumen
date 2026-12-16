const $ = id => document.getElementById(id);
const send = msg => chrome.runtime.sendMessage(msg);
const BOOL = ['enabled', 'blockDomains', 'blockExtended', 'blockKeywords', 'safeSearch', 'imageFilter', 'videoFilter', 'textFilter'];
const say = (el, text, err) => { el.textContent = text; el.classList.toggle('err', !!err); };

async function render() {
  const st = await send({ type: 'lockState' });
  $('lock').classList.toggle('hidden', st.unlocked);
  $('main').classList.toggle('hidden', !st.unlocked);
  if (!st.unlocked) { $('unlockPin').focus(); return; }
  const s = await chrome.storage.local.get(null);
  for (const k of BOOL) $(k).checked = !!s[k];
  $('strictness').value = s.strictness || 'strict';
  $('blocklist').value = (s.blocklist || []).join('\n');
  $('allowlist').value = (s.allowlist || []).join('\n');
  $('pinInfo').textContent = st.hasPin
    ? 'Ein Passwort ist gesetzt. Ohne Passwort lassen sich die Einstellungen nicht ändern.'
    : 'Noch kein Passwort gesetzt. Am wirksamsten ist es, wenn eine Vertrauensperson das Passwort festlegt.';
  $('clearPin').classList.toggle('hidden', !st.hasPin);
  $('lockNow').classList.toggle('hidden', !st.hasPin);
}

$('unlockForm').onsubmit = async e => {
  e.preventDefault();
  say($('unlockMsg'), 'Prüfe …');
  const r = await send({ type: 'unlock', pin: $('unlockPin').value });
  $('unlockPin').value = '';
  if (r.ok) { say($('unlockMsg'), ''); render(); } else say($('unlockMsg'), 'Falsches Passwort.', true);
};

$('save').onclick = async () => {
  const patch = { strictness: $('strictness').value };
  for (const k of BOOL) patch[k] = $(k).checked;
  patch.blocklist = $('blocklist').value.split(/\s+/).filter(Boolean);
  patch.allowlist = $('allowlist').value.split(/\s+/).filter(Boolean);
  const r = await send({ type: 'saveSettings', patch });
  if (r.ok) { say($('saveMsg'), 'Gespeichert.'); render(); }
  else { say($('saveMsg'), 'Gesperrt, bitte erneut entsperren.', true); render(); }
};

$('setPin').onclick = async () => {
  const a = $('newPin').value, b = $('newPin2').value;
  if (a.length < 4) return say($('pinMsg'), 'Mindestens 4 Zeichen.', true);
  if (a !== b) return say($('pinMsg'), 'Die beiden Eingaben stimmen nicht überein.', true);
  const r = await send({ type: 'setPin', pin: a });
  $('newPin').value = $('newPin2').value = '';
  if (r.ok) { say($('pinMsg'), 'Passwort gesetzt. Die Einstellungen sind jetzt gesperrt.'); render(); }
  else say($('pinMsg'), 'Konnte nicht gespeichert werden.', true);
};
$('clearPin').onclick = async () => {
  const r = await send({ type: 'setPin', pin: '' });
  say($('pinMsg'), r.ok ? 'Passwort entfernt.' : 'Gesperrt.', !r.ok); render();
};
$('lockNow').onclick = async () => { await send({ type: 'lock' }); render(); };

render();
