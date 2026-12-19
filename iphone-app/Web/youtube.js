(() => {
// «YouTube in Ruhe»: keine Empfehlungen, keine Shorts, kein Autoplay, keine Kommentare.
// Suche, Abos und das Video selbst bleiben. Der Bild- und Videofilter läuft wie überall weiter.
const ipcRenderer = { invoke: (ch, m) => ch === 'kf' ? window.webkit.messageHandlers.lumen.postMessage(m) : Promise.resolve(false), send: () => {} };
const webFrame = { insertCSS: css => { const st = document.createElement('style'); st.textContent = css + IOS_CSS; (document.head || document.documentElement).appendChild(st); } };
// zusätzlich für die Handy-Seite m.youtube.com
const IOS_CSS = 'ytm-reel-shelf-renderer, ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, ytm-comment-section-renderer, ytm-comments-entry-point-header-renderer,' + 'ytm-browse[page-subtype="home"] ytm-rich-grid-renderer, ytm-item-section-renderer[section-identifier="related-items"], ytm-autonav-toggle-button-container,' + 'ytm-pivot-bar-item-renderer:has(.pivot-shorts) { display: none !important; }';
const lt = (s, ...w) => { const v = (window.__lumenLT || {})[s] ?? s; return w.length ? v.replace(/\{(\d)\}/g, (_, i) => w[+i] ?? '') : v; };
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
  const host = document.querySelector('ytd-browse[page-subtype="home"]') || document.querySelector('ytd-page-manager') || document.querySelector('ytm-browse');
  if (!host) return;
  const d = document.createElement('div'); d.id = 'lumen-yt-home';
  d.style.cssText = 'max-width:560px;margin:80px auto;padding:28px 30px;border-radius:20px;background:#fffdf9;border:1px solid #eadfcd;color:#26304f;font:15px/1.55 -apple-system,Helvetica,sans-serif;text-align:center';
  const h = document.createElement('div'); h.textContent = lt('YouTube in Ruhe'); h.style.cssText = 'font:600 22px Georgia,serif;margin-bottom:8px';
  const p = document.createElement('p'); p.textContent = lt('Lumen zeigt hier keine Empfehlungen. Such oben gezielt nach einem Video oder öffne deine Abos.');
  const a = document.createElement('a'); a.href = '/feed/subscriptions'; a.textContent = lt('Meine Abos öffnen'); a.style.cssText = 'display:inline-block;margin-top:10px;padding:9px 16px;border-radius:12px;background:#a8781f;color:#fff;text-decoration:none;font-weight:600';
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
  // «Video nicht verfügbar» wegen YouTube-Sperrmodus: Ist der Titel unauffällig, lädt Lumen das Video von selbst
  // ohne diesen Modus und prüft es beim Abspielen Bild für Bild streng (Wunsch: Titel ok → abspielen, erst bei Auffälligem stoppen).
  const versucht = new Set();
  const sperrHinweis = (v, titel, kanal, text) => {
    const err = [...document.querySelectorAll('#movie_player .ytp-error, yt-playability-error-supported-renderers')].some(el => el.offsetParent && el.getClientRects().length);
    if (!err || versucht.has(v) || ipcRenderer.sendSync('ytfrei-ist') === true) return;
    versucht.add(v);
    ipcRenderer.invoke('ytfrei', { v, titel, kanal, text }).catch(() => {});
  };
  globalThis.__lumenVideoBad = () => { if (globalThis.__lumenYtStreng) { const vid = document.querySelector('video'); if (vid) vid.pause(); ipcRenderer.send('videosperre'); } };
  document.addEventListener('yt-navigate-finish', () => setTimeout(pruefen, 400));
  setInterval(pruefen, 1200);
}

// Livestreams (Mac): Ein Stream, der wiederholt auffällige Bilder zeigt, wird angehalten und durch die Sperrseite ersetzt.
globalThis.__lumenLiveStop = () => { ipcRenderer.send('livesperre'); };
// Twitch und Kick: Titel und Kategorie des Streams prüfen wie bei YouTube-Videos.
// Kategorien wie «Pools, Hot Tubs & Beaches» sperren immer, «ASMR» in der strengen Stufe.
if (/(^|\.)(twitch\.tv|kick\.com)$/.test(location.hostname) && window === window.top) {
  const txt = (sel) => { const el = document.querySelector(sel); return el ? (el.textContent || '').trim() : ''; };
  const meta = (n) => { const el = document.querySelector(`meta[property="${n}"],meta[name="${n}"]`); return el ? el.content || '' : ''; };
  let gesperrt = false;
  const pruefen = () => {
    if (gesperrt) return;
    const twitch = /twitch\.tv$/.test(location.hostname);
    const katLink = twitch ? document.querySelector('a[data-a-target="stream-game-link"]') : document.querySelector('main a[href*="/category/"], #channel-content a[href*="/category/"]');
    const kategorie = katLink ? ((katLink.textContent || '').trim() + ' ' + (katLink.getAttribute('href') || '')) : '';
    const titel = (twitch ? txt('[data-a-target="stream-title"]') : '') || meta('og:title') || document.title;
    const kanal = twitch ? txt('h1.tw-title, [data-a-target="stream-info-card-component"] h1') : '';
    const text = meta('og:description') || meta('description');
    const u = ipcRenderer.sendSync('livepruefung', { pfad: location.pathname, kategorie, titel, kanal, text });
    globalThis.__lumenYtStreng = u === 'streng';
    if (u === 'bad') {
      gesperrt = true;
      document.querySelectorAll('video').forEach((v) => { try { v.pause(); } catch {} });
      ipcRenderer.send('livesperre');
    }
  };
  globalThis.__lumenVideoBad = () => { gesperrt = true; document.querySelectorAll('video').forEach((v) => { try { v.pause(); } catch {} }); ipcRenderer.send('livesperre'); };
  let zuletzt = location.href;
  setInterval(() => { if (location.href !== zuletzt) { zuletzt = location.href; gesperrt = false; } pruefen(); }, 1500);
}

})();
