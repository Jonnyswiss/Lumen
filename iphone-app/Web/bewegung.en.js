// Bewegung statt Bildschirm: kurze Übungen für unruhige Momente (Notfall, Fokus-Pause, schwierige Zeiten)
window.LUMEN_MOVES = [
  ['🚶', "Walk for 10 minutes", "Out into the fresh air, without a phone."],
  ['💪', "20 push-ups", "Slowly and cleanly, as many as you can."],
  ['🦵', "30 squats", "Feet shoulder-width apart, back straight."],
  ['🪜', "Up and down the stairs 3 times", "Briskly, your heart may beat faster."],
  ['⏱', "1 minute plank", "Keep your body straight, breathe calmly."],
  ['⭐', "50 jumping jacks", "Gets your circulation going."],
  ['💧', "Cold water on your face, then stretch", "Arms up, breathe in deeply, out slowly."],
  ['🏃', "Jog once around the house", "Short and strong."],
  ['🧘', "2 minutes of stretching", "Neck, shoulders, back."]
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
    b.onclick = async () => { b.disabled = true; b.textContent = "Great ✓"; row.classList.add('done'); try { await done({ t, anlass }); } catch {} };
    box.append(row);
  }
};
