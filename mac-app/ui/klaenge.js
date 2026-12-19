// Wecktöne (Wunsch 19.12.: «für den Wecker wären verschiedene Töne gut»).
// Alle Töne werden live mit Web Audio erzeugt: keine Tondateien, keine Lizenzen, nichts verlässt das Gerät.
// Jeder Ton spielt eine Runde ab t0 und gibt deren Länge in Sekunden zurück; wer klingeln lässt, wiederholt die Runde.
(function () {
  'use strict';
  function ton(ac, ziel, s, f, typ, laut, an, dauer) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = typ || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(laut, s + an); g.gain.exponentialRampToValueAtTime(0.0001, s + dauer);
    o.connect(g).connect(ziel); o.start(s); o.stop(s + dauer + 0.05);
    return o;
  }
  // Mechanische Weckerglocke: ein Klöppel schlägt abwechselnd auf zwei Schalen (f), alle «schritt» Sekunden,
  // in Stössen [Beginn, Dauer]. Jeder Schlag hat unharmonische Obertöne wie Metall.
  function rassel(ac, z, t0, o) {
    const nach = o.nach || 0.12, l0 = o.laut || 0.22;
    for (const [a, d] of o.stoesse) for (let t = 0, n = 0; t < d; t += o.schritt, n++) {
      const f = o.f[n % 2];
      [[1, l0], [2.76, l0 * 0.36], [5.4, l0 * 0.18]].forEach(([m, l]) => ton(ac, z, t0 + a + t, f * m, 'sine', l, 0.002, nach));
    }
    return o.ende;
  }
  const KLAENGE = [
    { id: 'dreiklang', name: 'Sanfter Dreiklang', spiel(ac, z, t0) {
      [523.25, 659.25, 783.99].forEach((f, i) => ton(ac, z, t0 + i * 0.22, f, 'sine', 0.35, 0.03, 1.1)); return 2.4; } },
    { id: 'glocke', name: 'Kirchenglocke', spiel(ac, z, t0) {
      // Glocke: unharmonische Teiltöne mit langem Ausklang, zwei Schläge
      for (const s of [t0, t0 + 1.6]) [[1, 0.3, 3.2], [2, 0.18, 2.4], [2.4, 0.12, 2], [3, 0.08, 1.6], [4.2, 0.05, 1.1], [5.4, 0.03, 0.8]]
        .forEach(([m, l, d]) => ton(ac, z, s, 196 * m, 'sine', l, 0.005, d));
      return 4.2; } },
    { id: 'klangschale', name: 'Klangschale', spiel(ac, z, t0) {
      // tiefer, schwebender Ton (zwei leicht verstimmte Teiltöne), sehr langer Ausklang
      [[220, 0.2], [221.6, 0.16], [592, 0.07], [594.5, 0.05], [1130, 0.03]].forEach(([f, l]) => ton(ac, z, t0, f, 'sine', l, 0.02, 5.5));
      return 6; } },
    { id: 'harfe', name: 'Harfe', spiel(ac, z, t0) {
      [392, 440, 523.25, 587.33, 659.25, 783.99].forEach((f, i) => ton(ac, z, t0 + i * 0.16, f, 'triangle', 0.3, 0.004, 1.6)); return 2.8; } },
    { id: 'spieluhr', name: 'Spieluhr', spiel(ac, z, t0) {
      const m = [1046.5, 1318.5, 1568, 1318.5, 1396.9, 1174.7, 1046.5, 0, 987.8, 1174.7, 1046.5];
      m.forEach((f, i) => { if (f) { ton(ac, z, t0 + i * 0.24, f, 'sine', 0.36, 0.004, 0.9); ton(ac, z, t0 + i * 0.24, f * 3, 'sine', 0.05, 0.004, 0.3); } });
      return 3.6; } },
    { id: 'voegel', name: 'Morgenvögel', spiel(ac, z, t0) {
      // kurze, gleitende Pfiffe wie Vogelgezwitscher
      const zw = (s, f1, f2, d, l) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine';
        o.frequency.setValueAtTime(f1, s); o.frequency.exponentialRampToValueAtTime(f2, s + d);
        g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(l, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + d);
        o.connect(g).connect(z); o.start(s); o.stop(s + d + 0.02); };
      [[0, 2800, 4200, 0.09], [0.13, 2900, 4300, 0.09], [0.26, 3000, 4500, 0.11], [0.9, 4600, 3200, 0.16], [1.12, 4600, 3200, 0.16],
       [1.9, 3400, 5000, 0.07], [2.0, 3400, 5000, 0.07], [2.1, 3400, 5000, 0.07], [2.2, 3600, 2600, 0.22]].forEach(([d, a, b, l]) => zw(t0 + d, a, b, l, 0.32));
      return 3.4; } },
    { id: 'morgenlicht', name: 'Morgenlicht', spiel(ac, z, t0) {
      // weicher Akkord, der langsam anschwillt und wieder vergeht
      [261.63, 329.63, 392, 523.25].forEach((f, i) => ton(ac, z, t0 + i * 0.05, f, 'sine', 0.13, 1.6, 4.2)); return 4.6; } },
    { id: 'piepen', name: 'Klassisch piepen', spiel(ac, z, t0) {
      for (let i = 0; i < 4; i++) ton(ac, z, t0 + i * 0.25, 880, 'square', 0.12, 0.005, 0.14); return 1.8; } },
    // Eindringliche Töne für Tiefschläfer (Wunsch 19.12.: «vielleicht aggressiver»)
    { id: 'rassel', name: 'Alte Weckerglocke (laut)', laut: true, spiel: (ac, z, t0) => rassel(ac, z, t0, { f: [1246, 1441], schritt: 0.045, stoesse: [[0, 1.6], [2.0, 1.6]], ende: 4 }) },
    // Vier Geschwister der Weckerglocke (Wunsch 19.12.: «9 ist top, mach 4 ähnliche»)
    { id: 'doppelglocke', name: 'Doppelglocke (laut)', laut: true, spiel: (ac, z, t0) => rassel(ac, z, t0, { f: [980, 1310], schritt: 0.055, stoesse: [[0, 0.7], [0.9, 0.7], [1.8, 0.7]], ende: 3.2 }) },
    { id: 'schulglocke', name: 'Schulglocke (laut)', laut: true, spiel: (ac, z, t0) => rassel(ac, z, t0, { f: [820, 870], schritt: 0.035, stoesse: [[0, 3.4]], ende: 3.9, nach: 0.25 }) },
    { id: 'telefon', name: 'Altes Telefon (laut)', laut: true, spiel: (ac, z, t0) => rassel(ac, z, t0, { f: [1520, 1610], schritt: 0.04, stoesse: [[0, 0.4], [0.6, 0.4]], ende: 2.6 }) },
    { id: 'messing', name: 'Messingwecker schnell (laut)', laut: true, spiel: (ac, z, t0) => rassel(ac, z, t0, { f: [1780, 2090], schritt: 0.03, stoesse: [[0, 1.1], [1.25, 1.1], [2.5, 1.1]], ende: 3.8, laut: 0.26 }) },
    { id: 'alarm', name: 'Alarm (laut)', laut: true, spiel(ac, z, t0) {
      // schneller Wechsel zweier hoher Töne, wie ein Feueralarm
      for (let i = 0; i < 12; i++) ton(ac, z, t0 + i * 0.16, i % 2 ? 1400 : 1050, 'square', 0.2, 0.004, 0.14); return 2.1; } },
    { id: 'sirene', name: 'Sirene (laut)', laut: true, spiel(ac, z, t0) {
      // auf- und abschwellender Heulton
      const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth';
      for (let i = 0; i < 3; i++) { o.frequency.setValueAtTime(600, t0 + i * 1); o.frequency.linearRampToValueAtTime(1500, t0 + i * 1 + 0.5); o.frequency.linearRampToValueAtTime(600, t0 + i * 1 + 1); }
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.05); g.gain.setValueAtTime(0.14, t0 + 2.9); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 3);
      o.connect(g).connect(z); o.start(t0); o.stop(t0 + 3.05); return 3.2; } },
    { id: 'dringend', name: 'Dringend piepen (laut)', laut: true, spiel(ac, z, t0) {
      // Dreierstösse, schnell, durchdringend hoch
      for (let b = 0; b < 3; b++) for (let i = 0; i < 3; i++) ton(ac, z, t0 + b * 0.6 + i * 0.12, 3200, 'square', 0.16, 0.003, 0.08); return 1.9; } }
  ];
  const finde = id => KLAENGE.find(k => k.id === id) || KLAENGE[0];
  // Lässt einen Ton klingen. mal = Anzahl Runden (0 = bis stopp()). Gibt { stopp } zurück.
  function spiele(id, mal) {
    const ac = new (window.AudioContext || window.webkitAudioContext)(), k = finde(id);
    const z = ac.createGain(); z.connect(ac.destination);
    // Laute Töne: wer nicht ausschaltet, hört sie nach 30 Sekunden noch lauter (bis +60 %)
    if (k.laut && !mal) { z.gain.setValueAtTime(1, ac.currentTime + 30); z.gain.linearRampToValueAtTime(1.6, ac.currentTime + 60); }
    let n = 0, tm = null, aus = false;
    const runde = () => { if (aus) return; const d = k.spiel(ac, z, ac.currentTime + 0.02); n++;
      if (mal && n >= mal) tm = setTimeout(stopp, d * 1000 + 400); else tm = setTimeout(runde, d * 1000); };
    function stopp() { if (aus) return; aus = true; clearTimeout(tm); ac.close().catch(() => {}); }
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    runde();
    return { stopp };
  }
  // runde(): eine Runde in einen eigenen Kontext spielen (für Tests und Hörproben)
  window.LumenKlaenge = { liste: KLAENGE.map(k => ({ id: k.id, name: k.name })), spiele, gibt: id => KLAENGE.some(k => k.id === id), runde: (ac, ziel, id, t0) => finde(id).spiel(ac, ziel, t0) };
})();
