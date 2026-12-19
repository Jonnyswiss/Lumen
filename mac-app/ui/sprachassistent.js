// Seite «Sprachassistent»: Einstellungen für «Hey Lumen» und Liste der Befehle
(async () => {
  const $ = id => document.getElementById(id), L = window.lumen, K = window.lumenAssistent;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let st = await L.assistent('stand');
  const setzen = async x => { st = await L.assistent('setzen', x); zeigen(); };

  for (const [a, b] of K.BEISPIELE) { const d = el('div'); d.append(el('b', '', a), b); $('bef').append(d); }

  // Stimmen des Mac (nur deutsche)
  function stimmen() {
    const sel = $('stimme'), v = speechSynthesis.getVoices().filter(x => /^de/i.test(x.lang));
    sel.textContent = ''; const o = el('option', '', 'Automatisch'); o.value = ''; sel.append(o);
    for (const x of v) { const op = el('option', '', x.name.replace(/\s*\(.*\)$/, '') + (/CH/i.test(x.lang) ? ' (Schweiz)' : /AT/i.test(x.lang) ? ' (Österreich)' : '')); op.value = x.name; sel.append(op); }
    sel.value = st.stimme && v.some(x => x.name === st.stimme) ? st.stimme : '';
  }
  stimmen(); speechSynthesis.onvoiceschanged = stimmen;
  $('stimme').onchange = () => setzen({ stimme: $('stimme').value });
  $('probe').onclick = () => {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance('Hallo, ich bin Lumen. So lese ich dir den Tagesvers und die Antworten vor.'), v = speechSynthesis.getVoices();
    const w = v.find(x => x.name === $('stimme').value) || v.find(x => /^de-CH/i.test(x.lang)) || v.find(x => /^de/i.test(x.lang)); if (w) { u.voice = w; u.lang = w.lang; } else u.lang = 'de-CH';
    speechSynthesis.speak(u);
  };

  for (const b of document.querySelectorAll('.wahl button')) b.onclick = () => setzen({ an: b.dataset.an === '1' });
  for (const id of ['vorlesen', 'ton', 'pause']) $(id).onchange = () => setzen({ [id]: $(id).checked });
  for (const b of document.querySelectorAll('#empf button')) b.onclick = () => setzen({ empf: b.dataset.v });
  $('jetzt').onclick = () => L.assistent('jetzt');

  function zeigen() {
    for (const b of document.querySelectorAll('.wahl button')) b.setAttribute('aria-checked', String((b.dataset.an === '1') === !!st.an));
    $('einst').classList.toggle('an', !!st.an); $('vorlesen').checked = st.vorlesen; $('ton').checked = st.ton; $('pause').checked = st.pause;
    for (const b of document.querySelectorAll('#empf button')) b.classList.toggle('on', b.dataset.v === st.empf);
    $('einst').classList.toggle('aus', !st.an); $('stimme').disabled = !st.vorlesen;
    const s = $('status'), k = $('stKnopf'); s.className = 'status'; k.style.display = 'none';
    let b = 'Bereit per Tastendruck', t = 'Drück ⌥ Leertaste oder den Mikrofon-Knopf oben und sprich.';
    if (!st.modell) { b = 'Die Spracherkennung fehlt in dieser Version'; t = 'Ein Update von Lumen bringt sie mit.'; s.classList.add('warn'); }
    else if (st.mikrofon === 'denied' || st.mikrofon === 'restricted') { b = 'Lumen darf das Mikrofon nicht benutzen'; t = 'Erlaube es in den Systemeinstellungen › Datenschutz & Sicherheit › Mikrofon › Lumen.'; s.classList.add('warn'); if (st.mac) { k.style.display = ''; k.textContent = 'Systemeinstellungen öffnen'; k.onclick = () => L.assistent('mikrofonFreigabe'); } }
    else if (st.an && st.pausiert) { b = 'Pause'; t = 'Gerade ist Schlafenszeit, Fokus- oder Lernzeit. Danach hört Lumen wieder zu.'; }
    else if (st.an && st.hoert) { b = 'Lumen hört auf «Hey Lumen»'; t = 'Sag zum Beispiel: «Hey Lumen, Timer 10 Minuten».'; s.classList.add('an'); }
    else if (st.an) { b = 'Spracherkennung wird vorbereitet …'; t = 'Das dauert beim Start ein paar Sekunden.'; s.classList.add('laedt'); }
    if (b === 'Bereit per Tastendruck' && st.modell) s.classList.add('an');
    $('stB').textContent = b; $('stS').textContent = t;
  }
  zeigen();
  L.on('assistent', m => { if (m && m.stand) { st = m.stand; zeigen(); } });
})();
