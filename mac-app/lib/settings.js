// Einstellungen von Lumen.
// Geschützter Modus: Datei liegt in /Library/Application Support/Lumen (gehört root; Windows: C:\\ProgramData\\Lumen),
// das Benutzerkonto kann sie nur lesen. Speichern geht nur mit dem Admin-Passwort.
// Ungeschützter Modus (vor der Einrichtung): Datei liegt im Benutzerordner.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

const plattform = require('./plattform');
const SYSTEM_DIR = plattform.SYSTEM_DIR;
const SYSTEM_FILE = path.join(SYSTEM_DIR, 'settings.json');
const USAGE_FILE = path.join(SYSTEM_DIR, 'usage.json');
const DAEMON_PLIST = plattform.DIENST;

const DEFAULTS = {
  enabled: true,
  blockDomains: true,
  blockExtended: false,
  blockKeywords: true,
  safeSearch: true,
  imageFilter: true,
  videoFilter: true,
  textFilter: true,
  zuhauseSchutz: false,     // «Schutz fürs ganze Zuhause»: Seite + regelmässige Prüfung des Heim-WLAN-Filters
  systemWide: true,         // Sperrliste auch für alle anderen Apps (über /etc/hosts)
  strictness: 'strict',
  allowlist: [],
  blocklist: [],
  pinHash: null,
  pinSalt: null,
  // App-Sperren und Zeitlimits (vom Hintergrunddienst durchgesetzt)
  blockedApps: ['Safari', 'Google Chrome', 'Firefox', 'Microsoft Edge', 'Opera', 'Brave Browser',
    'Vivaldi', 'Arc', 'Tor Browser', 'Orion', 'DuckDuckGo', 'Chromium', 'Zen Browser', 'Min'],
  appLimits: [],
  vpnSperren: true,          // VPN-Apps beenden, VPN-Verbindungen trennen, Proxys ausschalten (Wächter)
  fremdeBrowserSperren: true, // unbekannte Browser am Aufbau erkennen und sperren (Wächter)
  appAusnahmen: [],          // Apps oder VPN-Verbindungen, die trotzdem erlaubt sind (Name oder Kennung)
  messenger: [],            // Web-Messenger in Lumen: 'whatsapp', 'telegram', 'threema'
  modus: 'kampf', // 'glaube' = ohne Reinheits-Teile (Zähler, Notfall, Plan «Freiheit», Frühwarnung); in der Einrichtung gewählt
  telegramNurKontakte: true, // Telegram-Gruppen und -Kanäle sperren, bis die Vertrauensperson sie einzeln freigibt
  dienstRegeln: {},        // Schutzregeln je Dienst/Web-App, nur Abweichungen (lib/dienste.js)
  telegramFrei: [],         // freigegebene Telegram-Kanäle/Gruppen (Kennungen)            // [{ app: 'YouTube', minutes: 30 }]
  browserMinutes: 0,        // Tageslimit für den Lumen-Browser, 0 = unbegrenzt
  quietFrom: '',            // z. B. '22:30' – Sperrzeit für Browser und begrenzte Apps
  quietTo: '',              // z. B. '06:00'
  // Fokus-Wächter: unterbricht langes Surfen auf ablenkenden Seiten mit ein paar Fragen
  focusGuard: true,
  focusMinutes: 15,         // Minuten auf ablenkenden Seiten bis zur Unterbrechung
  focusLongMinutes: 60,     // Minuten Surfen am Stück bis zur Pausen-Frage (0 = aus)
  focusSites: [],           // zusätzliche ablenkende Seiten
  eveningFrom: '',          // Abend-Abschaltung: ab dann nur Tagebuch, Bibel, kirchliche Seiten (z. B. '21:30')
  eveningTo: '06:00',
  youtubeRuhig: true,       // YouTube ohne Empfehlungen, Shorts und Autoplay
  shopMode: true,           // Kleidergeschäfte: Produktbilder zeigen, Fotos mit Models bleiben verwischt
  riskLearning: true,       // schwierige Zeiten lernen und dann strenger sein
  reportEmail: '',          // Wochenbericht an die Vertrauensperson
  reportDay: 1,             // 0 = Sonntag, 1 = Montag …
  setupDone: false
};

let userFile = null;
function init(userDataDir) { userFile = path.join(userDataDir, 'settings.json'); }

function isProtected() { return fs.existsSync(SYSTEM_FILE); }
function daemonInstalled() { return fs.existsSync(DAEMON_PLIST); }

function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }

function load() {
  const data = isProtected() ? readJson(SYSTEM_FILE) : readJson(userFile);
  return { ...DEFAULTS, ...(data || {}) };
}

