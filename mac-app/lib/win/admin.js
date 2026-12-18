// Windows: Befehle mit Administratorrechten ausführen.
// Windows zeigt dafür die Benutzerkontensteuerung; im Standardkonto gibt dort die Vertrauensperson
// Name und Passwort des Administratorkontos ein (Gegenstück zur Passwortabfrage von macOS).
// Das Skript geht als -EncodedCommand mit (nicht als Datei), damit es niemand dazwischen verändern kann.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');

const SYS = process.env.SystemRoot || 'C:\\Windows';
const PS = path.join(SYS, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

// PowerShell-Zeichenkette in einfachen Anführungszeichen
const psq = s => "'" + String(s).replace(/'/g, "''") + "'";
const enc = script => Buffer.from(script, 'utf16le').toString('base64');

// Rechte (SIDs, damit es auch auf deutschem, französischem … Windows passt)
const SID = { system: '*S-1-5-18', admins: '*S-1-5-32-544', users: '*S-1-5-32-545', ersteller: '*S-1-3-0' };
// Systemordner: Administratoren und SYSTEM dürfen alles, Benutzer nur lesen
const aclSystemOrdner = d => `& icacls.exe ${psq(d)} /inheritance:r /grant:r '${SID.system}:(OI)(CI)F' '${SID.admins}:(OI)(CI)F' '${SID.users}:(OI)(CI)RX' /Q | Out-Null`;
// Geheime Datei (Passwort-Prüfwert, Schlüssel der Freigabe-Codes): Benutzer dürfen sie nicht lesen
const aclGeheim = f => `& icacls.exe ${psq(f)} /inheritance:r /grant:r '${SID.system}:F' '${SID.admins}:F' /Q | Out-Null`;
// Briefkasten: Benutzer dürfen Aufträge hineinlegen, aber den Ordner nicht lesen (wie 1733 am Mac)
const aclBriefkasten = d => `& icacls.exe ${psq(d)} /inheritance:r /grant:r '${SID.system}:(OI)(CI)F' '${SID.admins}:(OI)(CI)F' '${SID.users}:(WD,AD,X,RA)' '${SID.ersteller}:(OI)(CI)(IO)F' /Q | Out-Null`;
// Ordner wieder vom übergeordneten Ordner erben lassen (z. B. Programme: Benutzer nur lesen)
const aclErben = d => `& icacls.exe ${psq(d)} /reset /T /C /Q | Out-Null`;

// Führt ein PowerShell-Skript mit Administratorrechten aus. Ergebnis: Text, den das Skript mit «Ausgabe» geschrieben hat.
// Fehler: 'abgebrochen', wenn die Abfrage abgebrochen wurde, sonst die Fehlermeldung des Skripts.
function runAsAdmin(script) {
  return new Promise((resolve, reject) => {
    const id = crypto.randomBytes(8).toString('hex');
    const out = path.join(os.tmpdir(), `lumen-admin-${id}.txt`);
    const err = path.join(os.tmpdir(), `lumen-admin-${id}-fehler.txt`);
    const inner = `$ErrorActionPreference = 'Stop'
$LumenAusgabe = ${psq(out)}
function Ausgabe($t) { Set-Content -LiteralPath $LumenAusgabe -Value $t -Encoding UTF8 }
try {
${script}
} catch { Set-Content -LiteralPath ${psq(err)} -Value $_.Exception.Message -Encoding UTF8; exit 1 }
exit 0`;
    const b64 = enc(inner);
    // Äussere Hülle (ohne Rechte): startet die innere mit «Als Administrator ausführen» und wartet
    const outer = `$ErrorActionPreference = 'Stop'
try { $p = Start-Process -FilePath ${psq(PS)} -Verb RunAs -Wait -PassThru -WindowStyle Hidden -ArgumentList '-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-EncodedCommand','${b64}' }
catch { [Console]::Error.WriteLine('ABGEBROCHEN ' + $_.Exception.Message); exit 2 }
exit $p.ExitCode`;
    execFile(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc(outer)], { windowsHide: true, maxBuffer: 1 << 22 }, (e, stdout, stderr) => {
      const lies = f => { try { return fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '').trim(); } catch { return ''; } };
      const text = lies(out), fehler = lies(err);
      fs.rmSync(out, { force: true }); fs.rmSync(err, { force: true });
      if (!e) return resolve(text);
      if (/ABGEBROCHEN/.test(stderr) || /1223|cancel|abgebrochen/i.test(stderr)) return reject(new Error('abgebrochen'));
      reject(new Error(fehler || String(stderr || e.message).trim()));
    });
  });
}

// PowerShell ohne besondere Rechte (z. B. im Wächter, der schon als SYSTEM läuft)
function ps(script, timeout = 60000) {
  return new Promise((resolve, reject) => {
    execFile(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc(`$ErrorActionPreference = 'Stop'\n` + script)],
      { windowsHide: true, timeout, maxBuffer: 1 << 24 }, (e, stdout, stderr) => e ? reject(new Error(String(stderr || e.message).trim())) : resolve(String(stdout)));
  });
}

module.exports = { runAsAdmin, ps, psq, PS, SID, aclSystemOrdner, aclGeheim, aclBriefkasten, aclErben };
