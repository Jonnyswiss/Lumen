// Eigene Termine des Lumen-Kalenders (bleiben auf diesem Mac) und Anbindung an den Apple-Kalender (über die Kalender-App)
const fs = require('fs');
const path = require('path');

const FARBEN = ['gold', 'salbei', 'himmel', 'wein', 'violett', 'navy'];
const WDH = ['', 'taeglich', 'woechentlich', 'zweiwoechentlich', 'monatlich', 'jaehrlich'];
const ERIN = [0, 10, 30, 60, 1440];
const istDatum = s => /^\d{4}-\d\d-\d\d$/.test(s || '') && !isNaN(new Date(s + 'T00:00'));
const istZeit = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || '');
const p2 = n => String(n).padStart(2, '0');
const key = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
const lokal = d => key(d) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes());
const neueId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// behalten: Zeitpunkt der letzten Änderung übernehmen (beim Laden und beim Abgleich), sonst ist es eine neue Änderung
function bereinigen(x, behalten) {
  if (!x || typeof x.t !== 'string' || !x.t.trim() || !istDatum(x.datum)) return null;
  const ganz = !!x.ganz, bisDatum = istDatum(x.bisDatum) && x.bisDatum >= x.datum ? x.bisDatum : x.datum;
  let von = ganz ? '' : (istZeit(x.von) ? x.von : '09:00'), bis = ganz ? '' : (istZeit(x.bis) ? x.bis : '');
  if (!ganz && (!bis || (bisDatum === x.datum && bis <= von))) { const [h, m] = von.split(':').map(Number); bis = p2(Math.min(23, h + 1)) + ':' + p2(h >= 23 ? 59 : m); }
  return {
    id: /^[a-z0-9]{4,24}$/.test(x.id || '') ? x.id : neueId(), t: x.t.trim().slice(0, 200), ganz, datum: x.datum, bisDatum, von, bis,
    wdh: WDH.includes(x.wdh) ? x.wdh : '', wdhBis: istDatum(x.wdhBis) && x.wdhBis >= x.datum ? x.wdhBis : '',
    erin: ERIN.includes(x.erin) ? x.erin : null, farbe: FARBEN.includes(x.farbe) ? x.farbe : 'gold',
    ort: String(x.ort || '').trim().slice(0, 200), notiz: String(x.notiz || '').trim().slice(0, 2000), geaendert: behalten && +x.geaendert > 0 && +x.geaendert < 1e14 ? +x.geaendert : Date.now()
  };
}

