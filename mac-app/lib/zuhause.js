// «Zuhause schützen»: Prüfung, ob das Heimnetz (Router) Adressen über einen Familienfilter auflöst.
// Gewählt 19.12.: Familien-DNS im Router (CleanBrowsing Family empfohlen, Cloudflare 1.1.1.3 als Alternative),
// dazu Anleitung für Router und Geräte. Lumen selbst betreibt keinen Server und schickt keine Daten weg:
// Die Prüfung stellt nur gewöhnliche Adressanfragen an die Namensserver, die das Netz ohnehin nutzt.
const dns = require('dns');
const { execFile } = require('child_process');

const DIENSTE = {
  cleanbrowsing: {
    name: 'CleanBrowsing Family', v4: ['185.228.168.168', '185.228.169.168'], v6: ['2a0d:2a00:1::', '2a0d:2a00:2::'],
    privat: 'family-filter-dns.cleanbrowsing.org', seite: 'https://cleanbrowsing.org/filters/'
  },
  cloudflare: {
    name: 'Cloudflare für Familien', v4: ['1.1.1.3', '1.0.0.3'], v6: ['2606:4700:4700::1113', '2606:4700:4700::1003'],
    privat: 'family.cloudflare-dns.com', seite: 'https://blog.cloudflare.com/introducing-1-1-1-1-for-families/'
  }
};
// Bekannte Seiten, die jeder Familienfilter sperrt, und eine harmlose Gegenprobe
const PROBE_SPERREN = ['pornhub.com', 'xvideos.com'];
const PROBE_HARMLOS = 'wikipedia.org';
const SAFE_IPS = ['216.239.38.120']; // forcesafesearch.google.com / restrict.youtube.com
const YT_IPS = ['216.239.38.119', '216.239.38.120']; // restrictmoderate / restrict.youtube.com

function istSperrAntwort(ips) {
  return !ips.length || ips.every(ip => ip === '0.0.0.0' || ip === '::' || /^127\./.test(ip) || ip === '::1');
}
// Eine Adresse über einen bestimmten Namensserver auflösen. 'gesperrt' heisst: keine echte Adresse.
function frage(server, host, timeout = 2500) {
  return new Promise(resolve => {
    const r = new dns.Resolver({ timeout, tries: 2 });
    try { r.setServers([server]); } catch { return resolve({ fehler: 'server' }); }
    r.resolve4(host, (err, ips) => {
      if (!err) return resolve({ ips });
      if (['ENOTFOUND', 'ENODATA', 'NXDOMAIN', 'EREFUSED', 'ESERVFAIL'].includes(err.code)) return resolve({ ips: [], code: err.code });
      resolve({ fehler: err.code || 'unbekannt' });
    });
  });
}
async function pruefeServer(server) {
  const harmlos = await frage(server, PROBE_HARMLOS);
  if (harmlos.fehler || istSperrAntwort(harmlos.ips || [])) return { server, erreichbar: false };
  const proben = await Promise.all(PROBE_SPERREN.map(h => frage(server, h)));
  const gesperrt = proben.every(p => !p.fehler && istSperrAntwort(p.ips));
  const [g, y] = await Promise.all([frage(server, 'www.google.com'), frage(server, 'www.youtube.com')]);
  const safe = !g.fehler && (g.ips || []).some(ip => SAFE_IPS.includes(ip));
  const yt = !y.fehler && (y.ips || []).some(ip => YT_IPS.includes(ip));
  return { server, erreichbar: true, gesperrt, safe, yt };
}

