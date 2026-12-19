// Sperrseite vor einem privaten Bereich: Touch ID, eigener Code (6 Ziffern) oder Passwort des Mac-Kontos.
// Hat nichts mit dem Passwort der Vertrauensperson zu tun.
const $ = id => document.getElementById(id), P = (c, a) => window.lumen.privat(c, a);
let info = null, busy = false;
const msg = t => { $('msg').textContent = t || ''; };
function pinZeigen() { const n = $('codeIn').value.length; [...$('pin').children].forEach((i, k) => i.classList.toggle('on', k < n)); }
async function touchId() {
  if (busy) return; busy = true; msg('');
  const r = await P('touchid'); busy = false;
  if (!r || !r.ok) { msg(info.hatCode ? '' : 'Nicht entsperrt.'); $('codeIn').focus(); }
}
async function start() {
  info = await P('info'); if (!info) return;
  document.title = 'Lumen – ' + info.titel;
  $('titel').textContent = info.titel;
  const wege = [info.touchId && 'deinem Finger', info.hatCode && 'deinem eigenen Code'].filter(Boolean);
  $('lead').textContent = 'Dieser Bereich gehört nur dir. ' + (wege.length ? 'Entsperre ihn mit ' + wege.join(' oder ') + '.' : 'Entsperre ihn mit dem Passwort deines Mac-Benutzerkontos.');
  $('tid').classList.toggle('hidden', !info.touchId);
  $('codeBox').classList.toggle('hidden', !info.hatCode);
  $('orTxt').textContent = info.touchId ? 'oder mit deinem Code' : 'Dein Code';
  if (!info.touchId && !info.hatCode) { $('macBox').classList.remove('hidden'); $('vergessen').classList.add('hidden'); $('macPw').focus(); }
  else $('vergessen').textContent = info.hatCode ? 'Code vergessen?' : 'Mit dem Passwort des Macs öffnen';
  if (info.pause) msg('Zu viele Versuche. Bitte warte ein paar Minuten.');
  if (info.hatCode) $('codeIn').focus();
  if (info.touchId && info.auto) touchId();
}
$('tid').onclick = touchId;
$('pin').onclick = () => $('codeIn').focus();
$('codeIn').oninput = async () => {
  const f = $('codeIn'); f.value = f.value.replace(/\D/g, '').slice(0, 6); pinZeigen();
  if (f.value.length < 6) return;
  const r = await P('code', f.value);
  if (r && r.ok) return;
  f.value = ''; pinZeigen();
  $('pin').classList.remove('falsch'); void $('pin').offsetWidth; $('pin').classList.add('falsch');
  msg(r && r.pause ? 'Zu viele Versuche. Bitte warte ' + r.pause + ' Minuten.' : 'Der Code stimmt nicht.' + (r && r.rest <= 2 ? ' Noch ' + r.rest + ' Versuche.' : ''));
};
document.addEventListener('keydown', e => { if (/^\d$/.test(e.key) && document.activeElement !== $('codeIn') && document.activeElement !== $('macPw') && info && info.hatCode) $('codeIn').focus(); });
$('vergessen').onclick = () => { $('macBox').classList.toggle('hidden'); if (!$('macBox').classList.contains('hidden')) $('macPw').focus(); };
async function macOk() {
  const r = await P('macpw', $('macPw').value); $('macPw').value = '';
  if (!r || !r.ok) msg(r && r.pause ? 'Zu viele Versuche. Bitte warte ein paar Minuten.' : 'Das Passwort stimmt nicht.');
  else if (info.hatCode) msg('');
}
$('macOk').onclick = macOk;
$('macPw').onkeydown = e => { if (e.key === 'Enter') macOk(); };
start();