class Termine {
  constructor(dir) { this.datei = path.join(dir, 'termine.json'); this.d = null; }
  laden() {
    if (this.d) return this.d;
    try { const j = JSON.parse(fs.readFileSync(this.datei, 'utf8')); this.d = { termine: (j.termine || []).map(x => bereinigen(x, true)).filter(Boolean), ebenen: j.ebenen || {}, appleAus: Array.isArray(j.appleAus) ? j.appleAus.filter(s => typeof s === 'string').slice(0, 50) : [], ansicht: j.ansicht || 'monat', erinnert: j.erinnert || {} }; }
    catch { this.d = { termine: [], ebenen: {}, appleAus: [], ansicht: 'monat', erinnert: {} }; }
    return this.d;
  }
  speichern() { const tmp = this.datei + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(this.d), { mode: 0o600 }); fs.renameSync(tmp, this.datei); }
  setzen(x) {
    const t = bereinigen(x); if (!t) return { ok: false, error: 'Titel oder Datum fehlt.' };
    const d = this.laden(), i = d.termine.findIndex(y => y.id === t.id);
    if (i >= 0) d.termine[i] = t; else { if (d.termine.length >= 5000) return { ok: false, error: 'Zu viele Termine.' }; d.termine.push(t); }
    for (const k of Object.keys(d.erinnert)) if (k.startsWith(t.id + '|')) delete d.erinnert[k];
    this.speichern(); return { ok: true, id: t.id };
  }
  loeschen(id) { const d = this.laden(), n = d.termine.length; d.termine = d.termine.filter(t => t.id !== id); if (d.termine.length !== n) this.speichern(); return { ok: true }; }
  // Alle Vorkommen im Zeitraum [von, bis) als Liste mit lokaler Start- und Endzeit
  vorkommen(von, bis, such) {
    const a = new Date(von + 'T00:00'), b = new Date(bis + 'T00:00'), out = [], q = String(such || '').trim().toLowerCase();
    for (const t of this.laden().termine) {
      if (q && !(t.t + ' ' + t.ort + ' ' + t.notiz).toLowerCase().includes(q)) continue;
      for (const [s, e] of zeiten(t, a, b)) out.push({ id: t.id, t: t.t, s: lokal(s), e: lokal(e), a: t.ganz, farbe: t.farbe, ort: t.ort, notiz: t.notiz, wdh: !!t.wdh, wdhArt: t.wdh, wdhBis: t.wdhBis, erin: t.erin, sd: t.datum + 'T' + (t.ganz ? '00:00' : t.von), ed: t.bisDatum + 'T' + (t.ganz ? '00:00' : t.bis) });
      if (out.length > 3000) break;
    }
    return out;
  }
  // Erinnerungen, die jetzt fällig sind (höchstens 10 Minuten verspätet, damit nach dem Aufwachen keine Flut kommt)
  faellig(jetzt = new Date()) {
    const d = this.laden(), out = [], a = new Date(jetzt); a.setDate(a.getDate() - 1); const b = new Date(jetzt); b.setDate(b.getDate() + 2);
    for (const t of d.termine) {
      if (t.erin == null) continue;
      for (const [s] of zeiten(t, a, b)) {
        const wann = new Date(+s - t.erin * 60000), k = t.id + '|' + lokal(s);
        if (wann <= jetzt && jetzt - wann < 10 * 60000 && !d.erinnert[k]) { d.erinnert[k] = Date.now(); out.push({ ...t, start: s }); }
      }
    }
    if (out.length) { const alt = Date.now() - 3 * 864e5; for (const [k, v] of Object.entries(d.erinnert)) if (v < alt) delete d.erinnert[k]; this.speichern(); }
    return out;
  }
  einstellung(k, v) { const d = this.laden(); d[k] = v; this.speichern(); }
}

// Start- und Endzeiten eines Termins (mit Wiederholungen), die den Zeitraum [a, b) berühren
function zeiten(t, a, b) {
  const s0 = new Date(t.datum + 'T' + (t.ganz ? '00:00' : t.von)), e0 = t.ganz ? new Date(t.bisDatum + 'T00:00') : new Date(t.bisDatum + 'T' + t.bis);
  if (t.ganz) e0.setDate(e0.getDate() + 1);
  const dauer = Math.max(60000, e0 - s0), out = [], ende = t.wdhBis ? new Date(t.wdhBis + 'T23:59') : null;
  if (!t.wdh) { if (s0 < b && e0 > a) out.push([s0, e0]); return out; }
  const schritt = (n) => { const d = new Date(s0); if (t.wdh === 'taeglich') d.setDate(d.getDate() + n); else if (t.wdh === 'woechentlich') d.setDate(d.getDate() + 7 * n); else if (t.wdh === 'zweiwoechentlich') d.setDate(d.getDate() + 14 * n);
    else if (t.wdh === 'monatlich') { d.setDate(1); d.setMonth(d.getMonth() + n); const max = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(s0.getDate(), max)); }
    else { d.setDate(1); d.setFullYear(d.getFullYear() + n); const max = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(s0.getDate(), max)); }
    return d; };
  // Grob zum Zeitraum springen, statt ab dem ersten Termin zu zählen
  const tageProSchritt = { taeglich: 1, woechentlich: 7, zweiwoechentlich: 14, monatlich: 28, jaehrlich: 365 }[t.wdh];
  let n = Math.max(0, Math.floor((a - s0 - dauer) / 864e5 / tageProSchritt) - 2);
  if (t.wdh === 'monatlich') n = Math.max(0, (a.getFullYear() - s0.getFullYear()) * 12 + a.getMonth() - s0.getMonth() - 2);
  if (t.wdh === 'jaehrlich') n = Math.max(0, a.getFullYear() - s0.getFullYear() - 1);
  for (let i = 0; i < 1000; i++, n++) {
    const s = schritt(n); if (s >= b || (ende && s > ende)) break;
    const e = new Date(+s + dauer); if (e > a) out.push([s, e]);
  }
  return out;
}

