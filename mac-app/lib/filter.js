// Adressfilter: Sperrlisten, Stichwörter, eigene Listen und SafeSearch – alles lokal.
const fs = require('fs');
const path = require('path');

const KEYWORDS = /(porn|hentai|xxx|nsfw|xvideo|xhamster|redtube|youporn|camgirl|livejasmin|chaturbate|stripchat|bongacams|erotik|erotic|fetish|bdsm|onlyfans|fansly|seitensprung|sexkontakt|sexdate|swinger|escort)/i;

// Adressen von Hilfeangeboten enthalten oft «porn», meinen aber das Gegenteil (pornofrei.ch, stoppornography.org, freivonporn.de).
// Bekannte Pornoseiten bleiben trotzdem gesperrt, weil die Sperrlisten danach noch geprüft werden.
const HILFE_ADRESSE = /^(porno?-?frei|freivonporn|frei-von-porn|i?stop-?porn(?:ography)?|quit-?porn|nofap|pornosucht(?:-?hilfe)?|pornografiesucht|sexsucht(?:-?hilfe)?|porn-?addiction-?help|pornrecovery)$/i;
const hilfeAdresse = host => HILFE_ADRESSE.test(host.split('.').slice(-2)[0] || '');
let base = null, extended = null;
function loadList(file) {
  return new Set(fs.readFileSync(file, 'utf8').split('\n').map(s => s.trim()).filter(Boolean));
}
function lists(dataDir, wantExtended) {
  if (!base) base = loadList(path.join(dataDir, 'domains.txt'));
  if (wantExtended && !extended) extended = loadList(path.join(dataDir, 'domains_extended.txt'));
  return wantExtended ? [base, extended] : [base];
}

function inSet(host, set) {
  const parts = host.split('.');
  for (let i = 0; i < parts.length - 1; i++) if (set.has(parts.slice(i).join('.'))) return true;
  return false;
}
function inList(host, arr) { return arr.some(d => host === d || host.endsWith('.' + d)); }

// Rückgabe: 'allow' | 'block' | { redirect: url }
function check(urlStr, s, dataDir) {
  let u;
  try { u = new URL(urlStr); } catch { return 'allow'; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return 'allow';
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  if (!s.enabled) return 'allow';
  if (inList(host, s.allowlist)) return 'allow';
  if (inList(host, s.blocklist)) return 'block';
  if (s.blockKeywords && KEYWORDS.test(host) && !hilfeAdresse(host)) return 'block';
  if (s.blockDomains && lists(dataDir, s.blockExtended).some(set => inSet(host, set))) return 'block';
  if (s.safeSearch) {
    const r = safeSearch(u, host);
    if (r) return { redirect: r };
  }
  return 'allow';
}

function setParam(u, k, v) {
  if (u.searchParams.get(k) === v) return null;
  u.searchParams.set(k, v);
  return u.toString();
}
function safeSearch(u, host) {
  if (/^google\.[a-z.]+$/.test(host) && /^\/(search|images)/.test(u.pathname)) return setParam(u, 'safe', 'active');
  if (host === 'bing.com' && /search/.test(u.pathname)) return setParam(u, 'adlt', 'strict');
  if ((host === 'duckduckgo.com' || host === 'html.duckduckgo.com') && u.searchParams.has('q')) return setParam(u, 'kp', '1');
  if (host === 'search.yahoo.com' && u.searchParams.has('p')) return setParam(u, 'vm', 'r');
  if (host === 'ecosia.org' && u.searchParams.has('q')) return setParam(u, 'safesearch', 'strict');
  return null;
}

const YT = /(^|\.)(youtube\.com|youtube-nocookie\.com|youtubei\.googleapis\.com|youtube\.googleapis\.com)$/;
function needsYouTubeRestrict(urlStr) {
  try { return YT.test(new URL(urlStr).hostname); } catch { return false; }
}

module.exports = { check, needsYouTubeRestrict };
