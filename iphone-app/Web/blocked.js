const $ = id => document.getElementById(id);
const kind = location.hash.slice(1) || 'explizit';
const B = window.lumenBlocked;
if (kind === 'text') $('lead').textContent = 'Der Text dieser Seite ist nicht gut für dich. Jetzt ist ein guter Moment, dich neu zu entscheiden. Atme einmal tief durch.';
if (kind === 'eigene') { $('title').textContent = 'Diese Seite ist gesperrt'; $('lead').textContent = 'Sie steht auf deiner eigenen Sperrliste. Was wolltest du eigentlich tun?'; }
if (kind === 'abend') {
  $('title').textContent = 'Abendruhe';
  $('lead').textContent = 'Am Abend sind nur noch Tagebuch, Bibel und kirchliche Seiten offen. Zeit, den Tag in Ruhe abzuschliessen.';
  $('abendLinks').classList.remove('hidden'); $('sos').classList.add('hidden');
  $('diary').textContent = 'Abendreflexion schreiben';
  $('prayer').textContent = '„Herr, bleibe bei uns, denn es will Abend werden.“ (Lk 24,29)';
}
if (kind === 'explizit' || kind === 'text') $('note').textContent = 'Lumen hat diesen Moment ohne Adresse in deinem Tagebuch vermerkt. So erkennst du später dein Muster.';
$('home').onclick = () => location.replace('lumen://app/start.html');
$('sos').onclick = () => B && B.sos();
$('diary').onclick = () => B && B.diary();
async function release(mode) {
  $('relErr').textContent = '';
  const r = await B.release($('relPin').value, mode);
  if (!r || !r.ok) $('relErr').textContent = (r && r.error) || 'Freigabe nicht möglich.';
}
$('relHour').onclick = () => release('hour');
$('relAlways').onclick = () => release('always');
$('relPin').onkeydown = e => { if (e.key === 'Enter') release('hour'); };
if (B) B.info().then(i => {
  if (!i || kind === 'abend') return;
  if (i.canRelease && i.host) { $('rel').classList.remove('hidden'); $('relHost').textContent = i.host; }
  if (i.why) { $('why').classList.remove('hidden'); $('whyTxt').textContent = i.why; }
  const pl = (i.plaene || []).filter(p => p.wenn && p.dann).slice(0, 3);
  if (pl.length) {
    $('plans').classList.remove('hidden');
    for (const p of pl) { const e = document.createElement('p'); const w = document.createElement('span'); w.textContent = 'Wenn ' + p.wenn + ', '; e.append(w, 'dann ' + p.dann + '.'); $('planList').append(e); }
  }
});