// ---------- Apple-Kalender über die Kalender-App (JavaScript for Automation) ----------
// Die Werte gehen als Argument (JSON) an das Skript, nie in den Skripttext, damit Titel keinen Code einschleusen können.
const JXA_LESEN = `function run(argv) {
  const p = JSON.parse(argv[0]), Cal = Application('Calendar'), d1 = new Date(p.von), d2 = new Date(p.bis), out = [], kal = [];
  const fern = new Date(d1); fern.setFullYear(fern.getFullYear() - 4);
  for (const cal of Cal.calendars()) {
    let name = '', farbe = null, schreibbar = false;
    try { name = cal.name(); } catch (e) { continue; }
    try { const c = cal.color(); if (c && c.length === 3) farbe = '#' + c.map(x => Math.round(x / 257).toString(16).padStart(2, '0')).join(''); } catch (e) {}
    try { schreibbar = !!cal.writable(); } catch (e) {}
    kal.push({ name: name, farbe: farbe, schreibbar: schreibbar });
    if (p.aus.indexOf(name) >= 0) continue;
    try {
      const sp = cal.events.whose({ _and: [{ startDate: { _lessThan: d2 } }, { startDate: { _greaterThan: fern } }] });
      const t = sp.summary(), s = sp.startDate(), e = sp.endDate(), a = sp.alldayEvent(), id = sp.uid();
      let r = [], ort = [];
      try { r = sp.recurrence(); } catch (x) { r = []; }
      try { ort = sp.location(); } catch (x) { ort = []; }
      for (let i = 0; i < t.length; i++) {
        const rr = r[i] || '';
        if (!(e[i] > d1) && !rr) continue;
        out.push({ id: id[i], t: t[i] || '', s: s[i].toISOString(), e: e[i].toISOString(), a: !!a[i], c: name, ort: ort[i] || '', r: rr });
      }
    } catch (err) {}
    try { // ältere Reihen (z. B. Geburtstage): nur die mit Wiederholung einzeln holen
      const alt = cal.events.whose({ startDate: { _lessThan: fern } }), rr = alt.recurrence();
      let n = 0;
      for (let i = 0; i < rr.length && n < 300; i++) if (rr[i]) {
        n++; const ev = alt[i];
        try { out.push({ id: ev.uid(), t: ev.summary() || '', s: ev.startDate().toISOString(), e: ev.endDate().toISOString(), a: !!ev.alldayEvent(), c: name, ort: ev.location() || '', r: rr[i] }); } catch (x) {}
      }
    } catch (err) {}
  }
  return JSON.stringify({ events: out, kalender: kal });
}`;
const JXA_SCHREIBEN = `function run(argv) {
  const p = JSON.parse(argv[0]), Cal = Application('Calendar');
  const cal = Cal.calendars.whose({ name: p.c })[0]; if (!cal.exists()) return JSON.stringify({ ok: false, error: 'Kalender nicht gefunden.' });
  if (p.was === 'neu') {
    const ev = Cal.Event({ summary: p.t, startDate: new Date(p.s), endDate: new Date(p.e), alldayEvent: p.a, location: p.ort, description: p.notiz });
    cal.events.push(ev); return JSON.stringify({ ok: true, id: ev.uid() });
  }
  const evs = cal.events.whose({ uid: p.id }); if (!evs.length) return JSON.stringify({ ok: false, error: 'Termin nicht gefunden.' });
  const ev = evs[0];
  if (p.was === 'loeschen') { Cal.delete(ev); return JSON.stringify({ ok: true }); }
  if (p.was === 'zeigen') { Cal.activate(); ev.show(); return JSON.stringify({ ok: true }); }
  ev.summary = p.t; ev.alldayEvent = p.a; ev.startDate = new Date(p.s); ev.endDate = new Date(p.e); ev.location = p.ort; ev.description = p.notiz;
  return JSON.stringify({ ok: true });
}`;
const FEHLER_ZUGRIFF = 'Lumen darf den Kalender noch nicht nutzen: Systemeinstellungen → Datenschutz & Sicherheit → Automation → Lumen → «Kalender» einschalten.';
function osa(skript, arg, timeout) {
  return new Promise(resolve => {
    if (process.platform !== 'darwin') return resolve({ ok: false, error: 'Der Apple-Kalender geht nur auf dem Mac.' });
    require('child_process').execFile('/usr/bin/osascript', ['-l', 'JavaScript', '-e', skript, JSON.stringify(arg)], { timeout, maxBuffer: 1 << 24 }, (err, out, serr) => {
      if (err) return resolve({ ok: false, error: /-1743|not allowed|nicht erlaubt|Not authorized/i.test(String(serr)) ? FEHLER_ZUGRIFF : (err.killed ? 'Der Kalender hat zu lange gebraucht. Versuch es gleich nochmals.' : 'Kalender konnte nicht gelesen werden.') });
      try { resolve({ ok: true, ...JSON.parse(out) }); } catch { resolve({ ok: false, error: 'Kalender konnte nicht gelesen werden.' }); }
    });
  });
}

