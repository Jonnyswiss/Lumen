// Bewegung statt Bildschirm: kurze Übungen für unruhige Momente (Notfall, Fokus-Pause, schwierige Zeiten)
window.LUMEN_MOVES = [
  ['🚶', "Marcher 10 minutes", "Sors au grand air, sans téléphone."],
  ['💪', "20 pompes", "Lentement et proprement, autant que possible."],
  ['🦵', "30 squats", "Pieds écartés à la largeur des épaules, dos droit."],
  ['🪜', "Monter et descendre l’escalier 3 fois", "Rapidement, le cœur peut battre plus vite."],
  ['⏱', "1 minute de gainage", "Garder le corps droit, respirer calmement."],
  ['⭐', "50 jumping jacks", "Remet la circulation en route."],
  ['💧', "De l’eau froide sur le visage, puis s’étirer", "Bras en l’air, inspirer profondément, expirer lentement."],
  ['🏃', "Faire un tour de la maison en courant", "Court et intense."],
  ['🧘', "2 minutes d’étirements", "Nuque, épaules, dos."]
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
    b.onclick = async () => { b.disabled = true; b.textContent = "Super ✓"; row.classList.add('done'); try { await done({ t, anlass }); } catch {} };
    box.append(row);
  }
};
