// Apple-Kontakte (Kontakte-App des Macs, also auch die Kontakte des iPhones über iCloud) lesen und schreiben,
// über JavaScript for Automation wie beim Apple-Kalender (lib/termine.js). Werte gehen immer als Argument (JSON)
// an das Skript, nie in den Skripttext, damit Namen keinen Code einschleusen können.
const LABEL_LESEN = { mobile: 'mobil', iphone: 'mobil', home: 'privat', work: 'arbeit', main: 'privat', other: 'andere', 'home fax': 'andere', 'work fax': 'andere', pager: 'andere', school: 'andere' };
const LABEL_SCHREIBEN = { tel: { mobil: '_$!<Mobile>!$_', privat: '_$!<Home>!$_', arbeit: '_$!<Work>!$_', andere: '_$!<Other>!$_' }, mail: { privat: '_$!<Home>!$_', arbeit: '_$!<Work>!$_', andere: '_$!<Other>!$_' }, adr: { privat: '_$!<Home>!$_', arbeit: '_$!<Work>!$_', andere: '_$!<Other>!$_' } };
const artAus = (label, std) => { const l = String(label || '').replace(/^_\$!<|>!\$_$/g, '').toLowerCase(); return LABEL_LESEN[l] || std; };

const JXA_LESEN = `function run(argv) {
  const C = Application('Contacts'), P = C.people, out = [];
  const dt = d => d ? d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) : '';
  const v = f => { try { return f(); } catch (e) { return null; } };
  const ok = x => x && x.length === n && x.every(y => Array.isArray(y)) ? x : null;
  const ids = P.id(), n = ids.length;
  if (n > 5000) return JSON.stringify({ zuViele: n });
  const vn = P.firstName(), nn = P.lastName(), org = P.organization(), geb = v(() => P.birthDate()) || [], note = v(() => P.note()) || [], mod = v(() => P.modificationDate()) || [];
  const telV = ok(v(() => P.phones.value())), telL = ok(v(() => P.phones.label())), mV = ok(v(() => P.emails.value())), mL = ok(v(() => P.emails.label()));
  const aS = ok(v(() => P.addresses.street())), aZ = ok(v(() => P.addresses.zip())), aO = ok(v(() => P.addresses.city())), aC = ok(v(() => P.addresses.country())), aL = ok(v(() => P.addresses.label()));
  for (let i = 0; i < n; i++) {
    let p = null; const ein = () => p || (p = P.byId(ids[i]));
    const tv = telV ? telV[i] : v(() => ein().phones.value()) || [], tl = telL ? telL[i] : v(() => ein().phones.label()) || [];
    const mv = mV ? mV[i] : v(() => ein().emails.value()) || [], ml = mL ? mL[i] : v(() => ein().emails.label()) || [];
    const as = aS ? aS[i] : v(() => ein().addresses.street()) || [], az = aZ ? aZ[i] : v(() => ein().addresses.zip()) || [], ao = aO ? aO[i] : v(() => ein().addresses.city()) || [], ac = aC ? aC[i] : v(() => ein().addresses.country()) || [], al = aL ? aL[i] : v(() => ein().addresses.label()) || [];
    out.push({ id: ids[i], vn: vn[i] || '', nn: nn[i] || '', firma: org[i] || '', notiz: note[i] || '', geb: dt(geb[i]), t: mod[i] ? +mod[i] : 0,
      tel: tv.map((w, j) => ({ w: w || '', l: tl[j] || '' })), mail: mv.map((w, j) => ({ w: w || '', l: ml[j] || '' })),
      adr: as.map((s, j) => ({ strasse: s || '', plz: az[j] || '', ort: ao[j] || '', land: ac[j] || '', l: al[j] || '' })) });
  }
  return JSON.stringify({ kontakte: out });
}`;