function readUsage() { return readJson(USAGE_FILE) || {}; }

function hashPin(pin, salt) {
  return crypto.pbkdf2Sync(String(pin), salt, 200000, 32, 'sha256').toString('hex');
}
// Im geschützten Modus liegt der Prüfwert des Passworts nur für den Wächter (root) lesbar in pin.json;
// settings.json enthält dann nur die Markierung WAECHTER. So lässt sich das Passwort nicht am Mac durchprobieren.
const WAECHTER = 'waechter';
const PIN_FILE = path.join(SYSTEM_DIR, 'pin.json');
const INBOX = path.join(SYSTEM_DIR, 'antrag');
const ANTWORT = path.join(SYSTEM_DIR, 'antwort');
const echterHash = h => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h);
function checkPin(s, pin) {
  if (!s.pinHash) return true;
  if (!echterHash(s.pinHash) || !s.pinSalt) return false;
  const h = hashPin(pin || '', s.pinSalt);
  return crypto.timingSafeEqual(Buffer.from(h), Buffer.from(s.pinHash));
}
// Prüft das Passwort; im geschützten Modus fragt Lumen dafür den Wächter. Ergebnis: true, false oder 'zuviele'/'keinWaechter'
async function checkPinAsync(s, pin) {
  if (s.pinHash !== WAECHTER) return checkPin(s, pin);
  const id = crypto.randomBytes(16).toString('hex');
  const antwort = path.join(ANTWORT, id + '.json');
  try { fs.writeFileSync(path.join(INBOX, 'pin-' + id + '.json'), JSON.stringify({ cmd: 'pin', id, pin: String(pin || '').slice(0, 200) }), { mode: 0o600 }); }
  catch { return 'keinWaechter'; }
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 250));
    const a = readJson(antwort);
    if (a && a.id === id) return a.ergebnis === 'ok' ? true : a.ergebnis === 'zuviele' ? 'zuviele' : false;
  }
  return 'keinWaechter';
}
// Allgemeine Frage an den Wächter über den Briefkasten (Begleiter: Antwort-Codes prüfen, Bericht versiegeln)
async function waechterFrage(job, versuche = 40) {
  const id = crypto.randomBytes(16).toString('hex');
  const antwort = path.join(ANTWORT, id + '.json');
  try { fs.writeFileSync(path.join(INBOX, job.cmd + '-' + id + '.json'), JSON.stringify({ ...job, id }), { mode: 0o600 }); }
  catch { return { ergebnis: 'keinWaechter' }; }
  for (let i = 0; i < versuche; i++) {
    await new Promise(r => setTimeout(r, 250));
    const a = readJson(antwort);
    if (a && a.id === id) return a;
  }
  return { ergebnis: 'keinWaechter' };
}
// Den Schlüssel der Freigabe-Codes nochmals lesen (für den QR-Code des Begleiters); braucht das Admin-Passwort
async function readRemoteKey() {
  const out = plattform.WIN ? await require('./win/schutz-admin').schluesselLesen(REMOTE_KEY) : await runAsAdmin(`/bin/cat ${shQuote(REMOTE_KEY)}`, 'Lumen: Um den Begleiter zu verbinden, ist das Passwort der Vertrauensperson (Administrator) nötig.');
  const hex = String(out).trim();
  if (!/^[0-9a-f]{20,}$/i.test(hex)) throw new Error('Kein Schlüssel gefunden.');
  return Buffer.from(hex, 'hex');
}
function withPin(s, pin) {
  if (!pin) return { ...s, pinHash: null, pinSalt: null };
  const salt = crypto.randomBytes(16).toString('hex');
  return { ...s, pinSalt: salt, pinHash: hashPin(pin, salt) };
}

