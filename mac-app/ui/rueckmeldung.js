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
  const daten = () => ({ art, text: $('text').value, technik: $('technik').checked, antwort: $('antwort').value.trim() });
  const meld = (x, gut) => { $('ok').textContent = tt(x); $('ok').className = 'ok' + (gut ? '' : ' err'); };
  // Anonym: direkt aus dieser Seite an den Formular-Dienst (der Dienst nimmt nur Anfragen aus einer Seite an, nicht vom Server)
  $('senden').onclick = async () => {
    const d = daten();
    if (d.text.trim().length < 3) return meld('Schreib bitte ein paar Worte.');
    if (d.antwort && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.antwort)) return meld('Die Mail-Adresse sieht nicht richtig aus. Lass das Feld leer, wenn du anonym bleiben möchtest.');
    $('senden').disabled = true; meld('Wird gesendet …', true);
    let ok = false;
    try {
      const p = await R('anonym', d);
      if (p && p.key) {
        const r = await fetch('https://api.web3forms.com/submit', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ access_key: p.key, subject: p.betreff, from_name: 'Lumen', message: p.text, ...(d.antwort ? { email: d.antwort } : {}), botcheck: '' }) });
        const j = await r.json().catch(() => ({})); ok = r.ok && j.success !== false;
      }
    } catch {}
    $('senden').disabled = false;
    if (ok) { meld('Danke! Deine Rückmeldung ist angekommen.', true); $('text').value = ''; $('antwort').value = ''; }
    else { meld('Das Senden hat gerade nicht geklappt. Du kannst es per Mail schicken.'); $('perMail').classList.remove('hidden'); }
  };
  $('perMail').onclick = async () => {
    const ok = await R('senden', daten()).catch(() => false);
    meld(ok ? 'Die Mail ist vorbereitet. Schau in dein Mail-Programm und schick sie ab.' : 'Das Mail-Programm liess sich nicht öffnen. Schreib direkt an kontakt.lumen@icloud.com.', ok);
  };
})();
