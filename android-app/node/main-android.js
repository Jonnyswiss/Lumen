
// ======== Lumen für Android (angehängt an mac-app/main.js von android-app/werkzeuge/vorbereiten.py) ========
// Läuft im selben Bereich wie main.js und ersetzt nur, was es am Handy anders gibt.
;(function lumenAndroid() {
  const ab = require('../bridge');
  // Einstellungen an den Android-Wächter (App-Sperren, Zeitlimits, Systemfilter, Löschschutz) weitergeben
  const melden = () => {
    try {
      if (!s) return;
      ab.post({ t: 'android', op: 'einstellungen', s: {
        enabled: s.enabled !== false, blockedApps: s.blockedApps || [], appLimits: s.appLimits || [], quietFrom: s.quietFrom || '', quietTo: s.quietTo || '',
        systemWide: s.systemWide !== false, blockExtended: !!s.blockExtended, blockKeywords: s.blockKeywords !== false, blockDomains: s.blockDomains !== false,
        safeSearch: s.safeSearch !== false, allowlist: s.allowlist || [], blocklist: s.blocklist || [], geschuetzt: !!(s.pinHash && s.setupDone)
      } });
    } catch (e) { console.log('[android] melden', e); }
  };
  const bc = broadcast;
  broadcast = function (ch, data) { bc(ch, data); if (ch === 'settings-changed') melden(); };
  const rs = reloadSettings;
  reloadSettings = function () { rs.apply(this, arguments); melden(); };
  app.whenReady().then(() => { setTimeout(melden, 1500); setInterval(melden, 60000); });

  // Apps auf dem Handy statt Programme am Mac (Liste «Apps sperren»)
  listMacApps = async function () {
    const r = (await ab.request({ t: 'android', op: 'apps' }, 30000)) || [];
    const blocked = new Set((s.blockedApps || []).map(a => String(a).toLowerCase()));
    const list = r.map(a => ({ name: a.pkg, label: a.label, icon: a.icon || '', blocked: blocked.has(a.pkg.toLowerCase()) || blocked.has(String(a.label).toLowerCase()), system: false, locked: false }));
    return list;
  };
})();
