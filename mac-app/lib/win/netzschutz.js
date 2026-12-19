// Windows: Schutzlücken schliessen (läuft im Wächter als SYSTEM). Gegenstück zu lib/netzschutz.js am Mac.
//  1. Unbekannte Browser erkennen: bei Windows als Browser angemeldet (StartMenuInternet, http-Zuordnung)
//     oder mit Chrome-Kern (…_elf.dll) bzw. Firefox-Kern (xul.dll) im Programmordner
//  2. VPN-Apps nach Programmname erkennen, Tunnel-Adapter (WireGuard, OpenVPN/TAP, Wintun …) abschalten,
//     eingebaute VPN-Verbindungen trennen
//  3. Eingetragene Proxys in allen angemeldeten Konten ausschalten
const fs = require('fs');
const path = require('path');
const { ps } = require('./admin');

const ohneExe = n => String(n || '').toLowerCase().replace(/\.exe$/, '');
// Bekannte VPN-Programme (Dateiname ohne .exe, klein)
const VPN_EXE = new Set(['nordvpn', 'expressvpn', 'expressvpn-ui', 'protonvpn', 'protonvpn.client', 'surfshark', 'windscribe', 'cyberghost', 'cyberghost8',
  'pia-client', 'mullvad vpn', 'mullvad-daemon', 'tunnelbear', 'hotspotshield', 'hsscp', 'openvpn', 'openvpn-gui', 'openvpnconnect', 'openvpn connect',
  'wireguard', 'psiphon3', 'psiphon', 'lantern', 'cloudflare warp', 'warp-svc', 'outline', 'outline-client', 'clash for windows', 'clash-verge', 'v2rayn',
  'hidemyass', 'ipvanish', 'purevpn', 'atlasvpn', 'hide.me', 'hideme', 'vyprvpn', 'privadovpn', 'zenmate', 'tailscale-ipn', 'tailscaled', 'zerotier_desktop_ui',
  'adguardvpn', 'bdvpn', 'ksde', 'avastvpn', 'avgvpn', 'urban vpn', 'betternet', 'hola', 'browsec', 'softether', 'vpngate', 'shadowsocks', 'radmin vpn']);
const VPN_WORT = /\bvpn\b/i; // Produktname mit «VPN»
// Mail-Programme mit Firefox-Kern und Programme, die Chromium nur eingebettet nutzen (libcef.dll), sind keine Browser
const KEIN_BROWSER = new Set(['thunderbird', 'betterbird', 'lumen']);

// Programmordner prüfen (gemerkt): Chrome- oder Firefox-Kern?
const kernCache = new Map();
function kern(exePfad) {
  const dir = path.dirname(exePfad).toLowerCase();
  if (kernCache.has(dir)) return kernCache.get(dir);
  let r = '';
  const dateien = d => { try { return fs.readdirSync(d); } catch { return []; } };
  const BEKANNT = require('./prozesse').BROWSER_EXE;
  const pruefe = d => {
    const l = dateien(d).map(x => x.toLowerCase());
    if (l.some(x => BEKANNT[x])) return 'bekannt'; // Ordner eines bekannten Browsers: entscheidet die Sperrliste
    if (l.some(x => /_elf\.dll$/.test(x)) || l.includes('chrome.dll')) return 'Chrome-Kern';
    if (l.includes('xul.dll')) return 'Firefox-Kern';
    return '';
  };
  r = pruefe(dir);
  // Chromium-Browser legen den Kern in einen Unterordner mit der Versionsnummer (z. B. Application\131.0.1\chrome_elf.dll)
  if (!r && /^\d+(\.\d+)+$/.test(path.basename(dir))) { const o = pruefe(path.dirname(dir)); if (o === 'bekannt') r = o; }
  if (!r) for (const sub of dateien(dir)) if (/^\d+(\.\d+)+$/.test(sub)) { r = pruefe(path.join(dir, sub)); if (r) break; }
  if (kernCache.size > 500) kernCache.clear();
  kernCache.set(dir, r);
  return r;
}

