// Tests für die Sofort-Meldungen (node --test test/meldung.test.js)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const M = require('../lib/meldung');

// RFC 8291, Anhang A
const A = {
  klartext: 'When I grow up, I want to be a watermelon',
  asPriv: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  uaPub: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  uaPriv: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  ergebnis: 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN'
};

test('Verschlüsselung entspricht RFC 8291', () => {
  const out = M.verschluesseln(A.klartext, A.uaPub, A.auth, { privat: A.asPriv, salt: A.salt });
  assert.strictEqual(out.toString('base64url'), A.ergebnis);
});

test('Handy kann den Inhalt entschlüsseln (Gegenprobe)', () => {
  const ua = crypto.createECDH('prime256v1'); ua.generateKeys();
  const auth = crypto.randomBytes(16);
  const body = M.verschluesseln('{"t":"hilfe"}', ua.getPublicKey().toString('base64url'), auth.toString('base64url'));
  const salt = body.subarray(0, 16), idlen = body[20], asPub = body.subarray(21, 21 + idlen), ct = body.subarray(21 + idlen);
  const h = (s, i, info, l) => Buffer.from(crypto.hkdfSync('sha256', i, s, info, l));
  const ikm = h(auth, ua.computeSecret(asPub), Buffer.concat([Buffer.from('WebPush: info\0'), ua.getPublicKey(), asPub]), 32);
  const d = crypto.createDecipheriv('aes-128-gcm', h(salt, ikm, Buffer.from('Content-Encoding: aes128gcm\0'), 16), h(salt, ikm, Buffer.from('Content-Encoding: nonce\0'), 12));
  d.setAuthTag(ct.subarray(ct.length - 16));
  const pt = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  assert.strictEqual(pt.subarray(0, -1).toString(), '{"t":"hilfe"}'); assert.strictEqual(pt[pt.length - 1], 2);
});

function vapidPaar() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const j = publicKey.export({ format: 'jwk' }), p = privateKey.export({ format: 'jwk' });
  return { vp: Buffer.concat([Buffer.from([4]), Buffer.from(j.x, 'base64url'), Buffer.from(j.y, 'base64url')]).toString('base64url'), vd: p.d, publicKey };
}