function sh(cmd, args) {
  return new Promise(resolve => execFile(cmd, args, { timeout: 4000, windowsHide: true }, (e, out) => resolve(e ? '' : String(out))));
}
// Router-Adresse (Standard-Gateway) des aktuellen Netzes; auf dem Mac auch die Namensserver, die der Router per DHCP verteilt
async function gateway() {
  if (process.platform === 'darwin') {
    const out = await sh('/sbin/route', ['-n', 'get', 'default']);
    const gw = (/gateway:\s*([0-9.]+)/.exec(out) || [])[1] || '';
    const ifc = (/interface:\s*(\w+)/.exec(out) || [])[1] || '';
    let dhcp = [];
    if (ifc) {
      const pk = await sh('/usr/sbin/ipconfig', ['getpacket', ifc]);
      const m = /domain_name_server[^:]*:\s*\{([^}]*)\}/.exec(pk);
      if (m) dhcp = m[1].split(',').map(x => x.trim()).filter(Boolean);
    }
    return { gw, dhcp };
  }
  if (process.platform === 'win32') {
    const out = await sh('powershell.exe', ['-NoProfile', '-Command', "(Get-NetRoute -DestinationPrefix '0.0.0.0/0' | Sort-Object RouteMetric | Select-Object -First 1).NextHop"]);
    return { gw: (/([0-9]{1,3}(\.[0-9]{1,3}){3})/.exec(out) || [])[1] || '', dhcp: null };
  }
  const out = await sh('ip', ['route', 'show', 'default']);
  return { gw: (/via\s+([0-9.]+)/.exec(out) || [])[1] || '', dhcp: null };
}
function privatIp(ip) { return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(ip || ''); }

// Router am Seitentitel der Anmeldeseite erkennen (nur im eigenen Netz, kein fremder Dienst)
const ROUTER = [
  [/fritz!?\s*box/i, 'fritzbox'], [/swisscom|internet-?box/i, 'swisscom'], [/sunrise|connect\s*box|upc/i, 'sunrise'],
  [/salt/i, 'salt'], [/speedport|telekom/i, 'andere'], [/tp-?link|deco|netgear|asus|linksys|ubiquiti|unifi|eero|google\s*(wifi|nest)/i, 'andere']
];
function routerAusTitel(text) {
  const t = String(text || '');
  for (const [re, k] of ROUTER) if (re.test(t)) return k;
  return '';
}
async function routerErkennen(gw, fetchFn) {
  if (!privatIp(gw) || !fetchFn) return '';
  try {
    const r = await Promise.race([fetchFn('http://' + gw + '/'), new Promise((_, no) => setTimeout(() => no(new Error('zeit')), 3000))]);
    const html = (await r.text()).slice(0, 20000);
    const titel = (/<title[^>]*>([^<]*)/i.exec(html) || [])[1] || '';
    return routerAusTitel(titel) || routerAusTitel(html.slice(0, 4000));
  } catch { return ''; }
}

// Gesamtprüfung: zuerst der Router selbst, dann die Namensserver, die dieses Gerät gerade nutzt.
async function pruefen({ fetchFn } = {}) {
  const { gw, dhcp } = await gateway();
  const system = dns.getServers().map(s => s.replace(/^\[|\](:\d+)?$/g, '').replace(/%.*$/, '')).filter(Boolean);
  const kandidaten = [...new Set([gw, ...system].filter(Boolean))];
  const ergebnisse = await Promise.all(kandidaten.map(pruefeServer));
  const router = ergebnisse.find(e => e.server === gw) || null;
  const aktiv = ergebnisse.filter(e => e.erreichbar);
  const istFamilie = ip => Object.values(DIENSTE).some(d => d.v4.includes(ip) || d.v6.includes(ip));
  const dienst = system.some(istFamilie);
  // Verteilt der Router selbst die Familien-Adressen (DHCP), ist das ganze Netz geschützt, nicht nur dieses Gerät
  const perDhcp = !!(dhcp && dhcp.length && dhcp.every(istFamilie));
  return {
    gateway: gw, routerTyp: await routerErkennen(gw, fetchFn), server: ergebnisse,
    router: router && router.erreichbar ? router : null,
    alleGefiltert: aktiv.length > 0 && aktiv.every(e => e.gesperrt),
    luecken: aktiv.filter(e => !e.gesperrt).map(e => e.server),
    perDhcp, nurDiesesGeraet: dienst && !perDhcp && !(router && router.erreichbar && router.gesperrt),
    offline: aktiv.length === 0, zeit: Date.now()
  };
}
// Gesamturteil für die Anzeige: 'ok' | 'teil' | 'nein' | 'geraet' | 'offline'
function urteil(p) {
  if (!p || p.offline) return 'offline';
  const netz = (p.router && p.router.gesperrt) || p.perDhcp;
  if (netz && p.alleGefiltert) return 'ok';
  if (netz) return 'teil';
  if (p.nurDiesesGeraet) return 'geraet';
  return 'nein';
}

module.exports = { DIENSTE, pruefen, pruefeServer, urteil, istSperrAntwort, routerAusTitel, privatIp };
