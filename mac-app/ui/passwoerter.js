// Passwörter (neu gestaltet 1.87): alphabetische Liste links, Details rechts. Die Seite geht erst nach Touch ID oder eigenem Code auf.
const $ = id => document.getElementById(id), P = window.lumen.pw;
let items = [], selId = null, modus = 'zeigen', editId = null;
const msg = t => { $('msg').textContent = t; clearTimeout(msg.t); msg.t = setTimeout(() => $('msg').textContent = '', 4000); };
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const FARBEN = ['#4f7a4a', '#3f6690', '#a8781f', '#6c4f8e', '#b0602e', '#26304f', '#8e2f3c', '#3f6f9f'];
const farbe = h => { let n = 0; for (const c of h) n = (n * 31 + c.charCodeAt(0)) >>> 0; return FARBEN[n % FARBEN.length]; };
const av = (i, cls) => { const a = el('div', 'av' + (cls ? ' ' + cls : ''), (i.host[0] || '?').toUpperCase()); a.style.background = farbe(i.host); return a; };
const SVG = { kopie: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>', auge: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', zu: '<path d="M3 3l18 18M10.6 10.6a3 3 0 0 0 4.2 4.2M9.9 5.2A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s4 7 10 7a9.6 9.6 0 0 0 4.3-1" />' };
const knopf = (svg, titel, fn) => { const b = el('button', 'ic'); b.title = titel; b.innerHTML = '<svg viewBox="0 0 24 24">' + SVG[svg] + '</svg>'; b.onclick = fn; return b; };
const datum = t => t ? new Date(t).toLocaleDateString((window.LUMEN_LOCALE || 'de-CH'), { day: 'numeric', month: 'short', year: 'numeric' }) : '';

