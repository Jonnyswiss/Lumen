// Tagebuch-Datei verschlüsselt speichern: am Mac mit dem Lumen-Tresor (lib/tresor.js), unter Windows mit dem Windows-Konto (Electron safeStorage),
// wie Passwörter und Profil. So kann weder ein anderes Konto auf dem Gerät noch eine Kopie der Festplatte oder eines
// Backups das Tagebuch lesen. Ältere, unverschlüsselte Dateien werden beim nächsten Speichern verschlüsselt.
const fs = require('fs');

const MARKE = 'lumenTagebuch';
const verfuegbar = ss => { try { return !!ss && ss.isEncryptionAvailable(); } catch { return false; } };

// → { daten, verschluesselt, fehler }. fehler = true: Datei ist verschlüsselt, liess sich aber nicht öffnen
// (dann darf sie keinesfalls überschrieben werden).
function lesen(file, safeStorage) {
  let roh;
  try { roh = fs.readFileSync(file, 'utf8'); } catch { return { daten: null, verschluesselt: false, fehler: false }; }
  let j; try { j = JSON.parse(roh); } catch { return { daten: null, verschluesselt: false, fehler: true }; }
  if (!j || j[MARKE] !== 1) return { daten: j, verschluesselt: false, fehler: false };
  try { return { daten: JSON.parse(safeStorage.decryptString(Buffer.from(j.d, 'base64'))), verschluesselt: true, fehler: false }; }
  catch { return { daten: null, verschluesselt: true, fehler: true }; }
}

// Schreibt verschlüsselt, wenn möglich. Unverschlüsselt nur, wenn die Verschlüsselung auf diesem System fehlt
// und die Datei bisher auch nicht verschlüsselt war (nie zurück in Klartext).
function schreiben(file, daten, safeStorage, warVerschluesselt = false) {
  let inhalt;
  if (verfuegbar(safeStorage)) inhalt = JSON.stringify({ [MARKE]: 1, d: safeStorage.encryptString(JSON.stringify(daten)).toString('base64') });
  else if (!warVerschluesselt) inhalt = JSON.stringify(daten);
  else throw new Error('Verschlüsselung gerade nicht verfügbar');
  fs.writeFileSync(file + '.tmp', inhalt, { mode: 0o600 });
  fs.renameSync(file + '.tmp', file);
  try { fs.chmodSync(file, 0o600); } catch {}
  return inhalt.startsWith('{"' + MARKE);
}

module.exports = { lesen, schreiben, verfuegbar, MARKE };
