// Einführung beim ersten Start: Rundgang in Kapiteln, danach «Deine ersten Schritte» zum Ausprobieren
const $ = id => document.getElementById(id);
const K = window.lumen;
const ausr = () => window.lumenAusrichtung || 'katholisch';
const kampf = () => !document.documentElement.classList.contains('modus-glaube');

const I = {
  schild: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6z"/><path d="M8.8 12.2l2.2 2.2 4.2-4.4"/>',
  auge: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  play: '<rect x="3" y="5" width="18" height="14" rx="4"/><path d="M10.5 9.3v5.4l4.5-2.7z"/>',
  werbung: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
  suche: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  maus: '<rect x="6.5" y="3" width="11" height="18" rx="5.5"/><path d="M12 3v6M6.5 9h11"/>',
  leiste: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16M5.5 8h1.5M5.5 11h1.5M5.5 14h1.5"/>',
  hand: '<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12M11 11V5a1.5 1.5 0 0 1 3 0v6M14 11V6.5a1.5 1.5 0 0 1 3 0V14c0 3.6-2.4 6.5-6 6.5-2.4 0-3.8-1-5-3l-2.2-3.7a1.5 1.5 0 0 1 2.5-1.6L8 13.5"/>',
  sonne: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  heilig: '<ellipse cx="12" cy="4.3" rx="5" ry="1.7"/><circle cx="12" cy="11" r="3.6"/><path d="M5 21c.9-3.6 3.7-5.6 7-5.6s6.1 2 7 5.6"/>',
  zitat: '<path d="M5 11h4v6H4v-4c0-3 1.5-5 4-6M15 11h4v6h-5v-4c0-3 1.5-5 4-6"/>',
  buch: '<path d="M6 3.5h11a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6z"/><path d="M6 3.5v17M9.5 8h5.5M9.5 11.5h4"/><path d="M14.5 3.5v6l1.5-1.2 1.5 1.2v-6"/>',
  haken: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  rettung: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M6 6l3.5 3.5M18 6l-3.5 3.5M6 18l3.5-3.5M18 18l-3.5-3.5"/>',
  weg: '<path d="M5 20c2-4 5-4 7-8s5-5 7-8"/><circle cx="19" cy="4" r="1.5"/><circle cx="5" cy="20" r="1.5"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="3"/><path d="m4 7.5 8 5.5 8-5.5"/>',
  glocke: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  chat: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 3.5V17A1.5 1.5 0 0 1 4 15.5z"/><path d="M8.5 9.5h7M8.5 12.5h4.5"/>',
  werkzeug: '<rect x="4" y="4" width="6.5" height="6.5" rx="2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="2"/><path d="M16.75 14v5.5M14 16.75h5.5"/>',
  bild: '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/>',
  pinsel: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 0 0 17z" fill="currentColor" stroke="none" opacity=".35"/>',
  person: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3 19.5c.7-3.4 3.1-5.2 6-5.2s5.3 1.8 6 5.2"/><path d="M15.5 5.6a3.3 3.3 0 0 1 0 6"/><path d="M17.5 14.6c1.8.6 3 2.2 3.5 4.9"/>',
  handy: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>',
  schloss: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  pfeil: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  nochmal: '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v4.5h4.5"/>',
  herz: '<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>'
};
const svg = (n, w) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w || 1.7}" stroke-linecap="round" stroke-linejoin="round">${I[n] || (window.LUMEN_SYM && window.LUMEN_SYM[n]) || ''}</svg>`;
const S = (k, ton) => `<span class="t-${ton || 'gold'}">${window.lumenSvg ? window.lumenSvg(k, 25) : ''}</span>`;
const fenster = (adr, inhalt) => `<div class="fen"><div class="leiste"><i></i><i></i><i></i><div class="adr">${svg('schloss', 2.2)}${adr}</div></div><div class="inhalt">${inhalt}</div></div>`;

