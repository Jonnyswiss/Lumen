// Windows: Lumen vollständig entfernen, nachdem die Vertrauensperson den Antrag bestätigt hat (läuft im Wächter als SYSTEM).
// Das Tagebuch im Benutzerordner bleibt. Den Systemordner und die Aufgaben räumt eine eigene, einmalige Aufgabe weg,
// weil der Wächter selbst aus diesem Ordner läuft.
const fs = require('fs');
const os = require('os');
const path = require('path');
const P = require('../plattform');
const { ps, psq } = require('./admin');

async function alles({ log = () => {}, dir = P.SYSTEM_DIR, app = P.APP } = {}) {
  const aufr = path.join(process.env.SystemRoot || 'C:\\Windows', 'Temp', 'lumen-aufraeumen.cmd');
  fs.writeFileSync(aufr, ['@echo off', 'timeout /t 6 /nobreak >nul',
    `taskkill /F /IM Lumen.exe >nul 2>&1`,
    `schtasks /Delete /TN "Lumen\\Waechter" /F >nul 2>&1`, `schtasks /Delete /TN "Lumen\\Oeffnen" /F >nul 2>&1`,
    `rmdir /s /q "${dir}"`, `schtasks /Delete /TN "Lumen\\Aufraeumen" /F >nul 2>&1`, `del "%~f0"`, ''].join('\r\n'));
  const deinst = path.join(app, 'Lumen deinstallieren.exe');
  const script = `
Get-Process -Name Lumen -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith(${psq(app + '\\')}, [StringComparison]::OrdinalIgnoreCase) } | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2
if (Test-Path -LiteralPath ${psq(deinst)}) { Start-Process -FilePath ${psq(deinst)} -ArgumentList '/S','/LUMENFREIGABE','_?=${app.replace(/'/g, "''")}' -Wait }
if (Test-Path -LiteralPath ${psq(app)}) { Remove-Item -LiteralPath ${psq(app)} -Recurse -Force -ErrorAction SilentlyContinue }
$h = ${psq(P.HOSTS)}
try { $t = $null; for ($i = 0; $i -lt 40 -and $t -eq $null; $i++) { try { $t = [IO.File]::ReadAllText($h) } catch { Start-Sleep -Milliseconds 750 } }; if ($t -eq $null) { $t = '' }; $a = $t.IndexOf('# >>> Lumen'); $b = $t.IndexOf('# <<< Lumen')
  if ($a -ge 0 -and $b -gt $a) { $t = $t.Substring(0, $a) + $t.Substring($b + '# <<< Lumen'.Length).TrimStart([char]13, [char]10); for ($i = 0; $i -lt 40; $i++) { try { [IO.File]::WriteAllText($h, $t); break } catch { if ($i -eq 39) { throw }; Start-Sleep -Milliseconds 750 } } } } catch {}
& ipconfig.exe /flushdns | Out-Null
$a = New-ScheduledTaskAction -Execute "$env:SystemRoot\\System32\\cmd.exe" -Argument ('/d /c "' + ${psq(aufr)} + '"')
$pr = New-ScheduledTaskPrincipal -UserId 'S-1-5-18' -LogonType ServiceAccount -RunLevel Highest
Register-ScheduledTask -TaskPath '\\Lumen\\' -TaskName 'Aufraeumen' -Action $a -Principal $pr -Force | Out-Null
Start-ScheduledTask -TaskPath '\\Lumen\\' -TaskName 'Aufraeumen'
`;
  try { await ps(script, 180000); } catch (e) { log('Entfernen', e.message); }
}

module.exports = { alles };
