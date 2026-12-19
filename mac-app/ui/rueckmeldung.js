// «Rückmeldung geben» (19.12.): bereitet nur eine Mail vor, Lumen selbst sendet nichts.
(async () => {
  const $ = id => document.getElementById(id), R = (c, a) => window.lumen.rueckmeldung(c, a), tt = x => (window.t ? t(x) : x);
  let art = 'fehler';
  const PLATZ = { fehler: 'Was ist passiert? Was hast du erwartet?', idee: 'Was wünschst du dir von Lumen?', lob: 'Was gefällt dir an Lumen?' };
  for (const b of document.querySelectorAll('.art button')) b.onclick = () => {
    art = b.dataset.art;
    for (const x of document.querySelectorAll('.art button')) x.setAttribute('aria-checked', String(x === b));
    $('text').placeholder = tt(PLATZ[art]);
  };
  const info = await R('info').catch(() => null);
  $('techText').textContent = info ? info.technik : '';
  $('technik').onchange = () => { $('techText').style.opacity = $('technik').checked ? '1' : '.4'; };
  $('senden').onclick = async () => {
    const ok = await R('senden', { art, text: $('text').value, technik: $('technik').checked }).catch(() => false);
    $('ok').textContent = ok ? tt('Die Mail ist vorbereitet. Schau in dein Mail-Programm und schick sie ab.') : tt('Das Mail-Programm liess sich nicht öffnen. Schreib direkt an kontakt.lumen@icloud.com.');
  };
})();