// ---------- Kapitel ----------
const KAP = () => [
  { kurz: 'Willkommen', h: 'Willkommen bei Lumen', lead: 'Lumen ist dein Browser mit eingebautem Schutz und ein Begleiter für jeden Tag. In zwei Minuten zeigen wir dir das Wichtigste.',
    punkte: [['schild', 'Unpassendes wird gesperrt oder verwischt, bevor du es siehst.'], ['herz', 'Alles wird nur auf diesem Mac geprüft. Nichts verlässt ihn.'], ['hand', 'Am Schluss machst du deine ersten Schritte gleich selbst.']],
    szene: () => `<div class="logo-g"><img src="icon-gross.png" alt=""></div><div class="satz">Der Browser, <span class="g">der auf deiner Seite steht.</span></div>`, weiter: 'Rundgang starten' },
  { kurz: 'Sicher surfen', h: 'Sicher surfen', lead: 'Du surfst wie gewohnt. Lumen schaut im Hintergrund mit, ganz ohne Server.',
    punkte: [['auge', 'Anstössige Bilder und Videos werden verwischt, unpassende Seiten gesperrt. Auf der Sperrseite findest du Hilfe.'], ['play', 'YouTube-Videos prüft Lumen beim Abspielen. Unauffällige laufen sofort.'], ['werbung', 'Werbung und Cookie-Fenster blendet Lumen von selbst aus.']],
    szene: () => `<div style="position:relative">${fenster('www.beispiel.ch', `<div class="zeile" style="width:60%;height:12px;background:#e6d8bd"></div><div class="zeile" style="width:85%"></div><div class="raster" style="margin-top:14px"><div class="kachel" style="background:linear-gradient(135deg,#cfe0ea,#a9c4d3)"></div><div class="kachel w" style="background:linear-gradient(135deg,#d9b89c,#c49a7c)"></div><div class="kachel" style="background:linear-gradient(135deg,#d6e2c8,#b3c79d)"></div></div><span class="pille p-gruen">${svg('haken', 2.4)}Seite geprüft</span><span class="pille p-gold">${svg('werbung', 2)}3 Werbungen ausgeblendet</span>`)}<div class="schild">${svg('schild')}</div></div>` },
  { kurz: 'Schnell bedienen', h: 'Alles mit einem Griff', lead: 'Lumen ist schnell zu bedienen, mit Tastatur, Maus oder Trackpad.',
    punkte: [['suche', 'Mit <kbd>⌘</kbd> <kbd>K</kbd> findest du jede Funktion, jede Seite und jede Einstellung.'], ['leiste', 'Die Seitenleiste links zeigt, was du selbst wählst. Alles andere findest du unter «Alle Werkzeuge».'], ['maus', 'Rechtsklick für Kopieren, Einsetzen, Nachschlagen und Übersetzen.'], ['hand', 'Mit zwei Fingern wischen: zurück und vor, auf den Tabs zum nächsten Tab.']],
    szene: () => `<div class="palette"><div class="feld">${svg('suche', 2)}<span>Pa</span><i class="cur"></i></div><div class="tr on"><span>${svg('patron')}</span>Mein Patron<small>Seite</small></div><div class="tr"><span>${svg('passwoerter')}</span>Passwörter<small>Werkzeug</small></div><div class="tr"><span>${svg('settings')}</span>Darstellung anpassen<small>Einstellung</small></div></div>`,
    probe: ['Schnellsuche öffnen', 'suche'] },
  { kurz: 'Dein Tag', h: 'Jeden Tag ein guter Anfang', lead: ausr() === 'ohne' ? 'Die Startseite zeigt dir jeden Morgen etwas Neues und das Wetter.' : 'Die Startseite begleitet dich durch den Tag und durch das Kirchenjahr.',
    punkte: ausr() === 'ohne' ? [['sonne', 'Jeden Tag ein neuer Gedanke und ein ruhiges Bild.'], ['zitat', 'Unten ein Wort für heute, das dich durch den Tag trägt.'], ['werkzeug', 'Welche Symbole auf der Startseite stehen, bestimmst du selbst.']]
      : [['heilig', ausr() === 'katholisch' ? 'Tagesheiliger, Lesungen und Evangelium, auch ohne Internet.' : 'Jeden Tag ein Bibelwort und ein Gedanke zum Tag.'], ['herz', 'Wähl deinen Patron, einen Begleiter durchs Jahr, mit Wort und Gebet.'], ['weg', 'Wege durch Advent und Fastenzeit starten von selbst zur richtigen Zeit.']],
    szene: () => `<div class="heute"><div class="lab">${ausr() === 'ohne' ? 'Heute' : 'Heute im Kirchenjahr'}</div><h3>${ausr() === 'ohne' ? 'Ein ruhiger Morgen' : 'Hl. Franz von Sales'}</h3><p>${ausr() === 'ohne' ? 'Was ist heute wirklich wichtig? Eine Sache genügt.' : 'Bischof und Kirchenlehrer. Er lehrte, dass Heiligkeit mitten im Alltag möglich ist.'}</p></div><div class="band">«Nichts ist so stark wie die Sanftmut.»</div>`,
    probe: ausr() === 'ohne' ? ['Startseite anpassen', 'werkzeuge'] : ['Patron wählen', 'patron'] },
  { kurz: 'Tagebuch', h: kampf() ? 'Dein Tagebuch und dein Weg' : 'Dein Tagebuch', lead: 'Am Anfang ist es leer wie ein neues Notizbuch. Nur du kannst es lesen.',
    punkte: [['buch', 'Morgens Routine und Ziele, abends Rückblick und Dankbarkeit.'], ...(kampf() ? [['rettung', 'Im schweren Moment hilft der Notfall-Knopf: Er sperrt den Browser für 12 Minuten und begleitet dich.'], ['weg', 'Meilensteine und Monatsrückblick zeigen, wie weit du gekommen bist.']] : [['weg', 'Feste Fokuszeiten und Abendruhe helfen dir, bei der Sache zu bleiben.']])],
    szene: () => `<div class="buch"><h4>Heute Morgen</h4><div class="chk on"><i>${svg('haken', 2.6)}</i>Aufstehen ohne Handy</div><div class="chk on"><i>${svg('haken', 2.6)}</i>Fünf Minuten Stille</div><div class="chk"><i></i>Ein Ziel für heute aufschreiben</div><div class="perlen"><i class="on"></i><i class="on"></i><i></i></div>${kampf() ? `<div class="notfall">${svg('rettung', 2)}Schwerer Moment? Notfall-Knopf</div>` : ''}</div>`,
    probe: ['Tagebuch öffnen', 'tagebuch'] },
  { kurz: 'Alltag', h: 'Alles für den Alltag', lead: 'Was du sonst in vielen Apps suchst, ist in Lumen eingebaut und gefiltert.',
    punkte: [['mail', 'Mail mit mehreren Adressen. Die Glocke oben zeigt neue Nachrichten.'], ['chat', 'WhatsApp, Telegram, Threema und Zoom laufen in Lumen, mit Bildfilter. Weitere Web-Apps wie Notion oder Outlook fügst du selbst hinzu; für Instagram, TikTok und Co. gelten Schutzregeln, die deine Vertrauensperson anpasst.'], ['werkzeug', 'Kalender, Karte, Wetter, Aufgaben, Passwörter, Übersetzer und mehr.']],
    szene: () => `<div class="werk"><div class="wz"><span>${S('mail', 'blau')}<i class="badge">2</i></span>Mail</div><div class="wz"><span>${S('kalender', 'rot')}</span>Kalender</div><div class="wz"><span>${S('whatsapp', 'salbei')}<i class="badge">1</i></span>WhatsApp</div><div class="wz"><span>${S('karte', 'salbei')}</span>Karte</div><div class="wz"><span>${S('wetter', 'blau')}</span>Wetter</div><div class="wz"><span>${S('aufgaben', 'salbei')}</span>Aufgaben</div><div class="wz"><span>${S('passwoerter', 'navy')}</span>Passwörter</div><div class="wz"><span>${S('uebersetzer', 'lila')}</span>Übersetzer</div></div>`,
    probe: ['Mail einrichten', 'mail'] },
  { kurz: 'Gestalten', h: 'Mach Lumen zu deinem', lead: 'Farben, Schrift und Bilder: Lumen passt sich dir an.',
    punkte: [['bild', 'Über 180 ruhige Bilder für die Startseite, nach Themen sortiert.'], ['pinsel', 'Stil «Warm» oder «Ruhig», Akzentfarbe, Glas-Look und Schriftgrösse.'], ['sonne', 'Abends wird alles wärmer, wie Kerzenlicht.']],
    szene: () => `<div class="bilder"><div style="background-image:url(bilder/berge-alpengluehen-klein.jpg)" class="on"></div><div style="background-image:url(bilder/meer-kielwasser-klein.jpg)"></div><div style="background-image:url(bilder/kirche-goldene-kuppeln-klein.jpg)"></div><div style="background-image:url(bilder/wald-fruehlingsweg-klein.jpg)"></div><div style="background-image:url(bilder/blumen-sonnenblume-klein.jpg)"></div><div style="background-image:url(bilder/winter-raureif-beeren-klein.jpg)"></div></div><div class="farben"><i style="background:#a8781f"></i><i style="background:#4f7a4a"></i><i style="background:#3f6f9f"></i><i style="background:#8e2f3c"></i><i style="background:#6b4a8c"></i></div>`,
    probe: ['Bild wählen', 'hintergrund'] },
  { kurz: 'Vertrauensperson', h: 'Nicht allein', lead: 'Deine Vertrauensperson hält die Schlüssel. Sie sieht nie dein Tagebuch, nur das Nötigste.',
    punkte: [['handy', 'Mit dem «Lumen Begleiter» auf ihrem Handy gibt sie Seiten frei, ohne vorbeizukommen.'], ['person', 'Der Wochenbericht enthält nur Zahlen, auch ob der Schutz gelockert wurde.'], ['schloss', 'Entfernen geht nur mit ihrem Einverständnis und nach 24 Stunden Bedenkzeit.']],
    szene: () => `<div class="handy"><div class="hsch"><small>Lumen Begleiter</small><div class="code">482 913</div><div style="font-size:11px;color:#7d7462">Freigabe-Code</div><div class="zeit"><i></i></div><div class="knopf">Anfrage: Seite freigeben</div><div class="knopf">Wochenbericht lesen</div></div></div>`,
    probe: ['Status ansehen', 'status'], weiter: 'Erste Schritte' }
];

