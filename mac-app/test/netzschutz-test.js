// Prüft die Erkennung unbekannter Browser und VPN-Apps an nachgebauten App-Paketen (läuft auf jedem System).
// Auf einem Mac zusätzlich: node test/netzschutz-test.js --echt  → untersucht alle Apps in /Applications
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const netz = require('../lib/netzschutz');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-netz-'));
const plists = new Map();
const lesen = async f => plists.get(f) || null;
function app(name, info, dateien = [], extra = {}) {
  const p = path.join(tmp, name + '.app');
  fs.mkdirSync(path.join(p, 'Contents', 'MacOS'), { recursive: true });
  fs.writeFileSync(path.join(p, 'Contents', 'Info.plist'), '');
  plists.set(path.join(p, 'Contents', 'Info.plist'), info);
  for (const d of dateien) { fs.mkdirSync(path.dirname(path.join(p, d)), { recursive: true }); if (!d.endsWith('/')) fs.writeFileSync(path.join(p, d), ''); else fs.mkdirSync(path.join(p, d), { recursive: true }); }
  for (const [f, i] of Object.entries(extra)) plists.set(path.join(p, f), i);
  return p;
}
const web = { CFBundleURLTypes: [{ CFBundleURLSchemes: ['http', 'https'] }] };
(async () => {
  const s = {};
  const u = (p, ctx = {}) => netz.urteil(p, s, { lesen, ...ctx });
  // Unbekannter Browser mit Webadressen
  assert.deepStrictEqual((await u(app('Neuer Browser', { CFBundleIdentifier: 'com.neu.browser', ...web }))).art, 'browser');
  // Chromium-Abkömmling ohne Webadressen
  assert.strictEqual((await u(app('Getarnt', { CFBundleIdentifier: 'x.y' }, ['Contents/Frameworks/Getarnt Framework.framework/Versions/131.0/Helpers/']))).grund, 'Chrome-Kern');
  // Firefox-Abkömmling
  assert.strictEqual((await u(app('Wolf', { CFBundleIdentifier: 'io.wolf' }, ['Contents/MacOS/XUL']))).grund, 'Firefox-Kern');
  // Thunderbird (Firefox-Kern, aber Mail) bleibt
  assert.strictEqual(await u(app('Thunderbird', { CFBundleIdentifier: 'org.mozilla.thunderbird', CFBundleURLTypes: [{ CFBundleURLSchemes: ['mailto'] }] }, ['Contents/MacOS/XUL'])), null);
  // Electron-App (Slack) und App mit CEF (Spotify) bleiben
  assert.strictEqual(await u(app('Slack', { CFBundleIdentifier: 'com.tinyspeck.slackmacgap', CFBundleURLTypes: [{ CFBundleURLSchemes: ['slack'] }] }, ['Contents/Frameworks/Electron Framework.framework/Versions/A/Resources/x.pak'])), null);
  assert.strictEqual(await u(app('Spotify', { CFBundleIdentifier: 'com.spotify.client' }, ['Contents/Frameworks/Chromium Embedded Framework.framework/Versions/A/Libraries/x'])), null);
  // Normale App
  assert.strictEqual(await u(app('Pages', { CFBundleIdentifier: 'com.apple.iWork.Pages' })), null);
  // Lumen selbst
  assert.strictEqual(await u(app('Lumen', { CFBundleIdentifier: 'ch.lumen.app', ...web })), null);
  // Bekannter Browser: entscheidet die Sperrliste
  assert.strictEqual(await u(app('Chrome', { CFBundleIdentifier: 'com.google.Chrome', ...web }), { bekannt: id => id === 'com.google.Chrome' }), null);
  // Mit Zeitlimit bewusst erlaubt
  assert.strictEqual(await u(app('Min', { CFBundleIdentifier: 'com.min', ...web }), { limitiert: new Set(['min']) }), null);
  // VPN mit Tunnel-Erweiterung
  const w = app('Irgendein VPN', { CFBundleIdentifier: 'com.irgend.vpn' }, ['Contents/PlugIns/Tunnel.appex/Contents/Info.plist'],
    { 'Contents/PlugIns/Tunnel.appex/Contents/Info.plist': { NSExtension: { NSExtensionPointIdentifier: 'com.apple.networkextension.packet-tunnel' } } });
  assert.strictEqual((await u(w)).art, 'vpn');
  // VPN mit Systemerweiterung
  const w2 = app('Sys VPN', { CFBundleIdentifier: 'com.sys.vpn' }, ['Contents/Library/SystemExtensions/x.systemextension/Contents/Info.plist'],
    { 'Contents/Library/SystemExtensions/x.systemextension/Contents/Info.plist': { NetworkExtension: { NEProviderClasses: { 'com.apple.networkextension.app-proxy': 'X' } } } });
  assert.strictEqual((await u(w2)).art, 'vpn');
  // Inhaltsfilter-Erweiterung (z. B. Firewall) ist kein VPN
  const f = app('Firewall', { CFBundleIdentifier: 'at.obdev.fw' }, ['Contents/Library/SystemExtensions/y.systemextension/Contents/Info.plist'],
    { 'Contents/Library/SystemExtensions/y.systemextension/Contents/Info.plist': { NetworkExtension: { NEProviderClasses: { 'com.apple.networkextension.filter-data': 'X' } } } });
  assert.strictEqual(await u(f), null);
  // Bekannte VPN-App nach Kennung
  assert.strictEqual((await u(app('Tunnelblick', { CFBundleIdentifier: 'net.tunnelblick.tunnelblick' }))).art, 'vpn');
  // Ausnahme der Vertrauensperson
  assert.strictEqual(await netz.urteil(w, { appAusnahmen: ['Irgendein VPN'] }, { lesen }), null);
  // Abgeschaltet
  assert.strictEqual(await netz.urteil(w, { vpnSperren: false }, { lesen }), null);
  assert.strictEqual(await netz.urteil(path.join(tmp, 'Neuer Browser.app'), { fremdeBrowserSperren: false }, { lesen }), null);
  // System-Apps nie
  assert.strictEqual(await u('/System/Applications/Mail.app'), null);

  // scutil --nc list
  const v = netz.vpnListeLesen(`Available network connection services in the current set (*=enabled):
* (Connected)      7A1F3B2C-1111-2222-3333-444455556666 VPN (com.wireguard.macos) "Büro"                           [VPN/com.wireguard.macos]
* (Disconnected)   0B1F3B2C-1111-2222-3333-444455556666 IPSec              "Alt"                            [IPSec]`);
  assert.strictEqual(v.length, 2); assert.strictEqual(v[0].status, 'Connected'); assert.strictEqual(v[0].name, 'Büro'); assert.strictEqual(v[1].typ, 'IPSec');
  assert.strictEqual(netz.proxyAktiv('<dictionary> {\n  HTTPEnable : 1\n  HTTPPort : 8080\n}'), true);
  assert.strictEqual(netz.proxyAktiv('<dictionary> {\n  HTTPEnable : 0\n  ExceptionsList : <array> {}\n}'), false);
  console.log('Netzschutz: alle Prüfungen bestanden');

  if (process.argv.includes('--echt')) {
    for (const d of ['/Applications', '/Applications/Utilities', path.join(os.homedir(), 'Applications')]) {
      let l = []; try { l = fs.readdirSync(d).filter(x => x.endsWith('.app')); } catch {}
      for (const a of l) { const r = await netz.untersuchen(path.join(d, a));
        if (/^(Google Chrome|Firefox|Microsoft Edge)\.app$/.test(a)) assert.ok(r.browser, a + ' nicht als Browser erkannt');
        if (/^(Visual Studio Code|Xcode.*|Utilities)\.app$/.test(a)) assert.ok(!r.browser && !r.vpn, a + ' fälschlich erkannt');
        console.log((r.vpn ? 'VPN     ' : r.browser ? 'BROWSER ' : '        ') + a + '  ' + r.id + (r.grund ? '  (' + r.grund + ')' : '')); }
    }
  }
})().catch(e => { console.error(e); process.exit(1); });
