const s = await chrome.storage.local.get(['enabled', 'stats', 'pinHash']);
const on = s.enabled !== false;
document.getElementById('status').textContent = on
  ? 'Der Filter ist aktiv.' + (s.pinHash ? ' Einstellungen sind mit Passwort geschützt.' : ' Tipp: Lege in den Einstellungen ein Passwort fest.')
  : 'Der Filter ist ausgeschaltet.';
document.getElementById('pages').textContent = s.stats?.pages || 0;
document.getElementById('images').textContent = s.stats?.images || 0;
document.getElementById('opts').onclick = () => chrome.runtime.openOptionsPage();
