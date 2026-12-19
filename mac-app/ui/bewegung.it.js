// Bewegung statt Bildschirm: kurze Übungen für unruhige Momente (Notfall, Fokus-Pause, schwierige Zeiten)
window.LUMEN_MOVES = [
  ['🚶', "Camminare 10 minuti", "Fuori all’aria aperta, senza telefono."],
  ['💪', "20 flessioni", "Lentamente e bene, quante ne riesci."],
  ['🦵', "30 squat", "Piedi alla larghezza delle spalle, schiena dritta."],
  ['🪜', "Salire e scendere le scale 3 volte", "Di buon passo, il cuore può battere più forte."],
  ['⏱', "1 minuto di plank", "Tieni il corpo dritto, respira con calma."],
  ['⭐', "50 jumping jack", "Rimette in moto la circolazione."],
  ['💧', "Acqua fredda sul viso, poi stirarsi", "Braccia in alto, inspira profondamente, espira lentamente."],
  ['🏃', "Fare una corsa intorno a casa", "Breve e intensa."],
  ['🧘', "2 minuti di stretching", "Collo, spalle, schiena."]
];
window.lumenMoves = (n = 3, seed = Date.now()) => {
  const a = window.LUMEN_MOVES.slice(); let s = Math.floor(seed / 60000);
  for (let i = a.length - 1; i > 0; i--) { s = (s * 9301 + 49297) % 233280; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
};
// Box mit drei Vorschlägen und «Gemacht ✓»-Knopf; done(text) speichert im Tagebuch
window.lumenMoveBox = (box, done, anlass) => {
  box.textContent = '';
  for (const [ico, t, sub] of window.lumenMoves(3, Math.floor(Math.random() * 1e12))) {
    const row = document.createElement('div'); row.className = 'move';
    row.innerHTML = '<span class="mi"></span><div><b></b><small></small></div><button class="sec small">Gemacht ✓</button>';
    row.querySelector('.mi').textContent = ico; row.querySelector('b').textContent = t; row.querySelector('small').textContent = sub;
    const b = row.querySelector('button');
    b.onclick = async () => { b.disabled = true; b.textContent = "Ottimo ✓"; row.classList.add('done'); try { await done({ t, anlass }); } catch {} };
    box.append(row);
  }
};
