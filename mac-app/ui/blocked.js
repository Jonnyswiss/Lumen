const $ = id => document.getElementById(id);
const kind = location.hash.slice(1) || 'explizit';
const B = window.lumenBlocked;
// Knopf-Zeilen der Liste: Titel und kleine Zeile darunter setzen, ohne Symbol und Pfeil zu verlieren
const SVG = d => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ICON = {
  zeit: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  zurueck: '<path d="M15 6l-6 6 6 6"/>',
  ende: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>'
};
function label(el, text, sub) {
  if (typeof el === 'string') el = $(el);
  const l = el.querySelector('.l'); if (l) l.textContent = text; else el.textContent = text;
  if (sub !== undefined) { const s = el.querySelector('small'); if (s) s.textContent = sub; }
}
function zeile(text, icon, sub) {
  const b = document.createElement('button');
  b.innerHTML = `<span class="i">${SVG(ICON[icon] || ICON.zeit)}</span><span class="t"><span class="l"></span><small></small></span>${SVG('<path d="M9 6l6 6-6 6"/>').replace('class="ic"', 'class="ic chev"')}`;
  label(b, text, sub || '');
  return b;
}
// Ruhiges Bild links: passend zur Lage, sonst jeden Tag ein anderes warmes Bild
(function () {
  const BILDER = {
    abend: ['himmel-abendsee', 'kirche-kerze', 'berge-gipfel-mit-mondsichel'],
    fokus: ['himmel-weite', 'berge-morgendaemmerung', 'himmel-sonnenaufgang'],
    dienst: ['himmel-sommerwolken', 'himmel-weite', 'himmel-wiese-unter-weitem-himmel'],
    warm: ['himmel-weizenfeld-im-abendlicht', 'himmel-kornfeld', 'himmel-graeser', 'meer-goldene-stunde', 'himmel-baum-im-sonnenuntergang', 'himmel-wiese-unter-weitem-himmel', 'himmel-sonnenaufgang', 'himmel-sonnenstrahlen']
  };
  const gruppe = kind === 'abend' || kind === 'schlaf' ? 'abend' : kind === 'fokus' ? 'fokus' : /^dienst/.test(kind) ? 'dienst' : 'warm';
  const liste = BILDER[gruppe], d = new Date();
  const tag = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5);
  const pic = $('pic'); if (pic) pic.style.backgroundImage = `url("bilder/${liste[tag % liste.length]}.jpg")`;
})();
if (kind === 'text') $('lead').textContent = 'Der Text dieser Seite ist nicht gut für dich. Jetzt ist ein guter Moment, dich neu zu entscheiden. Atme einmal tief durch.';
if (kind === 'video') { $('title').textContent = 'Dieses Video ist gesperrt'; $('lead').textContent = 'Titel oder Bilder dieses Videos zeigen freizügige Kleidung oder Anzügliches. Du musst dir das nicht ansehen. Was brauchst du gerade wirklich?'; }
if (kind === 'live') { $('title').textContent = 'Dieser Livestream ist angehalten'; $('lead').textContent = 'In diesem Stream sind freizügige oder anzügliche Bilder aufgetaucht, oder er läuft in einer Kategorie, die dir nicht guttut. Was brauchst du gerade wirklich?'; }
if (kind === 'suche') { $('title').textContent = 'Diese Suche ist gesperrt'; $('lead').textContent = 'Der Suchbegriff passt nicht zu dem, was du dir vorgenommen hast. Atme kurz durch. Was brauchst du gerade wirklich?'; }
if (kind === 'kanal') { $('title').textContent = 'Telegram-Kanal gesperrt'; $('lead').textContent = 'Neuen Kanälen und Gruppen beitreten geht in Lumen erst, wenn deine Vertrauensperson sie freigibt. Kanäle und Gruppen, in denen du schon bist, und Chats mit Kontakten gehen weiter.'; }
if (kind === 'eigene') { $('title').textContent = 'Diese Seite ist gesperrt'; $('lead').textContent = 'Sie steht auf deiner eigenen Sperrliste. Was wolltest du eigentlich tun?'; }
if (kind === 'dienst') { $('title').textContent = 'Braucht eine Freigabe'; $('lead').textContent = 'Dieser Dienst öffnet sich in Lumen nur, wenn deine Vertrauensperson zustimmt.'; $('sos').classList.add('hidden'); }
if (kind === 'dienstteil') { $('title').textContent = 'Dieser Teil ist geschlossen'; $('lead').textContent = 'Lumen zeigt hier nur das Nötige. Was wolltest du eigentlich tun?'; $('sos').classList.add('hidden'); }
if (kind === 'dienstzu') { $('title').textContent = 'Gesperrt'; $('lead').textContent = 'Deine Vertrauensperson hat diesen Dienst in Lumen gesperrt.'; $('sos').classList.add('hidden'); }
if (kind === 'abend') {
  $('title').textContent = 'Abendruhe';
  $('lead').textContent = 'Am Abend sind nur noch Tagebuch, Bibel und kirchliche Seiten offen. Zeit, den Tag in Ruhe abzuschliessen.';
  $('abendLinks').classList.remove('hidden'); $('sos').classList.add('hidden');
  label('diary', 'Abendreflexion schreiben', '');
  $('prayer').textContent = '„Herr, bleibe bei uns, denn es will Abend werden.“ (Lk 24,29)';
}
if (kind === 'schlaf') {
  $('title').textContent = 'Zeit zu schlafen';
  $('lead').textContent = 'Deine Schlafenszeit hat begonnen. Leg den Bildschirm weg, sprich ein kurzes Abendgebet und gönn dir Ruhe. Bibel und Tagebuch bleiben offen.';
  $('abendLinks').classList.remove('hidden'); $('sos').classList.add('hidden');
  label('diary', 'Tag im Tagebuch abschliessen', '');
  $('prayer').textContent = '„In Frieden leg ich mich nieder und schlafe ein; denn du allein, Herr, lässt mich sorglos ruhen.“ (Ps 4,9)';
  const more = zeile('30 Minuten verlängern', 'zeit');
  $('home').after(more);
  let armed = 0;
  more.onclick = async () => {
    if (armed === 2) { const r = window.lumenBlocked && window.lumenBlocked.schlafPlus ? await window.lumenBlocked.schlafPlus() : null; if (r && r.ok) location.replace(/^https?:/.test(r.url) ? r.url : 'lumen://app/start.html'); else label(more, (r && r.error) || 'Nicht möglich.'); return; }
    if (armed) return; armed = 1; let n = 30;
    const t = setInterval(() => { label(more, `Kurz innehalten … ${n} s`); if (n-- <= 0) { clearInterval(t); armed = 2; label(more, 'Wirklich verlängern (wird vermerkt)'); } }, 1000);
  };
}
if (kind === 'fokus') {
  $('title').textContent = 'Fokuszeit';
  $('lead').textContent = 'Gerade ist deine Fokuszeit. Diese Seite gehört nicht zu den Seiten, die du dafür gewählt hast.';
  $('sos').classList.add('hidden'); $('diary').classList.add('hidden');
  $('prayer').textContent = '„Was ihr auch tut, tut es von Herzen, als für den Herrn.“ (Kol 3,23)';
  const end = zeile('Fokuszeit heute beenden', 'ende'); end.id = 'fzEnd';
  $('home').after(end);
  let armed = 0, t = null;
  end.onclick = async () => {
    if (armed === 2) { const r = B && B.fokusEnde ? await B.fokusEnde() : null; location.replace(r && /^https?:/.test(r.url) ? r.url : 'lumen://app/start.html'); return; }
    if (armed) return;
    armed = 1; let n = 30;
    const tick = () => { label(end, `Kurz innehalten … ${n} s`); if (n-- <= 0) { clearInterval(t); armed = 2; label(end, 'Wirklich beenden (wird im Tagebuch vermerkt)'); } };
    tick(); t = setInterval(tick, 1000);
  };
}
if (kind === 'explizit' || kind === 'text' || kind === 'suche' || kind === 'video' || kind === 'live' || kind === 'kanal') $('note').textContent = 'Lumen hat diesen Moment ohne Adresse in deinem Tagebuch vermerkt. So erkennst du später dein Muster.';
$('home').onclick = () => location.replace('lumen://app/start.html');
$('sos').onclick = () => B && B.sos();
$('diary').onclick = () => B && B.diary();
async function release(mode) {
  $('relErr').textContent = '';
  const r = await B.release($('relPin').value, mode);
  if (!r || !r.ok) $('relErr').textContent = (r && r.error) || 'Freigabe nicht möglich.';
}
async function fragen(weg) {
  const r = B && B.anfrage ? await B.anfrage(kind, $('fragGrund').value, weg) : null;
  const ok = $('fragOk'); ok.classList.remove('hidden');
  if (!r || !r.ok) { ok.style.color = '#b0412e'; ok.textContent = (r && r.error) || 'Nicht möglich.'; return; }
  ok.style.color = '';
  ok.textContent = r.mail ? 'Die E-Mail ist vorbereitet. Bitte abschicken. Den Antwort-Code gibst du dann hier unten ein.'
    : 'Kopiert. Füge die Nachricht in WhatsApp, SMS oder eine E-Mail an deine Vertrauensperson ein. Den Antwort-Code gibst du dann hier unten ein.';
}
$('fragKopie').onclick = () => fragen('kopie');
$('fragMail').onclick = () => fragen('mail');
$('relHour').onclick = () => release('hour');
$('relAlways').onclick = () => release('always');
$('relPin').onkeydown = e => { if (e.key === 'Enter') release('hour'); };
if (B) B.info().then(i => {
  if (i && kind === 'fokus' && i.fokus) { $('title').textContent = 'Fokuszeit: ' + i.fokus.titel; $('lead').textContent = `Bis ${i.fokus.bis} Uhr bist du bei «${i.fokus.titel}». ` + (i.fokus.art === 'nur' ? 'Diese Seite gehört nicht zu deinen gewählten Seiten.' : 'Diese Seite lenkt eher ab.') + ' Du schaffst das.'; }
  if (i && /^dienst/.test(kind) && i.dienst) {
    if (kind === 'dienst') { $('title').textContent = i.dienst + ' braucht eine Freigabe'; $('lead').textContent = i.dienstText; }
    if (kind === 'dienstteil') { $('title').textContent = 'Dieser Teil von ' + i.dienst + ' ist geschlossen'; $('lead').textContent = i.dienstText; }
    if (kind === 'dienstzu') { $('title').textContent = i.dienst + ' ist gesperrt'; $('lead').textContent = i.dienstText; }
    if (kind === 'dienstteil' && /^https:/.test(i.zurueck || '')) { const z = zeile('Zurück zu ' + i.dienst, 'zurueck'); z.onclick = () => location.replace(i.zurueck); $('home').before(z); }
    if (kind === 'dienst') { $('relHour').textContent = (i.minuten || 30) + ' Minuten freigeben'; $('relAlways').classList.add('hidden'); $('rel').open = true; const sm = $('rel').querySelector('summary span'); if (sm) sm.textContent = 'Freigabe durch die Vertrauensperson'; }
  }
  if (!i || kind === 'abend' || kind === 'fokus' || kind === 'schlaf') return;
  if (i.canRelease && i.host && kind !== 'suche' && kind !== 'video' && kind !== 'live' && kind !== 'dienstteil' && kind !== 'dienstzu') { $('rel').classList.remove('hidden'); $('relHost').textContent = kind === 'kanal' ? 'diesen Kanal' : i.host; }
  if (i.why) { $('why').classList.remove('hidden'); $('whyTxt').textContent = i.why; }
  const pl = (i.plaene || []).filter(p => p.wenn && p.dann).slice(0, 3);
  if (pl.length) {
    $('plans').classList.remove('hidden');
    for (const p of pl) { const e = document.createElement('p'); const w = document.createElement('span'); w.textContent = 'Wenn ' + p.wenn + ', '; e.append(w, 'dann ' + p.dann + '.'); $('planList').append(e); }
  }
});
