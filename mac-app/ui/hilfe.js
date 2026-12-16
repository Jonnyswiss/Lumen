const $ = id => document.getElementById(id);
const K = window.lumen;
const STEPS = [
  { ico: 'logo', h: 'Willkommen bei Lumen', p: ['Lumen ist dein Browser mit eingebautem Filter und ein Begleiter für jeden Tag.', 'In einer Minute zeigen wir dir, was alles drin ist.'] },
  { ico: '🧭', h: 'Der Browser', ul: ['Die Startseite zeigt deinen Tag auf einen Blick. Deine Tage erscheinen erst nach einem Klick.', 'Favoriten in der Leiste kannst du per Ziehen ordnen.', 'Den Verlauf öffnest du mit <kbd>⌘</kbd> <kbd>Y</kbd>.', 'Gesperrte Seiten zeigen dir Hilfe statt einer leeren Seite.'] },
  { ico: '✎', h: 'Dein Tagebuch', ul: ['Am Anfang ist es leer wie ein neues Notizbuch. Im Zahnrad trägst du deine Morgenroutine, deine drei Bereiche, dein Warum und deine Pläne ein.', 'Morgens Routine und Ziele, abends Rückblick, Dankbarkeit und deine Browserzeit.', 'Drei Ave Maria am Morgen, Mittag und Abend zum Abhaken.', 'Meilensteine und ein Monatsrückblick zeigen deinen Weg.', 'Sicherung und Abgleich mit dem iPhone findest du im Zahnrad.'], btn: ['Tagebuch öffnen', () => K.ui('openDiary')] },
  { ico: '🛟', h: 'Hilfe im schweren Moment', ul: ['Der Notfall-Knopf sperrt den Browser für 12 Minuten und begleitet dich.', 'Schreib auf, was du fühlst und was es ausgelöst hat. So erkennst du dein Muster.', 'Deine Wenn-Dann-Pläne und guten Alternativen erscheinen sofort.', 'Lumen lernt deine schwierigen Zeiten und ist dann strenger.'] },
  { ico: '☾', h: 'Fokus und Abendruhe', ul: ['Wer zu lange ziellos surft, bekommt eine kurze Pause mit drei Fragen.', 'Am Abend sind nur noch Tagebuch, Bibel und kirchliche Seiten offen.'] },
  { ico: '🤝', h: 'Deine Vertrauensperson', ul: ['Sie hat das Passwort für die Einstellungen und für Freigaben.', 'Der Wochenbericht enthält nur Zahlen, auch ob Schutz gelockert wurde oder der Wächter aus war.', 'Unter Lumen → Status siehst du jederzeit, ob alles läuft.', 'Entfernen geht nur mit ihrem Einverständnis: Antrag in den Einstellungen, 24 Stunden Bedenkzeit, nochmals bestätigen, dann nennt sie dir ihren Code.'], btn: ['Status ansehen', () => K.ui('openStatus')] }
];
let i = 0;
function show() {
  const st = STEPS[i], ico = $('ico'); ico.textContent = '';
  if (st.ico === 'logo') { const im = document.createElement('img'); im.src = '128.png'; ico.append(im); } else ico.textContent = st.ico;
  $('h').textContent = st.h;
  const b = $('body'); b.textContent = '';
  for (const t of st.p || []) { const p = document.createElement('p'); p.textContent = t; b.append(p); }
  if (st.ul) { const ul = document.createElement('ul'); for (const t of st.ul) { const li = document.createElement('li'); li.innerHTML = t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]).replace(/&lt;kbd&gt;(.*?)&lt;\/kbd&gt;/g, '<kbd>$1</kbd>'); ul.append(li); } b.append(ul); }
  if (st.btn) { const p = document.createElement('p'); p.style.marginTop = '14px'; const bt = document.createElement('button'); bt.className = 'sec'; bt.textContent = st.btn[0]; bt.onclick = st.btn[1]; p.append(bt); b.append(p); }
  $('dots').textContent = ''; STEPS.forEach((_, j) => { const d = document.createElement('i'); if (j === i) d.className = 'on'; $('dots').append(d); });
  $('prev').disabled = i === 0;
  $('next').textContent = i === STEPS.length - 1 ? 'Los geht\'s' : 'Weiter';
}
$('prev').onclick = () => { if (i > 0) { i--; show(); } };
$('next').onclick = () => { if (i < STEPS.length - 1) { i++; show(); } else K.ui('closeToBrowser'); };
show();
