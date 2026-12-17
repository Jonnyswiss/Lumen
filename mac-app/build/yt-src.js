// «YouTube in Ruhe»: keine Empfehlungen, keine Shorts, kein Autoplay, keine Kommentare.
// Suche, Abos und das Video selbst bleiben. Der Bild- und Videofilter läuft wie überall weiter.
const { ipcRenderer, webFrame } = require('electron');
const CSS = `
ytd-browse[page-subtype="home"] #primary, ytd-browse[page-subtype="home"] ytd-rich-grid-renderer,
#secondary #related, ytd-watch-next-secondary-results-renderer, #related.ytd-watch-flexy,
.ytp-endscreen-content, .ytp-ce-element, .ytp-autonav-endscreen, .ytp-pause-overlay, .ytp-suggestion-set,
ytd-reel-shelf-renderer, ytd-rich-shelf-renderer[is-shorts], ytd-rich-section-renderer:has(ytd-rich-shelf-renderer[is-shorts]),
ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, grid-shelf-view-model:has(ytm-shorts-lockup-view-model),
ytd-guide-entry-renderer:has(a[title="Shorts"]), ytd-mini-guide-entry-renderer[aria-label="Shorts"],
yt-tab-shape[tab-title="Shorts"], ytd-video-renderer:has(a[href^="/shorts/"]),
ytd-guide-section-renderer:has(a[href^="/feed/explore"]), ytd-guide-entry-renderer:has(a[href^="/feed/trending"]),
ytd-comments#comments, #comments, ytd-merch-shelf-renderer, ytd-ad-slot-renderer, #masthead-ad,
.ytp-autonav-toggle-button-container { display: none !important; }
ytd-watch-flexy[flexy] #secondary { min-width: 0 !important; width: 0 !important; padding: 0 !important; }
`;
function homeNote() {
  if (location.pathname !== '/' || document.getElementById('lumen-yt-home')) return;
  const host = document.querySelector('ytd-browse[page-subtype="home"]') || document.querySelector('ytd-page-manager');
  if (!host) return;
  const d = document.createElement('div'); d.id = 'lumen-yt-home';
  d.style.cssText = 'max-width:560px;margin:80px auto;padding:28px 30px;border-radius:20px;background:#fffdf9;border:1px solid #eadfcd;color:#26304f;font:15px/1.55 -apple-system,Helvetica,sans-serif;text-align:center';
  const h = document.createElement('div'); h.textContent = 'YouTube in Ruhe'; h.style.cssText = 'font:600 22px Georgia,serif;margin-bottom:8px';
  const p = document.createElement('p'); p.textContent = 'Lumen zeigt hier keine Empfehlungen. Such oben gezielt nach einem Video oder öffne deine Abos.';
  const a = document.createElement('a'); a.href = '/feed/subscriptions'; a.textContent = 'Meine Abos öffnen'; a.style.cssText = 'display:inline-block;margin-top:10px;padding:9px 16px;border-radius:12px;background:#a8781f;color:#fff;text-decoration:none;font-weight:600';
  d.append(h, p, a); host.prepend(d);
}
function noAutoplay() {
  const b = document.querySelector('.ytp-autonav-toggle-button[aria-checked="true"]');
  if (b) b.click();
}
function shorts() {
  const m = /^\/shorts\/([\w-]{6,})/.exec(location.pathname);
  if (m) location.replace('/watch?v=' + m[1]);
}
if (/(^|\.)youtube\.com$/.test(location.hostname)) {
  ipcRenderer.invoke('kf', { type: 'getPageConfig', host: location.hostname }).then(c => {
    if (!c || !c.yt) return;
    webFrame.insertCSS(CSS);
    const tick = () => { shorts(); homeNote(); noAutoplay(); const n = document.getElementById('lumen-yt-home'); if (n && location.pathname !== '/') n.remove(); };
    document.addEventListener('yt-navigate-finish', tick);
    setInterval(tick, 1500); tick();
  }).catch(() => {});
}
// Videoprüfung auf YouTube (läuft immer, auch ohne «YouTube in Ruhe»):
// Titel, Kanal und Beschreibung prüfen. Freizügiges sperrt das ganze Video,
// bei Musik- und Tanzvideos prüft der Bildfilter strenger und sperrt schon beim ersten auffälligen Bild.
if (/(^|\.)youtube\.com$/.test(location.hostname)) {
  let zuletzt = '';
  const txt = sel => { const el = document.querySelector(sel); return el ? (el.textContent || '').trim() : ''; };
  const pruefen = () => {
    globalThis.__lumenYtStreng = false;
    const v = /^\/watch/.test(location.pathname) && new URLSearchParams(location.search).get('v');
    // Suchergebnisse: Einträge mit freizügigem Titel ausblenden
    document.querySelectorAll('ytd-video-renderer,ytd-rich-item-renderer,ytd-compact-video-renderer,yt-lockup-view-model').forEach(r => {
      if (r.__lumenGeprueft) return;
      const t = (r.querySelector('#video-title,h3,a[title]') || {}).textContent || '';
      if (!t.trim()) return;
      r.__lumenGeprueft = true;
      const k = (r.querySelector('ytd-channel-name,#channel-name') || {}).textContent || '';
      if (ipcRenderer.sendSync('videopruefung', { titel: t, kanal: k, text: '' }) === 'bad') r.style.display = 'none';
    });
    if (!v) { zuletzt = ''; return; }
    const titel = txt('ytd-watch-metadata h1') || document.title.replace(/ - YouTube$/, '');
    if (!titel || /^\(?\d*\)?\s*YouTube$/.test(titel)) return;
    const kanal = txt('ytd-watch-metadata ytd-channel-name a') || txt('#owner #channel-name');
    const text = txt('ytd-watch-metadata #description-inline-expander') || txt('#description');
    const u = ipcRenderer.sendSync('videopruefung', { titel, kanal, text });
    if (u === 'bad') { const vid = document.querySelector('video'); if (vid) vid.pause(); ipcRenderer.send('videosperre'); return; }
    // Ohne YouTube-Sperrmodus geladen: jedes Bild streng prüfen
    globalThis.__lumenYtStreng = u === 'streng' || ipcRenderer.sendSync('ytfrei-ist') === true;
    sperrHinweis(v, titel, kanal, text);
    zuletzt = v;
  };
  // «Video nicht verfügbar» wegen YouTube-Sperrmodus: Lumen bietet an, das Video mit eigener Prüfung zu laden
  const sperrHinweis = (v, titel, kanal, text) => {
    const alt = document.getElementById('lumen-yt-frei');
    const err = [...document.querySelectorAll('#movie_player .ytp-error, yt-playability-error-supported-renderers')].some(el => el.offsetParent && el.getClientRects().length);
    if (!err || ipcRenderer.sendSync('ytfrei-ist') === true) { if (alt && (!err || alt.dataset.v !== v)) alt.remove(); return; }
    if (alt && alt.dataset.v === v) return;
    if (alt) alt.remove();
    const host = document.querySelector('ytd-watch-metadata') || document.querySelector('#below');
    if (!host || !host.parentNode) return;
    const d = document.createElement('div'); d.id = 'lumen-yt-frei'; d.dataset.v = v;
    d.style.cssText = 'margin:14px 0;padding:16px 18px;border-radius:14px;background:#fffdf9;border:1px solid #eadfcd;color:#26304f;font:14px/1.5 -apple-system,Helvetica,sans-serif';
    const h = document.createElement('div'); h.textContent = 'YouTube hält dieses Video im Sperrmodus zurück'; h.style.cssText = 'font:600 16px Georgia,serif;margin-bottom:4px';
    const p = document.createElement('div'); p.textContent = 'Der Sperrmodus von YouTube trifft oft auch harmlose Videos. Lumen hat Titel und Beschreibung geprüft. Du kannst das Video ohne den YouTube-Sperrmodus laden; Lumen prüft dann jedes Bild streng und sperrt beim ersten auffälligen Bild.';
    const b = document.createElement('button'); b.textContent = 'Mit Lumen-Prüfung ansehen';
    b.style.cssText = 'margin-top:10px;padding:8px 14px;border:0;border-radius:10px;background:#a8781f;color:#fff;font:600 14px -apple-system,Helvetica,sans-serif;cursor:pointer';
    b.onclick = () => { b.disabled = true; ipcRenderer.invoke('ytfrei', { v, titel, kanal, text }).then(ok => { if (!ok) { b.remove(); p.textContent = 'Lumen lässt dieses Video nicht zu.'; } }); };
    d.append(h, p, b); host.parentNode.insertBefore(d, host);
  };
  globalThis.__lumenVideoBad = () => { if (globalThis.__lumenYtStreng) { const vid = document.querySelector('video'); if (vid) vid.pause(); ipcRenderer.send('videosperre'); } };
  document.addEventListener('yt-navigate-finish', () => setTimeout(pruefen, 400));
  setInterval(pruefen, 1200);
}
