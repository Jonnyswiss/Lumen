const $ = id => document.getElementById(id), U = window.lumen.umzug;
$('sichern').onclick = async () => {
  if ($('pw1').value !== $('pw2').value) { $('m1').textContent = 'Die beiden Passwörter sind nicht gleich.'; return; }
  $('m1').textContent = 'Wird gesichert …';
  const r = await U('sichern', $('pw1').value);
  $('m1').textContent = r && r.ok ? `Gesichert als ${r.file}.` : (r && r.error) || '';
  if (r && r.ok) { $('pw1').value = ''; $('pw2').value = ''; }
};
$('laden').onclick = async () => {
  $('m2').textContent = '';
  const r = await U('laden', $('pw3').value);
  $('m2').textContent = r && r.ok ? 'Übernommen. Lumen startet gleich neu.' : (r && r.error) || '';
};
