// «Zuhause schützen»: Familienfilter im Router einrichten und prüfen (gewählt 19.12.)
const $ = id => document.getElementById(id);
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let I = null, dienst = 'cleanbrowsing', router = '';

const ROUTER = {
  fritzbox: ['FRITZ!Box', d => `<ol>
    <li>«Router-Seite öffnen» drücken (oder <code>fritz.box</code> aufrufen) und mit dem FRITZ!Box-Kennwort anmelden.</li>
    <li>Links <b>Internet › Zugangsdaten</b> wählen, dann oben den Reiter <b>DNS-Server</b>.</li>
    <li>Bei DNSv4 <b>«Andere DNSv4-Server verwenden»</b> wählen. Bevorzugt: <code>${d.v4[0]}</code>, alternativ: <code>${d.v4[1]}</code>.</li>
    <li>Bei DNSv6 <b>«Andere DNSv6-Server verwenden»</b> wählen. Bevorzugt: <code>${d.v6[0]}</code>, alternativ: <code>${d.v6[1]}</code>. Das ist wichtig, sonst gehen manche Geräte über IPv6 am Filter vorbei.</li>
    <li>Ist weiter unten «Verschlüsselte Namensauflösung (DNS over TLS)» eingeschaltet, dort als Auflösungsname <code>${d.privat}</code> eintragen oder die Option ausschalten.</li>
    <li><b>Übernehmen</b> drücken. Danach unter <b>System › FRITZ!Box-Benutzer</b> das Kennwort von der Vertrauensperson ändern lassen.</li></ol>`],
  swisscom: ['Swisscom Internet-Box', d => `<p>Bei der Internet-Box lässt sich der DNS-Server je nach Modell und Software oft nicht ändern. So findest du es heraus:</p><ol>
    <li>«Router-Seite öffnen» drücken (meist <code>192.168.1.1</code>) und mit dem Gerätepasswort anmelden. Es steht auf dem Kleber an der Box.</li>
    <li>Den Expertenmodus einschalten und unter <b>Netzwerk</b> bzw. <b>DHCP</b> nach einem Feld «DNS-Server» suchen.</li>
    <li>Gibt es das Feld: <code>${d.v4[0]}</code> und <code>${d.v4[1]}</code> eintragen, falls möglich auch <code>${d.v6[0]}</code> und <code>${d.v6[1]}</code>, und speichern.</li></ol>
    ${OHNE_FELD}`],
  sunrise: ['Sunrise / UPC Connect Box', d => `<p>Bei vielen Boxen von Sunrise und UPC ist die DNS-Einstellung gesperrt. So findest du es heraus:</p><ol>
    <li>«Router-Seite öffnen» drücken (meist <code>192.168.1.1</code> oder <code>192.168.0.1</code>) und mit dem Passwort vom Kleber anmelden.</li>
    <li>Unter <b>Erweiterte Einstellungen › Netzwerk/LAN › DHCP</b> nach «DNS-Server» suchen.</li>
    <li>Gibt es das Feld: <code>${d.v4[0]}</code> und <code>${d.v4[1]}</code> eintragen (und wenn möglich die IPv6-Adressen), dann speichern.</li></ol>
    ${OHNE_FELD}`],
  salt: ['Salt Fiber Box', d => `<ol>
    <li>«Router-Seite öffnen» drücken (meist <code>192.168.1.1</code>) und mit dem Passwort vom Kleber anmelden.</li>
    <li>In den Einstellungen unter <b>Netzwerk › DHCP</b> bzw. <b>LAN</b> nach «DNS-Server» suchen.</li>
    <li>Gibt es das Feld: <code>${d.v4[0]}</code> und <code>${d.v4[1]}</code> eintragen (und wenn möglich die IPv6-Adressen), dann speichern.</li></ol>
    ${OHNE_FELD}`],
  andere: ['Anderer Router', d => `<ol>
    <li>«Router-Seite öffnen» drücken und mit dem Router-Passwort anmelden.</li>
    <li>In den Einstellungen nach <b>DNS</b> suchen. Meist steht es unter <b>Internet/WAN</b> (der Router fragt selbst beim Filter) oder unter <b>LAN/DHCP</b> (der Router gibt die Adressen an die Geräte weiter). Beides wirkt.</li>
    <li><code>${d.v4[0]}</code> und <code>${d.v4[1]}</code> eintragen. Gibt es IPv6-DNS, dort <code>${d.v6[0]}</code> und <code>${d.v6[1]}</code> eintragen oder die DNS-Server des Anbieters für IPv6 ausschalten.</li>
    <li>Speichern und das Router-Passwort von der Vertrauensperson ändern lassen.</li></ol>
    ${OHNE_FELD}`]
};
const OHNE_FELD = `<div class="hinweis"><b>Kein Feld für DNS?</b> Dann gibt es zwei Wege: die Geräte einzeln einstellen (Schritt 4), oder einen eigenen WLAN-Router wie eine FRITZ!Box oder ein Mesh-System hinter die Box hängen, das WLAN der Box ausschalten und den Filter im eigenen Router eintragen.</div>`;

