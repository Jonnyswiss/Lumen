// Darstellung für alle Lumen-Seiten: Abendmodus (Kerzenlicht), Schriftgrösse, sanfte Animationen, Hintergrundbild der Startseite
(function () {
  const api = window.lumen && window.lumen.look ? window.lumen : window.lumenLook;
  if (!api) return;
  const page = location.pathname.split('/').pop();
  const ZOOM = { normal: 1, gross: 1.12, sehrgross: 1.25 };
  let look = null;
  const mins = hm => { const [h, m] = String(hm || '20:00').split(':').map(Number); return h * 60 + (m || 0); };
  function evening(l) {
    if (l.abend === 'immer') return true;
    if (l.abend !== 'auto') return false;
    const n = new Date(), m = n.getHours() * 60 + n.getMinutes(), a = mins(l.abendAb), b = 6 * 60;
    return a > b ? (m >= a || m < b) : (m >= a && m < b);
  }
  // Akzentfarben (eigene Wahl oder nach Kirchenjahr), Glas, Dichte, Illustrationen
  const PAL = { gold: ['#a8781f', '#fbf0da', '#d9b46a'], salbei: ['#4f7a4a', '#e8f0e3', '#94b88a'], himmelblau: ['#3f6f9f', '#e5eef7', '#8fb0d2'], weinrot: ['#8e2f3c', '#f6e6e7', '#c98a93'], violett: ['#6b4a8c', '#f1e9f5', '#b89acb'], rosa: ['#a8577a', '#f8e9ef', '#dba3bb'] };
  const KJ = { v: 'violett', w: 'gold', g: 'salbei', r: 'weinrot', ro: 'rosa', s: 'violett' };
  function farbe(l) {
    if (l.farbe !== 'kirchenjahr') return PAL[l.farbe] ? l.farbe : 'gold';
    if (!window.lumenKirchenjahr) { if (!document.getElementById('lumenKj')) { const sc = document.createElement('script'); sc.id = 'lumenKj'; sc.src = 'kirchenjahr.js'; sc.onload = apply; document.head.append(sc); } return 'gold'; }
    try { return KJ[window.lumenKirchenjahr(new Date()).farbCode] || 'gold'; } catch { return 'gold'; }
  }
  function themeCss(l) {
    const f = farbe(l), [a, hell, mittel] = PAL[f]; let c = '';
    if (f !== 'gold') c += `:root{--acc:${a}}
.label,.heute .mehr b,.band cite a,.prg .pl,.prg .pa,h3.lab,.lab{color:${a}!important}
.heute{background:linear-gradient(155deg,#fffdf9 0%,${hell} 100%)!important;border-color:${mittel}!important}.heute .mehr span{border-color:${mittel}!important}
.big{background:linear-gradient(135deg,${mittel},${a})!important;box-shadow:0 8px 20px ${a}40!important}
.prog .bar i{background:linear-gradient(90deg,${mittel},${a})!important}.beads i.on{background:${a}!important;border-color:${a}!important}
.band{background:linear-gradient(90deg,${hell},#fbf7f0 50%,${hell})!important;border-color:${mittel}!important}
input:focus,#q:focus{border-color:${a}!important}`;
    if (l.glas) { // Stärke 0–100: je höher, desto durchsichtiger und weicher
      const g = Math.max(0, Math.min(100, l.glasStaerke == null ? 50 : +l.glasStaerke)), o = (0.9 - g * 0.007).toFixed(2), o2 = (0.95 - g * 0.005).toFixed(2), bl = Math.round(6 + g * 0.2);
      c += `body.bild .c,body.bild .heute{background:rgba(255,253,249,${o})!important;backdrop-filter:blur(${bl}px) saturate(1.4);border:1px solid rgba(255,255,255,.6)!important;box-shadow:0 8px 30px rgba(30,30,50,.12)!important}
body.bild .top>div:not(.sp),body.bild .wx{background:rgba(255,253,249,${o})!important;backdrop-filter:blur(${bl}px)}
body.bild #q{background:rgba(255,253,249,${o2})!important;backdrop-filter:blur(${bl}px)}body.bild .band{background:rgba(251,244,232,${o2})!important;backdrop-filter:blur(${bl}px)}
body.bild .ic{color:#fff!important;font-weight:700!important;text-shadow:0 1px 3px rgba(0,0,0,.7),0 0 10px rgba(0,0,0,.4)!important}body.bild #anpassen{color:#fff!important;text-shadow:0 1px 3px rgba(0,0,0,.6)}
.card{background:rgba(255,253,249,${o2});backdrop-filter:blur(${bl}px)}`;
    }
    if (l.dichte === 'kompakt') c += `.top{margin-bottom:10px!important}form{margin:0 0 12px!important}#q{height:42px!important}.c{padding:14px 16px!important;border-radius:16px!important}.main{gap:10px!important}.heute h2{font-size:24px!important;margin:6px 0!important}.icons{margin:14px 0 4px!important}.ic div{width:42px!important;height:42px!important}.band{padding:14px 30px!important}.band blockquote{font-size:17px!important}.card{padding:12px 14px;margin-bottom:10px}`;
    if (l.dichte === 'luftig') c += `.top{margin-bottom:34px!important}form{margin:0 0 34px!important}#q{height:58px!important}.c{padding:30px 32px!important;border-radius:26px!important}.main{gap:28px!important}.icons{margin:40px 0 10px!important}.ic{width:88px!important}.ic div{width:58px!important;height:58px!important}.card{padding:22px 24px;margin-bottom:20px}`;
    if (l.illu !== false) c += `.leer,.empty{text-align:center}.leer::before,.empty::before{content:"";display:block;width:200px;height:128px;margin:8px auto 6px;background:url("illu.svg") no-repeat center/contain;opacity:.95}`;
    return c;
  }
  function applyTheme() {
    let st = document.getElementById('lumenTheme');
    if (!st) { st = document.createElement('style'); st.id = 'lumenTheme'; (document.head || document.documentElement).append(st); }
    const c = themeCss(look); if (st.textContent !== c) st.textContent = c;
  }
  // Stil «Ruhig» (Wahl 17.12.): flach, Papier, Tinte und Weinrot, ohne Verläufe und Schimmer
  function applyStil() {
    let ln = document.getElementById('lumenRuhig');
    if (look.stil === 'ruhig') {
      if (!ln) { ln = document.createElement('link'); ln.id = 'lumenRuhig'; ln.rel = 'stylesheet'; ln.href = 'ruhig.css'; }
      const head = document.head || document.documentElement; if (head.lastElementChild !== ln) head.append(ln);
    } else if (ln) ln.remove();
    document.documentElement.classList.toggle('ruhig', look.stil === 'ruhig');
  }
  function apply() {
    if (!look) return;
    const h = document.documentElement;
    applyStil();
    const glaube = look.modus === 'glaube', vorher = h.classList.contains('modus-glaube');
    h.classList.toggle('modus-glaube', glaube);
    if (glaube !== vorher && window.lumenModus) try { window.lumenModus(); } catch {}
    // Ausrichtung (Wahl 17.12.): katholisch (Standard), christlich (nur Bibel, ohne Heilige) oder ohne Konfession
    const ar = ['christlich', 'ohne'].includes(look.ausrichtung) ? look.ausrichtung : 'katholisch', arVorher = window.lumenAusrichtung;
    for (const k of ['katholisch', 'christlich', 'ohne']) h.classList.toggle('ar-' + k, k === ar);
    window.lumenAusrichtung = ar;
    if (ar !== arVorher) document.dispatchEvent(new CustomEvent('lumen-ausrichtung', { detail: ar }));
    if (page !== 'browser.html' && page !== 'seitenleiste.html') applyTheme();
    h.classList.toggle('abend', evening(look));
    h.classList.toggle('anim', look.anim !== false && !matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (page !== 'browser.html' && page !== 'seitenleiste.html') h.style.zoom = String(ZOOM[look.schrift] || 1);
    if (page === 'start.html') {
      window.lumenName = look.anzeigeName || ''; if (window.lumenGruss) window.lumenGruss(window.lumenName);
      window.lumenPatron = look.patron || ''; window.lumenNovene = look.novene || null; if (window.lumenPatronFest) window.lumenPatronFest(window.lumenPatron);
      window.lumenUhrArt = look.uhr || 'digital'; window.lumenUhrSek = !!look.sekunden; if (window.lumenUhr) window.lumenUhr();
      document.body && document.body.classList.toggle('bild', !!look.bild);
      document.body && document.body.classList.toggle('bildklar', !!look.bild && !!look.bildKlar);
      if (document.body) document.body.style.setProperty('--bild', look.bild ? `url("bilder/${look.bild}.jpg")` : 'none');
    }
  }
  const load = () => api.look('get').then(l => { look = l; apply(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
  load();
  if (api.on) api.on('look-changed', l => { look = l; apply(); });
  else if (api.onChange) api.onChange(l => { look = l; apply(); });
  setInterval(apply, 60000);
})();
