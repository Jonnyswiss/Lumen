const $ = id => document.getElementById(id);
const K = window.lumen;
const STEPS = [
  { ico: 'logo', h: 'Willkommen bei Lumen', p: ['Lumen ist dein Browser mit eingebautem Filter und ein Begleiter für jeden Tag.', 'In einer Minute zeigen wir dir, was alles drin ist.'] },
  { ico: 'browser', h: 'Der Browser', ul: ['Die Startseite zeigt deinen Tag auf einen Blick. Deine Tage erscheinen erst nach einem Klick.', 'Favoriten in der Leiste kannst du per Ziehen ordnen.', 'Den Verlauf öffnest du mit <kbd>⌘</kbd> <kbd>Y</kbd>.', 'Gesperrte Seiten zeigen dir Hilfe statt einer leeren Seite.'] },
  { ico: 'tagebuch', h: 'Dein Tagebuch', ul: ['Am Anfang ist es leer wie ein neues Notizbuch. Im Zahnrad trägst du deine Morgenroutine, deine drei Bereiche, dein Warum und deine Pläne ein.', 'Morgens Routine und Ziele, abends Rückblick, Dankbarkeit und deine Browserzeit.', 'Drei kurze Momente am Morgen, Mittag und Abend zum Abhaken: Ave Maria, Gebet oder Stille, je nach Ausrichtung.', 'Meilensteine und ein Monatsrückblick zeigen deinen Weg.', 'Sicherung und Abgleich mit dem iPhone findest du im Zahnrad.'], btn: ['Tagebuch öffnen', () => K.ui('openDiary')] },
  { ico: 'rettung', h: 'Hilfe im schweren Moment', ul: ['Der Notfall-Knopf sperrt den Browser für 12 Minuten und begleitet dich.', 'Schreib auf, was du fühlst und was es ausgelöst hat. So erkennst du dein Muster.', 'Deine Wenn-Dann-Pläne und guten Alternativen erscheinen sofort.', 'Lumen lernt deine schwierigen Zeiten und ist dann strenger.'] },
  { ico: 'mond', h: 'Fokus und Abendruhe', ul: ['Wer zu lange ziellos surft, bekommt eine kurze Pause mit drei Fragen.', 'Am Abend sind nur noch Tagebuch, Bibel und kirchliche Seiten offen.'] },
  { ico: 'person', h: 'Deine Vertrauensperson', ul: ['Sie hat das Passwort für die Einstellungen und für Freigaben.', 'Der Wochenbericht enthält nur Zahlen, auch ob Schutz gelockert wurde oder der Wächter aus war.', 'Unter Lumen → Status siehst du jederzeit, ob alles läuft.', 'Entfernen geht nur mit ihrem Einverständnis: Antrag in den Einstellungen, 24 Stunden Bedenkzeit, nochmals bestätigen, dann nennt sie dir ihren Code.'], btn: ['Status ansehen', () => K.ui('openStatus')] }
];
const ICO = {
  browser: '<rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M3 9h18"/><circle cx="6.2" cy="6.8" r=".6" fill="currentColor"/><circle cx="8.4" cy="6.8" r=".6" fill="currentColor"/><path d="M9 14.5l2 2 4-4"/>',
  tagebuch: '<path d="M6 3.5h11a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H6z"/><path d="M6 3.5v17M9.5 8h5.5M9.5 11.5h4"/><path d="M14.5 3.5v6l1.5-1.2 1.5 1.2v-6"/>',
  rettung: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M6 6l3.5 3.5M18 6l-3.5 3.5M6 18l3.5-3.5M18 18l-3.5-3.5"/>',
  mond: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/><path d="M16.5 4v3M15 5.5h3"/>',
  person: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3 19.5c.7-3.4 3.1-5.2 6-5.2s5.3 1.8 6 5.2"/><path d="M15.5 5.6a3.3 3.3 0 0 1 0 6"/><path d="M17.5 14.6c1.8.6 3 2.2 3.5 4.9"/>'
};
let i = 0;
function show() {
  const st = STEPS[i], ico = $('ico'); ico.textContent = '';
  if (st.ico === 'logo') { const im = document.createElement('img'); im.src = '128.png'; ico.append(im); } else ico.innerHTML = `<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICO[st.ico]}</svg>`;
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
$('ds').onclick = () => K.ui('openDatenschutz');
