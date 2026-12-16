if (window.top === window) chrome.runtime.sendMessage({ type: 'pageBlocked' });
document.getElementById('back').onclick = () => (history.length > 1 ? history.back() : location.replace('about:blank'));
if (location.hash === '#text') document.getElementById('why').textContent = 'Lumen hat diese Seite blockiert, weil ihr Text unangemessene Inhalte enthält.';
if (location.hash === '#suche') document.getElementById('why').textContent = 'Lumen hat diese Suche gesperrt, weil der Suchbegriff unangemessen ist.';
