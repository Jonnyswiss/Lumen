// Schutzlücken am Mac schliessen (läuft im Wächter als root):
//  1. Unbekannte Browser am Aufbau erkennen, nicht nur an einer Namensliste
//  2. VPN-Apps am Aufbau erkennen (Netzwerk-Erweiterung von Apple für Tunnel oder Proxy)
//  3. Aktive VPN-Verbindungen trennen und eingetragene Proxys ausschalten (beides umgeht die systemweite Sperrliste)
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const run = (cmd, args, timeout = 8000) => new Promise(resolve =>
  execFile(cmd, args, { timeout, maxBuffer: 4 * 1024 * 1024 }, (err, out) => resolve(err ? null : String(out))));

// Info.plist (auch binär) als Objekt lesen
async function plistLesen(file) {
  const out = await run('/usr/bin/plutil', ['-convert', 'json', '-o', '-', file], 4000);
  try { return out ? JSON.parse(out) : null; } catch { return null; }
}
const ls = d => { try { return fs.readdirSync(d); } catch { return []; } };
const gibts = f => { try { fs.statSync(f); return true; } catch { return false; } };

// Mail-Programme mit Firefox-Kern sind keine Browser (gilt nur für die Kern-Prüfung, nicht für Webadressen)
const KEIN_BROWSER = ['org.mozilla.thunderbird', 'eu.betterbird'];
const LUMEN = 'ch.lumen.app'; // Lumen selbst regelt der Wächter getrennt (nur die geschützte App in Programme ist erlaubt)
// Netzwerk-Erweiterungen, die den Verkehr umleiten (VPN oder Proxy). Inhaltsfilter und DNS-Einstellungen gehören nicht dazu.
const TUNNEL = ['com.apple.networkextension.packet-tunnel', 'com.apple.networkextension.app-proxy'];
// Bekannte VPN-Apps ohne eigene Erweiterung im Paket (z. B. OpenVPN mit eigenem Treiber oder Hilfsdienst)
const VPN_IDS = ['net.tunnelblick.tunnelblick', 'org.openvpn.', 'com.nordvpn.', 'com.expressvpn.', 'com.privateinternetaccess.',
  'net.mullvad.', 'ch.protonvpn.', 'com.surfshark.', 'com.windscribe.', 'com.cyberghostvpn.', 'com.hidemyass.', 'com.tunnelbear.',
  'com.psiphon3.', 'org.getlantern.', 'com.cloudflare.1dot1dot1dot1', 'org.outline.', 'com.west2online.ClashX', 'com.v2rayu.', 'com.hotspotshield.',
  'com.ipvanish.', 'com.purevpn.', 'com.atlasvpn.', 'net.hideme.', 'com.vyprvpn.', 'com.strongvpn.', 'com.privadovpn.', 'com.zenmate.',
  'io.tailscale.', 'com.wireguard.', 'com.zerotier.', 'com.adguard.vpn', 'com.bitdefender.vpn', 'com.kaspersky.vpn', 'com.avast.secureline', 'com.avg.vpn'];
const passt = (id, liste) => !!id && liste.some(x => x.endsWith('.') ? id.startsWith(x) : id === x || id.startsWith(x + '.'));
const hatWebSchema = info => (info && Array.isArray(info.CFBundleURLTypes) ? info.CFBundleURLTypes : [])
  .some(t => (t && Array.isArray(t.CFBundleURLSchemes) ? t.CFBundleURLSchemes : []).some(x => /^https?$/i.test(String(x))));

