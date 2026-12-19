const { contextBridge, ipcRenderer } = require('electron');
// Lumen-Funktionen nur für Lumen-eigene Seiten, nie für fremde Webseiten
if (location.protocol === 'lumen:' && location.host === 'app') contextBridge.exposeInMainWorld('lumen', {
  ui: (cmd, arg) => ipcRenderer.invoke('ui', cmd, arg),
  status: () => ipcRenderer.invoke('status'),
  zuhause: (cmd, arg) => ipcRenderer.invoke('zuhause', cmd, arg),
  calendar: (cmd, arg) => ipcRenderer.invoke('calendar', cmd, arg),
  history: (cmd, arg) => ipcRenderer.invoke('history', cmd, arg),
  diary: (cmd, arg) => ipcRenderer.invoke('diary', cmd, arg),
  settings: (cmd, arg) => ipcRenderer.invoke('settings', cmd, arg),
  look: (cmd, arg) => ipcRenderer.invoke('look', cmd, arg),
  fokus: (cmd, arg) => ipcRenderer.invoke('fokus', cmd, arg),
  pw: (cmd, arg) => ipcRenderer.invoke('passwoerter', cmd, arg),
  profil: (cmd, arg) => ipcRenderer.invoke('profil', cmd, arg),
  umzug: (cmd, pw) => ipcRenderer.invoke('umzug', cmd, pw),
  abgleich: (cmd, arg) => ipcRenderer.invoke('abgleich', cmd, arg),
  wetter: (cmd, arg) => ipcRenderer.invoke('wetter', cmd, arg),
  mail: (cmd, arg) => ipcRenderer.invoke('mail', cmd, arg),
  karte: (cmd, arg) => ipcRenderer.invoke('karte', cmd, arg),
  timer: (cmd, arg) => ipcRenderer.invoke('timer', cmd, arg),
  aufgaben: (cmd, arg) => ipcRenderer.invoke('aufgaben', cmd, arg),
  notizen: (cmd, arg) => ipcRenderer.invoke('notizen', cmd, arg),
  haushalt: (cmd, arg) => ipcRenderer.invoke('haushalt', cmd, arg),
  kontakte: (cmd, arg) => ipcRenderer.invoke('kontakte', cmd, arg),
  anlauf: (cmd, arg) => ipcRenderer.invoke('anlauf', cmd, arg),
  kurs: (cmd, arg) => ipcRenderer.invoke('kurs', cmd, arg),
  dateitresor: (cmd, arg) => ipcRenderer.invoke('dateitresor', cmd, arg),
  side: cmd => ipcRenderer.invoke('side', cmd),
  uebersetzer: (cmd, arg) => ipcRenderer.invoke('uebersetzer', cmd, arg),
  rechner: (cmd, arg) => ipcRenderer.invoke('rechner', cmd, arg),
  qr: (cmd, arg) => ipcRenderer.invoke('qr', cmd, arg),
  diktat: (cmd, arg) => ipcRenderer.invoke('diktat', cmd, arg),
  assistent: (cmd, arg) => ipcRenderer.invoke('assistent', cmd, arg),
  werkzeuge: (cmd, arg) => ipcRenderer.invoke('werkzeuge', cmd, arg),
  leiste: (cmd, arg) => ipcRenderer.invoke('leiste', cmd, arg),
  nachschlagen: (cmd, arg) => ipcRenderer.invoke('nachschlagen', cmd, arg),
  ki: (cmd, arg) => ipcRenderer.invoke('ki', cmd, arg),
  dokumente: (cmd, arg) => ipcRenderer.invoke('dokumente', cmd, arg),
  programm: (cmd, arg) => ipcRenderer.invoke('programm', cmd, arg),
  schnellsuche: (cmd, arg) => ipcRenderer.invoke('schnellsuche', cmd, arg),
  privat: (cmd, arg) => ipcRenderer.invoke('privat', cmd, arg),
  meldung: (cmd, arg) => ipcRenderer.invoke('meldung', cmd, arg),
  on: (ch, fn) => { if (['assistent', 'tabs', 'locked', 'usage', 'settings-changed', 'focus-address', 'update-ready', 'bookmarks', 'downloads', 'do', 'overlay', 'diary-changed', 'risk', 'history-changed', 'update-coming', 'look-changed', 'inner', 'fokuszeit', 'timer', 'side', 'zoom', 'werbeblocker', 'nachrichten', 'zoomHinweis', 'abgleich', 'profilbild', 'timerKlang', 'kontakte-neu', 'ki'].includes(ch)) ipcRenderer.on(ch, (e, d) => fn(d)); },
  blockedInfo: () => ipcRenderer.invoke('kf', { type: 'pageBlocked' })
});