function shQuote(s) { return "'" + String(s).replace(/'/g, "'\\''") + "'"; }

// Führt Befehle mit Administratorrechten aus; macOS fragt dabei nach dem Admin-Passwort.
function runAsAdmin(script, prompt) {
  return new Promise((resolve, reject) => {
    const as = `do shell script ${JSON.stringify(script)} with prompt ${JSON.stringify(prompt)} with administrator privileges`;
    execFile('/usr/bin/osascript', ['-e', as], (err, stdout, stderr) => {
      if (err) reject(new Error(/-128/.test(stderr) ? 'abgebrochen' : (stderr || err.message)));
      else resolve(stdout);
    });
  });
}

// Teilt die Einstellungen für den geschützten Modus: Prüfwert des Passworts separat (nur root), sonst Markierung
function teilen(s) {
  if (echterHash(s.pinHash)) return { oeffentlich: { ...s, pinHash: WAECHTER, pinSalt: null }, pin: { pinHash: s.pinHash, pinSalt: s.pinSalt } };
  if (!s.pinHash) return { oeffentlich: { ...s, pinHash: null, pinSalt: null }, pin: null, loeschen: true };
  return { oeffentlich: { ...s, pinSalt: null }, pin: null };
}
function pinSchritte(t, tmpPin) {
  if (t.pin) return [`/bin/cp ${shQuote(tmpPin)} ${shQuote(PIN_FILE)}`, `/usr/sbin/chown root:wheel ${shQuote(PIN_FILE)}`, `/bin/chmod 600 ${shQuote(PIN_FILE)}`];
  if (t.loeschen) return [`/bin/rm -f ${shQuote(PIN_FILE)}`];
  return [];
}

async function save(s) {
  if (!isProtected()) {
    fs.mkdirSync(path.dirname(userFile), { recursive: true });
    fs.writeFileSync(userFile, JSON.stringify(s, null, 2));
    return;
  }
  const t = teilen(s);
  if (plattform.WIN) return require('./win/schutz-admin').speichern(t, SYSTEM_FILE, PIN_FILE);
  const base = path.join(require('os').tmpdir(), `lumen-${process.pid}-${Date.now()}`);
  const tmp = base + '.json', tmpPin = base + '-p.json';
  fs.writeFileSync(tmp, JSON.stringify(t.oeffentlich, null, 2));
  if (t.pin) fs.writeFileSync(tmpPin, JSON.stringify(t.pin), { mode: 0o600 });
  try {
    await runAsAdmin([
      ...pinSchritte(t, tmpPin),
      `/bin/cp ${shQuote(tmp)} ${shQuote(SYSTEM_FILE)}`, `/usr/sbin/chown root:wheel ${shQuote(SYSTEM_FILE)}`, `/bin/chmod 644 ${shQuote(SYSTEM_FILE)}`
    ].join(' && '),
      'Lumen: Zum Speichern der Einstellungen ist das Passwort der Vertrauensperson (Administrator) nötig.');
  } finally { fs.rmSync(tmp, { force: true }); fs.rmSync(tmpPin, { force: true }); }
}

// Schutz einrichten: Einstellungen in den Systemordner, Hintergrunddienst installieren.
async function protect(s, appPath) {
  if (plattform.WIN) return require('./win/schutz-admin').einrichten(teilen(s), appPath);
  // Der Wächter läuft aus einer root-geschützten Reserve-Kopie; so überlebt er das Löschen der App und legt sie zurück.
  const reserve = path.join(SYSTEM_DIR, 'reserve', 'Lumen.app');
  const exe = path.join(reserve, 'Contents', 'MacOS', 'Lumen');
  const daemonJs = path.join(reserve, 'Contents', 'Resources', 'app', 'lib', 'daemon.js');
  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>ch.lumen.waechter</string>
<key>ProgramArguments</key><array><string>${exe}</string><string>${daemonJs}</string></array>
<key>EnvironmentVariables</key><dict><key>ELECTRON_RUN_AS_NODE</key><string>1</string></dict>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
<key>StandardErrorPath</key><string>/Library/Logs/Lumen-Waechter.log</string>
</dict></plist>`;
  const tmpDir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'lumen-'));
  const geteilt = teilen(s);
  fs.writeFileSync(path.join(tmpDir, 'settings.json'), JSON.stringify(geteilt.oeffentlich, null, 2));
  if (geteilt.pin) fs.writeFileSync(path.join(tmpDir, 'pin.json'), JSON.stringify(geteilt.pin), { mode: 0o600 });
  fs.writeFileSync(path.join(tmpDir, 'daemon.plist'), plist);
  const q = shQuote;
  const script = [
    `/bin/mkdir -p ${q(SYSTEM_DIR)}`,
    `/bin/cp ${q(path.join(tmpDir, 'settings.json'))} ${q(SYSTEM_FILE)}`,
    `/usr/sbin/chown -R root:wheel ${q(SYSTEM_DIR)}`,
    `/bin/chmod 755 ${q(SYSTEM_DIR)}`,
    `/bin/chmod 644 ${q(SYSTEM_FILE)}`,
    ...pinSchritte(geteilt, path.join(tmpDir, 'pin.json')),
    `/bin/mkdir -p ${q(ANTWORT)}`, `/bin/chmod 755 ${q(ANTWORT)}`,
    `/bin/rm -rf ${q(reserve)}`, `/bin/mkdir -p ${q(path.dirname(reserve))}`,
    `/usr/bin/ditto ${q(appPath)} ${q(reserve)}`,
    `/usr/sbin/chown -R root:wheel ${q(path.dirname(reserve))} ${q(appPath)}`,
    `/bin/chmod -R go-w ${q(appPath)}`,
    `/bin/mkdir -p ${q(path.join(SYSTEM_DIR, 'antrag'))}`, `/bin/chmod 1733 ${q(path.join(SYSTEM_DIR, 'antrag'))}`,
    `/bin/launchctl bootout system/ch.lumen.waechter 2>/dev/null; true`,
    `/bin/cp ${q(path.join(tmpDir, 'daemon.plist'))} ${q(DAEMON_PLIST)}`,
    `/usr/sbin/chown root:wheel ${q(DAEMON_PLIST)}`,
    `/bin/chmod 644 ${q(DAEMON_PLIST)}`,
    `/bin/launchctl bootstrap system ${q(DAEMON_PLIST)}`
  ].join(' && ');
  try {
    await runAsAdmin(script, 'Lumen: Zum Einrichten des Schutzes ist das Passwort der Vertrauensperson (Administrator) nötig.');
  } finally { fs.rmSync(tmpDir, { recursive: true, force: true }); }
}

// Schutz aufheben (nur mit Admin-Passwort)
async function unprotect() {
  const current = load();
  // Der Prüfwert liegt nur beim Wächter; ohne Schutz gibt es kein Passwort mehr (kann neu festgelegt werden)
  const ohne = current.pinHash === WAECHTER ? { ...current, pinHash: null, pinSalt: null } : current;
  fs.mkdirSync(path.dirname(userFile), { recursive: true });
  fs.writeFileSync(userFile, JSON.stringify(ohne, null, 2));
  if (plattform.WIN) return require('./win/schutz-admin').aufheben();
  await runAsAdmin(
    `/bin/launchctl bootout system/ch.lumen.waechter 2>/dev/null; /bin/rm -f ${shQuote(DAEMON_PLIST)}; /bin/rm -rf ${shQuote(SYSTEM_DIR)}; /usr/bin/sed -i '' '/# >>> Lumen/,/# <<< Lumen/d' /etc/hosts; /usr/bin/dscacheutil -flushcache; /usr/bin/killall -HUP mDNSResponder; true`,
    'Lumen: Zum Aufheben des Schutzes ist das Passwort der Vertrauensperson (Administrator) nötig.');
}

// Schlüssel für Freigabe-Codes: nur root-lesbar ablegen (Admin-Passwort nötig)
const REMOTE_KEY = path.join(SYSTEM_DIR, 'freigabe.key');
const REMOTE_CODES = path.join(SYSTEM_DIR, 'codes.json');
async function saveRemoteKey(hex) {
  if (plattform.WIN) return require('./win/schutz-admin').schluesselSpeichern(hex, REMOTE_KEY);
  const tmp = path.join(require('os').tmpdir(), `lumen-k-${process.pid}-${Date.now()}`);
  fs.writeFileSync(tmp, hex, { mode: 0o600 });
  try {
    await runAsAdmin(`/bin/cp ${shQuote(tmp)} ${shQuote(REMOTE_KEY)} && /usr/sbin/chown root:wheel ${shQuote(REMOTE_KEY)} && /bin/chmod 600 ${shQuote(REMOTE_KEY)}`,
      'Lumen: Zum Einrichten der Freigabe-Codes ist das Passwort der Vertrauensperson (Administrator) nötig.');
  } finally { fs.rmSync(tmp, { force: true }); }
}
async function removeRemoteKey() {
  if (plattform.WIN) return require('./win/schutz-admin').schluesselEntfernen(REMOTE_KEY, REMOTE_CODES);
  await runAsAdmin(`/bin/rm -f ${shQuote(REMOTE_KEY)} ${shQuote(REMOTE_CODES)}`, 'Lumen: Zum Entfernen der Freigabe-Codes ist das Passwort der Vertrauensperson (Administrator) nötig.');
}
function readRemoteCodes() { return readJson(REMOTE_CODES); }

module.exports = { waechterFrage, readRemoteKey, saveRemoteKey, removeRemoteKey, readRemoteCodes, REMOTE_KEY, REMOTE_CODES, DEFAULTS, init, load, save, protect, unprotect, isProtected, daemonInstalled, readUsage, checkPin, checkPinAsync, withPin, teilen, WAECHTER, PIN_FILE, SYSTEM_DIR, USAGE_FILE };
