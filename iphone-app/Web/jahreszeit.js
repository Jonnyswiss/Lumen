// Kleine Jahreszeiten-Details auf der Startseite (immer an): im Advent ein Kranz mit einer Kerze je Adventssonntag.
window.lumenAdventskranz = function (heute, stil) {
  const y = heute.getFullYear(), w24 = new Date(y, 11, 24).getDay();
  const adv1 = new Date(y, 11, 24 - (w24 || 7) - 21); // 4. Advent = letzter Sonntag vor dem 25.12.
  const t = new Date(y, heute.getMonth(), heute.getDate());
  if (t < adv1 || t > new Date(y, 11, 24)) return '';
  const n = Math.min(4, 1 + Math.floor((t - adv1) / (7 * 864e5)));
  const xs = [32, 54, 76, 98], H = [34, 30, 32, 28];
  let k = '', blaetter = '';
  if (stil === 'C') {
    for (let i = 0; i < 9; i++) { const x = 14 + i * 11.5, y2 = 86; blaetter += `<ellipse cx="${x}" cy="${y2 + 1}" rx="5.5" ry="2" transform="rotate(${i % 2 ? -25 : 25} ${x} ${y2})"/>`; }
    blaetter = `<path d="M8 86q52 10 104 0" stroke="#8fa77f" stroke-width="2" fill="none" stroke-linecap="round"/><g fill="#8fa77f">${blaetter}</g>`;
  } else {
    for (let i = 0; i < 34; i++) { const a = 2 * Math.PI * i / 34, x = 65 + 52 * Math.cos(a), y2 = 77 + 11 * Math.sin(a); blaetter += `<ellipse cx="${x.toFixed(1)}" cy="${y2.toFixed(1)}" rx="6" ry="2.4" transform="rotate(${Math.round(a * 57.3 + 60)} ${x.toFixed(1)} ${y2.toFixed(1)})"/>`; }
    blaetter = `<ellipse cx="65" cy="78" rx="56" ry="12" fill="#a9c29a" opacity=".45"/><g fill="#7f9f6f" opacity=".85">${blaetter}</g>` + [[20, 82], [45, 88], [85, 88], [110, 81], [65, 90]].map(([x, y2]) => `<circle cx="${x}" cy="${y2}" r="2.6" fill="#c0563f"/>`).join('');
  }
  xs.forEach((x, i) => {
    const h = H[i], top = 76 - h, an = i < n, rosa = i === 2;
    if (an) k += `<circle cx="${x}" cy="${top - 8}" r="14" fill="url(#lkG)"/>`;
    k += `<rect x="${x - 4.5}" y="${top}" width="9" height="${h}" rx="2" fill="${rosa ? 'url(#lkR)' : 'url(#lkV)'}"/><rect x="${x - 3}" y="${top + 2}" width="2" height="${h - 6}" rx="1" fill="#fff" opacity=".25"/><path d="M${x} ${top}v-3" stroke="#3a3a3a" stroke-width="1"/>`;
    if (an) k += `<path class="lkFl" d="M${x} ${top - 14}c3.8 4.5 3.8 8.5 0 10c-3.8-1.5-3.8-5.5 0-10z" fill="#f2b33d"/><path class="lkFl" d="M${x} ${top - 9}c1.8 2.4 1.8 4.4 0 5c-1.8-.6-1.8-2.6 0-5z" fill="#fff6d6"/>`;
  });
  return `<svg class="kranz" viewBox="0 0 130 96" width="120" height="88" aria-label="Adventskranz, ${n}. Advent"><defs><radialGradient id="lkG" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffe7a3" stop-opacity=".85"/><stop offset="1" stop-color="#ffe7a3" stop-opacity="0"/></radialGradient><linearGradient id="lkV" x1="0" x2="1"><stop offset="0" stop-color="#8a6aa8"/><stop offset="1" stop-color="#6f5190"/></linearGradient><linearGradient id="lkR" x1="0" x2="1"><stop offset="0" stop-color="#e3a9bf"/><stop offset="1" stop-color="#cf8ea8"/></linearGradient></defs>${blaetter}${k}</svg>`;
};