// Wiederholungsregel (RRULE) des Apple-Kalenders selbst auflösen: die Kalender-App liefert nur den ersten Termin einer Reihe
function rruleVorkommen(ev, a, b) {
  const s0 = new Date(ev.s), e0 = new Date(ev.e), dauer = e0 - s0, out = [];
  if (!ev.r) { if (s0 < b && e0 > a) out.push([s0, e0]); return out; }
  const r = {}; for (const teil of String(ev.r).split(';')) { const [k, v] = teil.split('='); if (k && v) r[k.toUpperCase()] = v; }
  const freq = r.FREQ, iv = Math.max(1, +r.INTERVAL || 1), count = +r.COUNT || 0;
  let until = null; if (r.UNTIL) { const m = r.UNTIL.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z?))?/); if (m) until = m[7] ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +m[6])) : new Date(+m[1], m[2] - 1, +m[3], 23, 59, 59); }
  const TAGE = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };
  const byday = r.BYDAY ? r.BYDAY.split(',').map(x => x.match(/^(-?\d+)?([A-Z]{2})$/)).filter(Boolean).map(m => ({ n: m[1] ? +m[1] : 0, d: TAGE[m[2]] })) : [];
  let gezaehlt = 0;
  const nimm = s => { if (until && s > until) return false; if (count && gezaehlt >= count) return false; gezaehlt++; if (s < b && +s + dauer > a) out.push([s, new Date(+s + dauer)]); return true; };
  const mitZeit = d => { const x = new Date(d); x.setHours(s0.getHours(), s0.getMinutes(), s0.getSeconds(), 0); return x; };
  if (!['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'].includes(freq)) { if (s0 < b && e0 > a) out.push([s0, e0]); return out; }
  // Ohne COUNT direkt in die Nähe des Zeitraums springen, statt ab dem ersten Termin zu zählen
  let i0 = 0;
  if (!count) { const tage = (a - s0) / 864e5; i0 = Math.max(0, Math.floor(freq === 'DAILY' ? tage / iv : freq === 'WEEKLY' ? tage / 7 / iv : freq === 'MONTHLY' ? tage / 31 / iv : tage / 366 / iv) - 1); }
  for (let i = i0; i < i0 + 5000; i++) {
    let kandidaten = [];
    if (freq === 'DAILY') { const d = new Date(s0); d.setDate(d.getDate() + i * iv); kandidaten = [d]; }
    else if (freq === 'WEEKLY') {
      const wo = new Date(s0); wo.setDate(wo.getDate() - ((wo.getDay() + 6) % 7) + i * 7 * iv);
      const tage = byday.length ? byday.map(x => x.d) : [s0.getDay()];
      kandidaten = tage.map(t => { const d = new Date(wo); d.setDate(d.getDate() + ((t + 6) % 7)); return mitZeit(d); }).sort((x, y) => x - y);
    } else if (freq === 'MONTHLY') {
      const m = new Date(s0.getFullYear(), s0.getMonth() + i * iv, 1);
      if (byday.length) for (const x of byday) { const tage = []; for (let d = new Date(m); d.getMonth() === m.getMonth(); d.setDate(d.getDate() + 1)) if (d.getDay() === x.d) tage.push(new Date(d)); const w = x.n > 0 ? tage[x.n - 1] : x.n < 0 ? tage[tage.length + x.n] : null; if (w) kandidaten.push(mitZeit(w)); else if (!x.n) kandidaten.push(...tage.map(mitZeit)); }
      else { const tag = +r.BYMONTHDAY || s0.getDate(), max = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(); if (tag <= max) kandidaten = [mitZeit(new Date(m.getFullYear(), m.getMonth(), tag))]; }
      kandidaten.sort((x, y) => x - y);
    } else { const d = new Date(s0); d.setFullYear(s0.getFullYear() + i * iv); if (d.getMonth() === s0.getMonth()) kandidaten = [d]; }
    let stopp = false;
    for (const k of kandidaten) { if (k < s0) continue; if (k >= b) { stopp = true; break; } if (!nimm(k)) { stopp = true; break; } }
    if (stopp) break;
  }
  return out;
}

