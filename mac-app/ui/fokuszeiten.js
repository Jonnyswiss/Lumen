const $ = id => document.getElementById(id), L = window.lumen;
const TAGE = [[1, 'Mo'], [2, 'Di'], [3, 'Mi'], [4, 'Do'], [5, 'Fr'], [6, 'Sa'], [0, 'So']];
const VORLAGEN = [
  { titel: 'Lernen', tage: [3], von: '14:00', bis: '16:00', erlaubt: [] },
  { titel: 'Schule', tage: [1, 2, 3, 4, 5], von: '08:00', bis: '12:00', erlaubt: [] },
  { titel: 'Arbeit', tage: [1, 2, 3, 4, 5], von: '09:00', bis: '17:00', erlaubt: [] },
  { titel: 'Eigene', tage: [], von: '18:00', bis: '19:00', erlaubt: [] }];
let zeiten = [], saveT = null;
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(async () => {
    const r = await L.fokus('save', { zeiten, schlaf: { an: $('sAn').checked, ab: $('sAb').value, bis: $('sBis').value } });
    $('saved').textContent = r && r.ok ? (r.zeiten.length < zeiten.filter(z => z.tage.length).length ? 'Gespeichert (Zeiten ohne Wochentag werden nicht gespeichert).' : 'Gespeichert ✓') : 'Konnte nicht speichern.';
    setTimeout(() => $('saved').textContent = '', 2500); status();
  }, 500);
}
function render() {
  const box = $('list'); box.innerHTML = '';
  if (!zeiten.length) box.append(el('p', 'small', 'Noch keine Fokuszeit. Wähle unten eine Vorlage.'));
  zeiten.forEach((z, i) => {
    const c = el('div', 'card z');
    const head = el('div', 'head');
    const t = el('input', 't'); t.value = z.titel; t.maxLength = 40; t.oninput = () => { z.titel = t.value; save(); };
    const on = el('label', 'small'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = z.an !== false; cb.onchange = () => { z.an = cb.checked; save(); }; on.append(cb, ' aktiv');
    head.append(t, on);
    const days = el('div', 'days');
    for (const [n, lab] of TAGE) { const b = el('button', z.tage.includes(n) ? 'on' : '', lab); b.onclick = () => { z.tage = z.tage.includes(n) ? z.tage.filter(x => x !== n) : [...z.tage, n]; b.classList.toggle('on'); save(); }; days.append(b); }
    const time = el('div', 'time'); const a = el('input'); a.type = 'time'; a.value = z.von; const b = el('input'); b.type = 'time'; b.value = z.bis;
    a.onchange = () => { z.von = a.value; save(); }; b.onchange = () => { z.bis = b.value; save(); };
    time.append('Von', a, 'bis', b, 'Uhr');
    const seg = el('div', 'seg');
    for (const [v, lab] of [['nur', 'Nur meine Seiten offen'], ['ablenkung', 'Nur Ablenkungen sperren']]) { const bt = el('button', (z.art || 'nur') === v ? 'on' : '', lab); bt.onclick = () => { z.art = v; render(); save(); }; seg.append(bt); }
    const sites = el('textarea'); sites.placeholder = 'Erlaubte Seiten, eine pro Zeile (z. B. moodle.ch, classroom.google.com)'; sites.value = (z.erlaubt || []).join('\n');
    sites.oninput = () => { z.erlaubt = sites.value.split(/[\s,]+/).filter(Boolean); save(); };
    const such = el('label', 'small'); const sc = el('input'); sc.type = 'checkbox'; sc.checked = z.suche !== false; sc.onchange = () => { z.suche = sc.checked; save(); };
    such.append(sc, ' Suchen und Nachschlagen erlaubt (Google, Wikipedia, Wörterbücher)');
    const row = el('div', 'row'); const del = el('button', 'del', 'Fokuszeit löschen'); del.onclick = () => { zeiten.splice(i, 1); render(); save(); };
    row.append(z.art === 'ablenkung' ? el('span', 'small', 'Gesperrt werden Nachrichten, soziale Netzwerke, Videos und deine eigene Ablenkungsliste.') : such, del);
    c.append(head, days, time, seg);
    if ((z.art || 'nur') === 'nur') c.append(sites);
    c.append(row); box.append(c);
  });
}
async function status() {
  const r = await L.fokus('list'); const n = $('now');
  if (r && r.aktiv) { n.className = 'now aktiv'; n.textContent = `Jetzt: ${r.aktiv.titel} bis ${r.aktiv.bis} Uhr`; }
  else { n.className = 'now'; n.textContent = 'Gerade keine Fokuszeit.'; }
  return r;
}
for (const v of VORLAGEN) { const b = el('button', 'sec', '+ ' + v.titel); b.onclick = () => { zeiten.push({ ...JSON.parse(JSON.stringify(v)), id: Math.random().toString(36).slice(2, 9), titel: v.titel === 'Eigene' ? 'Fokus' : v.titel, art: 'nur', suche: true, an: true }); render(); save(); }; $('add').append(b); }
status().then(r => {
  zeiten = (r && r.zeiten) || []; render();
  const sc = (r && r.schlaf) || { an: false, ab: '22:30', bis: '06:30' };
  $('sAn').checked = sc.an; $('sAb').value = sc.ab; $('sBis').value = sc.bis;
  for (const id of ['sAn', 'sAb', 'sBis']) $(id).onchange = save;
});