const GERAETE = [
  ['Samsung-Fernseher', d => `Einstellungen › Allgemein › Netzwerk › Netzwerkstatus › IP-Einstellungen › DNS-Einstellung: <b>Manuell eingeben</b>, dann <code>${d.v4[0]}</code>.`],
  ['LG-Fernseher', d => `Einstellungen › Netzwerk › WLAN-Verbindung › Erweiterte WLAN-Einstellungen › Bearbeiten. «Automatisch festlegen» ausschalten und als DNS <code>${d.v4[0]}</code> eintragen.`],
  ['Fernseher mit Google TV oder Android TV (z. B. Sony, Philips)', d => `Einstellungen › Netzwerk und Internet › euer WLAN › IP-Einstellungen: <b>Statisch</b>. Die angezeigten Werte übernehmen und DNS 1 <code>${d.v4[0]}</code>, DNS 2 <code>${d.v4[1]}</code> eintragen.`],
  ['Apple TV', d => `Einstellungen › Netzwerk › WLAN › euer WLAN › DNS konfigurieren: <b>Manuell</b>, dann <code>${d.v4[0]}</code>.`],
  ['PlayStation 5', d => `Einstellungen › Netzwerk › Einstellungen › Internetverbindung einrichten. Beim WLAN die Optionstaste drücken › Erweiterte Einstellungen › DNS-Einstellungen: <b>Manuell</b>. Primär <code>${d.v4[0]}</code>, sekundär <code>${d.v4[1]}</code>.`],
  ['Xbox', d => `Einstellungen › Allgemein › Netzwerkeinstellungen › Erweiterte Einstellungen › DNS-Einstellungen: <b>Manuell</b>. Primär <code>${d.v4[0]}</code>, sekundär <code>${d.v4[1]}</code>.`],
  ['Nintendo Switch', d => `Systemeinstellungen › Internet › Interneteinstellungen › euer WLAN › Einstellungen ändern › DNS-Einstellungen: <b>Manuell</b>. Primär <code>${d.v4[0]}</code>, sekundär <code>${d.v4[1]}</code>.`],
  ['iPhone und iPad', d => `Einstellungen › WLAN › beim WLAN auf (i) tippen › DNS konfigurieren: <b>Manuell</b>, die vorhandenen Server löschen und <code>${d.v4[0]}</code> und <code>${d.v4[1]}</code> hinzufügen. Gilt nur für dieses WLAN.`],
  ['Android-Handy', d => `Einstellungen › Netzwerk und Internet › Privates DNS › Hostname des privaten DNS-Anbieters: <code>${d.privat}</code>. Das wirkt in jedem WLAN und auch mit mobilen Daten.`]
];

function zeigeDienste() {
  $('dienste').innerHTML = Object.entries(I.dienste).map(([k, d]) => `<label><input type="radio" name="dienst" value="${k}" ${k === dienst ? 'checked' : ''}><b>${esc(d.name)}</b>${k === 'cleanbrowsing' ? ' (empfohlen)' : ''}
    <small>${k === 'cleanbrowsing' ? 'Sperrt Erwachsenen-Seiten, erzwingt sicheres Suchen bei Google, Bing und YouTube und sperrt bekannte VPN- und Proxy-Seiten.' : 'Sperrt Erwachsenen-Seiten und Schadsoftware. Sicheres Suchen erzwingt er nicht in jedem Fall.'}</small></label>`).join('');
  for (const r of document.querySelectorAll('input[name=dienst]')) r.onchange = () => { dienst = r.value; window.lumen.zuhause('wahl', { dienst }); zeigeAlles(); };
  const d = I.dienste[dienst];
  const z = (l, v) => `<span>${l}</span><code>${esc(v)}</code><button class="kopie" data-v="${esc(v)}">Kopieren</button>`;
  $('adressen').innerHTML = z('DNS 1 (IPv4)', d.v4[0]) + z('DNS 2 (IPv4)', d.v4[1]) + z('DNS 1 (IPv6)', d.v6[0]) + z('DNS 2 (IPv6)', d.v6[1]) + z('Privates DNS', d.privat);
  for (const b of document.querySelectorAll('.kopie')) b.onclick = async () => { await window.lumen.zuhause('kopieren', b.dataset.v); b.textContent = 'Kopiert'; setTimeout(() => { b.textContent = 'Kopieren'; }, 1500); };
  $('dienstLink').innerHTML = `Mehr über ${esc(d.name)}: <a href="#" id="dienstSeite">Webseite des Dienstes</a>`;
  $('dienstSeite').onclick = ev => { ev.preventDefault(); window.lumen.zuhause('webseite', dienst); };
}
function zeigeRouter() {
  const r = router || 'fritzbox';
  $('router').innerHTML = Object.entries(ROUTER).map(([k, [n]]) => `<button data-k="${k}" class="${k === r ? 'an' : ''}">${esc(n)}</button>`).join('');
  for (const b of $('router').querySelectorAll('button')) b.onclick = () => { router = b.dataset.k; window.lumen.zuhause('wahl', { router }); zeigeRouter(); };
  $('anleitung').innerHTML = ROUTER[r][1](I.dienste[dienst]);
}
function zeigeGeraete() {
  const d = I.dienste[dienst];
  $('geraete').innerHTML = GERAETE.map(([n, f]) => `<details><summary>${esc(n)}</summary><p>${f(d)}</p></details>`).join('') +
    '<p class="klein" style="margin-top:10px">Tipp: Die Kinder- und Familieneinstellungen von Konsolen und Fernsehern mit einem eigenen PIN schützen deren Einstellungen zusätzlich. Den PIN bewahrt die Vertrauensperson auf.</p>';
}
function zeigeAlles() { zeigeDienste(); zeigeRouter(); zeigeGeraete(); }