const cache = new Map();
async function appleLesen(von, bis, aus) {
  const k = von + '|' + bis, c = cache.get(k);
  if (c && Date.now() - c.t < 5 * 60000) return c.r;
  const r = await osa(JXA_LESEN, { von: von + 'T00:00:00', bis: bis + 'T00:00:00', aus: [] }, 60000);
  if (!r.ok) return r;
  const a = new Date(von + 'T00:00'), b = new Date(bis + 'T00:00'), events = [];
  for (const ev of r.events) for (const [s, e] of rruleVorkommen(ev, a, b)) events.push({ id: ev.id, t: ev.t, s: s.toISOString(), e: e.toISOString(), a: ev.a, c: ev.c, ort: ev.ort, wdh: !!ev.r });
  const res = { ok: true, events, kalender: r.kalender };
  cache.set(k, { t: Date.now(), r: res }); if (cache.size > 30) cache.delete(cache.keys().next().value);
  return res;
}
function appleZeiten(x) {
  if (x.ganz) { const e = new Date(x.bisDatum + 'T00:00'); e.setDate(e.getDate() + 1); return { s: new Date(x.datum + 'T00:00').toISOString(), e: e.toISOString(), a: true }; }
  return { s: new Date(x.datum + 'T' + x.von).toISOString(), e: new Date(x.bisDatum + 'T' + x.bis).toISOString(), a: false };
}
async function appleSchreiben(was, x) {
  cache.clear();
  if (was === 'loeschen' || was === 'zeigen') return osa(JXA_SCHREIBEN, { was, c: String(x.c || ''), id: String(x.id || '') }, 30000);
  const t = bereinigen({ ...x, wdh: '', erin: null }); if (!t) return { ok: false, error: 'Titel oder Datum fehlt.' };
  return osa(JXA_SCHREIBEN, { was: x.id ? 'aendern' : 'neu', c: String(x.c || ''), id: String(x.id || ''), t: t.t, ort: t.ort, notiz: t.notiz, ...appleZeiten(t) }, 30000);
}

module.exports = { Termine, bereinigen, zeiten, rruleVorkommen, appleLesen, appleSchreiben, cacheLeeren: () => cache.clear() };
