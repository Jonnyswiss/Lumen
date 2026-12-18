// Windows: Schutz einrichten, Einstellungen speichern, Schutz aufheben (jeweils mit Administratorrechten).
// Gegenstück zu den osascript-Teilen in lib/settings.js.
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('../plattform');
const { runAsAdmin, psq, aclSystemOrdner, aclGeheim, aclBriefkasten } = require('./admin');

const DIR = P.SYSTEM_DIR;
const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'lumen-'));

// Inhalt von waechter.cmd: startet den Wächter aus der Reserve-Kopie als Node-Programm
function waechterCmd() {
  const exe = P.appExe(P.RESERVE), js = path.join(P.appResources(P.RESERVE), 'lib', 'win', 'waechter.js');
  const R = P.RESERVE;
  return ['@echo off',
    // Eine neue Reserve-Kopie (nach einem Update) übernehmen, solange der Wächter nicht läuft
    `if exist "${R}.neu\\.lumen-fertig" (`,
    `  rmdir /s /q "${R}.alt" 2>nul`,
    `  move "${R}" "${R}.alt" >nul 2>&1`,
    `  move "${R}.neu" "${R}" >nul 2>&1`,
    `  if not exist "${R}\\Lumen.exe" move "${R}.alt" "${R}" >nul 2>&1`,
    `  rmdir /s /q "${R}.alt" 2>nul`,
    ')',
    'set ELECTRON_RUN_AS_NODE=1', `"${exe}" "${js}"`, ''].join('\r\n');
}

// Aufgaben der Aufgabenplanung: Wächter (als SYSTEM, beim Start und alle 5 Minuten, falls er nicht läuft)
// und «Lumen öffnen» (im Konto der angemeldeten Person, nach einem Update)
function aufgabenSkript() {
  const cmd = path.join(DIR, 'waechter.cmd');
  return `
$a = New-ScheduledTaskAction -Execute "$env:SystemRoot\\System32\\cmd.exe" -Argument ('/d /c "' + ${psq(cmd)} + '"')
$t1 = New-ScheduledTaskTrigger -AtStartup
$t2 = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Days 3650)
$set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1)
$pr = New-ScheduledTaskPrincipal -UserId 'S-1-5-18' -LogonType ServiceAccount -RunLevel Highest
Register-ScheduledTask -TaskPath '\\Lumen\\' -TaskName 'Waechter' -Action $a -Trigger @($t1, $t2) -Settings $set -Principal $pr -Description 'Lumen-Wächter: App-Sperren, Zeitlimits, Löschschutz und Updates' -Force | Out-Null
$a2 = New-ScheduledTaskAction -Execute ${psq(P.appExe(P.APP))}
$pr2 = New-ScheduledTaskPrincipal -GroupId 'S-1-5-32-545' -RunLevel Limited
$set2 = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances Parallel
Register-ScheduledTask -TaskPath '\\Lumen\\' -TaskName 'Oeffnen' -Action $a2 -Settings $set2 -Principal $pr2 -Description 'Öffnet Lumen nach einem Update wieder' -Force | Out-Null
`;
}

// Laufenden Wächter beenden (läuft aus der Reserve-Kopie)
const waechterStoppen = `
try { Stop-ScheduledTask -TaskPath '\\Lumen\\' -TaskName 'Waechter' -ErrorAction SilentlyContinue } catch {}
Get-Process -Name Lumen -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith(${psq(P.RESERVE)}, [StringComparison]::OrdinalIgnoreCase) } | Stop-Process -Force -ErrorAction SilentlyContinue
`;