// ---------- Erste Schritte ----------
const SCHRITTE = () => [
  { k: 'hintergrund', i: 'bild', b: 'Ein Bild für die Startseite wählen', s: 'Aus über 180 ruhigen Bildern' },
  ausr() === 'ohne' ? null : { k: 'patron', i: 'heilig', b: 'Deinen Patron wählen', s: 'Ein Begleiter durchs Jahr' },
  { k: 'tagebuch', i: 'buch', b: 'Den ersten Tagebucheintrag machen', s: 'Routine und Ziele für heute' },
  { k: 'mail', i: 'mail', b: 'Mail einrichten', s: 'Deine Adressen in Lumen lesen' },
  { k: 'werkzeuge', i: 'werkzeug', b: 'Startseite und Seitenleiste ordnen', s: 'Deine wichtigsten Symbole' },
  { k: 'webapp-neu', i: 'werkzeug', b: 'Eine eigene Web-App hinzufügen', s: 'Zum Beispiel Notion oder Outlook' },
  { k: 'suche', i: 'suche', b: 'Die Schnellsuche ausprobieren', s: 'Drück ⌘ K und tipp «Wetter»' },
  { k: 'begleiter', i: 'handy', b: 'Den Begleiter verbinden', s: 'Mit deiner Vertrauensperson' }
].filter(Boolean);