// Chrome-Kern: Chromium-Browser legen ihre Hilfsprogramme in …/Frameworks/<Name> Framework.framework/Versions/*/Helpers.
// Electron-Apps (Slack, VS Code …) und Apps mit «Chromium Embedded Framework» (Spotify, Steam …) haben das nicht.
function chromeKern(appPath) {
  const fw = path.join(appPath, 'Contents', 'Frameworks');
  for (const f of ls(fw)) {
    if (!f.endsWith('.framework') || /^(Electron|Chromium Embedded) Framework\.framework$/.test(f)) continue;
    for (const v of ls(path.join(fw, f, 'Versions'))) if (gibts(path.join(fw, f, 'Versions', v, 'Helpers'))) return true;
  }
  return false;
}
// Firefox-Kern: die Bibliothek XUL liegt direkt im Programmordner
const firefoxKern = appPath => gibts(path.join(appPath, 'Contents', 'MacOS', 'XUL')) || gibts(path.join(appPath, 'Contents', 'MacOS', 'libxul.dylib'));

async function tunnelErweiterung(appPath, lesen) {
  const c = path.join(appPath, 'Contents');
  for (const x of ls(path.join(c, 'PlugIns')).filter(x => x.endsWith('.appex'))) {
    const i = await lesen(path.join(c, 'PlugIns', x, 'Contents', 'Info.plist'));
    if (i && i.NSExtension && TUNNEL.includes(i.NSExtension.NSExtensionPointIdentifier)) return true;
  }
  for (const x of ls(path.join(c, 'Library', 'SystemExtensions')).filter(x => x.endsWith('.systemextension'))) {
    const i = await lesen(path.join(c, 'Library', 'SystemExtensions', x, 'Contents', 'Info.plist'));
    const pc = i && i.NetworkExtension && i.NetworkExtension.NEProviderClasses;
    if (pc && TUNNEL.some(t => t in pc)) return true;
  }
  return false;
}

// Untersucht ein App-Paket: { id, name, browser, vpn, grund }. Ergebnis wird je Pfad und Änderungszeit gemerkt.
const cache = new Map();
async function untersuchen(appPath, lesen = plistLesen) {
  let mt = 0; try { mt = fs.statSync(path.join(appPath, 'Contents', 'Info.plist')).mtimeMs; } catch {}
  const k = appPath + '|' + mt, c = cache.get(k);
  if (c) return c;
  const info = await lesen(path.join(appPath, 'Contents', 'Info.plist')) || {};
  const id = String(info.CFBundleIdentifier || '');
  const name = String(info.CFBundleDisplayName || info.CFBundleName || path.basename(appPath, '.app'));
  const r = { id, name, browser: false, vpn: false, grund: '' };
  if (passt(id, VPN_IDS)) { r.vpn = true; r.grund = 'bekannte VPN-App'; }
  else if (await tunnelErweiterung(appPath, lesen)) { r.vpn = true; r.grund = 'VPN- oder Proxy-Erweiterung'; }
  if (!r.vpn && !passt(id, [LUMEN])) {
    if (hatWebSchema(info)) { r.browser = true; r.grund = 'öffnet Webadressen'; }
    else if (!passt(id, KEIN_BROWSER) && chromeKern(appPath)) { r.browser = true; r.grund = 'Chrome-Kern'; }
    else if (!passt(id, KEIN_BROWSER) && firefoxKern(appPath)) { r.browser = true; r.grund = 'Firefox-Kern'; }
  }
  if (cache.size > 500) cache.clear();
  cache.set(k, r);
  return r;
}

// Ausnahmen der Vertrauensperson: App-Name, Kennung oder Name der VPN-Verbindung (klein geschrieben)
function ausnahme(s, ...namen) {
  const a = new Set((s.appAusnahmen || []).map(x => String(x).trim().toLowerCase()).filter(Boolean));
  return namen.some(n => n && a.has(String(n).toLowerCase()));
}

