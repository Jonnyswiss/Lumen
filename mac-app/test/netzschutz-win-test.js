// Windows: Erkennung unbekannter Browser, VPN-Programme und Proxy-Abschaltung prüfen (auf GitHub-Windows, als Administrator)
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { execFileSync } = require('child_process');
const netz = require('../lib/win/netzschutz');
const prozesse = require('../lib/win/prozesse');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-netz-'));
function prog(ordner, exe, dateien = []) {
  const d = path.join(tmp, ordner); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, exe), '');
  for (const f of dateien) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), ''); }
  return path.join(d, exe);
}
const s = {};
const ctx = { bekannt: x => Object.prototype.hasOwnProperty.call(prozesse.BROWSER_EXE, x + '.exe'), limitiert: new Set(), systemRoot: process.env.SystemRoot, browserPfade: new Set() };
const u = (pfad, extra = {}, sx = s) => netz.urteil({ exe: path.basename(pfad), pid: 1, sitzung: 1 }, { p: pfad, pr: extra.pr || '', d: extra.d || '', o: extra.o || '' }, sx, { ...ctx, ...(extra.ctx || {}) });
(async () => {
  assert.strictEqual(u(prog('Neu\\Application', 'neu.exe', ['131.0.1\\chrome_elf.dll'])).grund, 'Chrome-Kern');
  assert.strictEqual(u(prog('Wolf', 'wolf.exe', ['xul.dll'])).grund, 'Firefox-Kern');
  assert.strictEqual(u(prog('Thunderbird', 'thunderbird.exe', ['xul.dll']), { pr: 'Thunderbird' }), null);
  assert.strictEqual(u(prog('Slack', 'slack.exe', ['resources.pak', 'ffmpeg.dll', 'libEGL.dll'])), null); // Electron
  assert.strictEqual(u(prog('Spotify', 'spotify.exe', ['libcef.dll'])), null); // eingebettetes Chromium
  assert.strictEqual(u(prog('Chrome\\Application', 'chrome.exe', ['131.0.1\\chrome_elf.dll'])), null); // bekannt → Sperrliste
  assert.strictEqual(u(prog('Chrome2\\Application', 'chrome_proxy.exe', ['chrome.exe', '131.0.1\\chrome_elf.dll'])), null); // Hilfsprogramm eines bekannten Browsers
  assert.strictEqual(u(prog('X', 'nordvpn.exe')).art, 'vpn');
  assert.strictEqual(u(prog('Y', 'irgendwas.exe'), { pr: 'Super VPN' }).art, 'vpn');
  assert.strictEqual(u(prog('Y2', 'irgendwas.exe'), { pr: 'Super VPN' }, { vpnSperren: false }), null);
  assert.strictEqual(u(prog('Z', 'ganzneu.exe'), { ctx: { browserPfade: new Set([path.join(tmp, 'Z', 'ganzneu.exe').toLowerCase()]) } }).grund, 'als Browser angemeldet');
  assert.strictEqual(u(path.join(tmp, 'Wolf', 'wolf.exe'), {}, { appAusnahmen: ['wolf'] }), null);
  assert.strictEqual(u(path.join(tmp, 'Wolf', 'wolf.exe'), {}, { fremdeBrowserSperren: false }), null);
  assert.strictEqual(u(path.join(process.env.SystemRoot, 'System32', 'notepad.exe')), null);
  console.log('Erkennung: bestanden');

  // Echte Browser auf dem GitHub-Rechner
  const echt = await netz.angemeldeteBrowser();
  console.log('Als Browser angemeldet:', [...echt].join(' | '));
  assert.ok([...echt].some(x => x.endsWith('chrome.exe') || x.endsWith('msedge.exe') || x.endsWith('firefox.exe')), 'kein angemeldeter Browser gefunden');
  for (const f of ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files\\Mozilla Firefox\\firefox.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'])
    if (fs.existsSync(f)) console.log('Kern', f, '→', netz.kern(f));

  // Proxy im eigenen Konto setzen, Wächter-Prüfung muss ihn ausschalten
  const k = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings';
  execFileSync('reg', ['add', k, '/v', 'ProxyEnable', '/t', 'REG_DWORD', '/d', '1', '/f']);
  execFileSync('reg', ['add', k, '/v', 'ProxyServer', '/t', 'REG_SZ', '/d', '127.0.0.1:8888', '/f']);
  const r = await netz.netzPruefen({ vpnSperren: true }, console.log);
  console.log('Massnahmen:', JSON.stringify(r));
  const q = execFileSync('reg', ['query', k, '/v', 'ProxyEnable']).toString();
  assert.ok(/0x0\b/.test(q), 'Proxy ist noch an: ' + q);
  console.log('Proxy: bestanden');
})().catch(e => { console.error(e); process.exit(1); });