const SPEICHER = 'lumenEinfuehrung';
const zustand = (() => { try { return JSON.parse(localStorage.getItem(SPEICHER)) || {}; } catch { return {}; } })();
zustand.erledigt = zustand.erledigt || {};
const merken = () => { try { localStorage.setItem(SPEICHER, JSON.stringify(zustand)); } catch {} };

function oeffne(k) {
  zustand.erledigt[k] = true; merken();
  if (K && K.ui) K.ui('einfuehrungOeffne', k);
}

let i = 0, kap = KAP();
function zeige() {
  const st = kap[i];
  $('kap').innerHTML = kap.map((x, n) => `<button class="${n === i ? 'on' : n < i || (zustand.gesehen || 0) >= n ? 'gesehen' : ''}" data-n="${n}">${x.kurz}</button>`).join('');
  $('nr').textContent = i === 0 ? 'Einführung' : `${i} von ${kap.length - 1}`;
  $('h').textContent = st.h; $('lead').textContent = st.lead;
  $('punkte').innerHTML = st.punkte.map(([ic, t]) => `<li><span class="pi">${svg(ic, 1.9)}</span><span>${t}</span></li>`).join('');
  const sz = $('szene'); sz.innerHTML = st.szene(); sz.style.animation = 'none'; void sz.offsetWidth; sz.style.animation = '';
  $('prev').style.visibility = i === 0 ? 'hidden' : 'visible';
  $('next').textContent = st.weiter || 'Weiter';
  const p = $('probe'); p.classList.toggle('hidden', !st.probe);
  if (st.probe) { p.innerHTML = `${svg(st.probe[1] === 'suche' ? 'suche' : 'pfeil', 2)}${st.probe[0]}`; p.onclick = () => oeffne(st.probe[1]); }
  zustand.gesehen = Math.max(zustand.gesehen || 0, i); zustand.kapitel = i; merken();
}
$('kap').onclick = e => { const b = e.target.closest('button'); if (b) { i = +b.dataset.n; zeige(); } };
$('prev').onclick = () => { if (i > 0) { i--; zeige(); } };
$('next').onclick = () => { if (i < kap.length - 1) { i++; zeige(); } else zuStart(); };
$('ueber').onclick = zuStart;
document.addEventListener('keydown', e => {
  if ($('tour').classList.contains('hidden')) return;
  if (e.key === 'ArrowRight') $('next').click(); else if (e.key === 'ArrowLeft') $('prev').click();
});

