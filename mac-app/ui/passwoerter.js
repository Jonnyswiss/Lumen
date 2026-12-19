const $ = id => document.getElementById(id), P = window.lumen.pw;
let items = [], editId = null;
const msg = (t) => { $('msg').textContent = t; clearTimeout(msg.t); msg.t = setTimeout(() => $('msg').textContent = '', 4000); };
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
async function load() {
  const r = await P('list'); items = (r && r.items) || [];
  $('noenc').classList.toggle('hidden', !r || r.ok); render();
}
function render() {
  const q = $('q').value.trim().toLowerCase(), box = $('list'); box.innerHTML = '';
  const show = items.filter(i => !q || (i.host + ' ' + i.user + ' ' + i.notiz).toLowerCase().includes(q));
  if (!show.length) { box.append(el('p', 'empty', items.length ? 'Nichts gefunden.' : 'Noch keine Passwörter. Wenn du dich auf einer Seite anmeldest, fragt Lumen, ob es das Passwort speichern soll.')); return; }
  for (const i of show) {
    const row = el('div', 'item');
    const fav = el('div', 'fav', (i.host[0] || '?').toUpperCase());
    const info = el('div', 'info'); info.append(el('b', '', i.host), el('span', '', i.user || '(ohne Benutzername)'));
    if (i.notiz) { info.append(el('span', '', ' · ' + i.notiz.slice(0, 60))); }
    const act = el('div', 'act');
    const see = el('button', '', 'Anzeigen'); see.onclick = async () => {
      const ex = info.querySelector('code'); if (ex) { ex.remove(); see.textContent = 'Anzeigen'; return; }
      const r = await P('reveal', i.id); if (!r || !r.ok) return msg('Nicht entsperrt.');
      const c = el('code', '', r.pw); info.append(el('br'), c); see.textContent = 'Verbergen';
      setTimeout(() => { if (c.isConnected) { c.previousSibling && c.previousSibling.remove(); c.remove(); see.textContent = 'Anzeigen'; } }, 30000);
    };
    const cp = el('button', '', 'Kopieren'); cp.onclick = async () => { const r = await P('copy', i.id); msg(r && r.ok ? 'Kopiert. Die Zwischenablage wird nach einer Minute geleert.' : 'Nicht entsperrt.'); };
    const ed = el('button', '', 'Bearbeiten'); ed.onclick = () => openForm(i);
    const rm = el('button', '', 'Löschen'); rm.onclick = async () => { if (rm.dataset.sure) { await P('remove', i.id); load(); msg('Gelöscht.'); } else { rm.dataset.sure = 1; rm.textContent = 'Wirklich?'; setTimeout(() => { rm.textContent = 'Löschen'; delete rm.dataset.sure; }, 3000); } };
    act.append(see, cp, ed, rm); row.append(fav, info, act); box.append(row);
  }
}
function openForm(i) {
  editId = i ? i.id : null; $('form').classList.add('show');
  $('fTitle').textContent = i ? 'Anmeldung bearbeiten' : 'Neue Anmeldung';
  $('fHost').value = i ? i.host : ''; $('fUser').value = i ? i.user : ''; $('fPw').value = ''; $('fNote').value = i ? i.notiz : '';
  $('fPw').placeholder = i ? 'leer lassen = unverändert' : 'Passwort';
  $('fHost').focus();
}
$('neu').onclick = () => openForm(null);
$('fCancel').onclick = () => $('form').classList.remove('show');
$('fGen').onclick = async () => { $('fPw').value = await P('gen'); };
$('fSave').onclick = async () => {
  const a = { host: $('fHost').value.trim(), user: $('fUser').value.trim(), pw: $('fPw').value, notiz: $('fNote').value };
  if (!a.host) return msg('Bitte eine Webseite angeben.');
  const r = editId ? await P('edit', { id: editId, ...a }) : (a.pw ? await P('save', a) : null);
  if (!r) return msg(editId ? 'Nicht gespeichert.' : 'Bitte ein Passwort eingeben.');
  $('form').classList.remove('show'); msg('Gespeichert ✓'); load();
};
$('q').oninput = render;
$('imp').onclick = () => $('file').click();
$('file').onchange = async () => {
  const f = $('file').files[0]; if (!f) return;
  const r = await P('import', await f.text()); $('file').value = '';
  msg(r && r.ok ? `${r.n} Anmeldungen übernommen. Lösche jetzt die CSV-Datei und leere den Papierkorb.` : 'Diese Datei konnte nicht gelesen werden. Bitte die CSV aus der App «Passwörter» verwenden.');
  load();
};
load();
window.lumen.on('abgleich', d => { if (d && (d.geaendert || []).includes('passwoerter')) load(); });
