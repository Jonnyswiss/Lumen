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
if (kind === 'fokus') {
  $('title').textContent = 'Fokuszeit';
  $('lead').textContent = 'Gerade ist deine Fokuszeit. Diese Seite gehört nicht zu den Seiten, die du dafür gewählt hast.';
  $('sos').classList.add('hidden'); $('diary').classList.add('hidden');
  $('prayer').textContent = '„Was ihr auch tut, tut es von Herzen, als für den Herrn.“ (Kol 3,23)';
  const end = document.createElement('button'); end.className = 'sec'; end.id = 'fzEnd'; end.textContent = 'Fokuszeit heute beenden';
  $('home').after(end);
  let armed = 0, t = null;
  end.onclick = async () => {
    if (armed === 2) { const r = B && B.fokusEnde ? await B.fokusEnde() : null; location.replace(r && /^https?:/.test(r.url) ? r.url : 'lumen://app/start.html'); return; }
    if (armed) return;
    armed = 1; let n = 30;
    const tick = () => { end.textContent = `Kurz innehalten … ${n} s`; if (n-- <= 0) { clearInterval(t); armed = 2; end.textContent = 'Wirklich beenden (wird im Tagebuch vermerkt)'; } };
    tick(); t = setInterval(tick, 1000);
  };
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
  if (i && kind === 'fokus' && i.fokus) { $('title').textContent = 'Fokuszeit: ' + i.fokus.titel; $('lead').textContent = `Bis ${i.fokus.bis} Uhr bist du bei «${i.fokus.titel}». ` + (i.fokus.art === 'nur' ? 'Diese Seite gehört nicht zu deinen gewählten Seiten.' : 'Diese Seite lenkt eher ab.') + ' Du schaffst das.'; }
  if (!i || kind === 'abend' || kind === 'fokus') return;
  if (i.canRelease && i.host) { $('rel').classList.remove('hidden'); $('relHost').textContent = i.host; }
  if (i.why) { $('why').classList.remove('hidden'); $('whyTxt').textContent = i.why; }
  const pl = (i.plaene || []).filter(p => p.wenn && p.dann).slice(0, 3);
  if (pl.length) {
    $('plans').classList.remove('hidden');
    for (const p of pl) { const e = document.createElement('p'); const w = document.createElement('span'); w.textContent = 'Wenn ' + p.wenn + ', '; e.append(w, 'dann ' + p.dann + '.'); $('planList').append(e); }
  }
});
