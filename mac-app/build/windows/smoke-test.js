// Prüft Lumen auf einem echten Windows (GitHub-Rechner): Schutz einrichten, Wächter, Sperren, Passwort, Aufheben.
// Aufruf (als Administrator, mit Node.js): node smoke-test.js
const fs = require('fs');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const APPDIR = 'C:\\Program Files\\Lumen\\resources\\app';
const L = m => require(path.join(APPDIR, 'lib', m));
const P = L('plattform');
const settings = L('settings');
const prozesse = L('win/prozesse');

let fehler = 0;
const ok = (b, text) => { console.log((b ? 'OK    ' : 'FEHLER ') + text); if (!b) fehler++; };
const warte = ms => new Promise(r => setTimeout(r, ms));
const json = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

(async () => {
  console.log('Systemordner', P.SYSTEM_DIR, '| App', P.APP, '| hosts', P.HOSTS);
  ok(fs.existsSync(P.appExe(P.APP)), 'Lumen.exe installiert');

  const liste = await prozesse.liste();
  ok(liste.length > 10, 'Prozessliste: ' + liste.length + ' Prozesse');
  const ich = liste.find(p => p.pid === process.pid);
  console.log('eigene Sitzung', ich && ich.sitzung);
  const d = await prozesse.details([process.pid]);
  ok(d[0] && /node\.exe$/i.test(d[0].p || '') && d[0].pr, 'Details zum eigenen Prozess: ' + JSON.stringify(d[0]));
  const sm = await prozesse.startmenue();
  ok(sm.length > 0, 'Startmenü: ' + sm.length + ' Verknüpfungen, z. B. ' + sm.slice(0, 5).map(x => x.n).join(', '));

  // Schutz einrichten (wie die Einrichtung in Lumen)
  settings.init(path.join(process.env.TEMP, 'lumen-test-user'));
  const s = settings.withPin({ ...settings.DEFAULTS, blockedApps: ['testsperre'], appLimits: [], setupDone: true }, 'testpasswort-123');
  try { await settings.protect(s, P.APP); ok(true, 'Schutz eingerichtet'); } catch (e) { ok(false, 'Schutz einrichten: ' + e.message); }
  ok(settings.isProtected(), 'geschützte Einstellungen vorhanden');
  ok(settings.daemonInstalled(), 'Wächter-Dienst eingerichtet');
  ok(json(path.join(P.SYSTEM_DIR, 'settings.json')).pinHash === 'waechter', 'Passwort-Prüfwert nicht in settings.json');
  const acl = execFileSync('icacls.exe', [path.join(P.SYSTEM_DIR, 'pin.json')]).toString();
  console.log(acl.trim());
  ok(!/S-1-5-32-545|Benutzer|BUILTIN\\Users/i.test(acl), 'pin.json für Benutzer nicht lesbar');
  console.log(execFileSync('schtasks.exe', ['/Query', '/TN', 'Lumen\\Waechter', '/V', '/FO', 'LIST']).toString().split('\n').slice(0, 14).join('\n'));

  // Test-Modus: Prozesse in Sitzung 0 einbeziehen (auf GitHub laufen alle Programme dort)
  fs.writeFileSync(path.join(P.SYSTEM_DIR, 'test-sitzung0'), '1');

  let lebt = false;
  for (let i = 0; i < 45 && !lebt; i++) { await warte(2000); const u = settings.readUsage(); lebt = !!u.updated && Date.now() - u.updated < 30000; }
  ok(lebt, 'Wächter läuft (Herzschlag in usage.json)');
  let hosts = ''; for (let i = 0; i < 10 && !hosts.includes('>>> Lumen'); i++) { await warte(1500); hosts = fs.readFileSync(P.HOSTS, 'utf8'); }
  ok(hosts.includes('>>> Lumen') && hosts.length < 200000, 'Sperrliste in hosts eingetragen (' + hosts.split('\n').length + ' Zeilen)');
  ok(fs.existsSync(path.join(P.RESERVE, 'Lumen.exe')), 'Reserve-Kopie vorhanden');

  // Passwort über den Wächter prüfen
  const geteilt = settings.load();
  ok(await settings.checkPinAsync(geteilt, 'testpasswort-123') === true, 'richtiges Passwort angenommen');
  ok(await settings.checkPinAsync(geteilt, 'falsch') === false, 'falsches Passwort abgelehnt');

  // Gesperrte App wird beendet
  fs.mkdirSync('C:\\lumentest', { recursive: true });
  fs.copyFileSync(path.join(process.env.SystemRoot, 'System32', 'ping.exe'), 'C:\\lumentest\\testsperre.exe');
  const kind = spawn('C:\\lumentest\\testsperre.exe', ['-n', '120', '127.0.0.1'], { stdio: 'ignore', windowsHide: true });
  let beendet = false; kind.on('exit', () => { beendet = true; });
  for (let i = 0; i < 20 && !beendet; i++) await warte(1500);
  ok(beendet, 'gesperrte App «testsperre» wurde beendet');
  if (!beendet) kind.kill();

  // Löschschutz: gelöschte App wird zurückgelegt
  try { fs.renameSync(P.APP, P.APP + '.weg'); } catch (e) { console.log('Umbenennen nicht möglich:', e.message); }
  let zurueck = false; for (let i = 0; i < 20 && !zurueck; i++) { await warte(1500); zurueck = fs.existsSync(P.appExe(P.APP)); }
  ok(zurueck, 'gelöschte App wieder hergestellt');
  fs.rmSync(P.APP + '.weg', { recursive: true, force: true });

  // Antrag zum Entfernen: Briefkasten beschreibbar
  try { fs.writeFileSync(path.join(P.SYSTEM_DIR, 'antrag', 'test-' + Date.now() + '.json'), JSON.stringify({ cmd: 'start' })); ok(true, 'Antrag in Briefkasten gelegt'); } catch (e) { ok(false, 'Briefkasten: ' + e.message); }
  let antrag = null; for (let i = 0; i < 10 && !antrag; i++) { await warte(1000); antrag = json(path.join(P.SYSTEM_DIR, 'entfernen.json')); }
  ok(antrag && antrag.status === 'wartet', 'Wächter hat Antrag angenommen');

  // Bleibt die Sperrliste bestehen (Virenschutz von Windows könnte sie zurücksetzen)?
  await warte(45000);
  const h2 = (() => { for (let i = 0; i < 20; i++) { try { return fs.readFileSync(P.HOSTS, 'utf8'); } catch {} } return ''; })();
  ok(h2.includes('>>> Lumen'), 'Sperrliste nach 45 s noch da (' + h2.split('\n').length + ' Zeilen)');
  try { console.log('Virenschutz-Meldungen:\n' + execFileSync('powershell.exe', ['-NoProfile', '-Command', 'Get-MpThreatDetection | Format-List ThreatID,Resources,InitialDetectionTime | Out-String; Get-MpThreat | Format-List ThreatName | Out-String']).toString().trim()); } catch (e) { console.log('Virenschutz nicht abfragbar', e.message); }
  { const t0 = Date.now(); let out = ''; try { out = execFileSync('powershell.exe', ['-NoProfile', '-Command', '[System.Net.Dns]::GetHostAddresses("www.google.com") | ForEach-Object { $_.IPAddressToString }']).toString().trim(); } catch {}
    const dauer = Date.now() - t0; console.log('www.google.com →', out.replace(/\s+/g, ' '), '(' + dauer + ' ms)');
    ok(dauer < 8000, 'Namensauflösung schnell (' + dauer + ' ms)');
    ok(/216\.239\.38\.120/.test(out), 'Google zeigt auf SafeSearch (forcesafesearch.google.com)'); }
  console.log('--- Wächter-Protokoll ---\n' + (fs.existsSync(path.join(P.SYSTEM_DIR, 'waechter.log')) ? fs.readFileSync(path.join(P.SYSTEM_DIR, 'waechter.log'), 'utf8').slice(-3000) : '(leer)'));

  if (process.argv.includes('--behalten')) { console.log('Schutz bleibt für weitere Tests eingerichtet'); process.exit(fehler ? 1 : 0); }
  // Schutz aufheben
  try { await settings.unprotect(); ok(true, 'Schutz aufgehoben'); } catch (e) { ok(false, 'Schutz aufheben: ' + e.message); }
  await warte(3000);
  ok(!fs.existsSync(P.SYSTEM_DIR), 'Systemordner entfernt');
  ok(!fs.readFileSync(P.HOSTS, 'utf8').includes('>>> Lumen'), 'hosts wieder sauber');
  let task = true; try { execFileSync('schtasks.exe', ['/Query', '/TN', 'Lumen\\Waechter'], { stdio: 'ignore' }); } catch { task = false; }
  ok(!task, 'Aufgabe entfernt');
  console.log(fehler ? `${fehler} Prüfungen fehlgeschlagen` : 'Alle Prüfungen bestanden');
  process.exit(fehler ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
