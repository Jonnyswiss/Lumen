// Windows: Liste der Programme für die Einstellungen (Apps sperren, Zeitlimits).
// Quelle sind die Verknüpfungen im Startmenü (für alle Konten und das eigene Konto), wie Windows sie in «Alle Apps» zeigt.
const fs = require('fs');
const path = require('path');
const { BROWSER_EXE } = require('./prozesse');

// Namen, unter denen die Browser in der Sperrliste stehen (gleich wie am Mac)
const KANON = { 'google chrome': 'Google Chrome', 'microsoft edge': 'Microsoft Edge', firefox: 'Firefox', 'brave browser': 'Brave Browser', opera: 'Opera',
  vivaldi: 'Vivaldi', 'internet explorer': 'Internet Explorer', duckduckgo: 'DuckDuckGo', arc: 'Arc', 'zen browser': 'Zen Browser', chromium: 'Chromium', min: 'Min' };
// Diese Programme braucht Windows oder Lumen selbst; sie lassen sich nicht sperren
const GESCHUETZT = new Set(['lumen', 'explorer', 'datei-explorer', 'file explorer', 'einstellungen', 'settings', 'task-manager', 'task manager', 'eingabeaufforderung', 'command prompt', 'windows powershell', 'terminal']);
const UNWICHTIG = /(deinstall|uninstall|entfernen|readme|liesmich|hilfe|help|handbuch|manual|website|webseite|support|release notes|lizenz|license|updater?$)/i;

function ordner(app) {
  const pd = process.env.ProgramData || 'C:\\ProgramData', ad = process.env.APPDATA || path.join(app.getPath('home'), 'AppData', 'Roaming');
  return [path.join(pd, 'Microsoft', 'Windows', 'Start Menu', 'Programs'), path.join(ad, 'Microsoft', 'Windows', 'Start Menu', 'Programs')];
}
function lnks(dir, tiefe = 0, out = []) {
  let eintraege = []; try { eintraege = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of eintraege) {
    const p = path.join(dir, e.name);
    if (e.isDirectory() && tiefe < 3) lnks(p, tiefe + 1, out);
    else if (e.isFile() && /\.lnk$/i.test(e.name)) out.push(p);
  }
  return out;
}

async function liste({ app, shell }, blockedApps = []) {
  const blocked = new Set(blockedApps.map(a => String(a).toLowerCase()));
  const found = new Map();
  for (const dir of ordner(app)) {
    for (const lnk of lnks(dir)) {
      let ziel = '';
      try { ziel = shell.readShortcutLink(lnk).target || ''; } catch { continue; }
      if (!/\.exe$/i.test(ziel)) continue;
      let name = path.basename(lnk, '.lnk');
      if (UNWICHTIG.test(name)) continue;
      const exe = path.basename(ziel).toLowerCase();
      if (BROWSER_EXE[exe] && KANON[BROWSER_EXE[exe]]) name = KANON[BROWSER_EXE[exe]];
      const key = name.toLowerCase();
      if (found.has(key)) continue;
      const system = /\\windows\\/i.test(ziel);
      found.set(key, { name, label: name, ziel, system, locked: GESCHUETZT.has(key) || exe === 'lumen.exe' || exe === 'explorer.exe' });
    }
  }
  const list = [...found.values()].sort((a, b) => a.label.localeCompare(b.label, 'de'));
  for (const a of list) {
    try { const img = await app.getFileIcon(a.ziel, { size: 'normal' }); a.icon = img.isEmpty() ? '' : img.toDataURL(); } catch { a.icon = ''; }
    a.blocked = blocked.has(a.name.toLowerCase());
    delete a.ziel;
  }
  // auch gesperrte Apps zeigen, die (noch) nicht installiert sind
  const NUR_MAC = new Set(['safari', 'orion']);
  for (const b of blockedApps) if (!found.has(String(b).toLowerCase()) && !NUR_MAC.has(String(b).toLowerCase())) list.push({ name: b, label: b, icon: '', blocked: true, missing: true });
  return list;
}

module.exports = { liste };
