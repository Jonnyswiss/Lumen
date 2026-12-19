// Löschschutz (läuft im Wächter, root):
// 1. Eine Reserve-Kopie von Lumen liegt root-geschützt im Systemordner; der Wächter läuft aus dieser Kopie.
//    Wird /Applications/Lumen.app gelöscht, legt der Wächter Lumen sofort wieder hin und vermerkt es im Wochenbericht.
// 2. Antrag zum Entfernen: beantragen → 24 Std. warten → nochmals bestätigen und an die Vertrauensperson senden →
//    die Vertrauensperson nennt einen gültigen Freigabe-Code → erst dann entfernt der Wächter Lumen vollständig.
//    Die App legt dafür nur kleine Aufträge in einen Briefkasten-Ordner; Zeit und Code prüft allein der Wächter.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const totp = require('./totp');
const begleiter = require('./begleiter');
const P = require('./plattform');

const WAIT = 24 * 3600 * 1000;           // Bedenkzeit
const SENT_EXPIRES = 7 * 24 * 3600 * 1000; // ohne Antwort verfällt der Antrag nach 7 Tagen
const MAX_TRIES = 5;                     // falsche Codes pro Stunde

const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
const defaultSh = (cmd, args) => new Promise((res, rej) => execFile(cmd, args, { maxBuffer: 1 << 24 }, (e, out, err) => e ? rej(new Error(err || e.message)) : res(out)));

