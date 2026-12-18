// Schwierige Dienste und eigene Web-Apps (Wunsch 18.12.)
// Schutzregeln gelten überall in Lumen: im Browser-Tab genauso wie als eigene Web-App in der Seitenleiste.
// Stufen: offen (normaler Filter), schutz (nur das Nötige), freigabe (nur mit Passwort/Code, je 30 Minuten), zu (gesperrt).
// Die Vertrauensperson kann die Stufe je Dienst oder Web-App in den Einstellungen ändern (settings.dienstRegeln).

const STUFEN = ['offen', 'schutz', 'freigabe', 'zu'];
const RANG = { offen: 0, schutz: 1, freigabe: 2, zu: 3 };
const FREIGABE_MIN = 30;

const SPOTIFY_JS = `(() => { if (window.__lumenSpotify) return; window.__lumenSpotify = 1;
  // Lieder mit «E» (anstössiger Text) überspringen und in Listen ausblenden
  const E = '[aria-label="Explicit"],[aria-label="Explizit"],[title="Explicit"],[title="Explizit"]';
  const istE = el => !!(el && el.querySelector(E));
  const st = document.createElement('style');
  st.textContent = '[data-testid="tracklist-row"]:has([aria-label="Explicit"]),[data-testid="tracklist-row"]:has([aria-label="Explizit"]),[data-testid="tracklist-row"]:has([title="Explicit"]),[data-testid="tracklist-row"]:has([title="Explizit"]){display:none!important}';
  (document.head || document.documentElement).append(st);
  setInterval(() => {
    const now = document.querySelector('[data-testid="now-playing-widget"]');
    if (istE(now)) { const nx = document.querySelector('[data-testid="control-button-skip-forward"]'); if (nx) nx.click(); }
  }, 1500);
})()`;

