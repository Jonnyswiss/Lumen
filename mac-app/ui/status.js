const $ = id => document.getElementById(id);
const when = t => { if (!t) return 'noch nie'; const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'gerade eben' : m < 60 ? 'vor ' + m + ' Min.' : m < 1440 ? 'vor ' + Math.round(m / 60) + ' Std.' : new Date(t).toLocaleDateString((window.LUMEN_LOCALE || 'de-CH')); };
function row(parent, label, state, text) {
  const r = document.createElement('div'); r.className = 'row';
  const a = document.createElement('span'), d = document.createElement('i'); d.className = 'dot ' + state; a.append(d, label);
  const b = document.createElement('span'); b.textContent = text; r.append(a, b); parent.append(r);
  return state;
}
async function load() {
  const s = await window.lumen.status(); if (!s) return;
  for (const id of ['filter', 'schutz', 'daten']) $(id).textContent = '';
  const st = [];
  const on = (v, yes = 'an', no = 'aus') => [v ? 'g' : 'r', v ? yes : no];
  st.push(row($('filter'), 'Filter insgesamt', ...on(s.enabled)));
  st.push(row($('filter'), 'Bilder prüfen', ...on(s.enabled && s.imageFilter)));
  st.push(row($('filter'), 'Videos prüfen', ...on(s.enabled && s.videoFilter)));
  st.push(row($('filter'), 'Texte prüfen', ...on(s.enabled && s.textFilter)));
  st.push(row($('filter'), 'Sichere Suche', ...on(s.enabled && s.safeSearch)));
  st.push(row($('filter'), 'Sperrliste', ...(s.blockDomains ? ['g', (s.blockExtended ? 'gross' : 'Standard') + (s.listDate ? ', Stand ' + new Date(s.listDate).toLocaleDateString((window.LUMEN_LOCALE || 'de-CH')) : '')] : ['r', 'aus'])));
  if (s.zuhause) { // nicht in die Gesamtwertung: der Filter im Router liegt ausserhalb von Lumen
    const z = s.zuhause.letzte, T = { ok: ['g', 'wirkt'], teil: ['o', 'wirkt mit Lücken'], nein: ['r', 'wirkt nicht'], geraet: ['o', 'nur dieser Computer'], offline: ['n', 'nicht prüfbar'] };
    const [d, t] = z ? (T[z.urteil] || T.offline) : ['n', 'noch nicht geprüft'];
    const r = row($('filter'), 'Filter im Heim-WLAN', d, t + (z ? ', ' + when(z.zeit) : ''));
    if (!z || z.urteil !== 'ok') { const a = document.createElement('a'); a.href = '#'; a.textContent = ' Einrichten'; a.style.color = '#a8781f'; a.onclick = ev => { ev.preventDefault(); window.lumen.ui('seite', 'zuhause'); }; $('filter').lastChild.lastChild.append(a); }
  }
  if (s.mac || s.win) {
    st.push(row($('schutz'), 'Passwort der Vertrauensperson', ...on(s.hasPin, 'festgelegt', 'fehlt')));
    st.push(row($('schutz'), 'Geschützter Modus', ...on(s.protected, 'eingerichtet', 'nicht eingerichtet')));
    st.push(row($('schutz'), 'Wächter-Dienst', ...(s.daemon ? (s.alive ? ['g', 'läuft'] : ['r', 'antwortet nicht (zuletzt ' + when(s.lastBeat) + ')']) : ['r', 'nicht installiert'])));
    st.push(row($('schutz'), 'Sperre für alle Apps (hosts)', ...on(s.hosts, 'aktiv', 'nicht aktiv')));
    row($('schutz'), 'Lumen ist Standardbrowser', s.defaultBrowser ? 'g' : 'o', s.defaultBrowser ? 'ja' : 'nein');
  }
  $('schutz').parentElement.style.display = s.mac || s.win ? '' : 'none';
  const cmp = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let k = 0; k < 3; k++) if ((x[k] || 0) !== (y[k] || 0)) return (x[k] || 0) - (y[k] || 0); return 0; };
  const upToDate = !s.latest || cmp(s.version, s.latest) >= 0;
  row($('daten'), 'Lumen-Version', upToDate ? 'g' : 'o', s.version + (s.latest ? (upToDate ? ' (aktuell)' : ' – neu: ' + s.latest + ', kommt automatisch') : ''));
  row($('daten'), 'Tagebuch-Abgleich', s.sync.error ? 'r' : s.sync.on ? 'g' : 'n', s.sync.error ? 'Fehler' : s.sync.on ? 'an, ' + when(s.sync.last) : 'aus');
  row($('daten'), 'Letzte Tagebuch-Sicherung', s.lastBackup ? 'g' : 'o', s.lastBackup ? new Date(s.lastBackup + 'T12:00').toLocaleDateString((window.LUMEN_LOCALE || 'de-CH')) : 'noch keine');
  const bad = st.filter(x => x === 'r').length, sum = $('sum');
  sum.className = 'sum ' + (bad ? 'warn' : 'ok'); sum.textContent = '';
  const i = document.createElement('i'); i.textContent = bad ? '!' : '✓';
  sum.append(i, bad ? bad + (bad === 1 ? ' Punkt braucht' : ' Punkte brauchen') + ' Aufmerksamkeit. Die Vertrauensperson kann das in den Einstellungen beheben.' : 'Alles in Ordnung. Lumen schützt dich.');
}
$('reload').onclick = load;
$('rueckmeldung').onclick = () => window.lumen.ui('seite', 'rueckmeldung');
window.addEventListener('focus', load);
load();
