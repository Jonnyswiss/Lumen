// Verbindung zur Android-Seite: eine lokale Socket-Verbindung (nur 127.0.0.1, mit Geheimwort), Zeilen mit JSON.
'use strict';
const net = require('net');
let sock = null, puffer = '', handler = null;
const warte = new Map(); let nextRid = 1;
const vorStart = [];
function senden(o) {
  const z = JSON.stringify(o) + '\n';
  if (sock) sock.write(z); else vorStart.push(z);
}
function verbinden(port, token) {
  sock = net.connect({ host: '127.0.0.1', port: +port }, () => {
    sock.setNoDelay(true);
    sock.write(JSON.stringify({ t: 'hello', token }) + '\n');
    for (const z of vorStart.splice(0)) sock.write(z);
  });
  sock.setEncoding('utf8');
  sock.on('data', d => {
    puffer += d; let i;
    while ((i = puffer.indexOf('\n')) >= 0) { const z = puffer.slice(0, i); puffer = puffer.slice(i + 1); if (z) annehmen(z); }
  });
  sock.on('close', () => { console.log('[bridge] getrennt'); process.exit(0); });
  sock.on('error', e => console.log('[bridge] Fehler', e.message));
}
async function annehmen(z) {
  let m; try { m = JSON.parse(z); } catch { return; }
  if (m.t === 'answer') { const w = warte.get(m.rid); if (w) { warte.delete(m.rid); w(m.value); } return; }
  let r; try { r = handler ? await handler(m) : undefined; } catch (e) { r = { error: String(e && e.message || e) }; console.log('[bridge]', m.t, e && e.stack); }
  if (m.id != null) senden({ t: 'reply', id: m.id, value: r === undefined ? null : r });
}
module.exports = {
  verbinden,
  post: o => senden(o),
  request: (o, timeout = 10000) => new Promise(res => {
    const rid = nextRid++; warte.set(rid, res); senden({ ...o, rid });
    setTimeout(() => { if (warte.has(rid)) { warte.delete(rid); res(null); } }, timeout);
  }),
  onMessage: fn => { handler = fn; }
};
