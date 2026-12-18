// Trackpad-Gesten in Webseiten und Lumen-Seiten (1.69):
// - Zwei Finger nach rechts wischen = zurück, nach links = vor (wie Safari), mit rundem Pfeil am Rand.
// - Zoomen mit zwei Fingern meldet die Grösse, damit Lumen sie oben kurz anzeigt.
// Läuft im Preload. ui/ui-preload.js enthält eine Kopie zwischen den Markierungen WISCHEN-START/-ENDE,
// die build/build.mjs aus dieser Datei nachführt (ein Sandbox-Preload kann keine eigenen Dateien laden).
function lumenWischen(ipc) {
  if (window.top !== window) return;
  const SCHWELLE = 150; // Pixel seitlich, bis es auslöst
  let aktiv = false, gesperrt = false, entschieden = false, ausgeloest = false, dx = 0, dy = 0, kann = null, timer = 0, host = null, kreis = null;
  const kannSeitlich = (el, richtung) => { // scrollt an dieser Stelle etwas seitwärts? Dann gehört die Geste der Seite.
    for (let e = el && el.nodeType === 1 ? el : el && el.parentElement; e; e = e.parentElement) {
      if (e.scrollWidth > e.clientWidth + 1) {
        const ox = getComputedStyle(e).overflowX;
        if (ox === 'auto' || ox === 'scroll' || e === document.scrollingElement) {
          const l = Math.abs(e.scrollLeft);
          if (richtung < 0 ? l > 0 : l + e.clientWidth < e.scrollWidth - 1) return true;
        }
      }
    }
    const s = document.scrollingElement;
    return !!s && s.scrollWidth > s.clientWidth + 1 && (richtung < 0 ? window.scrollX > 0 : window.scrollX + window.innerWidth < s.scrollWidth - 1);
  };
  const pfeil = () => {
    if (host && host.isConnected) return;
    host = document.createElement('div');
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
    const sh = host.attachShadow({ mode: 'closed' });
    sh.innerHTML = '<style>div{position:fixed;top:50%;width:46px;height:46px;margin-top:-23px;border-radius:50%;background:rgba(255,253,249,.96);box-shadow:0 4px 16px rgba(80,60,30,.22);display:grid;place-items:center;opacity:0;transition:background .15s}div.voll{background:#a8781f}div.voll svg{stroke:#fff}svg{width:22px;height:22px;fill:none;stroke:#7a5a2e;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}</style><div><svg viewBox="0 0 24 24"><path d="M19 12H5M11 6l-6 6 6 6"/></svg></div>';
    kreis = sh.querySelector('div');
    (document.documentElement || document.body).appendChild(host);
  };
  const zeigen = (p, richtung, voll) => {
    if (!document.documentElement) return;
    pfeil();
    const links = richtung < 0, weg = -50 + 70 * Math.min(1, p);
    kreis.style.left = links ? weg + 'px' : ''; kreis.style.right = links ? '' : weg + 'px';
    kreis.style.transform = links ? '' : 'scaleX(-1)';
    kreis.style.opacity = String(Math.min(1, p * 1.4));
    kreis.classList.toggle('voll', !!voll);
  };
  const verstecken = () => { if (kreis) { kreis.style.transition = 'opacity .25s, background .15s'; kreis.style.opacity = '0'; setTimeout(() => { if (!aktiv && host) { host.remove(); host = null; kreis = null; } }, 300); } };
  const ende = () => { aktiv = false; verstecken(); };
  window.addEventListener('wheel', ev => {
    if (ev.ctrlKey || ev.deltaMode !== 0) return; // Zoomen mit zwei Fingern oder Mausrad mit Zeilen
    clearTimeout(timer); timer = setTimeout(ende, 200);
    if (!aktiv) { aktiv = true; gesperrt = false; entschieden = false; ausgeloest = false; dx = 0; dy = 0; kann = null; }
    if (gesperrt || ausgeloest) return;
    if (ev.defaultPrevented) { gesperrt = true; return; } // Karten, Galerien usw. brauchen das Wischen selbst
    dx += ev.deltaX; dy += Math.abs(ev.deltaY);
    if (!entschieden) {
      if (Math.abs(dx) + dy < 14) return;
      entschieden = true;
      if (Math.abs(dx) < dy * 2 || kannSeitlich(ev.target, dx)) { gesperrt = true; return; }
      try { kann = ipc.sendSync('geste', { frage: 1 }); } catch { kann = null; }
      if (!kann || !kann.an) { gesperrt = true; return; }
    }
    const richtung = dx < 0 ? -1 : 1; // Finger nach rechts: Inhalt nach links, deltaX negativ = zurück
    if (!(richtung < 0 ? kann.zurueck : kann.vor)) { if (kreis) kreis.style.opacity = '0'; return; }
    const p = Math.abs(dx) / SCHWELLE;
    zeigen(p, richtung, p >= 1);
    if (p >= 1) { ausgeloest = true; ipc.send('geste', richtung < 0 ? 'zurueck' : 'vor'); }
  }, { passive: true });
  // Zoomen mit zwei Fingern: Lumen zeigt oben kurz die Grösse an
  let zt = 0, letzte = 1;
  const vv = window.visualViewport;
  if (vv) vv.addEventListener('resize', () => { if (zt) return; zt = setTimeout(() => { zt = 0; if (Math.abs(vv.scale - letzte) < 0.01) return; letzte = vv.scale; ipc.send('geste-zoom', vv.scale); }, 80); });
}
if (typeof module !== 'undefined' && module.exports) module.exports = lumenWischen;
