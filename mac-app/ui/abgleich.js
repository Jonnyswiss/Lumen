// Abgleich zwischen Geräten (1.82): Einrichten, Bereiche ein/aus, Satz ändern
const $ = id => document.getElementById(id), A = (c, a) => window.lumen.abgleich(c, a);
const NAMEN = {
  tagebuch: ['Tagebuch und Mein Plan', 'Tage, Routine, Pläne und Meilensteine'],
  notizen: ['Notizen', 'Mit Ordnern, Bildern und Papierkorb'],
  passwoerter: ['Passwörter', 'Gespeicherte Anmeldungen'],
  aufgaben: ['Aufgaben', 'Liste mit Erinnerungen'],
  kalender: ['Kalender', 'Deine eigenen Termine (der Apple-Kalender gleicht sich selbst ab)'],
  haushalt: ['Haushaltsbuch', 'Buchungen, Budgets, Sparziele und Daueraufträge'],
  kontakte: ['Kontakte', 'Adressbuch mit Geburtstagen'],
  lesezeichen: ['Lesezeichen', 'Im Lumen-Browser'],
  webapps: ['Eigene Web-Apps', 'In der Seitenleiste'],
  profil: ['Mein Profil', 'Adresse, Zahlungsangaben und Profilbild'],
  darstellung: ['Darstellung', 'Hintergrund, Hell und Dunkel, Schrift, Uhr'],
  dateitresor: ['Dateitresor', 'Ausweise, Verträge und Scans (braucht Platz in iCloud)']
};
const wann = t => { if (!t) return 'noch nie'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'gerade eben' : m < 60 ? 'vor ' + m + ' Min.' : new Date(t).toLocaleString((window.LUMEN_LOCALE || 'de-CH'), { dateStyle: 'short', timeStyle: 'short' }); };
const msg = (id, t, bad) => { $(id).textContent = t || ''; $(id).classList.toggle('bad', !!bad); };
let st = null;
function zeichne() {
  if (!st) return;
  $('einrichten').classList.toggle('hidden', st.an);
  for (const id of ['aktiv', 'bereicheBox', 'satzBox']) $(id).classList.toggle('hidden', !st.an);
  $('altBox').classList.toggle('hidden', !st.alt);
  if (!st.an) {
    $('wdhBox').classList.toggle('hidden', st.tresorDa);
    $('eTitel').textContent = st.tresorDa ? 'Mit deinen anderen Geräten verbinden' : 'Abgleich einschalten';
    $('eText').textContent = st.tresorDa ? 'Auf einem anderen Gerät ist der Abgleich schon eingerichtet. Gib hier denselben Abgleich-Satz ein. Was auf diesem Mac schon da ist, wird dazugenommen.' : 'Wähle einen Abgleich-Satz, zum Beispiel vier Wörter, die nur du kennst. Auf jedem weiteren Mac gibst du denselben Satz ein.';
    $('ein').textContent = st.tresorDa ? 'Verbinden' : 'Abgleich einschalten';
    if (!st.icloud) msg('m1', 'iCloud Drive ist auf diesem Mac nicht eingeschaltet. Schalte es unter Systemeinstellungen → Apple-Account → iCloud → iCloud Drive ein.', true);
    else if (st.fehler) msg('m1', st.fehler, true);
    return;
  }
  const fehlerB = Object.keys(st.fehlerB || {}).length;
  $('punkt').className = 'punkt' + (st.fehler || fehlerB ? ' bad' : '');
  $('stText').textContent = st.fehler ? st.fehler : 'Abgleich ist an. Zuletzt abgeglichen: ' + wann(st.zuletzt) + '.';
  const box = $('bereiche'); box.innerHTML = '';
  for (const [k, [t, s]] of Object.entries(NAMEN)) {
    const l = document.createElement('label'); l.className = 'row';
    const c = document.createElement('input'); c.type = 'checkbox'; c.checked = !!st.bereiche[k];
    c.onchange = async () => { c.disabled = true; st = await A('bereich', { name: k, an: c.checked }); zeichne(); };
    const d = document.createElement('div'); const b = document.createElement('b'); b.textContent = t; const sm = document.createElement('small'); sm.textContent = s;
    d.append(b, sm);
    if (st.fehlerB && st.fehlerB[k]) { const e = document.createElement('span'); e.className = 'err'; e.textContent = st.fehlerB[k]; d.append(e); }
    l.append(c, d); box.append(l);
  }
}
async function laden() { st = await A('status'); zeichne(); }
$('ein').onclick = async () => {
  msg('m1', 'Einen Moment …'); $('ein').disabled = true;
  const r = await A('einrichten', { satz: $('satz').value, wiederholung: $('satz2').value });
  $('ein').disabled = false;
  if (!r || (!r.ok && r.error)) { msg('m1', (r && r.error) || 'Das hat nicht geklappt.', true); await laden(); if (!st.an) msg('m1', (r && r.error) || '', true); return; }
  $('satz').value = ''; $('satz2').value = '';
  await laden(); msg('m2', r.neu ? 'Eingeschaltet. Gib denselben Satz auf deinen anderen Macs ein.' : 'Verbunden. Deine Daten sind jetzt abgeglichen.');
};
$('jetzt').onclick = async () => { msg('m2', 'Wird abgeglichen …'); const r = await A('jetzt'); await laden(); msg('m2', r && r.ok ? (r.geaendert && r.geaendert.length ? 'Fertig. Neues vom anderen Gerät übernommen.' : 'Fertig. Alles ist auf dem gleichen Stand.') : (r && r.error) || '', !(r && r.ok)); };
$('aus').onclick = async () => { st = await A('aus'); msg('m1', ''); zeichne(); };
$('satzGo').onclick = async () => {
  msg('m3', 'Einen Moment …');
  const r = await A('satz', { neu: $('neu1').value, wiederholung: $('neu2').value });
  if (r && r.ok) { $('neu1').value = ''; $('neu2').value = ''; msg('m3', 'Der Satz ist geändert.'); } else msg('m3', (r && r.error) || '', true);
};
$('altAus').onclick = async () => { st = await A('altAus'); zeichne(); };
window.lumen.on('abgleich', () => laden());
laden(); setInterval(laden, 30000);