// Bei Windows als Browser angemeldete Programme (alle Konten): Pfade der .exe, klein
let angemeldet = new Set(), angemeldetAm = 0;
async function angemeldeteBrowser() {
  if (Date.now() - angemeldetAm < 10 * 60000) return angemeldet;
  angemeldetAm = Date.now();
  const script = `$r = @()
$wurzeln = @('HKLM:\\SOFTWARE\\Clients\\StartMenuInternet', 'HKLM:\\SOFTWARE\\WOW6432Node\\Clients\\StartMenuInternet')
New-PSDrive -Name HKU -PSProvider Registry -Root HKEY_USERS -ErrorAction SilentlyContinue | Out-Null
foreach ($u in (Get-ChildItem 'HKU:\\' -ErrorAction SilentlyContinue)) { $wurzeln += "HKU:\\$($u.PSChildName)\\Software\\Clients\\StartMenuInternet" }
foreach ($w in $wurzeln) { foreach ($k in (Get-ChildItem -LiteralPath $w -ErrorAction SilentlyContinue)) {
  try { $c = (Get-ItemProperty -LiteralPath (Join-Path $k.PSPath 'shell\\open\\command') -ErrorAction Stop).'(default)'; if ($c) { $r += $c } } catch {} } }
foreach ($ra in @('HKLM:\\SOFTWARE\\RegisteredApplications', 'HKLM:\\SOFTWARE\\WOW6432Node\\RegisteredApplications')) {
  $p = Get-ItemProperty -LiteralPath $ra -ErrorAction SilentlyContinue; if (-not $p) { continue }
  foreach ($n in $p.PSObject.Properties) { if ($n.Name -like 'PS*') { continue }
    try { $cap = 'HKLM:\\' + $n.Value; $ua = Get-ItemProperty -LiteralPath (Join-Path $cap 'URLAssociations') -ErrorAction Stop
      $prog = $ua.http; if (-not $prog) { $prog = $ua.https }; if (-not $prog) { continue }
      $c = (Get-ItemProperty -LiteralPath ("Registry::HKEY_CLASSES_ROOT\\$prog\\shell\\open\\command") -ErrorAction Stop).'(default)'; if ($c) { $r += $c } } catch {} } }
ConvertTo-Json -InputObject @($r) -Compress`;
  try {
    const l = JSON.parse(await ps(script, 60000) || '[]');
    const m = new Set();
    for (const c of Array.isArray(l) ? l : [l]) { const x = /^\s*"([^"]+\.exe)"|^\s*([^\s"]+\.exe)/i.exec(String(c)); if (x) m.add((x[1] || x[2]).toLowerCase()); }
    angemeldet = m;
  } catch {}
  return angemeldet;
}

function ausnahme(s, ...namen) {
  const a = new Set((s.appAusnahmen || []).map(x => ohneExe(String(x).trim())).filter(Boolean));
  return namen.some(n => n && a.has(ohneExe(String(n).trim())));
}

// Urteil für einen laufenden Prozess (d = Details mit Pfad p, Produktname pr, Beschreibung d, ursprünglicher Name o)
// ctx: { bekannt(exe) → true für Browser der Sperrliste, limitiert: Set, systemRoot, browserPfade: Set }
function urteil(p, d, s, ctx = {}) {
  if (!d || !d.p) return null;
  const pfad = String(d.p), klein = pfad.toLowerCase();
  const exe = ohneExe(path.basename(klein)), orig = ohneExe(d.o), produkt = String(d.pr || '').trim(), beschr = String(d.d || '').trim();
  if (ctx.systemRoot && klein.startsWith(ctx.systemRoot.toLowerCase() + '\\')) return null;
  if (KEIN_BROWSER.has(exe) || KEIN_BROWSER.has(orig) || /^(mozilla thunderbird|lumen)$/i.test(produkt)) return null;
  if (ausnahme(s, exe, orig, produkt, beschr)) return null;
  const name = produkt || beschr || path.basename(pfad, '.exe');
  if (s.vpnSperren !== false && (VPN_EXE.has(exe) || VPN_EXE.has(orig) || VPN_WORT.test(produkt) || VPN_WORT.test(beschr)))
    return { art: 'vpn', name, grund: 'VPN-Programm' };
  if (s.fremdeBrowserSperren === false) return null;
  if (ctx.bekannt && (ctx.bekannt(exe) || ctx.bekannt(orig))) return null;
  const lim = ctx.limitiert || new Set();
  if ([exe, orig, produkt.toLowerCase(), beschr.toLowerCase()].some(x => x && lim.has(x))) return null;
  if (ctx.browserPfade && ctx.browserPfade.has(klein)) return { art: 'browser', name, grund: 'als Browser angemeldet' };
  const k = (ctx.kern || kern)(pfad);
  if (k && k !== 'bekannt') return { art: 'browser', name, grund: k };
  return null;
}

