// Darstellung für alle Lumen-Seiten: Abendmodus (Kerzenlicht), Schriftgrösse, sanfte Animationen, Hintergrundbild der Startseite
(function () {
  // Barrierefreiheit (19.12.): gemeinsame Hilfe für Tastatur und VoiceOver auf jeder Seite
  if (!window.__lumenA11y && !document.getElementById('lumenA11y')) { const sc = document.createElement('script'); sc.id = 'lumenA11y'; sc.src = 'a11y.js'; (document.head || document.documentElement).append(sc); }
  const api = window.lumen && window.lumen.look ? window.lumen : window.lumenLook;
  if (!api) return;
  const page = location.pathname.split('/').pop();
  const ZOOM = { normal: 1, gross: 1.12, sehrgross: 1.25, riesig: 1.5, maximal: 1.75 };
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

  // ---------- Grundfarbe (Wahl 18.12.): Creme (wie bisher), Weiss, Dunkel oder «Wie der Mac» ----------
  // Statt jede Seite einzeln umzufärben, liest Lumen die Farben aller eigenen Stilregeln und rechnet sie um.
  const dunkelMq = matchMedia('(prefers-color-scheme: dark)');
  function grundfarbe(l) { const t = l && l.thema; if (t === 'system') return dunkelMq.matches ? 'dunkel' : 'creme'; return ['weiss', 'dunkel'].includes(t) ? t : 'creme'; }
  const rgbHsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0; if (mx !== mn) { const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; } return [h, s, l]; };
  const hslRgb = (h, s, l) => { if (!s) return [l, l, l].map(v => Math.round(v * 255)); const f = (p, q, t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }; const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q; return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)].map(v => Math.round(v * 255)); };
  const NAMEN = { white: [255, 255, 255], black: [0, 0, 0] };
  // art: 'bg' Flächen, 'fg' Schrift, 'bd' Linien
  // Hoher Kontrast (Barrierefreiheit, 19.12.): th endet auf «-k». Blasse Schrift und Linien werden kräftiger.
  function umfaerben(r, g, b, art, th) {
    if (th.endsWith('-k')) { const base = th.slice(0, -2), [x, y, z] = base === 'creme' ? [r, g, b] : umfaerbenGrund(r, g, b, art, base); return kontrastieren(x, y, z, art, base === 'dunkel'); }
    return umfaerbenGrund(r, g, b, art, th);
  }
  function kontrastieren(r, g, b, art, dunkel) {
    const [h, s, l] = rgbHsl(r, g, b), chroma = Math.max(r, g, b) - Math.min(r, g, b);
    if (art === 'fg') {
      if (dunkel) { if (l > .4) return chroma < 60 ? hslRgb(h, Math.min(s, .1), Math.max(l, .93)) : hslRgb(h, s, Math.max(l, .8)); return [r, g, b]; }
      if (l < .75) return chroma < 60 ? hslRgb(h, Math.min(s, .35), Math.min(l, .16)) : hslRgb(h, s, Math.min(l, .3));
      return [r, g, b];
    }
    if (art === 'bd') {
      if (dunkel) return l < .6 ? hslRgb(h, Math.min(s, .2), Math.max(l, .58)) : [r, g, b];
      return l > .35 ? hslRgb(h, Math.min(s, .25), Math.min(l, .45)) : [r, g, b];
    }
    return [r, g, b];
  }
  function umfaerbenGrund(r, g, b, art, th) {
    const [h, s, l] = rgbHsl(r, g, b), chroma = Math.max(r, g, b) - Math.min(r, g, b);
    if (th === 'weiss') {
      if (art === 'fg') { if (l < .3) return [17, 17, 17]; if (chroma < 40 && l < .65) return hslRgb(0, 0, Math.max(.3, l - .08)); return [r, g, b]; }
      if (chroma <= 36 && l > .78) { const n = art === 'bd' ? .84 + (l - .78) * .4 : .94 + (l - .78) * .28; return hslRgb(0, 0, Math.min(1, n)); }
      return [r, g, b];
    }
    // dunkel
    if (art === 'fg') { if (l < .6) { const nl = Math.min(.92, 1.02 - l * .62); return hslRgb(h, Math.min(s, chroma < 50 ? .12 : .7), Math.max(nl, chroma < 50 ? .72 : .66)); } return [r, g, b]; }
    if (art === 'bd') { if (l > .6) return hslRgb(h, Math.min(s, .18), .2 + (1 - l) * .25); return [r, g, b]; }
    if (l > .62) { const nl = .1 + (1 - l) * (chroma > 40 ? .55 : .3); return hslRgb(h, Math.min(s, chroma > 40 ? .35 : .12), Math.min(.3, nl)); }
    if (l < .3 && chroma < 70) return hslRgb(h, Math.min(s, .3), .33);
    return [r, g, b];
  }
  function farbenIn(text, art, th) {
    return text.replace(/#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[,/]\s*([\d.]+%?))?\s*\)|\b(white|black)\b/gi, (m, hex, R, G, B, A, nm) => {
      let r, g, b, a = 1;
      if (hex) { let x = hex; if (x.length <= 4) x = x.split('').map(c => c + c).join(''); r = parseInt(x.slice(0, 2), 16); g = parseInt(x.slice(2, 4), 16); b = parseInt(x.slice(4, 6), 16); if (x.length === 8) a = parseInt(x.slice(6, 8), 16) / 255; }
      else if (nm) { if (art !== 'bg' && art !== 'fg' && art !== 'bd') return m; [r, g, b] = NAMEN[nm.toLowerCase()]; }
      else { r = +R; g = +G; b = +B; if (A != null) a = A.endsWith('%') ? parseFloat(A) / 100 : +A; }
      const [x, y, z] = umfaerben(r, g, b, art, th);
      if (Math.abs(x - r) + Math.abs(y - g) + Math.abs(z - b) < 3) return m;
      return a < 1 ? `rgba(${x},${y},${z},${+a.toFixed(3)})` : `rgb(${x},${y},${z})`;
    });
  }
  const ARTEN = { 'color': 'fg', 'background': 'bg', 'background-color': 'bg', 'background-image': 'bg', 'border': 'bd', 'border-color': 'bd', 'border-top': 'bd', 'border-bottom': 'bd', 'border-left': 'bd', 'border-right': 'bd', 'border-top-color': 'bd', 'border-bottom-color': 'bd', 'border-left-color': 'bd', 'border-right-color': 'bd', 'outline': 'bd', 'outline-color': 'bd', 'caret-color': 'fg', 'fill': 'svg', 'stroke': 'svg', '-webkit-text-fill-color': 'fg', 'text-decoration-color': 'fg', 'column-rule-color': 'bd' };
  function deklarationen(st, th) {
    let out = '';
    for (let i = 0; i < st.length; i++) {
      const p = st[i]; let art = ARTEN[p];
      if (!art && !p.startsWith('--')) continue;
      let v = st.getPropertyValue(p);
      // Schriftfarbe als Fläche (z. B. dunkler Knopf mit var(--fg)): als Fläche umrechnen
      if ((art === 'bg' || art === 'bd') && /var\(--(fg|ink|text)\)/.test(v)) v = v.replace(/var\(--(fg|ink|text)\)/g, (m, k) => themaVars['--' + k] || m);
      if (!/#|rgb|white|black/i.test(v)) continue;
      if (!art) { if (/^--(acc|bad|rot)/.test(p)) continue; art = /^--(fg|mut|ink|text)/.test(p) ? 'fg' : /^--(bd|linie|line|border)/.test(p) ? 'bd' : 'bg'; }
      if (art === 'svg') { const m = v.match(/#([0-9a-f]{3,8})\b|rgba?\([^)]*\)/i); if (!m) continue; const c = document.createElement('i'); c.style.color = m[0]; const [r, g, b] = (c.style.color.match(/\d+/g) || [0, 0, 0]).map(Number); art = rgbHsl(r, g, b)[2] > .7 ? 'bg' : 'fg'; }
      const neu = farbenIn(v, art, th);
      if (neu !== v) out += `${p}:${neu}!important;`;
    }
    // Kurzschreibweisen mit Variablen (background:var(--fg)) liefern einzeln keinen Wert
    for (const p of ['background', 'border', 'border-color', 'background-color']) {
      const v = st.getPropertyValue(p); if (!v || !/var\(--(fg|ink|text)\)/.test(v)) continue;
      const ers = v.replace(/var\(--(fg|ink|text)\)/g, (m, k) => themaVars['--' + k] || m);
      const neu = farbenIn(ers, p.startsWith('border') ? 'bd' : 'bg', th);
      if (neu !== v) out += `${p}:${neu}!important;`;
    }
    return out;
  }
  function regeln(list, th) {
    let out = '';
    for (const r of list) {
      if (r.type === 1) { if (r.selectorText.includes('.tf-')) continue; const d = deklarationen(r.style, th); if (d) out += `${r.selectorText}{${d}}\n`; }
      else if (r.type === 4 && r.cssRules) { const inner = regeln(r.cssRules, th); if (inner) out += `@media ${r.conditionText || r.media.mediaText}{${inner}}\n`; }
    }
    return out;
  }
  let themaVars = {};
  let themaAktiv = 'creme', themaPlan = 0, themaMo = null;
  function themaCssBauen() {
    const th = themaAktiv; let css = '';
    themaVars = {};
    for (const sh of document.styleSheets) { if (sh.ownerNode && sh.ownerNode.id === 'lumenThema') continue; let rules; try { rules = sh.cssRules; } catch { continue; } for (const r of rules || []) if (r.type === 1 && /^:root$|^html$/.test(r.selectorText)) for (const k of ['--fg', '--ink', '--text']) { const x = r.style.getPropertyValue(k); if (x) themaVars[k] = x.trim(); } }
    for (const sh of document.styleSheets) {
      if (sh.ownerNode && sh.ownerNode.id === 'lumenThema') continue;
      let rules; try { rules = sh.cssRules; } catch { continue; }
      if (rules) css += regeln(rules, th);
    }
    if (th.startsWith('dunkel')) css = `:root{color-scheme:dark}html,body{background-color:#16181d}\n` + `input,textarea,select{background-color:#20232a;color:#ece7df}` + css + `img:not([src$=".svg"]){filter:none}input::placeholder,textarea::placeholder{color:#8a857c!important}`;
    else if (th.startsWith('weiss')) css = `html,body{background-color:#fff}\n` + css;
    if (th.endsWith('-k')) css += `input::placeholder,textarea::placeholder{color:${th.startsWith('dunkel') ? '#cfcac2' : '#4a4a4a'}!important}`;
    return css;
  }
  // Regeln und Elemente mit «tf-» (thema-fest) behalten ihre Farben, z. B. Vorschauen in der Darstellung
  // Farben, die eine Seite direkt am Element setzt: einzeln umrechnen und Original merken
  const inlineMerk = new WeakMap(), inlineEls = new Set();
  function inlineUmfaerben(root) {
    const th = themaAktiv;
    for (const el of root.querySelectorAll('[style]')) {
      if (el.closest('[class*="tf-"]')) continue; // Vorschauen mit festen Farben
      const st = el.style; let merk = inlineMerk.get(el);
      for (let i = 0; i < st.length; i++) {
        const p = st[i]; if (!ARTEN[p] && !p.startsWith('--')) continue;
        const v = st.getPropertyValue(p); if (!/#|rgb|white|black/i.test(v)) continue;
        if (merk && merk[p] && merk[p].set === v && merk[p].th === th) continue;
        const orig = merk && merk[p] && merk[p].set === v ? merk[p].orig : v;
        const tmp = document.createElement('i').style; tmp.setProperty(p, orig);
        const d = deklarationen(tmp, th); if (!d) continue;
        const neu = d.slice(d.indexOf(':') + 1).replace(/!important;$/, '');
        st.setProperty(p, neu, 'important');
        if (!merk) { merk = {}; inlineMerk.set(el, merk); inlineEls.add(new WeakRef(el)); }
        merk[p] = { orig, set: st.getPropertyValue(p), th };
      }
    }
  }
  function inlineZurueck() {
    for (const ref of inlineEls) { const el = ref.deref(); if (!el) continue; const merk = inlineMerk.get(el); if (!merk) continue; for (const p in merk) if (el.style.getPropertyValue(p) === merk[p].set) el.style.setProperty(p, merk[p].orig); inlineMerk.delete(el); }
    inlineEls.clear();
  }
  function themaJetzt() {
    themaPlan = 0;
    let st = document.getElementById('lumenThema');
    if (themaAktiv === 'creme') { if (st) st.remove(); inlineZurueck(); return; }
    const css = themaCssBauen();
    if (!st) { st = document.createElement('style'); st.id = 'lumenThema'; }
    const head = document.head || document.documentElement;
    if (head.lastElementChild !== st) head.append(st);
    if (st.textContent !== css) st.textContent = css;
    inlineUmfaerben(document);
  }
  let inlinePlan = 0;
  function inlineBald() { if (!inlinePlan) inlinePlan = requestAnimationFrame(() => { inlinePlan = 0; if (themaAktiv !== 'creme') inlineUmfaerben(document); }); }
  function themaBald() { if (!themaPlan) themaPlan = requestAnimationFrame(themaJetzt); }
  function applyThema() {
    const grund = grundfarbe(look), neu = grund + (look.kontrast ? '-k' : ''), vorher = themaAktiv;
    themaAktiv = neu;
    const h = document.documentElement;
    for (const k of ['creme', 'weiss', 'dunkel']) h.classList.toggle('th-' + k, k === grund);
    h.classList.toggle('kontrast', !!look.kontrast);
    if (neu !== vorher) inlineZurueck();
    themaBald();
    if (!themaMo && neu !== 'creme') {
      themaMo = new MutationObserver(ms => {
        if (themaAktiv === 'creme') return;
        for (const m of ms) {
          if (m.type === 'attributes') { if (/#|rgb|white|black/i.test(m.target.getAttribute('style') || '')) inlineBald(); continue; }
          for (const n of m.addedNodes) { if (n.nodeType !== 1 || n.id === 'lumenThema') continue; if (n.tagName === 'STYLE' || n.tagName === 'LINK') { themaBald(); if (n.tagName === 'LINK') n.addEventListener('load', themaBald, { once: true }); } else if (n.hasAttribute('style') || n.querySelector('[style],style')) { if (n.querySelector('style')) themaBald(); else inlineBald(); } }
          const sn = m.target && (m.target.nodeName === 'STYLE' ? m.target : m.target.parentNode); if (sn && sn.nodeName === 'STYLE' && sn.id !== 'lumenThema') { themaBald(); return; }
        }
      });
      themaMo.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style'] });
      addEventListener('load', themaBald);
    }
  }
  dunkelMq.addEventListener('change', () => { if (look && look.thema === 'system') applyThema(); });
  function apply() {
    if (!look) return;
    const h = document.documentElement;
    applyStil();
    applyThema();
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
