// Windows: laufende Programme erkennen und einer App aus der Sperrliste zuordnen.
// Gegenstück zu «ps» und den Bundle-IDs am Mac. Ein Programm passt zu einem Namen in der Sperrliste, wenn
// der Dateiname, der Produktname, die Beschreibung, der ursprüngliche Dateiname (gegen Umbenennen) oder
// eine Verknüpfung im Startmenü mit diesem Namen auf das Programm zeigt.
const path = require('path');
const { execFile } = require('child_process');
const { ps } = require('./admin');

// Bekannte Browser: Dateiname → Name in der Sperrliste (wie am Mac)
const BROWSER_EXE = {
  'chrome.exe': 'google chrome', 'msedge.exe': 'microsoft edge', 'firefox.exe': 'firefox', 'brave.exe': 'brave browser',
  'opera.exe': 'opera', 'launcher.exe': null, 'vivaldi.exe': 'vivaldi', 'iexplore.exe': 'internet explorer',
  'duckduckgo.exe': 'duckduckgo', 'arc.exe': 'arc', 'zen.exe': 'zen browser', 'waterfox.exe': 'firefox',
  'librewolf.exe': 'firefox', 'floorp.exe': 'firefox', 'thorium.exe': 'chromium', 'chromium.exe': 'chromium',
  'palemoon.exe': 'firefox', 'seamonkey.exe': 'firefox', 'min.exe': 'min', 'maxthon.exe': 'chromium', 'yandex.exe': 'chromium'
};
// Diese Programme beendet der Wächter nie (Windows selbst, Lumen)
const NIE = new Set(['explorer.exe', 'msedgewebview2.exe', 'taskmgr.exe', 'systemsettings.exe', 'searchhost.exe', 'startmenuexperiencehost.exe',
  'shellexperiencehost.exe', 'applicationframehost.exe', 'dwm.exe', 'csrss.exe', 'winlogon.exe', 'lsass.exe', 'svchost.exe', 'services.exe',
  'smss.exe', 'wininit.exe', 'fontdrvhost.exe', 'sihost.exe', 'ctfmon.exe', 'runtimebroker.exe', 'textinputhost.exe', 'cmd.exe', 'conhost.exe',
  'powershell.exe', 'consent.exe', 'logonui.exe', 'lockapp.exe', 'userinit.exe', 'taskhostw.exe', 'securityhealthsystray.exe', 'widgets.exe']);

const ohneExe = n => String(n || '').toLowerCase().replace(/\.exe$/, '');

// tasklist /fo csv /nh → [{ exe, pid, sitzung }]
function parseTasklist(text) {
  const out = [];
  for (const line of String(text).split(/\r?\n/)) {
    const f = [...line.matchAll(/"((?:[^"]|"")*)"/g)].map(m => m[1].replace(/""/g, '"'));
    if (f.length < 4) continue;
    const pid = +f[1], sitzung = +f[3];
    if (!pid || !f[0]) continue;
    out.push({ exe: f[0], pid, sitzung: Number.isFinite(sitzung) ? sitzung : -1 });
  }
  return out;
}
function liste() {
  return new Promise(resolve => {
    execFile('tasklist.exe', ['/fo', 'csv', '/nh'], { windowsHide: true, timeout: 20000, maxBuffer: 1 << 24 }, (e, out) => resolve(e ? [] : parseTasklist(out)));
  });
}

// Pfad, Produktname, Beschreibung und ursprünglicher Dateiname zu Prozessen (langsam, darum nur für neue Prozesse)
async function details(pids) {
  if (!pids.length) return [];
  const script = `$r = @(); foreach ($p in (Get-Process -Id @(${pids.map(Number).join(',')}) -ErrorAction SilentlyContinue)) {
  $v = $null; try { if ($p.Path) { $v = (Get-Item -LiteralPath $p.Path -ErrorAction Stop).VersionInfo } } catch {}
  $r += [pscustomobject]@{ id = $p.Id; p = $p.Path; pr = $(if ($v) { $v.ProductName } else { '' }); d = $(if ($v) { $v.FileDescription } else { '' }); o = $(if ($v) { $v.OriginalFilename } else { '' }) } }
ConvertTo-Json -InputObject $r -Compress`;
  try { const j = JSON.parse(await ps(script, 60000) || '[]'); return Array.isArray(j) ? j : [j]; } catch { return []; }
}