test('VAPID-Kopf ist gültig signiert', () => {
  const v = vapidPaar();
  const kopf = M.vapidKopf('https://web.push.apple.com/QGuQyavXutnMH', v.vp, v.vd, 1_800_000_000_000);
  const m = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/.exec(kopf);
  assert.ok(m); assert.strictEqual(m[4], v.vp);
  const claims = JSON.parse(Buffer.from(m[2], 'base64url'));
  assert.strictEqual(claims.aud, 'https://web.push.apple.com'); assert.strictEqual(claims.sub, 'mailto:kontakt.lumen@icloud.com');
  assert.ok(crypto.verify('sha256', Buffer.from(m[1] + '.' + m[2]), { key: v.publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url')));
});

test('Nur bekannte Mitteilungsdienste', () => {
  assert.ok(M.dienstErlaubt('https://web.push.apple.com/abc'));
  assert.ok(M.dienstErlaubt('https://fcm.googleapis.com/fcm/send/abc'));
  assert.ok(M.dienstErlaubt('https://updates.push.services.mozilla.com/wpush/v2/abc'));
  assert.ok(!M.dienstErlaubt('https://evil.example/push'));
  assert.ok(!M.dienstErlaubt('http://web.push.apple.com/abc'));
  assert.ok(!M.dienstErlaubt('https://web.push.apple.com:8443/abc'));
  assert.ok(!M.dienstErlaubt('https://push.apple.com.evil.example/abc'));
});

function abo(key, endpoint = 'https://web.push.apple.com/xyz') {
  const ua = crypto.createECDH('prime256v1'); ua.generateKeys(); const v = vapidPaar();
  const o = { e: endpoint, p: ua.getPublicKey().toString('base64url'), a: crypto.randomBytes(16).toString('base64url'), vp: v.vp, vd: v.vd, g: 'Pauls iPhone', t: 1 };
  return { blob: M.linkVerschluesseln(o, key), o };
}

test('Kopplungs-Link: nur mit dem richtigen Freigabe-Schlüssel', () => {
  const key = crypto.randomBytes(20);
  const { blob, o } = abo(key);
  assert.deepStrictEqual(M.aboAusLink(blob, key), { ...o });
  assert.strictEqual(M.aboAusLink(blob, crypto.randomBytes(20)), null);
  const kaputt = Buffer.from(blob, 'base64url'); kaputt[20] ^= 1;
  assert.strictEqual(M.aboAusLink(kaputt.toString('base64url'), key), null);
  assert.strictEqual(M.aboAusLink(abo(key, 'https://evil.example/x').blob, key), null);
});

function umgebung(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'meldung-'));
  const key = crypto.randomBytes(20); fs.writeFileSync(path.join(dir, 'freigabe.key'), key.toString('hex'));
  let t = new Date('2026-12-20T10:00:00').getTime();
  const gesendet = [], antworten = {};
  let status = 201;
  const m = M.create({ dir, now: () => t, geraet: () => 'Mac', uptime: () => 3600 * 24 * 30, senden: async (e, kopf, body) => { gesendet.push({ e, kopf, body }); return { status }; }, ...extra });
  return { dir, key, m, gesendet, antworten, setT: x => { t = x; }, get t() { return t; }, setStatus: s => { status = s; }, ant: (id, e, mehr) => { antworten[id] = { e, ...mehr }; } };
}
const id = () => crypto.randomBytes(16).toString('hex');
const warte = () => new Promise(r => setTimeout(r, 20));

test('Koppeln, Testmeldung, Drosselung, Sperren-Zählung', async () => {
  const u = umgebung();
  const i1 = id();
  u.m.auftrag({ cmd: 'meldung-abo', id: i1, blob: abo(u.key).blob }, u.ant, () => 'ok'); await warte();
  assert.strictEqual(u.antworten[i1].e, 'ok');
  assert.strictEqual(u.gesendet.length, 1); // «verbunden»
  assert.strictEqual(u.gesendet[0].kopf['Content-Encoding'], 'aes128gcm');
  const status = JSON.parse(fs.readFileSync(path.join(u.dir, 'meldung-status.json')));
  assert.strictEqual(status.abos.length, 1); assert.ok(!('vd' in status.abos[0]) && !('e' in status.abos[0]));
  assert.strictEqual(fs.statSync(path.join(u.dir, 'meldung.json')).mode & 0o777, 0o600);
  // Umgehung: einmal pro 30 Minuten
  assert.ok(u.m.melden('umgehung', 'vpn')); assert.ok(!u.m.melden('umgehung', 'vpn')); assert.ok(u.m.melden('umgehung', 'pin'));
  u.setT(u.t + 31 * 60000); assert.ok(u.m.melden('umgehung', 'vpn'));
  await warte(); const vorher = u.gesendet.length;
  // Zwei Sperren: noch nichts, die dritte in 10 Min.: Meldung
  u.m.sperre(); u.m.sperre(); await warte(); assert.strictEqual(u.gesendet.length, vorher);
  u.m.sperre(); await warte(); assert.strictEqual(u.gesendet.length, vorher + 1);
  // Falsche Kopplung
  const i2 = id(); u.m.auftrag({ cmd: 'meldung-abo', id: i2, blob: abo(crypto.randomBytes(20)).blob }, u.ant, () => 'ok');
  assert.strictEqual(u.antworten[i2].e, 'falsch');
});

test('Ohne Netz: Warteschlange, später nachgeschickt; 410 entfernt Abo', async () => {
  const u = umgebung();
  u.m.auftrag({ cmd: 'meldung-abo', id: id(), blob: abo(u.key).blob }, u.ant, () => 'ok'); await warte();
  u.setStatus(0); u.m.melden('hilfe'); await warte();
  assert.strictEqual(u.m.zustand.schlange.length, 1);
  u.setStatus(201); await u.m.abschicken();
  assert.strictEqual(u.m.zustand.schlange.length, 0);
  u.setStatus(410); u.m.melden('test'); await warte();
  assert.strictEqual(u.m.zustand.abos.length, 0);
});

test('Entfernen nur mit Passwort', async () => {
  const u = umgebung();
  u.m.auftrag({ cmd: 'meldung-abo', id: id(), blob: abo(u.key).blob }, u.ant, () => 'ok'); await warte();
  const i = id(); u.m.auftrag({ cmd: 'meldung-loeschen', id: i, abo: 'alle', pin: 'x' }, u.ant, () => 'falsch');
  assert.strictEqual(u.antworten[i].e, 'falsch'); assert.strictEqual(u.m.zustand.abos.length, 1);
  const j = id(); u.m.auftrag({ cmd: 'meldung-loeschen', id: j, abo: 'alle', pin: 'richtig' }, u.ant, () => 'ok');
  assert.strictEqual(u.antworten[j].e, 'ok'); assert.strictEqual(u.m.zustand.abos.length, 0);
});

test('Lebenszeichen, Wächter aus, Mac war weg', async () => {
  const u = umgebung();
  u.m.auftrag({ cmd: 'meldung-abo', id: id(), blob: abo(u.key).blob }, u.ant, () => 'ok'); await warte();
  u.m.tick({}); u.m.tick({}); await warte();
  const arten = () => u.m.zustand.zuletzt;
  assert.ok(arten()['leben:']); const n = u.gesendet.length;
  u.setT(u.t + 60000); u.m.tick({}); await warte(); assert.strictEqual(u.gesendet.length, n); // nur einmal am Tag
  u.m.tick({ enabled: false }); await warte(); assert.ok(arten()['umgehung:schutzAus']);
  // Neuer Wächter-Lauf, Mac lief durch (Uptime 30 Tage), 20 Min. Lücke → «Wächter war aus»
  const alt = u.t; u.setT(alt + 20 * 60000);
  const m2 = M.create({ dir: u.dir, now: () => u.t, geraet: () => 'Mac', uptime: () => 3600 * 24 * 30, senden: async () => ({ status: 201 }) });
  m2.tick({}); assert.ok(m2.zustand.zuletzt['umgehung:waechterAus']);
  // Neuer Lauf nach Neustart (Uptime 5 Min.) und 3 Tagen Pause → «zurück»
  u.setT(u.t + 3 * 86400000);
  const m3 = M.create({ dir: u.dir, now: () => u.t, geraet: () => 'Mac', uptime: () => 300, senden: async () => ({ status: 201 }) });
  m3.tick({}); assert.ok(m3.zustand.zuletzt['zurueck:']); assert.ok(!m3.zustand.zuletzt['umgehung:waechterAus'] || m3.zustand.zuletzt['umgehung:waechterAus'] === m2.zustand.zuletzt['umgehung:waechterAus']);
});

test('Wächter-Briefkasten: Kopplung, falsches Passwort, Siegel mit Anzahl Handys', async () => {
  const u = umgebung();
  const schutz = require('../lib/schutz').create({ dir: u.dir, app: path.join(u.dir, 'gibtsnicht.app'), plist: path.join(u.dir, 'x.plist'), win: false, root: false, meldung: u.m, now: () => u.t });
  schutz.setupInbox();
  const salt = 'abc', pinHash = crypto.pbkdf2Sync('richtig', salt, 200000, 32, 'sha256').toString('hex');
  fs.writeFileSync(path.join(u.dir, 'pin.json'), JSON.stringify({ pinHash, pinSalt: salt }));
  const job = (n, o) => fs.writeFileSync(path.join(schutz.INBOX, n + '.json'), JSON.stringify(o));
  const i1 = id(); job('1', { cmd: 'meldung-abo', id: i1, blob: abo(u.key).blob });
  await schutz.inbox(); await warte();
  const antwort = i => JSON.parse(fs.readFileSync(path.join(u.dir, 'antwort', i + '.json')));
  assert.strictEqual(antwort(i1).ergebnis, 'ok');
  for (let n = 0; n < 3; n++) job('p' + n, { cmd: 'pin', id: id(), pin: 'falsch' });
  await schutz.inbox(); await warte();
  assert.ok(u.m.zustand.zuletzt['umgehung:pin']);
  const i2 = id(); job('s', { cmd: 'siegel', id: i2, p: Buffer.from(JSON.stringify({ von: '2026-12-14', bis: '2026-12-20' })).toString('base64url') });
  await schutz.inbox();
  assert.strictEqual(JSON.parse(Buffer.from(antwort(i2).p, 'base64url')).ma, 1);
  const i3 = id(); job('h', { cmd: 'hilfe', id: i3 }); await schutz.inbox(); await warte();
  assert.strictEqual(antwort(i3).ergebnis, 'ok'); assert.ok(u.m.zustand.zuletzt['hilfe:']);
});