const DIENSTE = [
  { id: 'instagram', name: 'Instagram', hosts: ['instagram.com'], stufe: 'schutz',
    text: 'Nur Nachrichten und Leute, denen du folgst. Entdecken, Reels und Suche bleiben zu.',
    zu: [/^\/explore(\/|$)/, /^\/reels?(\/|$)/], start: '/?variant=following',
    css: 'a[href^="/explore"],a[href^="/reels"],a[href^="/reel/"],a[href="#"]:has(svg[aria-label="Search"]),a[href="#"]:has(svg[aria-label="Suche"]),a[href="#"]:has(svg[aria-label="Suchen"]){display:none!important}' },
  { id: 'facebook', name: 'Facebook', hosts: ['facebook.com', 'fb.com'], stufe: 'schutz',
    text: 'Nur Nachrichten, Gruppen und Freunde. Watch, Reels und Gaming bleiben zu.',
    zu: [/^\/watch(\/|$)/, /^\/reels?(\/|$)/, /^\/reel\//, /^\/gaming(\/|$)/],
    css: 'a[href*="facebook.com/watch"],a[href^="/watch"],a[href*="/reel"],a[href^="/gaming"],a[href*="facebook.com/gaming"]{display:none!important}' },
  { id: 'x', name: 'X (Twitter)', hosts: ['x.com', 'twitter.com'], stufe: 'schutz',
    text: 'Nur Leute, denen du folgst. Entdecken und Trends bleiben zu. Bilder und Videos erst nach Prüfung.',
    zu: [/^\/explore(\/|$)/, /^\/i\/(trending|explore)/],
    css: 'a[href="/explore"],a[href^="/explore/"]{display:none!important}' },
  { id: 'threads', name: 'Threads', hosts: ['threads.net', 'threads.com'], stufe: 'schutz',
    text: 'Nur Leute, denen du folgst. Die Suche bleibt zu. Bilder und Videos erst nach Prüfung.',
    zu: [/^\/search(\/|$)/], css: 'a[href="/search"]{display:none!important}' },
  { id: 'reddit', name: 'Reddit', hosts: ['reddit.com'], stufe: 'schutz',
    text: 'Nur Foren, denen du folgst. «Beliebt» und «Alle» bleiben zu. Bilder und Videos erst nach Prüfung.',
    zu: [/^\/r\/(popular|all)(\/|$)/, /^\/explore(\/|$)/], css: 'a[href^="/r/popular"],a[href^="/r/all"],a[href^="/explore"]{display:none!important}' },
  { id: 'spotify', name: 'Spotify', hosts: ['spotify.com'], stufe: 'schutz',
    text: 'Lieder mit «E»-Zeichen (anstössiger Text) werden ausgeblendet und übersprungen.', js: SPOTIFY_JS },
  { id: 'microsoft', name: 'Microsoft 365', stufe: 'offen', text: 'Outlook, Word, Excel und Co. Läuft durch den Lumen-Filter wie Mail. Bing und MSN gehören nicht dazu.',
    hosts: ['microsoft.com', 'live.com', 'office.com', 'office.net', 'office365.com', 'microsoftonline.com', 'cloud.microsoft', 'sharepoint.com', 'onedrive.com', 'microsoft365.com', 'msauth.net', 'msftauth.net', 'live.net', 'outlook.com', 'onenote.com', 'onenote.net', 'skype.com', 'svc.ms', 'officeapps.live.com'] },
  { id: 'tiktok', name: 'TikTok', hosts: ['tiktok.com'], stufe: 'freigabe',
    text: 'TikTok zeigt endlos neue Videos, die du nicht ausgesucht hast. Es öffnet sich nur mit Freigabe deiner Vertrauensperson, jeweils für 30 Minuten.' },
  { id: 'snapchat', name: 'Snapchat', hosts: ['snapchat.com'], stufe: 'freigabe',
    text: 'Snapchat öffnet sich nur mit Freigabe deiner Vertrauensperson, jeweils für 30 Minuten.' }
];

// Gängige Web-Apps zum Hinzufügen (für dich unter «Alle Werkzeuge», für die Vertrauensperson in den Einstellungen)
const MSICON = n => `https://res.cdn.office.net/files/fabric-cdn-prod_20230815.002/assets/brand-icons/product/png/${n}_48x1.png`;
const BELIEBT = [
  { k: 'instagram', name: 'Instagram', url: 'https://www.instagram.com/' },
  { k: 'facebook', name: 'Facebook', url: 'https://www.facebook.com/' },
  { k: 'fbmessenger', name: 'Messenger', url: 'https://www.messenger.com/' },
  { k: 'x', name: 'X', url: 'https://x.com/home' },
  { k: 'threads', name: 'Threads', url: 'https://www.threads.net/' },
  { k: 'reddit', name: 'Reddit', url: 'https://www.reddit.com/' },
  { k: 'linkedin', name: 'LinkedIn', url: 'https://www.linkedin.com/feed/' },
  { k: 'spotify', name: 'Spotify', url: 'https://open.spotify.com/' },
  { k: 'tiktok', name: 'TikTok', url: 'https://www.tiktok.com/' },
  { k: 'snapchat', name: 'Snapchat', url: 'https://www.snapchat.com/web' },
  { k: 'notion', name: 'Notion', url: 'https://www.notion.so/' },
  { k: 'gkalender', name: 'Google Kalender', url: 'https://calendar.google.com/' },
  { k: 'gdrive', name: 'Google Drive', url: 'https://drive.google.com/' },
  { k: 'duolingo', name: 'Duolingo', url: 'https://www.duolingo.com/learn' },
  { k: 'outlook', name: 'Outlook', url: 'https://outlook.office.com/mail/', gruppe: 'Microsoft 365', icons: [MSICON('outlook')] },
  { k: 'word', name: 'Word', url: 'https://www.office.com/launch/word', gruppe: 'Microsoft 365', icons: [MSICON('word')] },
  { k: 'excel', name: 'Excel', url: 'https://www.office.com/launch/excel', gruppe: 'Microsoft 365', icons: [MSICON('excel')] },
  { k: 'powerpoint', name: 'PowerPoint', url: 'https://www.office.com/launch/powerpoint', gruppe: 'Microsoft 365', icons: [MSICON('powerpoint')] },
  { k: 'onedrive', name: 'OneDrive', url: 'https://onedrive.live.com/', gruppe: 'Microsoft 365', icons: [MSICON('onedrive')] },
  { k: 'onenote', name: 'OneNote', url: 'https://www.office.com/launch/onenote', gruppe: 'Microsoft 365', icons: [MSICON('onenote')] },
  { k: 'teams', name: 'Teams', url: 'https://teams.microsoft.com/', gruppe: 'Microsoft 365', icons: [MSICON('teams')], kamera: true },
  { k: 'todo', name: 'To Do', url: 'https://to-do.office.com/tasks/', gruppe: 'Microsoft 365', icons: [MSICON('todo')] }
];
const ZWEITE = new Set(['co', 'com', 'org', 'net', 'ac', 'gov', 'edu']);
// Hauptdomain (instagram.com, bbc.co.uk): gilt mit allen Unterseiten als «dieselbe Seite»
function basis(host) {
  const l = String(host || '').toLowerCase().replace(/^www\./, '').replace(/\.$/, '').split('.');
  if (l.length <= 2) return l.join('.');
  const n = ZWEITE.has(l[l.length - 2]) && l[l.length - 1].length === 2 ? 3 : 2;
  return l.slice(-n).join('.');
}
const hostVon = url => { try { return new URL(url).hostname.toLowerCase(); } catch { return ''; } };
const passt = (host, h) => host === h || host.endsWith('.' + h);
function finde(host) { host = String(host || '').toLowerCase(); return DIENSTE.find(d => d.hosts.some(h => passt(host, h))) || null; }

// Schlüssel für die Regel: Dienst-Kennung oder Hauptdomain
function schluessel(url) { const h = hostVon(url); if (!h) return null; const d = finde(h); return d ? d.id : basis(h); }
function stufe(url, s) {
  const h = hostVon(url); if (!h) return 'offen';
  const d = finde(h), k = d ? d.id : basis(h);
  const r = s && s.dienstRegeln && s.dienstRegeln[k];
  if (STUFEN.includes(r)) return r === 'schutz' && !d ? 'offen' : r;
  return d ? d.stufe : 'offen';
}
// Gesperrter Teil eines Dienstes mit Schutzregeln (z. B. Instagram Reels)?
function teilZu(url, s) {
  if (stufe(url, s) !== 'schutz') return false;
  const d = finde(hostVon(url)); if (!d || !d.zu) return false;
  let p = '/'; try { p = new URL(url).pathname; } catch {}
  return d.zu.some(re => re.test(p));
}
// Startseite eines Dienstes umleiten (Instagram: nur Gefolgte)
function startZiel(url, s) {
  if (stufe(url, s) !== 'schutz') return null;
  const d = finde(hostVon(url)); if (!d || !d.start) return null;
  try { const u = new URL(url); if (u.pathname === '/' && !u.search) return u.origin + d.start; } catch {}
  return null;
}
function name(url) { const h = hostVon(url); const d = finde(h); if (d) return d.name; const b = basis(h).split('.')[0]; return b ? b[0].toUpperCase() + b.slice(1) : ''; }
function regelText(url, s) {
  const st = stufe(url, s), d = finde(hostVon(url)), n = name(url);
  if (st === 'zu') return `${n} ist in Lumen gesperrt. Das kann nur deine Vertrauensperson ändern.`;
  if (st === 'freigabe') return d && d.stufe === 'freigabe' ? d.text : `${n} öffnet sich nur mit Freigabe deiner Vertrauensperson, jeweils für 30 Minuten.`;
  if (st === 'schutz' && d) return d.text + ' Jedes Bild läuft durch den Lumen-Filter.';
  return 'Läuft durch den Lumen-Filter wie im Browser.';
}
// Liste für die Einstellungen der Vertrauensperson
const liste = () => DIENSTE.map(d => ({ id: d.id, name: d.name, host: d.hosts[0], stufe: d.stufe, text: d.text, schutz: d.stufe === 'schutz' }));
function lockerer(a, b) { // wurde irgendeine Regel gelockert? (für den Wochenbericht)
  const ra = (a && a.dienstRegeln) || {}, rb = (b && b.dienstRegeln) || {};
  const std = k => { const d = DIENSTE.find(x => x.id === k); return d ? d.stufe : 'offen'; };
  return [...new Set([...Object.keys(ra), ...Object.keys(rb)])].some(k => RANG[rb[k] || std(k)] < RANG[ra[k] || std(k)]);
}
function regelnSaeubern(r) {
  const out = {};
  for (const [k, v] of Object.entries(r || {})) {
    if (!/^[a-z0-9.-]{2,80}$/.test(k) || !STUFEN.includes(v)) continue;
    const d = DIENSTE.find(x => x.id === k);
    if (d ? v !== d.stufe : v !== 'offen') out[k] = v; // nur Abweichungen speichern
  }
  return out;
}

module.exports = { BELIEBT, DIENSTE, STUFEN, FREIGABE_MIN, basis, finde, schluessel, stufe, teilZu, startZiel, name, regelText, liste, lockerer, regelnSaeubern, passt };
