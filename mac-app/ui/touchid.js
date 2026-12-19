// Einstellungen für die Sperre der privaten Bereiche (1.87). Die Seite ist selbst geschützt, solange die Sperre an ist.
const $ = id => document.getElementById(id), P = (c, a) => window.lumen.privat(c, a);
const msg = (t, gut) => { $('msg').textContent = t || ''; $('msg').className = 'msg' + (gut ? ' ok' : ' err'); };
function zeigen(e) {
  if (!e) return;
  $('an').checked = e.an; $('haupt').classList.toggle('off', !e.an);
  $('hauptInfo').textContent = e.touchId ? (e.hatCode ? 'Mit Touch ID oder deinem Code' : 'Mit Touch ID') : (e.hatCode ? 'Mit deinem Code (dieser Mac hat gerade kein Touch ID)' : 'Mit dem Passwort deines Mac-Kontos (lege unten einen Code fest)');
  const box = $('liste'); box.innerHTML = '';
  for (const b of e.bereiche) {
    const l = document.createElement('label'); l.className = 'sw';
    const t = document.createElement('span'); t.className = 't'; t.textContent = b.t;
    if (b.fest) { // Passwörter: immer geschützt
      const f = document.createElement('span'); f.className = 'fest'; f.textContent = '🔒 ' + (window.t ? t('immer') : 'immer');
      l.classList.add('festZeile'); l.append(t, f); box.append(l); continue;
    }
    const c = document.createElement('input'); c.type = 'checkbox'; c.className = 'tog'; c.checked = b.an;
    c.onchange = async () => zeigen(await P('setzen', { k: b.k, wert: c.checked }));
    l.append(t, c); box.append(l);
  }
  $('cSet').textContent = e.hatCode ? 'Code ändern' : 'Code festlegen';
  $('cDel').classList.toggle('hidden', !e.hatCode);
}
$('an').onchange = async () => zeigen(await P('setzen', { an: $('an').checked }));
for (const id of ['c1', 'c2']) $(id).oninput = () => { $(id).value = $(id).value.replace(/\D/g, '').slice(0, 6); };
$('cSet').onclick = async () => {
  const a = $('c1').value, b = $('c2').value;
  if (!/^\d{6}$/.test(a)) return msg('Bitte genau sechs Ziffern.');
  if (/^(\d)\1{5}$/.test(a) || '0123456789'.includes(a) || '9876543210'.includes(a)) return msg('Dieser Code ist zu leicht zu erraten.');
  if (a !== b) return msg('Die beiden Eingaben sind nicht gleich.');
  const ok = await P('code', a); $('c1').value = $('c2').value = '';
  msg(ok ? 'Dein Code ist gespeichert.' : 'Das hat nicht geklappt.', ok); zeigen(await P('einst'));
};
$('cDel').onclick = async () => { await P('codeLoeschen'); msg('Code entfernt.', true); zeigen(await P('einst')); };
$('sperren').onclick = () => P('jetztSperren');
P('einst').then(zeigen);