function create(opts = {}) {
  const WIN = opts.win ?? P.WIN;
  const DIR = opts.dir || P.SYSTEM_DIR;
  const APP = opts.app || P.APP;
  const PLIST = opts.plist || P.DIENST;
  const RESERVE = path.join(DIR, 'reserve', WIN ? 'Lumen' : 'Lumen.app');
  const INBOX = path.join(DIR, 'antrag');
  const STATE = path.join(DIR, 'entfernen.json');
  const EVENTS = path.join(DIR, 'ereignisse.json');
  const KEY = path.join(DIR, 'freigabe.key');
  const sh = opts.sh || defaultSh;
  const log = opts.log || (() => {});
  const now = opts.now || (() => Date.now());
  const isRoot = opts.root ?? (process.getuid && process.getuid() === 0);
  const meldung = opts.meldung || null; // Sofort-Meldungen an die Vertrauensperson (lib/meldung.js)
  const melden = (t, k, d) => { try { if (meldung) meldung.melden(t, k, d); } catch (e) { log('meldung', e.message); } };
  // Ordner kopieren: am Mac mit ditto (behält Signatur und Attribute), unter Windows mit Node
  const kopieren = opts.kopieren || (WIN ? async (a, b) => fs.cpSync(a, b, { recursive: true, force: true, verbatimSymlinks: true }) : (a, b) => sh('/usr/bin/ditto', [a, b]));
  const entfernenOrdner = WIN ? async d => fs.rmSync(d, { recursive: true, force: true, maxRetries: 3 }) : d => sh('/bin/rm', ['-rf', d]);
  // Geheime Datei nur für SYSTEM/root lesbar machen (Windows: Rechte setzen; am Mac reicht chmod 600)
  const privat = opts.privat || (WIN ? f => { try { require('child_process').execFileSync('icacls.exe', [f, '/inheritance:r', '/grant:r', '*S-1-5-18:F', '*S-1-5-32-544:F', '/Q'], { windowsHide: true, timeout: 15000 }); } catch (e) { log('Rechte', e.message); } } : () => {});
  let paused = false, busy = false;
  const usedWindows = new Set();

  const versionOf = p => { const j = readJson(path.join(WIN ? path.join(p, 'resources', 'app') : path.join(p, 'Contents/Resources/app'), 'package.json')); return j && j.version; };
  const writePublic = (f, data) => { fs.writeFileSync(f + '.tmp', JSON.stringify(data)); fs.chmodSync(f + '.tmp', 0o644); fs.renameSync(f + '.tmp', f); };
  const day = () => new Date(now()).toLocaleDateString('sv-SE');

  function event(kind) {
    const e = readJson(EVENTS) || {}; e[kind] ||= {}; e[kind][day()] = (e[kind][day()] || 0) + 1;
    try { writePublic(EVENTS, e); } catch (err) { log('ereignis', err.message); }
  }

  function setupInbox() {
    try { fs.mkdirSync(INBOX, { recursive: true }); fs.chmodSync(INBOX, 0o1733); } catch (e) { log('briefkasten', e.message); }
  }

  // Reserve auf dem Stand von /Applications halten (nur nach einem Update oder beim ersten Mal)
  async function ensureReserve() {
    if (paused || busy || !fs.existsSync(APP)) return false;
    const va = versionOf(APP);
    if (!va || va === versionOf(RESERVE)) return false;
    const tmp = RESERVE + '.neu';
    await entfernenOrdner(tmp);
    fs.mkdirSync(path.dirname(RESERVE), { recursive: true });
    await kopieren(APP, tmp);
    if (WIN) fs.writeFileSync(path.join(tmp, '.lumen-fertig'), va); // waechter.cmd übernimmt nur vollständige Kopien
    if (isRoot && !WIN) await sh('/usr/sbin/chown', ['-R', 'root:wheel', path.dirname(RESERVE)]);
    await entfernenOrdner(RESERVE + '.alt');
    // Windows: Läuft der Wächter selbst aus der Reserve, lässt sich der Ordner nicht umbenennen (Dateien in Gebrauch).
    // Dann bleibt die neue Kopie als «.neu» liegen und der Wächter startet neu; beim nächsten Start wird sie übernommen.
    try { if (fs.existsSync(RESERVE)) fs.renameSync(RESERVE, RESERVE + '.alt'); }
    catch (e) { if (WIN) { log('Reserve in Gebrauch, wird beim Neustart übernommen'); return 'spaeter'; } throw e; }
    fs.renameSync(tmp, RESERVE);
    await entfernenOrdner(RESERVE + '.alt').catch(() => {});
    log('Reserve aktualisiert auf', va);
    return true;
  }

  // Den Dienst beim nächsten Start aus der Reserve laufen lassen (überlebt so das Löschen der App)
  function pointPlistToReserve() {
    if (WIN || !fs.existsSync(RESERVE)) return false; // Windows: waechter.cmd zeigt von Anfang an auf die Reserve
    let t; try { t = fs.readFileSync(PLIST, 'utf8'); } catch { return false; }
    if (!t.includes(APP + '/Contents/')) return false;
    fs.writeFileSync(PLIST, t.split(APP + '/Contents/').join(RESERVE + '/Contents/'));
    log('Dienst läuft künftig aus der Reserve');
    return true;
  }

  // Gelöschte App sofort zurücklegen
  async function guard() {
    if (paused || busy || fs.existsSync(APP) || !fs.existsSync(RESERVE)) return false;
    busy = true;
    try {
      await kopieren(RESERVE, APP);
      if (isRoot && !WIN) { await sh('/usr/sbin/chown', ['-R', 'root:wheel', APP]); await sh('/bin/chmod', ['-R', 'go-w', APP]); }
      event('geloescht'); melden('umgehung', 'geloescht');
      log('Lumen war gelöscht und wurde wiederhergestellt');
      return true;
    } finally { busy = false; }
  }

  // ---------- Passwort der Vertrauensperson: Prüfwert nur root-lesbar, geprüft wird hier ----------
  const SETTINGS = path.join(DIR, 'settings.json');
  const PIN = path.join(DIR, 'pin.json');
  const ANTWORT = path.join(DIR, 'antwort');
  const PIN_MAX = 10, PIN_FENSTER = 15 * 60000; // höchstens 10 falsche Versuche pro 15 Minuten
  let pinFehl = [];
  const echterHash = h => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h);
  // Ältere Einrichtungen: Prüfwert aus der lesbaren settings.json in pin.json (nur root) verschieben
  function pinMigrieren() {
    const s = readJson(SETTINGS);
    if (!s || !echterHash(s.pinHash) || !s.pinSalt) return false;
    fs.writeFileSync(PIN + '.tmp', JSON.stringify({ pinHash: s.pinHash, pinSalt: s.pinSalt }), { mode: 0o600 });
    fs.chmodSync(PIN + '.tmp', 0o600); privat(PIN + '.tmp'); fs.renameSync(PIN + '.tmp', PIN);
    writePublic(SETTINGS, { ...s, pinHash: 'waechter', pinSalt: null });
    log('Passwort-Prüfwert in geschützte Datei verschoben');
    return true;
  }
  function antworten(id, ergebnis, mehr = {}) {
    try { fs.mkdirSync(ANTWORT, { recursive: true }); fs.chmodSync(ANTWORT, 0o755); writePublic(path.join(ANTWORT, id + '.json'), { ...mehr, id, ergebnis, at: now() }); } catch (e) { log('antwort', e.message); }
  }
  function antwortenAufraeumen() {
    let names = []; try { names = fs.readdirSync(ANTWORT); } catch { return; }
    for (const n of names) { const f = path.join(ANTWORT, n); try { if (now() - fs.lstatSync(f).mtimeMs > 120000) fs.unlinkSync(f); } catch {} }
  }
  // 'ok' | 'falsch' | 'zuviele'. Ab 3 Fehlern in 15 Minuten erfährt es die Vertrauensperson sofort.
  function pinStimmt(pin) {
    const t = now(); pinFehl = pinFehl.filter(x => t - x < PIN_FENSTER);
    if (pinFehl.length >= PIN_MAX) return 'zuviele';
    const p = readJson(PIN);
    let ok = false;
    if (p && echterHash(p.pinHash) && p.pinSalt) {
      const h = crypto.pbkdf2Sync(String(pin || ''), p.pinSalt, 200000, 32, 'sha256').toString('hex');
      ok = crypto.timingSafeEqual(Buffer.from(h), Buffer.from(p.pinHash));
    }
    if (!ok) { pinFehl.push(t); if (pinFehl.length >= 3) melden('umgehung', 'pin', pinFehl.length); }
    return ok ? 'ok' : 'falsch';
  }
  function pinPruefen(job) {
    const id = String(job.id || '');
    if (!/^[0-9a-f]{32}$/.test(id)) return;
    antworten(id, pinStimmt(job.pin));
  }

  // ---------- Lumen Begleiter: Antwort-Codes für Anfragen und Siegel für den Wochenbericht ----------
  let anfrageFehl = [];
  const schluessel = () => { try { const hex = fs.readFileSync(KEY, 'utf8').trim(); return /^[0-9a-f]{20,}$/i.test(hex) ? Buffer.from(hex, 'hex') : null; } catch { return null; } };
  function anfragePruefen(job) {
    const id = String(job.id || '');
    if (!/^[0-9a-f]{32}$/.test(id)) return;
    const t = now(); anfrageFehl = anfrageFehl.filter(x => t - x < PIN_FENSTER);
    if (anfrageFehl.length >= PIN_MAX) return antworten(id, 'zuviele');
    const key = schluessel(), a = String(job.a || ''), z = String(job.z || '').slice(0, 300), c = String(job.code || '');
    if (!key) return antworten(id, 'keinSchluessel');
    if (!/^[0-9a-f]{16}$/.test(a) || !/^\d{6}$/.test(c)) { anfrageFehl.push(t); return antworten(id, 'falsch'); }
    for (const d of begleiter.DAUERN) {
      if (crypto.timingSafeEqual(Buffer.from(begleiter.anfrageCode(key, a, z, d)), Buffer.from(c))) return antworten(id, d);
    }
    anfrageFehl.push(t); antworten(id, 'falsch');
  }
  // Der Wächter trägt selbst ein, was nur er sicher weiss (Lumen gelöscht, Anträge), und versiegelt den Bericht
  function siegeln(job) {
    const id = String(job.id || '');
    if (!/^[0-9a-f]{32}$/.test(id)) return;
    const key = schluessel(); if (!key) return antworten(id, 'keinSchluessel');
    const b = begleiter.dec(job.p);
    if (!b || typeof b !== 'object' || !/^\d{4}-\d{2}-\d{2}$/.test(b.von || '') || !/^\d{4}-\d{2}-\d{2}$/.test(b.bis || '')) return antworten(id, 'falsch');
    const ev = readJson(EVENTS) || {}, summe = art => Object.entries(ev[art] || {}).filter(([k]) => k >= b.von && k <= b.bis).reduce((n, [, v]) => n + (+v || 0), 0);
    const daten = { ...b, g: summe('geloescht'), an: summe('antrag'), ws: 1, ma: meldung ? meldung.zustand.abos.length : 0 };
    const p = begleiter.enc(daten);
    antworten(id, 'ok', { p, s: begleiter.siegel(key, p) });
  }

  function state() { return readJson(STATE); }
  function saveState(st) { if (st) writePublic(STATE, st); else { try { fs.unlinkSync(STATE); } catch {} } }

  function validCode(c) {
    let hex = ''; try { hex = fs.readFileSync(KEY, 'utf8').trim(); } catch { return false; }
    if (!/^\d{6}$/.test(c)) return false;
    const key = Buffer.from(hex, 'hex'), w = totp.windowNow(now());
    for (const x of [w - 1, w, w + 1]) {
      if (!usedWindows.has(x) && crypto.timingSafeEqual(Buffer.from(totp.code(key, x)), Buffer.from(c))) { usedWindows.add(x); return true; }
    }
    return false;
  }

  // Aufträge aus dem Briefkasten abarbeiten
  let imGang = false;
  async function inbox() {
    if (imGang) return; imGang = true;
    try { await inboxEinmal(); } finally { imGang = false; }
  }
  async function inboxEinmal() {
    try { pinMigrieren(); } catch (e) { log('Passwort', e.message); }
    antwortenAufraeumen();
    let names = []; try { names = fs.readdirSync(INBOX); } catch { return; }
    let st = state();
    if (st && st.status === 'gesendet' && now() - st.gesendetAm > SENT_EXPIRES) { st = null; saveState(null); log('Antrag verfallen'); }
    for (const n of names.sort()) {
      const f = path.join(INBOX, n);
      let job = null;
      try { const stt = fs.lstatSync(f); if (stt.isFile() && stt.size < 4000) job = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
      try { fs.unlinkSync(f); } catch {}
      if (!job || typeof job.cmd !== 'string') continue;
      if (job.cmd === 'pin') { pinPruefen(job); continue; }
      if (job.cmd === 'anfrage') { anfragePruefen(job); continue; }
      if (job.cmd === 'siegel') { siegeln(job); continue; }
      if (meldung) { try { if (meldung.auftrag(job, antworten, pinStimmt)) continue; } catch (e) { log('meldung', e.message); continue; } }
      const t = now();
      if (job.cmd === 'start' && !st) { st = { status: 'wartet', seit: t }; event('antrag'); melden('umgehung', 'antrag'); log('Antrag zum Entfernen gestellt'); }
      else if (job.cmd === 'abbrechen' && st) { st = null; log('Antrag zurückgezogen'); }
      else if (job.cmd === 'senden' && st && st.status === 'wartet' && t - st.seit >= WAIT) { st = { ...st, status: 'gesendet', gesendetAm: t }; melden('umgehung', 'antragGesendet'); log('Antrag an Vertrauensperson gesendet'); }
      else if (job.cmd === 'code' && st && st.status === 'gesendet') {
        const hour = Math.floor(t / 3600000);
        if (st.fehlStunde !== hour) { st.fehlStunde = hour; st.fehl = 0; }
        if ((st.fehl || 0) >= MAX_TRIES) { st.antwort = { ergebnis: 'zuviele', at: t }; }
        else if (validCode(String(job.code || ''))) { st = { ...st, status: 'bestaetigt', antwort: { ergebnis: 'ok', at: t } }; saveState(st); await uninstall(); return; }
        else { st.fehl = (st.fehl || 0) + 1; st.antwort = { ergebnis: 'falsch', at: t }; }
      }
      saveState(st);
    }
  }

  // Lumen vollständig entfernen (nur nach bestätigtem Antrag). Das Tagebuch im Benutzerordner bleibt.
  async function uninstall() {
    busy = true; paused = true;
    log('Lumen wird auf Wunsch entfernt (Antrag von der Vertrauensperson bestätigt)');
    if (opts.dryRun) return;
    if (WIN) return require('./win/entfernen').alles({ log, dir: DIR, app: APP });
    const q = s => `'${String(s).replace(/'/g, `'\\''`)}'`;
    const script = [
      `/usr/bin/pkill -f ${q(APP + '/Contents/MacOS/')}`,
      `sleep 2`,
      `/bin/rm -rf ${q(APP)}`,
      `/usr/bin/sed -i '' '/# >>> Lumen/,/# <<< Lumen/d' /etc/hosts`,
      `/usr/bin/dscacheutil -flushcache`, `/usr/bin/killall -HUP mDNSResponder`,
      `/bin/rm -f ${q(PLIST)}`,
      `/bin/rm -rf ${q(DIR)}`,
      `/bin/launchctl bootout system/ch.lumen.waechter`
    ].map(c => c + ' 2>/dev/null').join('; ');
    await sh('/bin/sh', ['-c', script]).catch(e => log('Entfernen', e.message));
  }

  return {
    RESERVE, INBOX, STATE, EVENTS, versionOf, pinMigrieren, ensureReserve, pointPlistToReserve, guard, inbox, setupInbox, state, uninstall,
    pause(v) { paused = !!v; }, get busy() { return busy; }, WAIT, SENT_EXPIRES
  };
}
const crypto = require('crypto');
module.exports = { create, WAIT, SENT_EXPIRES };
