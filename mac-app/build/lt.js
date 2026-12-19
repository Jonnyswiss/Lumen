// Texte, die Lumen in fremde Webseiten einblendet (Passwort-Hinweis, Profil, YouTube), in der Sprache von Lumen.
// Fragt den Hauptprozess erst beim ersten Text, und nur nach den Texten dieser Liste.
const TEXTE = ['Anmelden als {0}', 'Gespeicherte Anmeldung wählen', '(ohne Benutzername)', '🔑 Starkes Passwort vorschlagen', '🔑 Vorgeschlagen. Lumen bietet das Speichern an.',
  'Passwort in Lumen aktualisieren?', 'Passwort in Lumen speichern?', '{0}{1} · verschlüsselt im Schlüsselbund', 'Aktualisieren', 'Speichern', 'Nicht jetzt', 'Nie für diese Seite',
  '💳 Zahlungsangaben einfüllen', '👤 Mit meinem Profil ausfüllen', 'YouTube in Ruhe', 'Lumen zeigt hier keine Empfehlungen. Such oben gezielt nach einem Video oder öffne deine Abos.',
  'Meine Abos öffnen', 'Dieser Suchbegriff ist gesperrt'];
let T = null;
module.exports = (s, ...werte) => {
  if (T === null) { try { T = require('electron').ipcRenderer.sendSync('lumen-inhalt-t', TEXTE) || {}; } catch { T = {}; } }
  const v = T[s] ?? s;
  return werte.length ? v.replace(/\{(\d)\}/g, (_, i) => werte[+i] ?? '') : v;
};