const JXA_SCHREIBEN = `function run(argv) {
  const a = JSON.parse(argv[0]), C = Application('Contacts'), erg = { neu: {}, t: {}, fehler: 0 };
  const geb = s => { if (!s) return null; const m = /^(\\d{4}|-)-?(\\d\\d)-(\\d\\d)$/.exec(s); if (!m) return null; return new Date(m[1] === '-' ? 1604 : +m[1], +m[2] - 1, +m[3], 12); };
  const gleich = (alt, neu) => JSON.stringify(alt) === JSON.stringify(neu);
  function liste(p, feld, Art, werte, felder) {
    let alt = []; try { alt = p[feld]().map(x => felder.map(f => x[f]() || '')); } catch (e) {}
    const neu = werte.map(w => felder.map(f => w[f] || ''));
    if (gleich(alt, neu)) return;
    const el = p[feld]; for (let i = el.length - 1; i >= 0; i--) C.delete(el[i]);
    for (const w of werte) { const o = {}; for (const f of felder) if (w[f]) o[f] = w[f]; p[feld].push(Art(o)); }
  }
  function setzen(p, k) {
    p.firstName = k.vn || ''; p.lastName = k.nn || ''; p.organization = k.firma || ''; p.note = k.notiz || '';
    const g = geb(k.geb); try { if (g) p.birthDate = g; } catch (e) {}
    liste(p, 'phones', C.Phone, k.tel.map(t => ({ label: t.l, value: t.w })), ['label', 'value']);
    liste(p, 'emails', C.Email, k.mail.map(t => ({ label: t.l, value: t.w })), ['label', 'value']);
    liste(p, 'addresses', C.Address, k.adr.map(t => ({ label: t.l, street: t.strasse, zip: t.plz, city: t.ort, country: t.land })), ['label', 'street', 'zip', 'city', 'country']);
  }
  for (const k of a.neu) { try { const p = C.Person({ firstName: k.vn || '', lastName: k.nn || '' }); C.people.push(p); setzen(p, k); erg.neu[k.lid] = p.id(); } catch (e) { erg.fehler++; } }
  for (const k of a.aendern) { try { const p = C.people.byId(k.id); p.name(); setzen(p, k); } catch (e) { erg.fehler++; } }
  for (const id of a.loeschen) { try { C.delete(C.people.byId(id)); } catch (e) { erg.fehler++; } }
  try { C.save(); } catch (e) { return JSON.stringify({ ok: false, error: 'speichern' }); }
  for (const k of a.neu.concat(a.aendern)) { const id = erg.neu[k.lid] || k.id; try { if (id) erg.t[k.lid] = +C.people.byId(id).modificationDate(); } catch (e) {} }
  return JSON.stringify(erg);
}`;

const FEHLER_ZUGRIFF = 'Lumen darf die Kontakte noch nicht nutzen: Systemeinstellungen → Datenschutz & Sicherheit → Automation → Lumen → «Kontakte» einschalten.';
function osa(skript, arg, timeout) {
  return new Promise(resolve => {
    if (process.platform !== 'darwin') return resolve({ ok: false, error: 'Die Apple-Kontakte gehen nur auf dem Mac.' });
    require('child_process').execFile('/usr/bin/osascript', ['-l', 'JavaScript', '-e', skript, JSON.stringify(arg)], { timeout, maxBuffer: 1 << 26 }, (err, out, serr) => {
      if (err) return resolve({ ok: false, error: /-1743|not allowed|nicht erlaubt|Not authorized/i.test(String(serr)) ? FEHLER_ZUGRIFF : (err.killed ? 'Die Kontakte-App hat zu lange gebraucht. Versuch es gleich nochmals.' : 'Die Apple-Kontakte liessen sich nicht lesen.') });
      try { resolve({ ok: true, ...JSON.parse(out) }); } catch { resolve({ ok: false, error: 'Die Apple-Kontakte liessen sich nicht lesen.' }); }
    });
  });
}

// → { ok, kontakte: [{ id, vn, nn, firma, notiz, geb, t, tel, mail, adr }] } im Lumen-Format
async function lesen() {
  const r = await osa(JXA_LESEN, {}, 180000);
  if (!r.ok) return r;
  if (r.zuViele) return { ok: false, error: 'In den Apple-Kontakten sind ' + r.zuViele + ' Einträge. Lumen verknüpft höchstens 5000.' };
  const geb = s => /^1604-/.test(s) ? '--' + s.slice(5) : s;
  return { ok: true, kontakte: r.kontakte.map(k => ({ ...k, geb: geb(k.geb),
    tel: k.tel.map(t => ({ a: artAus(t.l, 'mobil'), w: t.w, al: t.l })), mail: k.mail.map(t => ({ a: artAus(t.l, 'privat'), w: t.w, al: t.l })),
    adr: k.adr.map(t => ({ a: artAus(t.l, 'privat'), strasse: t.strasse, plz: t.plz, ort: t.ort, land: t.land, al: t.l })) })) };
}
// raus: { neu, aendern, loeschen } aus kontakte.appleZusammen (Lumen-Kontakte) → { ok, neu: {lumenId: appleId}, t: {lumenId: zeit} }
async function schreiben(raus) {
  const lab = (f, x) => x.al || LABEL_SCHREIBEN[f][x.a] || LABEL_SCHREIBEN[f].andere;
  const um = k => ({ id: k.apple || '', lid: k.id, vn: k.vn, nn: k.nn, firma: k.firma, notiz: k.notiz, geb: k.geb || '',
    tel: k.tel.map(t => ({ w: t.w, l: lab('tel', t) })), mail: k.mail.map(t => ({ w: t.w, l: lab('mail', t) })), adr: k.adr.map(t => ({ ...t, l: lab('adr', t) })) });
  if (!raus.neu.length && !raus.aendern.length && !raus.loeschen.length) return { ok: true, neu: {}, t: {}, fehler: 0 };
  return osa(JXA_SCHREIBEN, { neu: raus.neu.slice(0, 2000).map(um), aendern: raus.aendern.slice(0, 2000).map(um), loeschen: raus.loeschen.slice(0, 500) }, 300000);
}

module.exports = { lesen, schreiben, artAus };
