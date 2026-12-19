// Lumen – Hörer für «Hey Lumen» (verborgenes Fenster, nur solange Lumen offen ist).
// Der Ton wird nur im Arbeitsspeicher kurz gepuffert und hier auf dem Mac mit Whisper erkannt. Nichts wird gesendet oder gespeichert.
// Ohne das Weckwort wird kein Satz weitergegeben: nur wenn «Hey Lumen» am Anfang erkannt wird, geht der Befehl an Lumen.
(() => {
  const RATE = 16000, K = window.lumenAssistent, L = window.lumen;
  const melde = (art, daten) => L.assistent('hoerer', { art, ...(daten || {}) }).catch(() => {});
  let konfig = { weck: false, empf: 'mittel' };
  let modus = 'aus'; // 'aus' | 'warte' (auf Weckwort) | 'befehl' (hört den Befehl)
  let strom = null, ac = null, src = null, proc = null, stumm = false, belegt = false, befehlSeit = 0, befehlTimer = null;
  let liegen = null, puffer = [], sprach = 0, still = 0, laenge = 0, boden = 0.006, pegelZ = 0, sprachBeginn = false;
  const SCHWELLE = { tief: 0.02, mittel: 0.014, hoch: 0.01 };

  let whisperP = null;
  function whisper() {
    return whisperP || (whisperP = new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = 'diktat-whisper.js';
      s.onload = () => window.lumenWhisper.laden().then(res, rej);
      s.onerror = () => rej(new Error('Spracherkennung fehlt'));
      document.head.append(s);
    }).catch(e => { whisperP = null; throw e; }));
  }
  // Hinweis-Satz vorweg: Whisper kennt «Lumen» sonst nicht und schreibt «Heilungen» oder «Hallo»
  // Sprache von Lumen (Deutsch, Französisch, Italienisch, Englisch): Whisper hört in dieser Sprache
  const [SPRACHE, HINWEIS] = K.HINWEISE[window.LUMEN_LANG] || K.HINWEISE.de;
  async function erkennen(pcm, max, hinweis) { await whisper(); return String(await window.lumenWhisper.erkennenHinweis(pcm, SPRACHE, hinweis || HINWEIS, max || 60) || '').trim(); }
  // Gegenprobe (19.12.): Whisper schreibt bei undeutlichem Ton manchmal den Hinweis-Satz ab («Hey Lumen, öffne den Kalender»).
  // Darum muss das Weckwort auch mit einem kurzen Hinweis ohne Befehl erkannt werden, sonst gilt es nicht.
  const HINWEIS_KURZ = 'Hey Lumen.';
  const norm = x => String(x || '').toLowerCase().replace(/[^\p{L}0-9 ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  const ABGESCHRIEBEN = HINWEIS.split(/hey lumen/i).map(norm).filter(Boolean); // die Befehle aus dem Hinweis-Satz
  const istAbgeschrieben = (rest, gegen) => ABGESCHRIEBEN.some(a => norm(rest).includes(a) && !norm(gegen).includes(a));

  async function micAn() {
    if (strom) return true;
    try { strom = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { melde('fehler', { text: 'mikrofon' }); return false; }
    ac = new AudioContext({ sampleRate: RATE }); if (ac.state === 'suspended') await ac.resume().catch(() => {});
    src = ac.createMediaStreamSource(strom);
    try { await ac.audioWorklet.addModule('assistent-worklet.js'); proc = new AudioWorkletNode(ac, 'lumen-hoerer'); proc.port.onmessage = e => verarbeiten(e.data); }
    catch { proc = ac.createScriptProcessor(2048, 1, 1); proc.onaudioprocess = ev => verarbeiten(new Float32Array(ev.inputBuffer.getChannelData(0))); } // Rückfall
    src.connect(proc); proc.connect(ac.destination); zuruecksetzen();
    return true;
  }
  function micAus() {
    if (proc) { proc.onaudioprocess = null; if (proc.port) proc.port.onmessage = null; try { proc.disconnect(); src.disconnect(); } catch {} }
    if (strom) strom.getTracks().forEach(t => t.stop());
    if (ac) ac.close().catch(() => {});
    strom = ac = src = proc = null; zuruecksetzen();
  }
  const zuruecksetzen = () => { puffer = []; sprach = 0; still = 0; laenge = 0; sprachBeginn = false; };

  function verarbeiten(x) {
    if (stumm || modus === 'aus') { zuruecksetzen(); return; }
    let q = 0; for (let i = 0; i < x.length; i++) q += x[i] * x[i];
    const rms = Math.sqrt(q / x.length), dt = x.length / RATE;
    const schwelle = Math.max(SCHWELLE[konfig.empf] || 0.014, boden * 3.2), spricht = rms > schwelle;
    if (!spricht) boden = boden * 0.97 + rms * 0.03;
    if (modus === 'befehl' && ++pegelZ % 2 === 0) melde('pegel', { p: Math.min(1, rms * 12) });
    if (spricht) { sprach += dt; still = 0; if (!sprachBeginn && sprach > 0.1) { sprachBeginn = true; if (modus === 'befehl') { clearTimeout(befehlTimer); melde('spricht'); } } } else still += dt;
    if (sprach > 0 || puffer.length < 4) { puffer.push(x); laenge += dt; } // etwas Vorlauf behalten
    if (sprach === 0 && puffer.length > 4) { puffer.shift(); laenge -= dt; }
    const pause = modus === 'befehl' ? 1.0 : 0.7, maxL = modus === 'befehl' ? 12 : 8;
    if ((sprach > 0.3 && still > pause) || laenge > maxL) stueck();
  }
  function stueck() {
    const teile = puffer, mitSprache = sprach; zuruecksetzen();
    if (mitSprache < (modus === 'warte' ? 0.5 : 0.3)) return; // «Hey Lumen» dauert gut eine halbe Sekunde: kürzere Geräusche gar nicht erst prüfen
    const n = teile.reduce((a, b) => a + b.length, 0), pcm = new Float32Array(n); let o = 0; for (const t of teile) { pcm.set(t, o); o += t.length; }
    if (modus === 'befehl') { if (belegt) { liegen = pcm; return; } return befehlErkennen(pcm); }
    if (modus === 'warte') { if (belegt) liegen = pcm; else weckPruefen(pcm); } // ist die Erkennung beschäftigt, wartet das neueste Stück
  }
  // Whisper rechnet immer ein 30-Sekunden-Fenster: ein Durchgang pro Satz. Die Länge der Antwort ist begrenzt (gegen Wiederholungs-Schleifen bei Geräuschen).
  const maxStuecke = pcm => Math.max(14, Math.min(70, Math.round(pcm.length / RATE * 9)));
  async function weckPruefen(pcm) {
    belegt = true;
    try {
      // zuerst nur der Anfang (bis 3 s, dort steht das Weckwort; Whisper erkennt kurze Stücke am sichersten), den ganzen Satz nur bei «Hey Lumen»
      const kurz = pcm.length > RATE * 3.4 ? pcm.subarray(0, RATE * 3) : pcm;
      const t = await erkennen(kurz, 24), w = K.weckwort(t, konfig.empf);
      if (!w.gefunden || modus !== 'warte') return;
      const t0 = await erkennen(kurz, 24, HINWEIS_KURZ), w0 = K.weckwort(t0, konfig.empf === 'tief' ? 'mittel' : konfig.empf);
      if (!w0.gefunden || modus !== 'warte') return; // Gegenprobe ohne Befehl im Hinweis: kein «Hey Lumen» → nichts tun
      let rest = istAbgeschrieben(w.original, t0) ? w0.original : w.original; // abgeschriebener Befehl: den aus der Gegenprobe nehmen
      if (kurz !== pcm) { const t2 = await erkennen(pcm, maxStuecke(pcm)), w2 = K.weckwort(t2, konfig.empf); rest = w2.gefunden && !istAbgeschrieben(w2.original, t0) ? w2.original : w2.gefunden ? rest : t2.split(/\s+/).length > t.split(/\s+/).length ? t2.replace(/^\S+\s+\S+[,.!]?\s*/, '') : rest; }
      rest = rest.replace(/^[\s,.!?:;-]+/, '').trim();
      if (rest.split(/\s+/).filter(x => x.length > 1).length >= 1 && !/^(äh|ähm|hm+|ja|also)$/i.test(rest)) { melde('befehl', { text: rest }); return; }
      befehlStarten(true); // «Hey Lumen» … Pause … Befehl: was inzwischen gesprochen wurde, zählt schon als Befehl
    } catch (e) { melde('fehler', { text: 'erkennung' }); }
    finally {
      belegt = false;
      if (liegen) { const n = liegen; liegen = null; if (modus === 'befehl') befehlErkennen(n); else if (modus === 'warte') weckPruefen(n); }
    }
  }
  function befehlStarten(geweckt) {
    modus = 'befehl'; befehlSeit = Date.now();
    if (!geweckt) zuruecksetzen(); else melde('geweckt'); // nach dem Weckwort den laufenden Satz behalten
    clearTimeout(befehlTimer); befehlTimer = setTimeout(() => { if (modus === 'befehl' && !sprachBeginn && !liegen) { melde('nichts'); befehlEnde(); } }, 7000);
  }
  function befehlEnde() { clearTimeout(befehlTimer); modus = konfig.weck ? 'warte' : 'aus'; zuruecksetzen(); if (!konfig.weck) micAus(); }
  async function befehlErkennen(pcm) {
    clearTimeout(befehlTimer); modus = 'denkt'; melde('denkt'); belegt = true;
    try {
      let t = await erkennen(pcm, maxStuecke(pcm)); const w = K.weckwort(t, konfig.empf); if (w.gefunden) t = w.original; // «Hey Lumen» nochmals gesagt
      if (ABGESCHRIEBEN.some(a => norm(t).includes(a))) { const g = await erkennen(pcm, maxStuecke(pcm), HINWEIS_KURZ); if (istAbgeschrieben(t, g)) t = ''; } // nur abgeschriebener Hinweis, kein echter Befehl
      if (t && !/^[\s.,!?…-]*$/.test(t)) melde('befehl', { text: t }); else melde('nichts');
    } catch { melde('fehler', { text: 'erkennung' }); }
    belegt = false; befehlEnde();
    if (liegen && modus === 'warte') { const n = liegen; liegen = null; weckPruefen(n); }
  }

  L.on('assistent', async m => {
    if (!m || typeof m !== 'object') return;
    if (m.cmd === 'konfig') {
      konfig = { weck: !!m.weck, empf: ['tief', 'mittel', 'hoch'].includes(m.empf) ? m.empf : 'mittel' };
      if (konfig.weck) { if (await micAn()) { if (modus === 'aus') modus = 'warte'; whisper().then(() => melde('bereit')).catch(() => melde('fehler', { text: 'erkennung' })); } }
      else if (modus === 'warte' || modus === 'aus') { modus = 'aus'; micAus(); }
    } else if (m.cmd === 'jetzt') { // Tastenkürzel oder Klick: sofort zuhören, ohne Weckwort
      if (modus === 'denkt') return;
      if (await micAn()) { befehlStarten(false); whisper().catch(() => {}); }
    } else if (m.cmd === 'abbrechen') { if (modus === 'befehl') befehlEnde(); }
    else if (m.cmd === 'stumm') { stumm = !!m.an; zuruecksetzen(); }
  });
  melde('gestartet');
})();