async function load() {
  const r = await P('list'); items = (r && r.items) || [];
  $('noenc').classList.toggle('hidden', !r || r.ok);
  $('zu').classList.toggle('hidden', !r || !r.geschuetzt);
  $('anz').textContent = items.length === 1 ? '1 Anmeldung' : items.length + ' Anmeldungen';
  const m = items.filter(i => i.mehrfach).length;
  $('chk').classList.toggle('hidden', !m);
  $('chk').innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b0602e" stroke-width="2.2" style="flex:none;margin-top:1px"><path d="M12 3 3 20h18L12 3z"/><path d="M12 10v4M12 17v.5"/></svg>';
  $('chk').append(el('div', '', m + (m === 1 ? ' Passwort wird' : ' Passwörter werden') + ' mehrfach verwendet. Tipp: Beim Bearbeiten macht «Erzeugen» ein starkes neues.'));
  if (selId && !items.some(i => i.id === selId)) selId = null;
  if (!selId && items.length && modus === 'zeigen') selId = items[0].id;
  render(); detail();
}
function render() {
  const q = $('q').value.trim().toLowerCase(), box = $('list'); box.innerHTML = '';
  const show = items.filter(i => !q || (i.host + ' ' + i.user + ' ' + i.notiz).toLowerCase().includes(q));
  if (!show.length) { box.append(el('p', 'leer', items.length ? 'Nichts gefunden.' : 'Noch keine Passwörter. Wenn du dich auf einer Seite anmeldest, fragt Lumen, ob es das Passwort speichern soll.')); return; }
  let L = '';
  for (const i of show) {
    const b = (i.host[0] || '#').toUpperCase(), bu = /[A-ZÄÖÜ]/.test(b) ? b : '#';
    if (bu !== L) { L = bu; box.append(el('div', 'L', bu)); }
    const row = el('button', 'it' + (i.id === selId && modus === 'zeigen' ? ' sel' : ''));
    const tx = el('div', 'tx'); tx.append(el('b', '', i.host), el('span', '', i.user || '(ohne Benutzername)'));
    row.append(av(i), tx); if (i.mehrfach) row.append(el('span', 'tag', 'mehrfach'));
    row.onclick = () => { selId = i.id; modus = 'zeigen'; render(); detail(); };
    box.append(row);
  }
}
function detail() {
  const d = $('det'); d.innerHTML = '';
  if (modus === 'form') return formular(d);
  const i = items.find(x => x.id === selId);
  if (!i) { d.append(el('p', 'leer', items.length ? 'Wähle links eine Anmeldung.' : 'Tippe auf «+ Neu», um eine Anmeldung von Hand zu speichern.')); return; }
  const hd = el('div', 'hd'), t = el('div'); t.append(el('h2', '', i.host), el('small', '', 'Zuletzt geändert ' + datum(i.u))); hd.append(av(i), t); d.append(hd);
  const feld = (lab, wert, ...kn) => { const f = el('div', 'f'), g = el('div', 'g'); g.append(el('label', '', lab)); const v = typeof wert === 'string' ? el('div', 'v', wert) : wert; g.append(v); f.append(g, ...kn); d.append(f); return v; };
  feld('Benutzername', i.user || '–', ...(i.user ? [knopf('kopie', 'Benutzername kopieren', async () => { await P('kopieren', i.user); msg('Benutzername kopiert.'); })] : []));
  const pw = el('div', 'v pw zu2', '••••••••••'); let offen = false, zuT = 0;
  const auge = knopf('auge', 'Anzeigen', async () => {
    if (offen) { pw.textContent = '••••••••••'; pw.classList.add('zu2'); auge.innerHTML = '<svg viewBox="0 0 24 24">' + SVG.auge + '</svg>'; offen = false; return; }
    const r = await P('reveal', i.id); if (!r || !r.ok) return msg('Nicht entsperrt.');
    pw.textContent = r.pw; pw.classList.remove('zu2'); auge.innerHTML = '<svg viewBox="0 0 24 24">' + SVG.zu + '</svg>'; offen = true;
    clearTimeout(zuT); zuT = setTimeout(() => { if (offen && pw.isConnected) auge.click(); }, 30000);
  });
  feld('Passwort', pw, auge, knopf('kopie', 'Passwort kopieren', async () => { const r = await P('copy', i.id); msg(r && r.ok ? 'Kopiert. Die Zwischenablage wird nach einer Minute geleert.' : 'Nicht entsperrt.'); }));
  if (i.notiz) feld('Notiz', i.notiz);
  const ft = el('div', 'ft');
  const ed = el('button', 'sec', 'Bearbeiten'); ed.onclick = () => { modus = 'form'; editId = i.id; render(); detail(); };
  const op = el('button', 'sec', 'Seite öffnen'); op.onclick = () => P('oeffnen', i.host);
  const rm = el('button', 'del', 'Löschen'); rm.onclick = async () => { if (rm.dataset.sure) { await P('remove', i.id); selId = null; msg('Gelöscht.'); load(); } else { rm.dataset.sure = 1; rm.textContent = 'Wirklich löschen?'; setTimeout(() => { if (rm.isConnected) { rm.textContent = 'Löschen'; delete rm.dataset.sure; } }, 3000); } };
  ft.append(ed, op, rm); d.append(ft);
}
function formular(d) {
  const i = items.find(x => x.id === editId);
  d.append(el('h2', '', i ? 'Anmeldung bearbeiten' : 'Neue Anmeldung'));
  const f = el('div', 'form');
  const inp = (lab, id, ph, val) => { f.append(el('label', '', lab)); const x = el('input'); x.id = id; x.placeholder = ph || ''; x.value = val || ''; x.autocomplete = 'off'; f.append(x); return x; };
  const host = inp('Webseite', 'fHost', 'z. B. moodle.ch', i && i.host);
  const user = inp('Benutzername oder E-Mail', 'fUser', '', i && i.user);
  f.append(el('label', '', 'Passwort')); const row = el('div', 'pwrow'), pw = el('input'); pw.placeholder = i ? 'leer lassen = unverändert' : 'Passwort'; pw.autocomplete = 'new-password';
  const gen = el('button', 'sec', 'Erzeugen'); gen.onclick = async () => { pw.value = await P('gen'); };
  row.append(pw, gen); f.append(row);
  f.append(el('label', '', 'Notiz')); const note = el('textarea'); note.value = (i && i.notiz) || ''; f.append(note);
  const ft = el('div', 'ft'), sv = el('button', '', 'Speichern'), ab = el('button', 'sec', 'Abbrechen');
  ab.onclick = () => { modus = 'zeigen'; render(); detail(); };
  sv.onclick = async () => {
    const a = { host: host.value.trim(), user: user.value.trim(), pw: pw.value, notiz: note.value };
    if (!a.host) return msg('Bitte eine Webseite angeben.');
    const r = editId ? await P('edit', { id: editId, ...a }) : (a.pw ? await P('save', a) : null);
    if (!r) return msg(editId ? 'Nicht gespeichert.' : 'Bitte ein Passwort eingeben.');
    modus = 'zeigen'; selId = r.id; msg('Gespeichert ✓'); load();
  };
  ft.append(sv, ab); f.append(ft); d.append(f); host.focus();
}
$('neu').onclick = () => { modus = 'form'; editId = null; render(); detail(); };
$('q').oninput = render;
$('zu').onclick = () => P('sperren');
$('imp').onclick = () => $('file').click();
$('file').onchange = async () => {
  const f = $('file').files[0]; if (!f) return;
  const r = await P('import', await f.text()); $('file').value = '';
  msg(r && r.ok ? `${r.n} Anmeldungen übernommen. Lösche jetzt die CSV-Datei und leere den Papierkorb.` : 'Diese Datei konnte nicht gelesen werden. Bitte die CSV aus der App «Passwörter» verwenden.');
  load();
};
load();
window.lumen.on('abgleich', d => { if (d && (d.geaendert || []).includes('passwoerter')) load(); });
