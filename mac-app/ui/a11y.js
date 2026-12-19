// Barrierefreiheit für alle Lumen-Seiten (19.12.): VoiceOver, nur Tastatur, grosse Schrift.
// Läuft nach jeder Änderung der Seite und ergänzt, was den Seiten selbst fehlt:
// - Klickbare Flächen (Kacheln, Tage, Zeilen) bekommen Tab-Fokus und reagieren auf Enter und Leertaste
// - Knöpfe nur mit Symbol bekommen einen Namen (aus dem Tooltip), Bilder ohne Text gelten als Schmuck
// - Gewählte Knöpfe in Umschaltern melden «ausgewählt», Fenster melden sich als Dialog und halten den Fokus
// - Meldungen («Gespeichert ✓») werden vorgelesen, der Fokus ist immer deutlich sichtbar
(function () {
  if (window.__lumenA11y) return; window.__lumenA11y = true;
  const NATIV = 'a[href],button,input,select,textarea,summary,label,option,iframe,video,audio,[contenteditable=""],[contenteditable="true"]';
  const BEDIENBAR = NATIV + ',[tabindex],[role=button],[role=link],[role=tab],[role=menuitem],[role=checkbox],[role=option],[role=switch]';
  const FOKUSBAR = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[contenteditable="true"],[contenteditable=""],summary';

  // ---------- Aussehen: Fokusrahmen, unsichtbarer Text für VoiceOver ----------
  const css = `
:focus-visible{outline:3px solid var(--acc,#a8781f)!important;outline-offset:2px!important;border-radius:6px}
input:focus-visible,textarea:focus-visible,select:focus-visible,[contenteditable]:focus-visible{outline-offset:0!important}
html.kontrast :focus-visible{outline:4px solid currentColor!important;outline-offset:3px!important;box-shadow:0 0 0 7px rgba(255,200,60,.55)!important}
html.th-dunkel :focus-visible{outline-color:#f1c56b!important}
.lumen-sr{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0 0 0 0)!important;white-space:nowrap!important;border:0!important}
html.kontrast a:not([class]){text-decoration:underline!important;text-underline-offset:2px}
html.kontrast button:not(.icon):not(.ic){border-width:2px!important}
@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important;scroll-behavior:auto!important}}`;
  function stil() {
    if (document.getElementById('lumenA11yCss')) return;
    const st = document.createElement('style'); st.id = 'lumenA11yCss'; st.textContent = css;
    (document.head || document.documentElement).append(st);
  }

  // ---------- Ansagen ----------
  let ansage = null;
  function ansagen(text) {
    if (!document.body) return;
    if (!ansage) { ansage = document.createElement('div'); ansage.id = 'lumenAnsage'; ansage.className = 'lumen-sr'; ansage.setAttribute('aria-live', 'polite'); ansage.setAttribute('role', 'status'); document.body.append(ansage); }
    ansage.textContent = ''; setTimeout(() => { ansage.textContent = text; }, 60);
  }
  window.lumenAnsagen = ansagen;

  // ---------- Namen ----------
  const text = el => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  function name(el) {
    if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')) return;
    const t = text(el);
    if (t && /[\p{L}\p{N}]/u.test(t)) return;
    const quelle = el.getAttribute('title') || el.dataset.tip || el.dataset.label || (el.querySelector('img[alt]') || {}).alt || (el.querySelector('svg title') || {}).textContent || '';
    if (quelle.trim()) el.setAttribute('aria-label', quelle.trim());
    else if (/^[×✕✖]$/.test(t)) el.setAttribute('aria-label', 'Schliessen');
    else if (t) el.setAttribute('aria-label', t);
  }
  function feldName(el) {
    if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.closest('label')) return;
    if (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) return;
    const vorher = el.previousElementSibling;
    const q = el.getAttribute('placeholder') || el.getAttribute('title') || (vorher && /^(fl|lbl|label)$/.test(vorher.className) ? text(vorher) : '');
    if (q) el.setAttribute('aria-label', q);
  }

  // ---------- Klickbare Flächen ohne echten Knopf ----------
  // Selektoren aller Stilregeln mit «cursor:pointer» (statt jedes Element einzeln auszumessen)
  let selCache = null, selBlaetter = 0;
  function zeigerSelektoren() {
    if (selCache !== null && selBlaetter === document.styleSheets.length) return selCache;
    const out = [];
    const lauf = rules => { for (const r of rules || []) { if (r.type === 1 && r.style.cursor === 'pointer') out.push(...r.selectorText.split(',').map(x => x.replace(/::?(hover|active|focus(-visible|-within)?|before|after)\b/g, '').trim()).filter(Boolean)); else if (r.cssRules) lauf(r.cssRules); } };
    for (const sh of document.styleSheets) { try { lauf(sh.cssRules); } catch {} }
    selBlaetter = document.styleSheets.length; selCache = [...new Set(out)].filter(x => { try { document.querySelector(x); return true; } catch { return false; } }).join(',');
    return selCache;
  }
  function klickbar(el) {
    if (el.matches(BEDIENBAR) || el.closest('[aria-hidden="true"],[inert]')) return false;
    if (el.parentElement && el.parentElement.closest(BEDIENBAR)) return false;
    if (el === document.body || el === document.documentElement) return false;
    const cs = getComputedStyle(el);
    const zeiger = cs.cursor === 'pointer' && !(el.parentElement && getComputedStyle(el.parentElement).cursor === 'pointer');
    if (!(zeiger || typeof el.onclick === 'function')) return false;
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    // enthält schon richtige Knöpfe: nicht verschachteln (kleine Schliessen-Knöpfe wie «×» zählen nicht)
    for (const k of el.querySelectorAll(BEDIENBAR)) if (text(k).length > 2 || k.matches('input,select,textarea,a[href]')) return false;
    return true;
  }
  function machKnopf(el) {
    el.tabIndex = 0;
    if (!el.getAttribute('role')) el.setAttribute('role', 'button');
    el.dataset.a11yKlick = 'auto';
    name(el);
  }
  // Später mit echten Knöpfen gefüllt (Klick wird nur weitergereicht): wieder zurücknehmen
  function pruefNochmal(el) {
    for (const k of el.querySelectorAll(BEDIENBAR)) if (text(k).length > 2 || k.matches('input,select,textarea,a[href]')) { el.removeAttribute('tabindex'); if (el.getAttribute('role') === 'button') el.removeAttribute('role'); delete el.dataset.a11yKlick; return; }
  }

  // ---------- Umschalter: gewählter Knopf ----------
  function umschalter(root) {
    for (const g of root.querySelectorAll('.seg,.segs,.tabs,.chips,.wahl')) {
      if (!g.getAttribute('role')) g.setAttribute('role', 'group');
      if (!g.getAttribute('aria-label') && !g.getAttribute('aria-labelledby')) {
        let v = g.previousElementSibling; while (v && !/^(H[1-4]|LABEL|DIV|P|B|STRONG)$/.test(v.tagName)) v = v.previousElementSibling;
        if (v && /^H[1-4]$|^LABEL$|^B$|^STRONG$/.test(v.tagName)) g.setAttribute('aria-label', text(v).slice(0, 60));
      }
      for (const b of g.querySelectorAll('button,[role=button]')) b.setAttribute('aria-pressed', String(b.classList.contains('on') || b.classList.contains('active') || b.classList.contains('sel')));
    }
  }

  // ---------- Dialoge ----------
  const DLG = '.modal,#dim,[role=dialog],.overlay,.dialog';
  const offen = new Set();
  let zuletzt = null;
  const sichtbar = el => { if (!el.isConnected || el.classList.contains('hidden') || el.hidden) return false; const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0; };
  function dialoge() {
    for (const d of document.querySelectorAll(DLG)) {
      const auf = sichtbar(d);
      if (auf && !offen.has(d)) {
        offen.add(d);
        if (!d.getAttribute('role')) d.setAttribute('role', 'dialog');
        d.setAttribute('aria-modal', 'true');
        if (!d.getAttribute('aria-label') && !d.getAttribute('aria-labelledby')) { const h = d.querySelector('h1,h2,h3'); if (h) { if (!h.id) h.id = 'dlg' + Math.random().toString(36).slice(2, 8); d.setAttribute('aria-labelledby', h.id); } }
        zuletzt = document.activeElement;
        if (!d.contains(document.activeElement)) setTimeout(() => { const f = [...d.querySelectorAll(FOKUSBAR)].find(sichtbar); (f || (d.tabIndex = -1, d)).focus({ preventScroll: false }); }, 30);
      } else if (!auf && offen.has(d)) {
        offen.delete(d);
        if (zuletzt && zuletzt.isConnected && !offen.size) try { zuletzt.focus(); } catch {}
      }
    }
  }
  const obersterDialog = () => [...offen].filter(sichtbar).pop();

  // ---------- Tastatur ----------
  document.addEventListener('keydown', e => {
    const el = e.target;
    if ((e.key === 'Enter' || e.key === ' ') && el && el.dataset && el.dataset.a11yKlick && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); el.click(); return; }
    const d = obersterDialog();
    if (e.key === 'Tab' && d) { // Fokus bleibt im offenen Fenster
      const f = [...d.querySelectorAll(FOKUSBAR)].filter(sichtbar); if (!f.length) return;
      const a = f[0], z = f[f.length - 1];
      if (!d.contains(document.activeElement)) { e.preventDefault(); a.focus(); }
      else if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  }, true);
  document.addEventListener('keydown', e => { // Esc schliesst ein Fenster, wenn die Seite es nicht selbst tut
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    setTimeout(() => {
      const d = obersterDialog(); if (!d) return;
      const zu = [...d.querySelectorAll('button,[role=button],a')].find(b => sichtbar(b) && (/\b(close|zu|x|schliessen)\b/i.test(b.className + ' ' + b.id) || /^(×|✕|✖|Schliessen|Abbrechen|Fertig|Zurück|Close|Cancel|Fermer|Annuler|Chiudi|Annulla)$/i.test(text(b) || b.getAttribute('aria-label') || '')));
      if (zu) zu.click();
    }, 0);
  });

  // ---------- Meldungen vorlesen ----------
  function meldungen(root) {
    for (const m of root.querySelectorAll('.msg,.toast,#toast,.hinweis-toast,.status-msg,#msg')) if (!m.getAttribute('aria-live')) { m.setAttribute('aria-live', 'polite'); m.setAttribute('role', m.classList.contains('err') ? 'alert' : 'status'); }
  }

  // ---------- Durchgang ----------
  function durchgang() {
    plan = 0;
    if (!document.body) return;
    stil();
    for (const el of document.querySelectorAll('button,a[href],[role=button],[role=link]')) name(el);
    for (const el of document.querySelectorAll('input:not([type=hidden]),textarea,select')) feldName(el);
    for (const img of document.querySelectorAll('img:not([alt])')) img.setAttribute('alt', img.getAttribute('title') || '');
    for (const svg of document.querySelectorAll('svg:not([aria-hidden]):not([role])')) if (svg.closest('button,a,[role=button]') || !svg.querySelector('title')) svg.setAttribute('aria-hidden', 'true');
    const kand = new Set(), sel = zeigerSelektoren();
    if (sel) try { for (const el of document.body.querySelectorAll(sel)) kand.add(el); } catch {}
    for (const el of document.body.querySelectorAll('[style*="pointer"]')) kand.add(el);
    for (const el of document.body.getElementsByTagName('*')) if (typeof el.onclick === 'function') kand.add(el);
    for (const el of kand) if (!el.dataset.a11yKlick && !(el instanceof SVGElement && el.closest('svg') !== el) && klickbar(el)) machKnopf(el);
    for (const el of document.querySelectorAll('[data-a11y-klick="auto"]')) pruefNochmal(el);
    for (const el of document.querySelectorAll('[data-a11y-klick]')) name(el);
    umschalter(document);
    meldungen(document);
    dialoge();
  }
  let plan = 0;
  const bald = () => { if (!plan) plan = setTimeout(durchgang, 250); };
  const mo = new MutationObserver(bald);
  function start() { durchgang(); mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
