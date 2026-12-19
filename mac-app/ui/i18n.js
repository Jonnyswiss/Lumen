// Lumen in vier Sprachen (Deutsch, Français, Italiano, English).
// Die Lumen-Seiten sind auf Deutsch geschrieben. sprache.js (von main.js geliefert) setzt LUMEN_LANG und das
// Wörterbuch LUMEN_T (deutscher Text → Übersetzung). Dieses Skript übersetzt Texte, Titel und Platzhalter,
// auch alles, was die Seiten später selbst einfügen. Zahlen in Texten werden mitgenommen («Noch 5 Minuten»).
// Grössere Inhalte (Heilige, Patrone, Bibel …) liefert main.js als eigene Dateien je Sprache (z. B. heilige.fr.js).
(function () {
  'use strict';
  const L = window.LUMEN_LANG || 'de';
  const T = window.LUMEN_T || {};
  const LOCALES = { de: 'de-CH', fr: 'fr-CH', it: 'it-CH', en: 'en-GB' };
  window.LUMEN_LOCALE = LOCALES[L] || 'de-CH';
  window.LUMEN_BIBEL = ({ de: 'Allioli', fr: 'Crampon', it: 'Martini', en: 'Douay-Rheims' })[L] || 'Allioli';
  const de = document.documentElement;
  if (de) de.lang = L;
  const sammeln = window.LUMEN_SAMMELN; // nur für das Werkzeug, das Texte zum Übersetzen sammelt
  if (L === 'de' && !sammeln) { window.t = s => s; return; }

  const norm = s => String(s).replace(/\s+/g, ' ').trim();
  const NUM = /\d+(?:[.,'’:]\d+)*/g;
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const muster = [];
  for (const k in T) if (/\{\d\}/.test(k)) muster.push([new RegExp('^' + esc(k).replace(/\\\{(\d)\\\}/g, '(.*?)') + '$'), T[k]]);

  function such(k) {
    if (!k || !/\p{L}/u.test(k)) return undefined;
    if (sammeln) sammeln(k);
    let v = T[k];
    if (v !== undefined) return v;
    v = stelle(k); if (v !== undefined) return v;
    const zahlen = [];
    const kn = k.replace(NUM, m => { zahlen.push(m); return '#'; });
    if (zahlen.length && T[kn] !== undefined) { let i = 0; return T[kn].replace(/#/g, () => zahlen[i++] ?? '#'); }
    for (const [re, val] of muster) {
      const m = re.exec(k);
      if (m) return val.replace(/\{(\d)\}/g, (_, i) => { const x = m[+i + 1]; const y = such(norm(x)); return y === undefined ? x : y; });
    }
    return undefined;
  }
  // Bibelstellen («Joh 8,12», «1 Kor 10,13 (Allioli)») mit den Abkürzungen der Sprache schreiben
  const BIB = T.__bibel || null;
  const STELLE = /^(\d )?([A-ZÄÖÜ][a-zäöü]{0,5})\.? (\d+)((?:,\d+(?:[-–]\d+)?(?:\.\d+(?:[-–]\d+)?)*)?(?:[-–]\d+(?:,\d+)?)?)(\s*\((?:Allioli|Vulgata|Crampon|Martini|Douay-Rheims)\))?$/;
  function stelle(k) {
    if (!BIB) return undefined;
    const m = STELLE.exec(k); if (!m) return undefined;
    const ab = BIB[(m[1] || '') + m[2]]; if (!ab) return undefined;
    let rest = m[4] || '';
    if (L === 'en') rest = rest.replace(/^,/, ':').replace(/\./g, ',');
    return ab + ' ' + m[3] + rest;
  }
  window.lumenStelle = s => stelle(norm(s)) || s;
  // Übersetzt einen Text; behält Leerraum am Anfang und Ende.
  function t(s) {
    if (s == null) return s;
    s = String(s);
    const v = such(norm(s));
    if (v === undefined) return s;
    return s.match(/^\s*/)[0] + v + s.match(/\s*$/)[0];
  }
  window.t = t;

  const AUS = /^(SCRIPT|STYLE|TEXTAREA|CODE|PRE|NOSCRIPT)$/;
  const INLINE = /^(B|STRONG|I|EM|A|SPAN|SMALL|BR|U|SUP|SUB|KBD|MARK|Q|ABBR|WBR)$/;
  const ATTR = ['title', 'placeholder', 'aria-label', 'alt', 'data-tip', 'data-titel', 'label'];
  const fertig = new WeakMap(); // Knoten → zuletzt gesetzter Text (nicht doppelt übersetzen)

  const frei = el => el.nodeType === 1 && !AUS.test(el.nodeName) && !el.isContentEditable && el.getAttribute('translate') !== 'no' && !(el.classList && el.classList.contains('notranslate'));
  // Element mit Text und nur einfachen Auszeichnungen (<b>, <a> …) als Ganzes übersetzen, damit Sätze zusammenbleiben
  function gemischt(el) {
    let text = false, elem = false;
    for (const c of el.childNodes) {
      if (c.nodeType === 3) { if (/\p{L}/u.test(c.nodeValue)) text = true; }
      else if (c.nodeType === 1) {
        if (!INLINE.test(c.nodeName) || c.id || c.hasAttribute('onclick') || c.hasAttribute('data-i')) return false;
        for (const d of c.querySelectorAll('*')) if (!INLINE.test(d.nodeName) || d.id || d.hasAttribute('data-i')) return false;
        elem = true;
      }
    }
    return text && elem;
  }
  function textKnoten(n) {
    const p = n.parentNode;
    if (!p || (p.nodeType === 1 && !frei(p))) return;
    if (fertig.get(n) === n.nodeValue) return;
    const v = t(n.nodeValue);
    if (v !== n.nodeValue) n.nodeValue = v;
    fertig.set(n, n.nodeValue);
  }
  function attribute(el) {
    for (const a of ATTR) {
      const v = el.getAttribute(a);
      if (!v) continue;
      const k = '\u0001' + a;
      if (el[k] === v) continue;
      const n = t(v);
      if (n !== v) el.setAttribute(a, n);
      el[k] = n;
    }
    if (el.nodeName === 'INPUT' && /^(button|submit|reset)$/.test(el.type) && el.value && el.__lumenVal !== el.value) { el.value = t(el.value); el.__lumenVal = el.value; }
  }
  function lauf(node) {
    if (node.nodeType === 3) return textKnoten(node);
    if (node.nodeType !== 1 && node.nodeType !== 9 && node.nodeType !== 11) return;
    if (node.nodeType === 1) {
      if (!frei(node)) return;
      attribute(node);
      if (gemischt(node)) {
        const k = norm(node.innerHTML);
        if (fertig.get(node) === k) return;
        const v = such(k);
        if (v !== undefined) { node.innerHTML = v; fertig.set(node, norm(node.innerHTML)); for (const c of node.childNodes) if (c.nodeType === 3) fertig.set(c, c.nodeValue); return; }
        if (sammeln) return;
      }
    }
    for (const c of node.childNodes) lauf(c);
  }
  window.lumenUebersetzen = lauf;

  // Meldungen der Seiten
  for (const f of ['alert', 'confirm', 'prompt']) {
    const o = window[f];
    if (typeof o === 'function') window[f] = function (msg, ...rest) { return o.call(window, t(msg), ...rest); };
  }

  let beob = null;
  const start = () => {
    if (beob) return;
    lauf(document.documentElement);
    beob = new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === 'characterData') textKnoten(m.target);
        else if (m.type === 'attributes') { if (m.target.nodeType === 1 && frei(m.target)) attribute(m.target); }
        else {
          // Elternteil neu prüfen, falls jetzt ein ganzer Satz mit Auszeichnung dasteht
          if (m.target.nodeType === 1 && m.addedNodes.length && frei(m.target) && gemischt(m.target)) { lauf(m.target); continue; }
          for (const n of m.addedNodes) lauf(n);
        }
      }
    });
    beob.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR.concat('value') });
  };
  // Bis die Seite übersetzt ist, kurz verbergen, damit kein Deutsch aufblitzt
  let hülle = null;
  if (!sammeln && document.head) { hülle = document.createElement('style'); hülle.textContent = 'html{visibility:hidden!important}'; document.head.appendChild(hülle); }
  const los = () => { try { start(); } finally { if (hülle) { hülle.remove(); hülle = null; } } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', los); else los();
})();