// Lumen-Seiten (Tagebuch, Einstellungen, Kalender …) laufen im Browser-Fenster; zurück geht über den Zurück-Pfeil oben oder ⌘[ / Esc-frei
const BACK_PAGES = ['anlaufstellen.html', 'kurs.html', 'kontakte.html', 'privat.html', 'dateitresor.html', 'haushalt.html', 'leiste.html', 'touchid.html', 'zuhause.html', 'patron.html', 'sicherung.html', 'abgleich.html', 'profil.html', 'werkzeuge.html', 'nachschlagen.html', 'ki.html', 'uebersetzer.html', 'dokumente.html', 'timer.html', 'sprachassistent.html', 'rechner.html', 'qr.html', 'aufgaben.html', 'notizen.html', 'karte.html', 'programm.html', 'statistik.html', 'mail.html', 'wetter.html', 'passwoerter.html', 'fokuszeiten.html', 'heute.html', 'warum.html', 'darstellung.html', 'tagebuch.html', 'settings.html', 'verlauf.html', 'status.html', 'hilfe.html', 'kalender.html'];
window.addEventListener('DOMContentLoaded', () => {
  const page = location.pathname.split('/').pop();
  if (location.protocol !== 'lumen:' || !BACK_PAGES.includes(page)) return;
  window.addEventListener('keydown', ev => { if (ev.metaKey && (ev.key === '[' || ev.key === 'ArrowLeft') && !/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '') && !(document.activeElement || {}).isContentEditable) { ev.preventDefault(); ipcRenderer.invoke('ui', 'closeToBrowser'); } });
});

// WISCHEN-START (aus lib/wischen.js, build/build.mjs führt es nach)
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
// WISCHEN-ENDE
lumenWischen(ipcRenderer);

// ---------- Windows (Lumen für Windows) ----------
// Texte der Lumen-Seiten sprechen vom Mac; unter Windows heisst es «PC», Tastenkürzel mit Strg statt ⌘.
// Die Kopfzeile reserviert rechts Platz für Minimieren/Maximieren/Schliessen, links fällt der Platz für die Mac-Ampel weg.
if (process.platform === 'win32' && location.protocol === 'lumen:' && !location.pathname.endsWith('/datenschutz.html')) {
  // Je nach Sprache der Seite (setzt ui/i18n.js): Strg/Ctrl, Umschalt/Maj/Maiusc/Shift, Dock → Taskleiste
  const TASTEN = { de: ['Strg+', 'Umschalt+', 'Taskleiste'], fr: ['Ctrl+', 'Maj+', 'barre des tâches'], it: ['Ctrl+', 'Maiusc+', 'barra delle applicazioni'], en: ['Ctrl+', 'Shift+', 'taskbar'] };
  const ersatz = () => { const k = TASTEN[document.documentElement.lang] || TASTEN.de; return [[/\bmacOS\b/g, 'Windows'], [/\bMacs\b/g, 'PCs'], [/\bMac\b/g, 'PC'], [/⌘\s?/g, k[0]], [/⌥/g, 'Alt+'], [/⇧/g, k[1]], [/\bim Finder\b/g, 'im Explorer'], [/\bdans le Finder\b/g, 'dans l’Explorateur'], [/\bnel Finder\b/g, 'in Esplora file'], [/\bin (the )?Finder\b/g, 'in File Explorer'], [/\bDock\b/g, k[2]]]; };
  const ersetze = t => { let n = t; for (const [re, z] of ersatz()) n = n.replace(re, z); return n; };
  const AUS = /^(TEXTAREA|INPUT|SCRIPT|STYLE|CODE|PRE)$/;
  const text = node => {
    if (node.nodeType === 3) { const p = node.parentNode; if (p && !AUS.test(p.nodeName) && !(p.isContentEditable)) { const n = ersetze(node.nodeValue); if (n !== node.nodeValue) node.nodeValue = n; } return; }
    if (node.nodeType !== 1 || AUS.test(node.nodeName) || node.isContentEditable) return;
    for (const a of ['title', 'placeholder', 'aria-label']) { const v = node.getAttribute && node.getAttribute(a); if (v) { const n = ersetze(v); if (n !== v) node.setAttribute(a, n); } }
    for (const c of node.childNodes) text(c);
  };
  window.addEventListener('DOMContentLoaded', () => {
    document.documentElement.classList.add('win');
    setTimeout(() => text(document.body), 0); // erst nach der Übersetzung der Seite (ui/i18n.js)
    new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') text(m.target); else for (const n of m.addedNodes) text(n); } })
      .observe(document.body, { childList: true, subtree: true, characterData: true });
    const st = document.createElement('style');
    st.textContent = '#tabsRow{padding:0 150px 0 8px!important}';
    document.head.appendChild(st);
    // Kopfzeilen-Farbe an die Fensterknöpfe melden (hell/dunkel)
    if (location.pathname.endsWith('/browser.html')) {
      let letzte = '';
      const melden = () => { const h = document.querySelector('header'); if (!h) return; const cs = getComputedStyle(h), fg = getComputedStyle(document.body).color, k = cs.backgroundColor + '|' + fg; if (k !== letzte) { letzte = k; ipcRenderer.invoke('titelfarbe', { bg: cs.backgroundColor, fg }); } };
      setTimeout(melden, 300);
      new MutationObserver(() => setTimeout(melden, 50)).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
      new MutationObserver(() => setTimeout(melden, 50)).observe(document.head, { childList: true, subtree: true, characterData: true });
    }
  });
  // Strg+[ wie ⌘[ am Mac: zurück zum Browser
  window.addEventListener('keydown', ev => { if (ev.ctrlKey && !ev.metaKey && ev.key === '[' && !/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) ipcRenderer.invoke('ui', 'closeToBrowser'); });
}
