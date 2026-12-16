// Bewegung statt Bildschirm: kurze Übungen für unruhige Momente (Notfall, Fokus-Pause, schwierige Zeiten)
window.LUMEN_MOVES = [
  ['🚶', '10 Minuten spazieren', 'Raus an die frische Luft, ohne Handy.'],
  ['💪', '20 Liegestützen', 'Langsam und sauber, so viele wie gehen.'],
  ['🦵', '30 Kniebeugen', 'Füsse schulterbreit, Rücken gerade.'],
  ['🪜', 'Treppe 3-mal hoch und runter', 'Zügig, das Herz darf schneller schlagen.'],
  ['⏱', '1 Minute Unterarmstütz', 'Körper gerade halten, ruhig atmen.'],
  ['⭐', '50 Hampelmänner', 'Bringt den Kreislauf in Schwung.'],
  ['💧', 'Kaltes Wasser ins Gesicht, dann strecken', 'Arme hoch, tief einatmen, langsam aus.'],
  ['🏃', 'Einmal ums Haus joggen', 'Kurz und kräftig.'],
  ['🧘', '2 Minuten Dehnen', 'Nacken, Schultern, Rücken.']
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
    b.onclick = async () => { b.disabled = true; b.textContent = 'Super ✓'; row.classList.add('done'); try { await done({ t, anlass }); } catch {} };
    box.append(row);
  }
};
