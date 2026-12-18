const L = window.lumen;
const A = ['given-name', 'family-name', 'street-address', 'address-line2', 'postal-code', 'address-level2', 'country', 'email', 'tel'];
const Z = ['kontoinhaber', 'iban', 'cc-name', 'cc-number', 'cc-exp-month', 'cc-exp-year'];
const $ = id => document.getElementById(id);
const esc = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const flash = (el, t) => { $(el).textContent = t; setTimeout(() => { if ($(el).textContent === t) $(el).textContent = ''; }, 3000); };
function ueber(z) {
  const zeilen = [['Kontoinhaber', z.kontoinhaber], ['IBAN', z.iban], ['Karte', z['cc-number'] && (z['cc-number'] + (z['cc-name'] ? ' · ' + z['cc-name'] : ''))], ['Gültig bis', z.ablauf]].filter(r => r[1]);
  $('zUeber').innerHTML = zeilen.length ? zeilen.map(([k, v]) => `<div class="zeile"><span>${k}</span><b>${esc(v)}</b></div>`).join('') : '<p class="small">Noch keine Zahlungsangaben gespeichert.</p>';
  $('zEdit').textContent = zeilen.length ? 'Anzeigen und bearbeiten' : 'Zahlungsangaben hinzufügen';
}
async function laden() {
  const d = await L.profil('get'); if (!d) return;
  $('noenc').classList.toggle('hidden', d.ok);
  for (const k of A) $(k).value = d.adresse[k] || '';
  ueber(d.zahlung);
}
$('aSave').onclick = async () => {
  const o = {}; for (const k of A) o[k] = $(k).value;
  flash('aMsg', (await L.profil('adresse', o)) ? 'Gespeichert' : 'Konnte nicht speichern');
};
$('zEdit').onclick = async () => {
  const z = await L.profil('zahlungZeigen');
  if (!z) return flash('zMsg', 'Nicht bestätigt');
  for (const k of Z) $(k).value = z[k] || '';
  $('zForm').classList.remove('hidden'); $('zBar').classList.add('hidden'); $('zUeber').classList.add('hidden');
};
const zu = () => { for (const k of Z) $(k).value = ''; $('zForm').classList.add('hidden'); $('zBar').classList.remove('hidden'); $('zUeber').classList.remove('hidden'); laden(); };
$('zCancel').onclick = zu;
$('zSave').onclick = async () => {
  const o = {}; for (const k of Z) o[k] = $(k).value;
  const ok = await L.profil('zahlung', o); zu(); flash('zMsg', ok ? 'Gespeichert' : 'Bitte nochmals bestätigen und speichern');
};
$('zDel').onclick = async () => { await L.profil('loeschen', 'zahlung'); zu(); flash('zMsg', 'Gelöscht'); };
laden();