// Urteil für eine laufende App (nur Apps ausserhalb des Systems; bekannte Browser regelt die Sperrliste)
async function urteil(appPath, s, ctx = {}) {
  if (!appPath || /^\/(System|usr|Library\/Apple)\//.test(appPath)) return null;
  const r = await untersuchen(appPath, ctx.lesen);
  const datei = path.basename(appPath, '.app');
  if (ausnahme(s, r.id, r.name, datei)) return null;
  if (r.vpn && s.vpnSperren !== false) return { art: 'vpn', name: r.name, grund: r.grund };
  if (r.browser && s.fremdeBrowserSperren !== false) {
    if (ctx.bekannt && ctx.bekannt(r.id)) return null; // bekannter Browser: entscheidet die Sperrliste
    if (ctx.limitiert && (ctx.limitiert.has(datei.toLowerCase()) || ctx.limitiert.has(r.name.toLowerCase()))) return null; // bewusst mit Zeitlimit erlaubt
    return { art: 'browser', name: r.name, grund: r.grund };
  }
  return null;
}

// ---------- VPN-Verbindungen (scutil --nc list) ----------
// Zeile: * (Connected)      7A1F…-…  VPN (com.wireguard.macos)  "Büro"   [VPN/com.wireguard.macos]
function vpnListeLesen(text) {
  const out = [];
  for (const l of String(text || '').split('\n')) {
    const m = /^\*?\s*\(([^)]+)\)\s+([0-9A-F-]{36})\s+(.*?)"(.*)"\s*(\[.*\])?\s*$/i.exec(l.trim());
    if (m) out.push({ status: m[1].trim(), id: m[2], art: m[3].trim(), name: m[4], typ: (m[5] || '').replace(/^\[|\]$/g, '') });
  }
  return out;
}
const aktiv = v => /^(Connected|Connecting|Reasserting)$/i.test(v.status);
async function vpnTrennen(s, log) {
  const getrennt = [];
  for (const v of vpnListeLesen(await run('/usr/sbin/scutil', ['--nc', 'list']))) {
    if (!aktiv(v) || ausnahme(s, v.name, (/\(([^)]+)\)/.exec(v.art) || [])[1])) continue;
    await run('/usr/sbin/scutil', ['--nc', 'stop', v.id]);
    log && log('VPN getrennt', v.name, v.typ);
    getrennt.push(v.name);
  }
  return getrennt;
}

// ---------- Proxys ----------
// scutil --proxy zeigt die gerade wirksamen Proxys aller Netzwerke in einem Wörterbuch
function proxyAktiv(text) {
  const t = String(text || '');
  return /\b(HTTPEnable|HTTPSEnable|SOCKSEnable|ProxyAutoConfigEnable|FTPEnable|RTSPEnable|GopherEnable)\s*:\s*1\b/.test(t);
}
async function proxysAus(log) {
  if (!proxyAktiv(await run('/usr/sbin/scutil', ['--proxy']))) return false;
  const liste = await run('/usr/sbin/networksetup', ['-listallnetworkservices']);
  const dienste = String(liste || '').split('\n').slice(1).map(x => x.trim()).filter(x => x && !x.startsWith('*'));
  for (const d of dienste) {
    for (const art of ['-setwebproxystate', '-setsecurewebproxystate', '-setsocksfirewallproxystate', '-setautoproxystate', '-setftpproxystate', '-setstreamingproxystate', '-setgopherproxystate'])
      await run('/usr/sbin/networksetup', [art, d, 'off']);
  }
  log && log('Proxy ausgeschaltet', dienste.join(', '));
  return true;
}

let netzAm = 0;
// Alle 15 s: VPN trennen und Proxys ausschalten (nur im geschützten Modus und wenn nicht abgeschaltet)
async function netzPruefen(s, log) {
  if (!s || s.enabled === false || s.vpnSperren === false) return null;
  if (Date.now() - netzAm < 15000) return null; netzAm = Date.now();
  const vpn = await vpnTrennen(s, log);
  const proxy = s.proxyErlauben ? false : await proxysAus(log);
  return { vpn, proxy };
}

module.exports = { untersuchen, urteil, vpnListeLesen, proxyAktiv, netzPruefen, hatWebSchema, chromeKern, firefoxKern, ausnahme, passt, VPN_IDS };
