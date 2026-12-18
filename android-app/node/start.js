// Start von Lumen auf Android: Node läuft im App-Prozess (nodejs-mobile) und führt die Mac-App aus.
// Aufruf: node start.js <port> <geheimwort> <daten-ordner> <version> <schlüssel>
'use strict';
const path = require('path');
const Module = require('module');
const [port, token, userData, version, safeKey] = process.argv.slice(2);
process.env.LUMEN_USERDATA = userData;
process.env.LUMEN_VERSION = version;
process.env.LUMEN_SAFE_KEY = safeKey || '';
process.env.LUMEN_MAC = path.join(__dirname, 'mac');
process.env.LUMEN_ANDROID = '1';
process.env.TMPDIR = path.join(userData, '..', '..', 'cache', 'tmp'); // Android hat kein /tmp
try { require('fs').mkdirSync(process.env.TMPDIR, { recursive: true }); } catch {}
require('os').tmpdir = () => process.env.TMPDIR;
process.argv.length = 2; // Geheimnisse nicht im Prozess herumliegen lassen
Object.defineProperty(process, 'platform', { value: 'android' });

// nodejs-mobile hat keine ICU-Daten: Unicode-Klassen (\p{L}) in new RegExp(...) umschreiben,
// Datumstexte und Unicode-Zerlegung selbst nachbilden (Regex-Literale schreibt werkzeuge/regex.js beim Bau um)
(function ohneIcu() {
  let ok = true; try { new RegExp('\\p{L}', 'u'); } catch { ok = false; }
  if (!ok || process.env.LUMEN_OHNE_ICU) {
    const umschreiben = require('regexpu-core');
    const Orig = RegExp, cache = new Map();
    const Neu = function RegExp(p, f) {
      if (typeof p === 'string' && /\\[pP]\{/.test(p)) {
        const k = p + '/' + (f || '');
        if (!cache.has(k)) { try { cache.set(k, umschreiben(p, f || 'u', { unicodePropertyEscapes: 'transform', unicodeFlag: (f || '').includes('u') ? undefined : 'transform' })); } catch { cache.set(k, p); } }
        p = cache.get(k);
      }
      return new.target ? Reflect.construct(Orig, [p, f], new.target === Neu ? Orig : new.target) : Orig(p, f);
    };
    Object.setPrototypeOf(Neu, Orig); Neu.prototype = Orig.prototype;
    Object.defineProperty(Orig.prototype, 'constructor', { value: Neu, writable: true, configurable: true });
    global.RegExp = Neu;
  }
  if (typeof Intl === 'undefined' || !Intl.DateTimeFormat || new Date(2020, 0, 5).toLocaleDateString('de-CH', { month: 'long' }) !== 'Januar') {
    const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
    const TAGE = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
    const z = n => String(n).padStart(2, '0');
    Date.prototype.toLocaleDateString = function (loc, o) {
      if (String(loc || '').startsWith('sv')) return `${this.getFullYear()}-${z(this.getMonth() + 1)}-${z(this.getDate())}`;
      o = o || {};
      const t = [];
      if (o.weekday) t.push(TAGE[this.getDay()] + ',');
      if (o.month === 'long' || o.month === 'short') { t.push(this.getDate() + '.'); t.push(o.month === 'short' ? MONATE[this.getMonth()].slice(0, 3) : MONATE[this.getMonth()]); if (o.year) t.push(String(this.getFullYear())); return t.join(' '); }
      return `${this.getDate()}.${this.getMonth() + 1}.${this.getFullYear()}`;
    };
    Date.prototype.toLocaleTimeString = function () { return `${z(this.getHours())}:${z(this.getMinutes())}`; };
    Date.prototype.toLocaleString = function (l, o) { return this.toLocaleDateString(l, o) + ', ' + this.toLocaleTimeString(); };
  }
  if ('é'.normalize('NFD').length === 1) {
    const ZER = { 'à': 'a\u0300', 'á': 'a\u0301', 'â': 'a\u0302', 'ã': 'a\u0303', 'ä': 'a\u0308', 'å': 'a\u030a', 'ç': 'c\u0327', 'è': 'e\u0300', 'é': 'e\u0301', 'ê': 'e\u0302', 'ë': 'e\u0308', 'ì': 'i\u0300', 'í': 'i\u0301', 'î': 'i\u0302', 'ï': 'i\u0308', 'ñ': 'n\u0303', 'ò': 'o\u0300', 'ó': 'o\u0301', 'ô': 'o\u0302', 'õ': 'o\u0303', 'ö': 'o\u0308', 'ù': 'u\u0300', 'ú': 'u\u0301', 'û': 'u\u0302', 'ü': 'u\u0308', 'ý': 'y\u0301', 'ÿ': 'y\u0308' };
    const orig = String.prototype.normalize;
    String.prototype.normalize = function (f) {
      const s = String(this);
      if (f === 'NFD' || f === 'NFKD') return s.replace(/[\u00c0-\u00ff]/g, c => { const l = c.toLowerCase(), d = ZER[l]; return d ? (c === l ? d : d[0].toUpperCase() + d.slice(1)) : c; });
      try { return orig.call(s, f); } catch { return s; }
    };
  }
})();

const bridge = require('./bridge');
const electron = require('./electron-android');
const orig = Module._load;
Module._load = function (req, parent, isMain) {
  if (req === 'electron') return electron;
  return orig.call(this, req, parent, isMain);
};
process.on('uncaughtException', e => console.log('[lumen] Fehler:', e && e.stack || e));
process.on('unhandledRejection', e => console.log('[lumen] Fehler (Promise):', e && e.stack || e));
bridge.verbinden(port, token);
require('./mac/main.js');
