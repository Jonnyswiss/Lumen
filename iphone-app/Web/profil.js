const L = window.lumen;
const A = ['given-name', 'family-name', 'street-address', 'address-line2', 'postal-code', 'address-level2', 'country', 'email', 'tel'];
const Z = ['kontoinhaber', 'iban', 'cc-name', 'cc-number', 'cc-exp-month', 'cc-exp-year'];
const $ = id => document.getElementById(id);
const esc = s => String(s || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const flash = (el, t) => { $(el).textContent = t; setTimeout(() => { if ($(el).textContent === t) $(el).textContent = ''; }, 3000); };
const toast = t => { const e = $('toast'); e.textContent = t; e.classList.add('an'); setTimeout(() => e.classList.remove('an'), 2200); };
const HAKEN = '<svg viewBox="0 0 24 24"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
const KREIS = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7.5"/></svg>';
let gespeichert = {}, foto = '';

function kopf() {
  const v = $('given-name').value.trim(), n = $('family-name').value.trim();
  $('hName').textContent = (v + ' ' + n).trim() || 'Dein Name';
  const sub = [$('email').value.trim(), $('address-level2').value.trim()].filter(Boolean).join(' · ');
  $('hSub').textContent = sub || 'Trag deine Angaben ein, damit Lumen Formulare für dich ausfüllt.';
  const ini = ((v[0] || '') + (n[0] || '')).toUpperCase();
  const b = $('avaBild');
  if (foto) { b.style.backgroundImage = `url("${foto}")`; b.textContent = ''; }
  else { b.style.backgroundImage = ''; b.innerHTML = ini || '<svg viewBox="0 0 24 24" style="width:54px;height:54px;fill:none;stroke:#fff;stroke-width:1.5;stroke-linecap:round"><circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/></svg>'; }
  $('fotoWeg').classList.toggle('hidden', !foto);
  $('fotoWahl').textContent = foto ? 'Anderes Foto' : 'Foto wählen';
  const adrOk = ['street-address', 'postal-code', 'address-level2'].every(k => gespeichert[k]);
  $('cAdr').className = 'chip ' + (adrOk ? 'ok' : 'offen'); $('cAdr').innerHTML = (adrOk ? HAKEN : KREIS) + (adrOk ? 'Adresse vollständig' : 'Adresse fehlt');
}
function ueber(z) {
  const hatKarte = !!z['cc-number'], hatIban = !!z.iban;
  let h = hatKarte
    ? `<div class="tf-karte"><div class="oben"><span class="tf-chip"></span><span>Lumen</span></div><div class="nr">${esc(z['cc-number'])}</div><div class="unten"><div>Karteninhaber<b>${esc(z['cc-name'] || '–')}</b></div><div style="text-align:right">Gültig bis<b>${esc(z.ablauf || '–')}</b></div></div></div>`
    : `<div class="kohne"><div>Noch keine Karte hinterlegt</div></div>`;
  if (hatIban) h += `<div class="iban"><span class="ico"><svg viewBox="0 0 24 24"><path d="M3.5 9 12 4l8.5 5M5 9.5v8M9.5 9.5v8M14.5 9.5v8M19 9.5v8M3.5 20h17"/></svg></span><div><span>${esc(z.kontoinhaber || 'Konto')}</span><b>${esc(z.iban)}</b></div></div>`;
  $('zUeber').innerHTML = h;
  const da = hatKarte || hatIban;
  $('zEdit').textContent = da ? 'Anzeigen und bearbeiten' : 'Zahlungsangaben hinzufügen';
  $('cZahl').className = 'chip ' + (da ? 'ok' : 'offen'); $('cZahl').innerHTML = (da ? HAKEN : KREIS) + (da ? 'Zahlung hinterlegt' : 'Keine Zahlung');
}
const geaendert = () => A.some(k => ($(k).value || '') !== (gespeichert[k] || ''));
const leiste = () => $('leiste').classList.toggle('an', geaendert());
async function laden() {
  const d = await L.profil('get'); if (!d) return;
  $('noenc').classList.toggle('hidden', d.ok);
  gespeichert = d.adresse || {}; foto = d.foto || '';
  for (const k of A) $(k).value = gespeichert[k] || '';
  ueber(d.zahlung || {}); kopf(); leiste();
}
for (const k of A) $(k).addEventListener('input', () => { kopf(); leiste(); });
$('aSave').onclick = async () => {
  const o = {}; for (const k of A) o[k] = $(k).value;
  if (await L.profil('adresse', o)) { toast('Gespeichert'); await laden(); } else toast('Konnte nicht speichern');
};
$('aReset').onclick = () => { for (const k of A) $(k).value = gespeichert[k] || ''; kopf(); leiste(); };
document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 's' && geaendert()) { e.preventDefault(); $('aSave').click(); } });

// Profilbild: auf 512 px quadratisch zuschneiden, Lumen prüft es mit dem Bildfilter und speichert es verschlüsselt
const waehlen = () => $('fotoDatei').click();
$('ava').onclick = waehlen; $('fotoWahl').onclick = waehlen;
$('fotoDatei').onchange = async () => {
  const f = $('fotoDatei').files[0]; $('fotoDatei').value = ''; if (!f) return;
  try {
    const bmp = await createImageBitmap(f);
    const s = Math.min(bmp.width, bmp.height), c = document.createElement('canvas'); c.width = c.height = 512;
    c.getContext('2d').drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 512, 512);
    const url = c.toDataURL('image/jpeg', 0.86);
    flash('fMsg', 'Wird geprüft …');
    const r = await L.profil('foto', url);
    if (r === true) { foto = url; kopf(); flash('fMsg', ''); toast('Profilbild gespeichert'); }
    else flash('fMsg', r === 'gesperrt' ? 'Dieses Bild lässt Lumen nicht zu.' : 'Konnte das Bild nicht speichern.');
  } catch { flash('fMsg', 'Dieses Bild kann Lumen nicht öffnen.'); }
};
$('fotoWeg').onclick = async () => { if (await L.profil('foto', '')) { foto = ''; kopf(); toast('Profilbild entfernt'); } };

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
  const ok = await L.profil('zahlung', o); zu(); toast(ok ? 'Gespeichert' : 'Bitte nochmals bestätigen und speichern');
};
$('zDel').onclick = async () => { await L.profil('loeschen', 'zahlung'); zu(); toast('Zahlungsangaben gelöscht'); };
laden();
