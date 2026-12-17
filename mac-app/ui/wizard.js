const k = window.lumen;
const steps = [...document.querySelectorAll('.step')];
const $ = id => document.getElementById(id);
let i = 0, platform = 'darwin', protectedNow = false;
const BROWSERS = ['Safari', 'Google Chrome', 'Firefox', 'Microsoft Edge', 'Opera', 'Brave Browser', 'Vivaldi', 'Arc', 'Tor Browser', 'Orion', 'DuckDuckGo', 'Chromium', 'Zen Browser', 'Min'];

const STREAMING = ['TV', 'Prime Video', 'Disney+', 'Netflix', 'Plex', 'Infuse', 'VLC', 'IINA', 'Movist', 'Kodi', 'QuickTime Player'];
const val = g => document.querySelector(`[data-group="${g}"] .sel`).dataset.value;
document.querySelectorAll('#msgWahl .chip').forEach(b => b.onclick = () => b.classList.toggle('sel'));
const MSG_APPS = { whatsapp: ['WhatsApp'], telegram: ['Telegram', 'Telegram Desktop'], threema: ['Threema', 'Threema Beta'], zoom: ['zoom.us'] };
const msgGewaehlt = () => [...document.querySelectorAll('#msgWahl .chip.sel')].map(b => b.dataset.m);
document.querySelectorAll('[data-group]').forEach(g => g.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  g.querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b));
}));

function show() {
  steps.forEach((s, n) => s.classList.toggle('on', n === i));
  $('dots').innerHTML = steps.map((_, n) => `<i class="${n <= i ? 'on' : ''}"></i>`).join('');
  const name = steps[i].dataset.step;
  $('back').style.visibility = i > 0 && name !== 'done' && !(name === 'protect' && protectedNow) ? 'visible' : 'hidden';
  $('next').textContent = { welcome: "Los geht's", protect: 'Jetzt schützen', done: 'Lumen starten' }[name] || 'Weiter';
  $('skip').classList.toggle('hidden', name !== 'protect');
  if (name === 'pin') $('pin1').focus();
}

async function saveAll() {
  const quiet = val('quiet').split('-');
  const patch = {
    strictness: val('strictness'),
    blockedApps: [...(val('blockBrowsers') === 'yes' ? BROWSERS : []), ...(val('streaming') === 'block' ? STREAMING : []), ...msgGewaehlt().flatMap(m => MSG_APPS[m])],
    messenger: msgGewaehlt(), telegramNurKontakte: $('tgKontakte').checked,
    quietFrom: quiet[0] || '', quietTo: quiet[1] || '',
    browserMinutes: +val('minutes'),
    setupDone: true
  };
  return k.settings('save', { patch, newPin: $('pin1').value });
}

$('next').onclick = async () => {
  const name = steps[i].dataset.step;
  if (name === 'welcome' && $('vorname').value.trim()) k.look('set', { name: $('vorname').value });
  if (name === 'pin') {
    const a = $('pin1').value, b = $('pin2').value;
    if (a.length < 4) return ($('pinMsg').textContent = 'Bitte mindestens 4 Zeichen.');
    if (a !== b) return ($('pinMsg').textContent = 'Die beiden Eingaben stimmen nicht überein.');
    $('pinMsg').textContent = '';
  }
  if (name === 'time') {
    $('next').disabled = true;
    const r = await saveAll();
    $('next').disabled = false;
    if (!r.ok) return alertMsg(r.error);
    if (platform !== 'darwin') { i = steps.length - 1; return show(); }
  }
  if (name === 'protect') {
    $('next').disabled = true; $('protMsg').textContent = 'Warte auf das Administrator-Passwort …'; $('protMsg').classList.remove('err');
    const r = await k.settings('protect');
    $('next').disabled = false;
    if (!r.ok) { $('protMsg').textContent = r.error; $('protMsg').classList.add('err'); return; }
    protectedNow = true;
  }
  if (name === 'done') return k.ui('closeWizard');
  i++; show();
};
$('skip').onclick = () => { $('doneText').textContent = 'Lumen filtert ab jetzt. Den Schutz gegen Entfernen kannst du später in den Einstellungen beim Zahnrad einrichten.'; i = steps.length - 1; show(); };
$('back').onclick = () => { if (i > 0) { i--; show(); } };
function alertMsg(t) { $('pinMsg').textContent = t || 'Konnte nicht speichern.'; i = 1; show(); }
k.settings('get').then(s => { platform = s.platform; });
show();