async function einrichten(geteilt, appPath) {
  const t = tmpDir();
  try {
    fs.writeFileSync(path.join(t, 'settings.json'), JSON.stringify(geteilt.oeffentlich, null, 2));
    if (geteilt.pin) fs.writeFileSync(path.join(t, 'pin.json'), JSON.stringify(geteilt.pin));
    fs.writeFileSync(path.join(t, 'waechter.cmd'), waechterCmd());
    const reserve = P.RESERVE;
    const script = `
${waechterStoppen}
New-Item -ItemType Directory -Force -Path ${psq(DIR)} | Out-Null
${aclSystemOrdner(DIR)}
Copy-Item -LiteralPath ${psq(path.join(t, 'settings.json'))} -Destination ${psq(path.join(DIR, 'settings.json'))} -Force
${geteilt.pin ? `Copy-Item -LiteralPath ${psq(path.join(t, 'pin.json'))} -Destination ${psq(path.join(DIR, 'pin.json'))} -Force
${aclGeheim(path.join(DIR, 'pin.json'))}` : `Remove-Item -LiteralPath ${psq(path.join(DIR, 'pin.json'))} -Force -ErrorAction SilentlyContinue`}
New-Item -ItemType Directory -Force -Path ${psq(path.join(DIR, 'antwort'))} | Out-Null
New-Item -ItemType Directory -Force -Path ${psq(path.join(DIR, 'antrag'))} | Out-Null
${aclBriefkasten(path.join(DIR, 'antrag'))}
if (Test-Path -LiteralPath ${psq(reserve)}) { Remove-Item -LiteralPath ${psq(reserve)} -Recurse -Force }
New-Item -ItemType Directory -Force -Path ${psq(path.dirname(reserve))} | Out-Null
Copy-Item -LiteralPath ${psq(appPath)} -Destination ${psq(reserve)} -Recurse -Force
Copy-Item -LiteralPath ${psq(path.join(t, 'waechter.cmd'))} -Destination ${psq(P.DIENST)} -Force
${aufgabenSkript()}
Start-ScheduledTask -TaskPath '\\Lumen\\' -TaskName 'Waechter'
`;
    await runAsAdmin(script);
  } finally { fs.rmSync(t, { recursive: true, force: true }); }
}

async function speichern(geteilt, systemFile, pinFile) {
  const t = tmpDir();
  try {
    fs.writeFileSync(path.join(t, 'settings.json'), JSON.stringify(geteilt.oeffentlich, null, 2));
    if (geteilt.pin) fs.writeFileSync(path.join(t, 'pin.json'), JSON.stringify(geteilt.pin));
    const pinTeil = geteilt.pin ? `Copy-Item -LiteralPath ${psq(path.join(t, 'pin.json'))} -Destination ${psq(pinFile)} -Force
${aclGeheim(pinFile)}` : geteilt.loeschen ? `Remove-Item -LiteralPath ${psq(pinFile)} -Force -ErrorAction SilentlyContinue` : '';
    await runAsAdmin(`${pinTeil}
Copy-Item -LiteralPath ${psq(path.join(t, 'settings.json'))} -Destination ${psq(systemFile)} -Force`);
  } finally { fs.rmSync(t, { recursive: true, force: true }); }
}

// Schutz aufheben: Aufgaben, Wächter, Systemordner und Sperrliste in der hosts-Datei entfernen
async function aufheben() {
  await runAsAdmin(`
${waechterStoppen}
Unregister-ScheduledTask -TaskPath '\\Lumen\\' -TaskName 'Waechter' -Confirm:$false -ErrorAction SilentlyContinue
Unregister-ScheduledTask -TaskPath '\\Lumen\\' -TaskName 'Oeffnen' -Confirm:$false -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 800
Remove-Item -LiteralPath ${psq(DIR)} -Recurse -Force -ErrorAction SilentlyContinue
$h = ${psq(P.HOSTS)}
$t = $null; for ($i = 0; $i -lt 40 -and $t -eq $null; $i++) { try { $t = [IO.File]::ReadAllText($h) } catch { Start-Sleep -Milliseconds 750 } }; if ($t -eq $null) { $t = '' }
$a = $t.IndexOf('# >>> Lumen'); $b = $t.IndexOf('# <<< Lumen')
if ($a -ge 0 -and $b -gt $a) { $t = $t.Substring(0, $a) + $t.Substring($b + '# <<< Lumen'.Length).TrimStart([char]13, [char]10); for ($i = 0; $i -lt 40; $i++) { try { [IO.File]::WriteAllText($h, $t); break } catch { if ($i -eq 39) { throw }; Start-Sleep -Milliseconds 750 } } }
& ipconfig.exe /flushdns | Out-Null
`);
}

async function schluesselSpeichern(hex, keyFile) {
  const t = tmpDir();
  try {
    fs.writeFileSync(path.join(t, 'k'), hex);
    await runAsAdmin(`Copy-Item -LiteralPath ${psq(path.join(t, 'k'))} -Destination ${psq(keyFile)} -Force
${aclGeheim(keyFile)}`);
  } finally { fs.rmSync(t, { recursive: true, force: true }); }
}
async function schluesselEntfernen(keyFile, codesFile) {
  await runAsAdmin(`Remove-Item -LiteralPath ${psq(keyFile)}, ${psq(codesFile)} -Force -ErrorAction SilentlyContinue`);
}
async function schluesselLesen(keyFile) {
  return runAsAdmin(`Ausgabe ((Get-Content -LiteralPath ${psq(keyFile)} -Raw).Trim())`);
}

module.exports = { einrichten, speichern, aufheben, schluesselSpeichern, schluesselEntfernen, schluesselLesen, waechterCmd, aufgabenSkript };
