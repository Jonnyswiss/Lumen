// Lumen – Karte des Sprachassistenten: zeigt, was gehört wurde und was Lumen getan hat; liest Texte mit der Mac-Stimme vor.
(() => {
  const $ = id => document.getElementById(id), L = window.lumen, K = window.lumenAssistent;
  // Sprache von Lumen: Texte, die die Karte selbst bildet, über das Wörterbuch (i18n.js); {0} … werden eingesetzt
  const LANG = window.LUMEN_LANG || 'de', LOC = window.LUMEN_LOCALE || 'de-CH', DE = LANG === 'de';
  const Q = LANG === 'en' ? ['“', '”'] : ['«', '»'], zitat = x => Q[0] + x + Q[1];
  const tr = s => (window.t ? window.t(s) : s), tf = (s, ...a) => { let r = tr(s); a.forEach((x, i) => { r = r.split('{' + i + '}').join(String(x)); }); return r; };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let konfig = { vorlesen: true, ton: true, stimme: '', tempo: 1 }, ar = 'katholisch', zuT = null, maus = false, zustand = '';
  const zu = () => { stillsein(); L.assistent('zu'); };
  const spaeterZu = ms => { clearTimeout(zuT); zuT = setTimeout(() => { if (maus || sprichtGerade) return spaeterZu(1500); zu(); }, ms); };
  const ICON_OK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>';
  const ICON_I = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"><path d="M12 11v6M12 7.5v.01"/></svg>';

  async function aussehen() {
    try { const l = await L.look('get'); ar = ['christlich', 'ohne'].includes(l.ausrichtung) ? l.ausrichtung : 'katholisch'; window.lumenAusrichtung = ar;
      const dunkel = l.thema === 'dunkel' || (l.thema === 'system' && matchMedia('(prefers-color-scheme: dark)').matches); document.body.classList.toggle('th-dunkel', dunkel);
      document.body.classList.toggle('anim', l.anim !== false && !matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch {}
  }
  aussehen();
  for (const x of [$('karte'), $('lesen')]) { x.addEventListener('mouseenter', () => { maus = true; }); x.addEventListener('mouseleave', () => { maus = false; }); }
  $('dim').addEventListener('click', zu);
  $('orb').addEventListener('click', () => { stillsein(); L.assistent('hoeren'); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); zu(); } });

  // ---------- Klang beim Zuhören (leise, zwei Töne) ----------
  let ac = null;
  function klang(hoch) {
    if (!konfig.ton) return;
    try { ac ||= new AudioContext(); const t = ac.currentTime;
      for (const [i, f] of (hoch ? [659.3, 880] : [880, 659.3]).entries()) { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t + i * 0.11); g.gain.linearRampToValueAtTime(0.05, t + i * 0.11 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.11 + 0.32); o.connect(g).connect(ac.destination); o.start(t + i * 0.11); o.stop(t + i * 0.11 + 0.35); }
    } catch {}
  }

  // ---------- Sprechen (Mac-Stimme, offline) ----------
  let sprichtGerade = false, saetze = [], satzI = 0, pausiert = false, lesenAktiv = false;
  function stimme() {
    const v = speechSynthesis.getVoices();
    const eigene = v.find(x => x.name === konfig.stimme && x.lang.slice(0, 2).toLowerCase() === LANG);
    if (eigene) return eigene;
    if (!DE) return v.find(x => new RegExp('^' + LANG + '-CH', 'i').test(x.lang)) || v.find(x => new RegExp('^' + LANG, 'i').test(x.lang) && x.localService) || v.find(x => new RegExp('^' + LANG, 'i').test(x.lang)) || null;
    return v.find(x => /^de-CH/i.test(x.lang)) || v.find(x => /^de-DE/i.test(x.lang) && /anna|helena|petra|markus|yannick/i.test(x.name)) || v.find(x => /^de/i.test(x.lang)) || null;
  }
  function stillsein() { sprichtGerade = false; lesenAktiv = false; saetze = []; try { speechSynthesis.cancel(); } catch {} document.body.classList.remove('spricht'); L.assistent('spricht', false); }
  function sprich(text, fertig) {
    if (!konfig.vorlesen || !text) { if (fertig) fertig(); return; }
    saetze = [{ t: text }]; satzI = 0; lesenAktiv = false; weiter(fertig);
  }
  function weiter(fertig) {
    if (satzI >= saetze.length) { sprichtGerade = false; document.body.classList.remove('spricht'); L.assistent('spricht', false); if (fertig) fertig(); return; }
    const s = saetze[satzI], u = new SpeechSynthesisUtterance(s.t.replace(/«|»|„|“/g, ''));
    const v = stimme(); if (v) { u.voice = v; u.lang = v.lang; } else u.lang = LOC;
    u.rate = konfig.tempo || 1; u.pitch = 1;
    u.onstart = () => { sprichtGerade = true; document.body.classList.add('spricht'); L.assistent('spricht', true); if (s.span) { document.querySelectorAll('#lText span.jetzt').forEach(x => x.classList.remove('jetzt')); s.span.classList.add('jetzt'); s.span.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } };
    u.onend = () => { if (!saetze.length || pausiert) return; satzI++; weiter(fertig); };
    u.onerror = () => { satzI++; weiter(fertig); };
    speechSynthesis.speak(u);
  }

  // ---------- Anzeigen ----------
  function offen() { document.body.classList.add('offen'); }
  function zustandSetzen(z) { zustand = z; for (const k of ['hoert', 'denkt', 'fertig']) document.body.classList.toggle(k, k === z); }
  function hoert(m) {
    stillsein(); clearTimeout(zuT); document.body.classList.remove('lesen'); offen(); zustandSetzen('hoert'); klang(true);
    $('gesagt').innerHTML = '<b>Hey Lumen</b>'; $('satz').className = 'satz leise'; $('satz').textContent = 'Ich höre zu …'; $('ergebnis').textContent = '';
    const h = $('hint'); h.textContent = ''; const bsp = DE ? ['«Timer 10 Minuten»', '«Öffne den Kalender»', ar === 'katholisch' ? '«Lies mir das Evangelium vor»' : '«Lies mir den Tagesvers vor»', '«Wie viel sind 15 % von 80?»'] : [1, 0, 8, 7].map(i => K.beispiele(LANG)[i][1]);
    for (const b of bsp) h.append(el('span', '', b));
    if (m && m.taste) $('gesagt').innerHTML = '<b>Sprachassistent</b>';
  }
  function denkt(m) { offen(); zustandSetzen('denkt'); $('satz').className = 'satz leise'; $('satz').textContent = m && m.gesagt ? zitat(m.gesagt) : 'Einen Moment …'; $('hint').textContent = ''; pegel(0); }
  function pegel(p) { const o = $('orb'); o.style.setProperty('--ring', (1 + p * 0.25).toFixed(3)); o.style.setProperty('--glanz', (50 + p * 50).toFixed(0) + 'px'); o.style.setProperty('--glanz2', (14 + p * 16).toFixed(0) + 'px'); }
  // Ergebnis-Karte: { titel, text, art: 'ok'|'info'|'warn', gross, knoepfe:[{t,a,p}], sprich, liste }
  function zeige(gesagt, e) {
    offen(); document.body.classList.remove('lesen'); zustandSetzen('fertig'); pegel(0);
    $('gesagt').innerHTML = '<b>Hey Lumen</b>'; $('gesagt').append(gesagt ? ' du hast gesagt:' : '');
    $('satz').className = 'satz' + (gesagt ? '' : ' leise'); $('satz').textContent = gesagt ? zitat(gesagt) : '';
    const box = el('div', 'erg ' + (e.art || 'ok')), ic = el('span', 'ok'); ic.innerHTML = e.art === 'ok' || !e.art ? ICON_OK : ICON_I;
    const tx = el('div', 'tx'); if (e.gross) tx.append(el('div', 'gross', e.gross)); if (e.titel) tx.append(el('b', '', e.titel)); if (e.text) tx.append(el('small', '', e.text));
    box.append(ic, tx);
    if (e.knoepfe && e.knoepfe.length) { const kn = el('div', 'kn'); for (const k of e.knoepfe) { const b = el('button', k.p ? 'p' : '', k.t); b.onclick = () => knopf(k); kn.append(b); } box.append(kn); }
    const erg = $('ergebnis'); erg.textContent = ''; erg.append(box);
    if (e.liste) { const l = el('div', 'liste'); for (const [a, b] of e.liste) { const d = el('div'); d.append(el('b', '', a), b); l.append(d); } erg.append(l); }
    $('hint').textContent = '';
    if (e.sprich && !e.schnellZu) sprich(e.sprich, () => spaeterZu(e.liste ? 15000 : e.knoepfe && e.knoepfe.length ? 4000 : 2000)); else spaeterZu(e.schnellZu ? 1300 : e.liste ? 20000 : e.knoepfe && e.knoepfe.length ? 7000 : 4500);
  }
  function knopf(k) {
    clearTimeout(zuT);
    if (k.a === 'zu') return zu();
    if (k.a === 'nochmal') { L.assistent('hoeren'); return; }
    if (k.a === 'hilfe') return selbst('', { art: 'hilfe' });
    L.assistent('knopf', k.a).then(r => { if (r && r.titel) zeige('', r); else zu(); });
  }

  // ---------- Vorlesen: Tagesvers, Evangelium, Lesung, Psalm, Heiliger, Gedanke ----------
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  async function bibelText(lab) {
    const Ls = (window.LUMEN_LESUNGEN || {})[iso(new Date())]; if (!Ls) return null;
    const r = Ls.r.find(x => x[0] === lab) || (lab === 'lesung' ? Ls.r.find(x => x[0] === 'l1') : null); if (!r) return null;
    const [, cit, b, ranges] = r; if (!b || !ranges) return { quelle: cit, text: '' };
    const data = await (await fetch(`bibel/${b}.json`)).json(), chap = new Map(data.map(([c, vs]) => [c, vs])), teile = [], seen = new Set();
    for (const [c1, v1, c2, v2] of ranges) for (let c = c1; c <= c2; c++) for (const [v, txt] of (chap.get(c) || [])) {
      if ((c === c1 && v < v1) || (c === c2 && v > v2) || seen.has(c + ':' + v)) continue; seen.add(c + ':' + v); teile.push(txt);
    }
    return { quelle: cit, text: teile.join(' ') };
  }
  async function vorlesen(gesagt, was) {
    const d = new Date(), kj = window.lumenJahr ? lumenJahr(d, ar) : null, tag = d.toLocaleDateString(LOC, { weekday: 'long' }) + (kj ? ' · ' + tr(kj.zeit) : '');
    let lab = '', text = '', quelle = '', titel = 'Ich lese vor …', einleitung = '';
    if (was === 'vers') { const w = window.lumenWord ? lumenWord(d) : null; if (w) { lab = { katholisch: 'Wort für heute', christlich: 'Bibelwort für heute', ohne: 'Weisheit für heute' }[ar]; text = w.text; quelle = w.ref; } }
    else if (was === 'heiliger') {
      const h = (window.LUMEN_HEILIGE || {})[(d.getMonth() + 1) + '-' + d.getDate()];
      if (h && ar === 'katholisch') { lab = 'Heilige des Tages'; text = h[1]; quelle = h[0]; einleitung = tf('Heute feiern wir: {0}.', h[0]) + ' '; }
      else return zeige(gesagt, { art: 'info', titel: ar === 'katholisch' ? 'Für heute ist kein Heiliger eingetragen' : 'Heilige des Tages zeigt Lumen in der Ausrichtung «Katholisch»', text: 'Du findest Tagesinhalte auf der Seite «Heute».', knoepfe: [{ t: 'Heute öffnen', a: 'oeffnen:heute' }] });
    } else if (was === 'impuls' || (ar === 'ohne' && was !== 'kirchenjahr')) {
      const g = window.lumenGedanke ? lumenGedanke(d) : null; if (g) { lab = tf('Gedanke für heute · {0}', g.titel); text = g.zitat + ' ' + g.text + (g.frage ? ' ' + tf('Frage für heute: {0}', g.frage) : ''); quelle = g.ref; }
    } else if (was === 'kirchenjahr') {
      if (!kj) return zeige(gesagt, { art: 'info', titel: 'Das Kirchenjahr ist gerade nicht verfügbar' });
      const t = [kj.fest && kj.fest !== 'Sonntag' ? tr(kj.fest) : null, tr(kj.zeit), ar === 'katholisch' && kj.farbe ? tf('Liturgische Farbe: {0}', tr(kj.farbe)) : null, kj.fasten ? tr(kj.fasten) : null].filter(Boolean).join('. ');
      return zeige(gesagt, { art: 'info', titel: tr(kj.fest && kj.fest !== 'Sonntag' ? kj.fest : kj.zeit), text: t, sprich: t + '.' });
    } else {
      const lab2 = was === 'evangelium' ? 'ev' : was === 'psalm' ? 'ps' : 'l1';
      try { const b = await bibelText(lab2); if (b && b.text) { lab = ({ ev: 'Evangelium', ps: ar === 'katholisch' ? 'Antwortpsalm' : 'Psalm', l1: ar === 'katholisch' ? 'Erste Lesung' : 'Lesung' })[lab2] + ' · ' + tag; text = b.text; quelle = b.quelle; einleitung = DE ? (lab2 === 'ev' ? 'Aus dem Evangelium, ' : '') + quelle.replace(/(\d+),(\d+)/, '$1, Vers $2').replace(/-/g, ' bis ') + '. ' : (window.lumenStelle ? lumenStelle(quelle) : quelle) + '. '; } } catch {}
      if (!text) return zeige(gesagt, { art: 'info', titel: 'Für heute ist dieser Text nicht eingebaut', text: 'Ein Update von Lumen bringt neue Jahre mit. Die Seite «Heute» zeigt, was es gibt.', knoepfe: [{ t: 'Heute öffnen', a: 'oeffnen:heute' }] });
    }
    if (!text) return zeige(gesagt, { art: 'info', titel: 'Dazu habe ich heute nichts gefunden' });
    // Fenster füllen und Satz für Satz vorlesen (der gelesene Satz ist markiert)
    stillsein(); clearTimeout(zuT); document.body.classList.add('lesen'); offen(); zustandSetzen('fertig');
    $('lGesagt').textContent = gesagt ? zitat(gesagt) : ''; $('lTitel').textContent = konfig.vorlesen ? titel : 'Zum Lesen';
    $('lLab').textContent = lab; $('lQuelle').textContent = quelle; const t = $('lText'); t.textContent = '';
    saetze = [];
    if (einleitung) saetze.push({ t: einleitung });
    for (const s of text.match(/[^.!?;:]+[.!?;:]*["»“]?\s*/g) || [text]) { const sp = el('span', '', s); t.append(sp); saetze.push({ t: s.trim(), span: sp }); }
    satzI = 0; pausiert = false; lesenAktiv = true; $('lPause').textContent = '❚❚ Pause'; $('lPause').style.display = konfig.vorlesen ? '' : 'none';
    if (konfig.vorlesen) weiter(() => { lesenAktiv = false; $('lTitel').textContent = 'Fertig gelesen'; $('lPause').textContent = '▶ Nochmals'; spaeterZu(6000); }); else spaeterZu(60000);
  }
  $('lPause').onclick = () => {
    if (!lesenAktiv && !pausiert) { satzI = 0; lesenAktiv = true; $('lPause').textContent = '❚❚ Pause'; weiter(() => { lesenAktiv = false; spaeterZu(6000); }); return; }
    pausiert = !pausiert; $('lPause').textContent = pausiert ? '▶ Weiter' : '❚❚ Pause';
    if (pausiert) { speechSynthesis.cancel(); sprichtGerade = false; document.body.classList.remove('spricht'); L.assistent('spricht', false); } else weiter(() => { lesenAktiv = false; spaeterZu(6000); });
  };
  $('lVorne').onclick = () => { speechSynthesis.cancel(); pausiert = false; satzI = 0; lesenAktiv = true; $('lPause').textContent = '❚❚ Pause'; setTimeout(() => weiter(() => { lesenAktiv = false; spaeterZu(6000); }), 60); };
  $('lLangsam').onclick = () => { konfig.tempo = konfig.tempo > 0.9 ? 0.82 : 1; $('lLangsam').textContent = konfig.tempo < 1 ? 'Normal schnell' : 'Langsamer'; if (lesenAktiv && !pausiert) { speechSynthesis.cancel(); setTimeout(() => weiter(() => { lesenAktiv = false; spaeterZu(6000); }), 60); } };
  $('lZu').onclick = zu;

  // ---------- Was die Karte selbst beantwortet (ohne Daten von Lumen) ----------
  const zahl = x => (Math.round(x * 1e6) / 1e6).toLocaleString(LOC, { maximumFractionDigits: 6 });
  function selbst(gesagt, b) {
    const d = new Date();
    if (b.art === 'uhrzeit') {
      const z = d.toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' });
      return zeige(gesagt, { art: 'info', gross: DE ? z + ' Uhr' : z, sprich: DE ? 'Es ist ' + d.getHours() + ' Uhr ' + (d.getMinutes() ? d.getMinutes() : '') + '.' : tf('Es ist {0}.', z) });
    }
    if (b.art === 'datum') {
      const t = d.toLocaleDateString(LOC, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), kj = window.lumenJahr ? lumenJahr(d, ar) : null;
      const kw = (() => { const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const n = x.getUTCDay() || 7; x.setUTCDate(x.getUTCDate() + 4 - n); const y = new Date(Date.UTC(x.getUTCFullYear(), 0, 1)); return Math.ceil(((x - y) / 864e5 + 1) / 7); })();
      return zeige(gesagt, { art: 'info', titel: tf('Heute ist {0}', t), text: tf('Kalenderwoche {0}', kw) + (kj && ar !== 'ohne' ? ' · ' + tr(kj.zeit) : ''), sprich: tf('Heute ist {0}', t) + '.' });
    }
    if (b.art === 'rechnen') {
      let r = null; try { r = window.lumenRechnen(b.ausdruck); } catch {}
      if (r == null || !Number.isFinite(r)) return zeige(gesagt, { art: 'info', titel: 'Das konnte ich nicht ausrechnen', text: 'Sag es zum Beispiel so: «Wie viel sind 15 Prozent von 80?»', knoepfe: [{ t: 'Rechner öffnen', a: 'oeffnen:rechner' }] });
      return zeige(gesagt, { art: 'info', gross: '= ' + zahl(r), text: b.ausdruck.replace(/\*/g, '×').replace(/\//g, '÷'), sprich: tf('Das gibt {0}.', zahl(r).replace(/[’\u202f\u00a0]/g, '')), knoepfe: [{ t: 'Im Rechner', a: 'rechner:' + b.ausdruck }] });
    }
    if (b.art === 'vorlesen') return vorlesen(gesagt, b.was);
    if (b.art === 'hilfe') return zeige(gesagt, { art: 'info', titel: 'Das kannst du sagen', text: 'Immer zuerst «Hey Lumen», dann zum Beispiel:', liste: K.beispiele(LANG), knoepfe: [{ t: 'Alle Einstellungen', a: 'oeffnen:sprachassistent' }] });
    if (b.art === 'unbekannt') return zeige(gesagt, { art: 'info', titel: 'Das habe ich nicht verstanden', text: 'Ich kenne feste Befehle wie «Timer 10 Minuten» oder «Öffne den Kalender». Sag «Was kannst du?» für alle.', knoepfe: [{ t: 'Nochmals sprechen', a: 'nochmal', p: true }, { t: 'Was kannst du?', a: 'hilfe' }] });
    zu();
  }

  L.on('assistent', m => {
    if (!m || typeof m !== 'object') return;
    if (m.konfig) { konfig = { ...konfig, ...m.konfig }; return; }
    if (m.zustand === 'hoert') hoert(m);
    else if (m.zustand === 'denkt') denkt(m);
    else if (m.zustand === 'pegel') { if (zustand === 'hoert') pegel(m.p || 0); }
    else if (m.zustand === 'ergebnis') zeige(m.gesagt, m.antwort || {});
    else if (m.zustand === 'selbst') selbst(m.gesagt, m.befehl || {});
    else if (m.zustand === 'nichts') { klang(false); zeige('', { art: 'info', titel: 'Ich habe nichts gehört', text: 'Klick auf das Licht oder sag nochmals «Hey Lumen».', knoepfe: [{ t: 'Nochmals', a: 'nochmal', p: true }] }); }
    else if (m.zustand === 'fehler') zeige('', { art: 'warn', titel: m.titel || 'Das hat nicht geklappt', text: m.text || '' });
    else if (m.zustand === 'stumm') stillsein();
  });
  L.assistent('bereit');
})();