// Verknüpfungen im Startmenü (für alle Konten): Name → Ziel
async function startmenue() {
  const script = `$sh = New-Object -ComObject WScript.Shell
$orte = @("$env:ProgramData\\Microsoft\\Windows\\Start Menu\\Programs")
foreach ($u in (Get-ChildItem "$env:SystemDrive\\Users" -Directory -ErrorAction SilentlyContinue)) { $orte += Join-Path $u.FullName 'AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs' }
$r = @(); foreach ($o in $orte) { if (Test-Path -LiteralPath $o) { foreach ($l in (Get-ChildItem -LiteralPath $o -Recurse -Filter *.lnk -ErrorAction SilentlyContinue)) {
  try { $t = $sh.CreateShortcut($l.FullName).TargetPath; if ($t -and $t.ToLower().EndsWith('.exe')) { $r += [pscustomobject]@{ n = $l.BaseName; t = $t } } } catch {} } } }
ConvertTo-Json -InputObject $r -Compress`;
  try { const j = JSON.parse(await ps(script, 120000) || '[]'); return Array.isArray(j) ? j : [j]; } catch { return []; }
}

// Alle Namen (klein geschrieben), unter denen ein Prozess in Sperrliste oder Zeitlimit stehen kann
function namenVon(p, d, verkn) {
  const n = new Set();
  const exe = String(p.exe || '').toLowerCase();
  n.add(ohneExe(exe));
  if (BROWSER_EXE[exe]) n.add(BROWSER_EXE[exe]);
  if (d) {
    for (const x of [d.pr, d.d]) if (x && String(x).trim()) n.add(String(x).trim().toLowerCase());
    const o = String(d.o || '').toLowerCase().trim();
    if (o) { n.add(ohneExe(o)); if (BROWSER_EXE[o]) n.add(BROWSER_EXE[o]); }
    if (d.p && verkn) for (const name of verkn.get(String(d.p).toLowerCase()) || []) n.add(name);
  }
  return n;
}

// Urteil für einen Prozess: null (in Ruhe lassen), 'lumen', 'kopie' (Lumen-Kopie ausserhalb von Programme),
// { gesperrt: Name } oder { limit: Name }
function urteil(p, d, ctx) {
  const { blocked, limits, verkn, app, reserve, systemRoot } = ctx;
  const exe = String(p.exe || '').toLowerCase();
  if ((p.sitzung === 0 && !ctx.sitzung0) || NIE.has(exe) || p.pid <= 4) return null; // Dienste und Windows selbst (sitzung0 nur für den Test auf GitHub)
  const pfad = d && d.p ? String(d.p).toLowerCase() : '';
  const istLumen = exe === 'lumen.exe' || (d && /^lumen$/i.test(String(d.pr || '').trim()));
  if (istLumen) {
    if (!pfad) return 'lumen';
    if (pfad.startsWith(app.toLowerCase() + '\\')) return 'lumen';
    if (pfad.startsWith(reserve.toLowerCase() + '\\')) return null; // der Wächter selbst
    return 'kopie';
  }
  if (pfad && systemRoot && pfad.startsWith(systemRoot.toLowerCase() + '\\') && !BROWSER_EXE[exe]) return null;
  const namen = namenVon(p, d, verkn);
  for (const x of namen) if (blocked.has(x)) return { gesperrt: x };
  for (const x of namen) if (limits.has(x)) return { limit: x };
  return null;
}

function beenden(pid) {
  return new Promise(resolve => execFile('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { windowsHide: true, timeout: 15000 }, () => resolve()));
}

module.exports = { liste, details, startmenue, namenVon, urteil, beenden, parseTasklist, BROWSER_EXE, NIE };
