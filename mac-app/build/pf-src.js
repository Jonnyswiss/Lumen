// Mein Profil auf Webseiten: Adresse und Zahlungsangaben mit einem Tipp einfüllen.
// Adresse direkt, Zahlungsangaben erst nach Bestätigung (Touch ID oder Rückfrage). Die Kartenprüfnummer speichert Lumen nie.
const { ipcRenderer } = require('electron');
const lt = require('./lt.js');
const call = (cmd, arg) => ipcRenderer.invoke('pf', cmd, arg).catch(() => null);
const CSS = `:host{all:initial}
.chip{position:absolute;z-index:2147483646;display:flex;align-items:center;gap:6px;padding:5px 10px;border-radius:14px;background:#26304f;color:#fff;font:600 12px -apple-system,BlinkMacSystemFont,Helvetica,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer;border:0;white-space:nowrap}
.chip:hover{background:#34416b}`;
// Feldart erkennen: zuerst autocomplete, dann Name, ID, Platzhalter und Beschriftung
const ARTEN = [
  ['cc-csc', /cvc|cvv|csc|pr(ü|ue)fnummer|security.?code|sicherheitscode/i],
  ['cc-number', /card.?num|kartennummer|cc.?num|credit.?card|kreditkarte(n)?nummer|^cardnumber$/i],
  ['cc-name', /card.?holder|karteninhaber|name.?on.?card|name auf der karte|cc.?name/i],
  ['cc-exp-month', /exp.*(month|monat|mm\b)|ablauf.*monat|cc.?month/i],
  ['cc-exp-year', /exp.*(year|jahr|yy)|ablauf.*jahr|cc.?year/i],
  ['cc-exp', /expir|ablauf|g(ü|ue)ltig bis|valid.?thru|mm\s*\/\s*(yy|jj)/i],
  ['iban', /iban/i],
  ['kontoinhaber', /kontoinhaber|account.?holder/i],
  ['email', /e-?mail/i],
  ['tel', /tel|phone|mobil|handy|natel/i],
  ['given-name', /vorname|first.?name|fname|given/i],
  ['family-name', /nachname|last.?name|lname|surname|family.?name|familienname/i],
  ['postal-code', /plz|zip|postal|postleitzahl/i],
  ['address-line2', /zusatz|address.?2|line.?2|adresszusatz|c\/o/i],
  ['street-address', /stra(ss|ß)e|street|address.?1|line.?1|adresse|address/i],
  ['address-level2', /\bort\b|city|stadt|town|wohnort|locality|^ort/i],
  ['country', /\bland\b|country/i],
  ['name', /^(name|full.?name|vollst(ä|ae)ndiger name|ihr name)$/i]
];
const AC = { 'given-name': 'given-name', 'family-name': 'family-name', name: 'name', email: 'email', tel: 'tel', 'tel-national': 'tel', 'street-address': 'street-address', 'address-line1': 'street-address', 'address-line2': 'address-line2', 'postal-code': 'postal-code', 'address-level2': 'address-level2', country: 'country', 'country-name': 'country', 'cc-name': 'cc-name', 'cc-number': 'cc-number', 'cc-exp': 'cc-exp', 'cc-exp-month': 'cc-exp-month', 'cc-exp-year': 'cc-exp-year', 'cc-csc': 'cc-csc' };
const ZAHLUNG = ['cc-number', 'cc-name', 'cc-exp', 'cc-exp-month', 'cc-exp-year', 'iban', 'kontoinhaber'];
function label(el) {
  let t = '';
  if (el.id) { try { const l = document.querySelector('label[for="' + CSS_escape(el.id) + '"]'); if (l) t += ' ' + l.textContent; } catch {} }
  const p = el.closest('label'); if (p) t += ' ' + p.textContent;
  return t.slice(0, 120);
}
const CSS_escape = s => (window.CSS && CSS.escape ? CSS.escape(s) : s.replace(/"/g, '\\"'));
function art(el) {
  if (!el || !/^(INPUT|SELECT)$/.test(el.tagName)) return null;
  if (el.tagName === 'INPUT' && !/^(text|email|tel|number|search|)$/.test(el.type)) return null;
  const ac = String(el.autocomplete || '').toLowerCase().split(/\s+/).pop();
  if (AC[ac]) return AC[ac];
  if (el.type === 'email') return 'email';
  if (el.type === 'tel') return 'tel';
  const t = [el.name, el.id, el.placeholder, el.getAttribute('aria-label'), label(el)].filter(Boolean).join(' ');
  if (/such|search|suche|captcha|code|gutschein|coupon|passw/i.test(t) && !/postal|plz|zip/i.test(t)) return null;
  for (const [a, re] of ARTEN) if (re.test(t)) return a;
  return null;
}
const visible = el => { const r = el.getBoundingClientRect(); return r.width > 20 && r.height > 8 && getComputedStyle(el).visibility !== 'hidden'; };
function setVal(el, v) {
  if (v == null || v === '') return;
  if (el.tagName === 'SELECT') {
    const s = String(v).toLowerCase();
    const o = [...el.options].find(o => o.value.toLowerCase() === s || o.textContent.trim().toLowerCase() === s) || [...el.options].find(o => o.textContent.trim().toLowerCase().startsWith(s) || o.value.toLowerCase() === s.replace(/^0/, ''));
    if (!o) return; el.value = o.value;
  } else {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(v));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
  el.dispatchEvent(new Event('change', { bubbles: true }));
}
let root = null, chip = null, hat = null;
function ui() {
  if (root) return root;
  const h = document.createElement('lumen-pf'); h.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;z-index:2147483647';
  root = h.attachShadow({ mode: 'closed' }); const st = document.createElement('style'); st.textContent = CSS; root.append(st);
  document.documentElement.append(h); return root;
}
function felder(scope) { return [...(scope || document).querySelectorAll('input,select')].filter(visible).map(el => [el, art(el)]).filter(([, a]) => a && a !== 'cc-csc'); }
async function ausfuellen(el, zahlung) {
  const scope = el.form || document;
  const f = felder(scope).filter(([x, a]) => zahlung ? ZAHLUNG.includes(a) : !ZAHLUNG.includes(a));
  const d = await call(zahlung ? 'zahlung' : 'adresse');
  if (!d) return;
  for (const [x, a] of f) {
    if (x.value && x !== el) continue; // schon Ausgefülltes nicht überschreiben
    let v = d[a];
    if (a === 'name') v = [d['given-name'], d['family-name']].filter(Boolean).join(' ');
    if (a === 'cc-exp' && d['cc-exp-month']) v = d['cc-exp-month'] + '/' + String(d['cc-exp-year'] || '').slice(-2);
    if (a === 'cc-exp-year' && x.tagName === 'SELECT' && v && String(v).length === 2) v = '20' + v;
    setVal(x, v);
  }
  if (chip) { chip.remove(); chip = null; }
}
async function zeigen(el) {
  const a = art(el); if (!a || a === 'cc-csc') return;
  if (hat === null) hat = (await call('hat')) || {};
  const zahlung = ZAHLUNG.includes(a);
  if (zahlung ? !hat.zahlung : !hat.adresse) return;
  const r = ui(); if (chip) chip.remove();
  chip = document.createElement('button'); chip.className = 'chip';
  chip.textContent = lt(zahlung ? '💳 Zahlungsangaben einfüllen' : '👤 Mit meinem Profil ausfüllen');
  chip.onmousedown = ev => { ev.preventDefault(); ev.stopPropagation(); ausfuellen(el, zahlung); };
  r.append(chip);
  const rc = el.getBoundingClientRect();
  chip.style.left = Math.max(4, rc.left + scrollX) + 'px'; chip.style.top = (rc.bottom + scrollY + 4) + 'px';
}
if (/^https:$/.test(location.protocol)) {
  document.addEventListener('focusin', e => { zeigen(e.target); }, true);
  document.addEventListener('focusout', () => setTimeout(() => { if (chip && !(document.activeElement && art(document.activeElement))) { chip.remove(); chip = null; } }, 200), true);
}