function zuStart() {
  zustand.tourFertig = true; merken();
  $('tour').classList.add('hidden'); $('start').classList.remove('hidden'); window.scrollTo(0, 0);
  zeigeStart();
}
function zeigeStart() {
  const l = SCHRITTE(), fertig = l.filter(x => zustand.erledigt[x.k]).length;
  $('schritte').innerHTML = l.map(x => `<button class="sch ${zustand.erledigt[x.k] ? 'fertig' : ''}" data-k="${x.k}"><span class="si">${svg(x.i)}</span><span class="st"><b>${x.b}</b><small>${x.s}</small></span><span class="hak">${svg('haken', 2.6)}</span></button>`).join('');
  $('ringT').textContent = `${fertig}/${l.length}`;
  $('ringI').style.strokeDashoffset = String(220 - 220 * fertig / l.length);
  $('startLead').textContent = fertig === l.length ? 'Geschafft! Lumen ist eingerichtet. Diese Seite findest du jederzeit unter Hilfe oder mit ⌘ K.' : 'Ein paar Minuten, und Lumen ist ganz deins. Tippe auf einen Schritt, um ihn gleich zu machen.';
}
$('schritte').onclick = e => { const b = e.target.closest('.sch'); if (!b) return; oeffne(b.dataset.k); zeigeStart(); };
$('nochmal').innerHTML = svg('nochmal', 2) + 'Rundgang nochmals ansehen';
$('nochmal').onclick = () => { i = 0; kap = KAP(); $('start').classList.add('hidden'); $('tour').classList.remove('hidden'); zeige(); };
$('ds').innerHTML = svg('schloss', 2) + 'Datenschutz';
$('ds').onclick = () => K && K.ui('openDatenschutz');
$('zumBrowser').innerHTML = svg('pfeil', 2) + 'Zum Browser';
$('zumBrowser').onclick = () => K && K.ui('closeToBrowser');

// Ausrichtung und Modus kommen von look.js: Texte danach neu aufbauen
const neuAufbauen = () => { kap = KAP(); if ($('start').classList.contains('hidden')) zeige(); else zeigeStart(); };
document.addEventListener('lumen-ausrichtung', neuAufbauen);
window.lumenModus = neuAufbauen;
window.addEventListener('focus', () => { if (!$('start').classList.contains('hidden')) zeigeStart(); });

if (location.hash === '#tasten') { // Tastenkürzel-Übersicht (Hilfe-Menü, ⌘/): ohne den Rundgang als gesehen zu merken
  $('tour').classList.add('hidden'); $('start').classList.remove('hidden'); zeigeStart();
  const t = $('tasten'); t.open = true; setTimeout(() => { t.scrollIntoView({ block: 'start' }); t.querySelector('summary').focus(); }, 50);
} else if (location.hash === '#schritte' || (zustand.tourFertig && location.hash !== '#rundgang')) zuStart(); else zeige();
