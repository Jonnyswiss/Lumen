// Prüft die Heimnetz-Prüfung («Zuhause schützen») gegen kleine Test-Namensserver auf diesem Rechner.
// Start: node --test test/*.test.js
const test = require('node:test');
const assert = require('node:assert');
const dgram = require('dgram');
const z = require('../lib/zuhause');

// Minimaler DNS-Server: beantwortet A-Anfragen nach Tabelle, sonst NXDOMAIN
function dnsServer(tabelle) {
  return new Promise(resolve => {
    const s = dgram.createSocket('udp4');
    s.on('message', (msg, rinfo) => {
      let i = 12; const labels = [];
      while (msg[i]) { labels.push(msg.slice(i + 1, i + 1 + msg[i]).toString()); i += msg[i] + 1; }
      const qEnd = i + 5, name = labels.join('.').toLowerCase();
      const ip = tabelle[name];
      const head = Buffer.from(msg.slice(0, 12));
      head.writeUInt16BE(ip ? 0x8180 : 0x8183, 2); head.writeUInt16BE(1, 4); head.writeUInt16BE(ip ? 1 : 0, 6); head.writeUInt16BE(0, 8); head.writeUInt16BE(0, 10);
      const q = msg.slice(12, qEnd);
      const teile = [head, q];
      if (ip) teile.push(Buffer.from([0xc0, 0x0c, 0, 1, 0, 1, 0, 0, 0, 60, 0, 4, ...ip.split('.').map(Number)]));
      s.send(Buffer.concat(teile), rinfo.port, rinfo.address);
    });
    s.bind(0, '127.0.0.1', () => resolve(s));
  });
}
const adr = s => '127.0.0.1:' + s.address().port;

test('Sperrantworten erkennen', () => {
  assert.ok(z.istSperrAntwort([]));
  assert.ok(z.istSperrAntwort(['0.0.0.0']));
  assert.ok(!z.istSperrAntwort(['185.15.58.224']));
});

test('Familienfilter: sperrt, erzwingt SafeSearch und YouTube', async () => {
  const s = await dnsServer({ 'wikipedia.org': '185.15.58.224', 'www.google.com': '216.239.38.120', 'www.youtube.com': '216.239.38.119' });
  const r = await z.pruefeServer(adr(s)); s.close();
  assert.deepStrictEqual(r, { server: r.server, erreichbar: true, gesperrt: true, safe: true, yt: true });
});

test('Cloudflare-Art (0.0.0.0) gilt als gesperrt', async () => {
  const s = await dnsServer({ 'wikipedia.org': '185.15.58.224', 'pornhub.com': '0.0.0.0', 'xvideos.com': '0.0.0.0', 'www.google.com': '142.250.1.1', 'www.youtube.com': '142.250.1.2' });
  const r = await z.pruefeServer(adr(s)); s.close();
  assert.strictEqual(r.gesperrt, true); assert.strictEqual(r.safe, false);
});

test('Ungefilterter Server wird als Lücke erkannt', async () => {
  const s = await dnsServer({ 'wikipedia.org': '185.15.58.224', 'pornhub.com': '66.254.114.41', 'xvideos.com': '185.88.181.2', 'www.google.com': '142.250.1.1', 'www.youtube.com': '142.250.1.2' });
  const r = await z.pruefeServer(adr(s)); s.close();
  assert.strictEqual(r.erreichbar, true); assert.strictEqual(r.gesperrt, false);
});

test('Server, der nichts auflöst, gilt als nicht erreichbar', async () => {
  const s = await dnsServer({});
  const r = await z.pruefeServer(adr(s)); s.close();
  assert.strictEqual(r.erreichbar, false);
});

test('Urteil', () => {
  assert.strictEqual(z.urteil({ offline: true }), 'offline');
  assert.strictEqual(z.urteil({ router: { gesperrt: true }, alleGefiltert: true }), 'ok');
  assert.strictEqual(z.urteil({ router: { gesperrt: true }, alleGefiltert: false }), 'teil');
  assert.strictEqual(z.urteil({ router: null, perDhcp: true, alleGefiltert: true }), 'ok');
  assert.strictEqual(z.urteil({ router: null, nurDiesesGeraet: true }), 'geraet');
  assert.strictEqual(z.urteil({ router: { gesperrt: false } }), 'nein');
});

test('Router am Titel erkennen', () => {
  assert.strictEqual(z.routerAusTitel('FRITZ!Box'), 'fritzbox');
  assert.strictEqual(z.routerAusTitel('Internet-Box'), 'swisscom');
  assert.strictEqual(z.routerAusTitel('Sunrise Internet Box'), 'sunrise');
  assert.strictEqual(z.routerAusTitel('irgendwas'), '');
});
