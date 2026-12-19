// Lumen – Diktieren: Sprechen statt tippen in Notizen, Tagebuch, Mail und Aufgaben.
// Die Spracherkennung (Whisper, in Lumen eingebaut) läuft hier in der Seite. Der Ton verlässt den Mac nie und wird nicht gespeichert.
(() => {
  if (window.lumenDiktat) return;
  const SPRACHEN = { de: ['Deutsch', 'german'], fr: ['Français', 'french'], it: ['Italiano', 'italian'], en: ['English', 'english'] };
  const LSK = 'diktat.sprache';
  let sprache = localStorage.getItem(LSK) || (SPRACHEN[(document.documentElement.lang || 'de').slice(0, 2)] ? (document.documentElement.lang || 'de').slice(0, 2) : 'de');
  let ziel = null, aktiv = false, strom = null, ac = null, proc = null, src = null;
  let puffer = [], sprach = 0, still = 0, laenge = 0, boden = 0.006, warteschlange = Promise.resolve(), offen = 0, idleT = null;
  const RATE = 16000;

  // ---------- Aussehen ----------
  const css = document.createElement('style');
  css.textContent = `
  .ld-knopf{position:fixed;right:22px;bottom:22px;z-index:2147483000;display:flex;align-items:center;gap:7px;border:0;border-radius:999px;background:#a8781f;color:#fff;font:700 13.5px Nunito,-apple-system,sans-serif;padding:9px 15px 9px 12px;box-shadow:0 6px 20px rgba(120,90,40,.28);cursor:pointer;opacity:0;transform:translateY(8px);pointer-events:none;transition:opacity .18s,transform .18s}
  .ld-knopf.zeig{opacity:1;transform:none;pointer-events:auto}.ld-knopf:hover{filter:brightness(1.06)}
  .ld-knopf kbd{font:600 11px Nunito,sans-serif;opacity:.75;margin-left:2px}
  .ld-leiste{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483001;display:flex;align-items:center;gap:14px;background:#26304f;color:#fff;border-radius:20px;padding:12px 14px 12px 12px;box-shadow:0 12px 36px rgba(20,25,45,.35);font:14px Nunito,-apple-system,sans-serif;min-width:460px;max-width:calc(100vw - 40px)}
  .ld-puls{width:44px;height:44px;border-radius:50%;background:#e9c675;display:flex;align-items:center;justify-content:center;flex:none;transition:box-shadow .12s}
  .ld-puls.arbeitet{animation:ldDreh 1.2s linear infinite;background:conic-gradient(#e9c675 0 70%,rgba(233,198,117,.25) 70%)}
  @keyframes ldDreh{to{transform:rotate(360deg)}}
  .ld-t{flex:1;min-width:0}.ld-t b{display:block;font-size:14px}.ld-t small{display:block;color:#c9cbe0;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ld-welle{display:flex;gap:3px;align-items:center;height:30px}.ld-welle i{display:block;width:4px;height:4px;border-radius:2px;background:#e9c675;transition:height .08s}
  .ld-leiste select{background:#38415f;color:#fff;border:0;border-radius:9px;padding:5px 8px;font:600 12.5px Nunito,sans-serif;width:auto}
  .ld-fertig{background:#fff;color:#26304f;border:0;border-radius:11px;padding:7px 13px;font:700 13px Nunito,sans-serif;cursor:pointer}
  .ld-fehler .ld-puls{background:#e5a191}
  `;
  document.head.append(css);
  const MIC = c => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2.1" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>`;
  const knopf = document.createElement('button');
  knopf.className = 'ld-knopf'; knopf.type = 'button'; knopf.title = 'Diktieren: sprechen statt tippen (⌥⌘D). Bleibt auf deinem Mac.';
  knopf.innerHTML = MIC('#fff') + '<span>Diktieren</span><kbd>⌥⌘D</kbd>';
  knopf.setAttribute('aria-label', 'Diktieren starten');
  knopf.addEventListener('mousedown', e => e.preventDefault()); // Fokus und Cursor im Textfeld behalten
  knopf.onclick = () => aktiv ? stopp() : start();
  let leiste = null, welle = [], statusB = null, statusS = null;
  function leisteBauen() {
    leiste = document.createElement('div'); leiste.className = 'ld-leiste'; leiste.setAttribute('role', 'status');
    leiste.addEventListener('mousedown', e => { if (e.target.tagName !== 'SELECT') e.preventDefault(); });
    const p = document.createElement('div'); p.className = 'ld-puls'; p.innerHTML = MIC('#26304f');
    const t = document.createElement('div'); t.className = 'ld-t'; statusB = document.createElement('b'); statusS = document.createElement('small'); t.append(statusB, statusS);
    const w = document.createElement('div'); w.className = 'ld-welle'; welle = []; for (let i = 0; i < 14; i++) { const x = document.createElement('i'); w.append(x); welle.push(x); }
    const sel = document.createElement('select'); sel.title = 'Sprache';
    for (const [k, [n]] of Object.entries(SPRACHEN)) { const o = document.createElement('option'); o.value = k; o.textContent = n; sel.append(o); }
    sel.value = sprache; sel.onchange = () => { sprache = sel.value; localStorage.setItem(LSK, sprache); if (ziel) ziel.focus(); };
    const f = document.createElement('button'); f.className = 'ld-fertig'; f.type = 'button'; f.textContent = 'Fertig'; f.onclick = stopp;
    leiste.append(p, t, w, sel, f); document.body.append(leiste);
  }
  const status = (b, s, art) => { if (!leiste) return; statusB.textContent = b; statusS.textContent = s || ''; leiste.classList.toggle('ld-fehler', art === 'fehler'); leiste.querySelector('.ld-puls').classList.toggle('arbeitet', art === 'arbeitet'); };
  const hoereZu = () => status('Ich höre zu …', offen ? 'Schreibe das Gesagte …' : 'Sprich einfach. Nach einer kurzen Pause erscheint der Text. Esc beendet.', offen ? 'arbeitet' : '');

  // ---------- Wohin der Text kommt ----------
  const editierbar = el => el && (el.isContentEditable || el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|email|url|)$/i.test(el.type || '') && !el.readOnly)) && !el.disabled;
  const zeigKnopf = () => knopf.classList.toggle('zeig', !aktiv && (editierbar(document.activeElement) && document.activeElement.offsetParent !== null));
  document.addEventListener('focusin', e => { if (editierbar(e.target)) ziel = e.target; setTimeout(zeigKnopf, 0); });
  document.addEventListener('focusout', () => setTimeout(zeigKnopf, 120));
  function einsetzen(text) {
    if (!text) return;
    let el = editierbar(document.activeElement) ? document.activeElement : ziel;
    if (!el || !el.isConnected) return;
    if (document.activeElement !== el) { el.focus(); if (!el.isContentEditable && el.setSelectionRange) { const n = el.value.length; el.setSelectionRange(n, n); } }
    let vor = '';
    if (el.isContentEditable) { const s = getSelection(); if (s.rangeCount) { const r = s.getRangeAt(0).cloneRange(); r.collapse(true); r.setStart(el, 0); vor = r.toString().slice(-1); } }
    else vor = el.value.slice(0, el.selectionStart).slice(-1);
    if (vor && !/\s|[(\[«„"]/.test(vor)) text = ' ' + text;
    if (!document.execCommand('insertText', false, text)) { // Rückfall
      if (!el.isContentEditable) { el.setRangeText(text, el.selectionStart, el.selectionEnd, 'end'); el.dispatchEvent(new Event('input', { bubbles: true })); }
    }
  }
  // Whisper erfindet bei Stille manchmal Sätze («Untertitel …»): solche Zeilen weglassen
  const ERFUNDEN = /^(untertitel|vielen dank (fürs|für's|für das) zuschauen|danke fürs zuschauen|bis zum nächsten mal|sous-titr|merci d'avoir regardé|sottotitoli|grazie per la visione|thanks for watching|thank you for watching|copyright|swr|zdf|ard)\b/i;
  function saeubern(t) {
    t = String(t || '').replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*|♪/g, '').replace(/(^|\s)(\S+)(\s+\2){2,}(?=\s|$)/gi, '').replace(/\s+/g, ' ').trim(); // Anmerkungen und Wiederholungs-Schleifen weg
    if (!t || ERFUNDEN.test(t) || /^[.,!?…\-–\s]+$/.test(t)) return '';
    return t;
  }

  // ---------- Aufnehmen und in Stücke teilen (an Sprechpausen) ----------
  async function start() {
    if (aktiv) return;
    if (!editierbar(document.activeElement) && !ziel) { const e = document.querySelector('textarea:not([disabled]),[contenteditable="true"]'); if (e) { e.focus(); ziel = e; } }
    aktiv = true; zeigKnopf(); knopf.querySelector('span').textContent = 'Beenden'; knopf.setAttribute('aria-label', 'Diktieren beenden');
    if (!leiste) leisteBauen(); leiste.style.display = '';
    status('Mikrofon wird eingeschaltet …', 'Die Spracherkennung läuft auf deinem Mac. Deine Stimme wird nicht gesendet.');
    const erlaubt = window.lumen && window.lumen.diktat ? await window.lumen.diktat('mikrofon') : true;
    if (erlaubt === false) { status('Kein Zugriff auf das Mikrofon', 'Erlaube ihn in den Systemeinstellungen › Datenschutz & Sicherheit › Mikrofon › Lumen.', 'fehler'); aktiv = false; zeigKnopf(); return; }
    try { strom = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch { status('Das Mikrofon liess sich nicht einschalten', 'Ist es in einer anderen App in Gebrauch?', 'fehler'); aktiv = false; zeigKnopf(); return; }
    if (!aktiv) { strom.getTracks().forEach(t => t.stop()); strom = null; return; }
    ac = new AudioContext({ sampleRate: RATE }); src = ac.createMediaStreamSource(strom);
    proc = ac.createScriptProcessor(2048, 1, 1); src.connect(proc); proc.connect(ac.destination);
    puffer = []; sprach = 0; still = 0; laenge = 0;
    proc.onaudioprocess = ev => {
      const d = ev.inputBuffer.getChannelData(0), x = new Float32Array(d);
      let q = 0; for (let i = 0; i < x.length; i++) q += x[i] * x[i]; const rms = Math.sqrt(q / x.length);
      const dauer = x.length / RATE, schwelle = Math.max(0.012, boden * 3.2), spricht = rms > schwelle;
      if (!spricht) boden = boden * 0.97 + rms * 0.03;
      const pl = leiste && leiste.firstChild; if (pl && !pl.classList.contains('arbeitet')) pl.style.boxShadow = `0 0 0 ${Math.min(12, rms * 160).toFixed(1)}px rgba(233,198,117,.28)`;
      welle.forEach((w, i) => { w.style.height = Math.max(4, Math.min(30, rms * (420 + (i % 4) * 90) * (0.6 + Math.random() * 0.8))) + 'px'; });
      if (spricht) { sprach += dauer; still = 0; } else still += dauer;
      if (sprach > 0 || puffer.length < 4) { puffer.push(x); laenge += dauer; } // etwas Vorlauf behalten
      if (sprach === 0 && puffer.length > 4) { puffer.shift(); laenge -= dauer; }
      if ((sprach > 0.35 && still > 0.75) || laenge > 24) stueck();
      else if (sprach === 0 && still > 0) { /* warten */ }
    };
    hoereZu();
    window.lumenWhisper || ladeSkript();
    clearTimeout(idleT);
  }
  let skriptP = null;
  function ladeSkript() { return skriptP || (skriptP = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'diktat-whisper.js'; s.onload = () => { window.lumenWhisper.laden().then(res, rej); }; s.onerror = rej; document.head.append(s); })); }
  function stueck() {
    const teile = puffer, mitSprache = sprach; puffer = []; sprach = 0; still = 0; laenge = 0;
    if (mitSprache < 0.3) return;
    const n = teile.reduce((a, b) => a + b.length, 0), pcm = new Float32Array(n); let o = 0; for (const t of teile) { pcm.set(t, o); o += t.length; }
    offen++; if (aktiv) hoereZu();
    warteschlange = warteschlange.then(async () => {
      try {
        if (!window.lumenWhisper) { status('Spracherkennung wird vorbereitet …', 'Nur beim ersten Mal, dauert ein paar Sekunden.', 'arbeitet'); await ladeSkript(); }
        const text = saeubern(await window.lumenWhisper.erkennen(pcm, SPRACHEN[sprache][1]));
        einsetzen(text);
      } catch (e) { status('Das hat nicht geklappt', 'Die Spracherkennung konnte nicht starten. Versuche es nochmals.', 'fehler'); console.warn('Diktat', e); }
      offen--; if (aktiv) hoereZu(); else if (!offen) fertigAus();
    });
  }
  function stopp() {
    if (!aktiv) return;
    aktiv = false; knopf.querySelector('span').textContent = 'Diktieren'; knopf.setAttribute('aria-label', 'Diktieren starten');
    if (proc) { proc.onaudioprocess = null; try { proc.disconnect(); src.disconnect(); } catch {} }
    if (strom) strom.getTracks().forEach(t => t.stop());
    if (puffer.length) stueck();
    strom = null; proc = null; src = null; if (ac) { ac.close().catch(() => {}); ac = null; }
    if (offen) status('Schreibe den Rest …', '', 'arbeitet'); else fertigAus();
    zeigKnopf();
  }
  function fertigAus() {
    if (leiste) leiste.style.display = 'none';
    clearTimeout(idleT); idleT = setTimeout(() => { if (!aktiv && window.lumenWhisper) window.lumenWhisper.freigeben(); }, 180000); // Speicher nach 3 Minuten freigeben
  }
  document.addEventListener('keydown', e => {
    if (e.altKey && e.metaKey && (e.code === 'KeyD')) { e.preventDefault(); aktiv ? stopp() : start(); }
    else if (e.key === 'Escape' && aktiv) { e.preventDefault(); e.stopPropagation(); stopp(); }
  }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden && aktiv) stopp(); });
  window.addEventListener('pagehide', () => { if (aktiv) stopp(); });
  const anhaengen = () => document.body.append(knopf);
  document.body ? anhaengen() : document.addEventListener('DOMContentLoaded', anhaengen);
  window.lumenDiktat = { start, stopp };
})();