// Tunnel-Adapter abschalten, eingebaute VPN-Verbindungen trennen, Proxys ausschalten. Gibt eine Liste der Massnahmen zurück.
const ADAPTER = 'TAP-Windows|TAP-NordVPN|TAP-ProtonVPN|TAP-Surfshark|Wintun|WireGuard|OpenVPN|NordLynx|ExpressVPN|ProtonVPN|Mullvad|Windscribe|Surfshark|CyberGhost|Cloudflare WARP|Tailscale|ZeroTier|Hamachi|Radmin VPN|SoftEther|Psiphon|hide\\.me|PANGP|Fortinet|AnyConnect|Juniper|SonicWall|Private Internet Access';
let netzAm = 0;
async function netzPruefen(s, log) {
  if (!s || s.enabled === false || s.vpnSperren === false) return null;
  if (Date.now() - netzAm < 30000) return null; netzAm = Date.now();
  const aus = JSON.stringify((s.appAusnahmen || []).map(x => String(x).toLowerCase()));
  const script = `$aus = '${aus.replace(/'/g, "''")}' | ConvertFrom-Json; $r = @()
function Frei($n) { foreach ($a in $aus) { if ($n -and $n.ToLower().Contains($a)) { return $true } }; return $false }
foreach ($a in (Get-NetAdapter -IncludeHidden -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'Up' -and $_.InterfaceDescription -match '${ADAPTER}' })) {
  if ((Frei $a.Name) -or (Frei $a.InterfaceDescription)) { continue }
  try { Disable-NetAdapter -Name $a.Name -Confirm:$false -ErrorAction Stop; $r += [pscustomobject]@{ art = 'vpn'; name = $a.InterfaceDescription } } catch {} }
try { foreach ($v in (Get-VpnConnection -AllUserConnection -ErrorAction SilentlyContinue | Where-Object { $_.ConnectionStatus -eq 'Connected' })) {
  if (Frei $v.Name) { continue }; & rasdial.exe $v.Name /disconnect | Out-Null; $r += [pscustomobject]@{ art = 'vpn'; name = $v.Name } } } catch {}
${s.proxyErlauben ? '' : `New-PSDrive -Name HKU -PSProvider Registry -Root HKEY_USERS -ErrorAction SilentlyContinue | Out-Null
foreach ($u in (Get-ChildItem 'HKU:\\' -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -match '^S-1-5-21-[\\d-]+$' })) {
  $k = "HKU:\\$($u.PSChildName)\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings"
  $p = Get-ItemProperty -LiteralPath $k -ErrorAction SilentlyContinue; if (-not $p) { continue }
  if ($p.ProxyEnable -eq 1) { Set-ItemProperty -LiteralPath $k -Name ProxyEnable -Value 0; $r += [pscustomobject]@{ art = 'proxy'; name = 'Proxy' } }
  if ($p.AutoConfigURL) { Remove-ItemProperty -LiteralPath $k -Name AutoConfigURL; $r += [pscustomobject]@{ art = 'proxy'; name = 'Proxy-Skript' } } }`}
ConvertTo-Json -InputObject @($r) -Compress`;
  try {
    const j = JSON.parse(await ps(script, 60000) || '[]');
    const l = (Array.isArray(j) ? j : [j]).filter(x => x && x.name);
    for (const x of l) log && log(x.art === 'proxy' ? 'Proxy ausgeschaltet' : 'VPN getrennt', x.name);
    return l;
  } catch (e) { log && log('Netz', e.message); return null; }
}

module.exports = { urteil, kern, angemeldeteBrowser, netzPruefen, ausnahme, VPN_EXE };