const TEXT = {
  ok: ['✓', 'Der Filter im WLAN wirkt', 'Der Router sperrt Erwachsenen-Seiten für alle Geräte in diesem Netz.'],
  teil: ['!', 'Der Filter wirkt mit Lücken', 'Der Router filtert, aber dieses Gerät kennt noch einen Namensserver, der nicht filtert. Oft ist das der IPv6-Server des Anbieters: Trag im Router auch die beiden IPv6-Adressen ein.'],
  geraet: ['!', 'Nur dieser Computer ist eingestellt', 'Die Filter-Adressen stehen in diesem Computer, nicht im Router. Fernseher, Konsolen und Gäste sind noch nicht geschützt.'],
  nein: ['✕', 'Der Filter wirkt noch nicht', 'In diesem WLAN lassen sich Erwachsenen-Seiten noch finden. Folge den Schritten unten.'],
  offline: ['…', 'Gerade nicht prüfbar', 'Lumen erreicht keinen Namensserver. Bist du mit dem WLAN verbunden?']
};
function zeigeErgebnis(p, alt) {
  const u = p.urteil, [ic, t, k] = TEXT[u] || TEXT.offline;
  const sum = $('sum'); sum.className = 'sum ' + u;
  const zeit = p.zeit || alt?.zeit;
  const ja = v => v ? 'ja' : 'nein';
  const zeilen = alt ? '' : `<ul class="zeilen">
    ${p.gateway ? `<li><span>Router</span><span>${esc(p.routerTyp && ROUTER[p.routerTyp] ? ROUTER[p.routerTyp][0] : 'erkannt')} (${esc(p.gateway)})</span></li>` : ''}
    ${p.router ? `<li><span>Sicheres Suchen bei Google erzwungen</span><span>${ja(p.router.safe)}</span></li><li><span>YouTube eingeschränkt</span><span>${ja(p.router.yt)}</span></li>` : ''}
    ${p.luecken && p.luecken.length ? `<li><span>Namensserver ohne Filter</span><span>${p.luecken.map(esc).join(', ')}</span></li>` : ''}
  </ul>`;
  sum.innerHTML = `<i>${ic}</i><div>${t}<small>${k}${zeit ? ` Geprüft ${new Date(zeit).toLocaleString((window.LUMEN_LOCALE || 'de-CH'), { dateStyle: 'short', timeStyle: 'short' })}.` : ''}</small>${zeilen}</div>`;
}

async function pruefen() {
  const b = $('pruefen'); b.disabled = true; b.textContent = 'Prüfe …';
  try {
    const p = await window.lumen.zuhause('pruefen');
    if (p && p.aus) return;
    if (p) {
      zeigeErgebnis(p);
      if (!router && p.routerTyp) { router = p.routerTyp; window.lumen.zuhause('wahl', { router }); zeigeRouter(); }
    }
  } finally { b.disabled = false; b.textContent = 'Jetzt prüfen'; }
}

(async () => {
  I = await window.lumen.zuhause('info');
  if (!I || I.aus) { document.querySelector('main').innerHTML = '<h1>Zuhause schützen</h1><p class="sub">Diese Seite ist ausgeschaltet. Die Vertrauensperson schaltet sie in den Einstellungen unter Filter ein.</p>'; return; }
  dienst = I.dienst || 'cleanbrowsing'; router = I.router || '';
  zeigeAlles();
  if (I.letzte) zeigeErgebnis(I.letzte, I.letzte);
  $('pruefen').onclick = pruefen;
  $('routerOeffnen').onclick = async () => { const ok = await window.lumen.zuhause('router'); if (!ok) { $('routerOeffnen').textContent = 'Router nicht gefunden. Bist du mit dem WLAN zu Hause verbunden?'; setTimeout(() => { $('routerOeffnen').textContent = 'Router-Seite öffnen'; }, 4000); } };
  $('zuEinst').onclick = ev => { ev.preventDefault(); window.lumen.ui('seite', 'settings'); };
})();
