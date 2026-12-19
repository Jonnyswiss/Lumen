// Prüft Anlaufstellen-Daten, Kurs-Daten (Mac = Begleiter) und die Freischalt-Logik des Kurses
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const lade = (f, name) => { const w = {}; vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), { window: w }); return w[name]; };

const A = lade('ui/anlaufstellen-daten.js', 'LUMEN_ANLAUF');
const laender = A.laender.map(l => l.id || l), gruppen = A.gruppen.map(g => g.id || g);
const ids = new Set();
for (const x of A.stellen) {
  assert(x.id && !ids.has(x.id), 'doppelte id ' + x.id); ids.add(x.id);
  assert(laender.includes(x.land), x.id + ' Land'); assert(gruppen.includes(x.gruppe), x.id + ' Gruppe');
  assert(x.name && x.text && x.quelle, x.id + ' Name/Text/Quelle');
  assert(x.tel || x.web || x.chat || x.mail, x.id + ' ohne Kontaktweg');
  const flach = v => v && typeof v === 'object' ? Object.values(v) : [v];
  const links = [...flach(x.chat), ...flach(x.web)].filter(Boolean);
  for (const u of links) assert(/^https:\/\//.test(u), x.id + ' nur https: ' + u);
  if (x.tel) assert(/^[+\d][\d ]*$/.test(x.tel), x.id + ' Nummer ' + x.tel);
}
for (const l of ['ch', 'de', 'at', 'fr', 'it']) {
  assert(A.notfall[l] && A.notfall[l].length >= 2, 'Notfall ' + l);
  assert(A.stellen.some(x => x.land === l), 'Stellen für ' + l);
}
assert(/^\d{4}-\d\d-\d\d$/.test(A.geprueft));

const K = lade('ui/kurs-daten.js', 'LUMEN_KURS');
assert.strictEqual(K.lektionen.length, 12);
for (const [i, l] of K.lektionen.entries()) {
  assert(l.t && l.kurz && l.p.length >= 2 && l.u && l.tip, 'Lektion ' + (i + 1));
  assert(l.v && l.v.length === 2 && l.g, 'Vers/Gedanke ' + (i + 1));
  assert.strictEqual(l.f.length, 3); assert.strictEqual(l.vp.length, 3);
}
assert.strictEqual(fs.readFileSync(path.join(__dirname, '../ui/kurs-daten.js'), 'utf8'),
  fs.readFileSync(path.join(__dirname, '../../begleiter/kurs-daten.js'), 'utf8'), 'Begleiter-Kopie weicht ab');

// Übersetzungen enthalten keine Trenner-Reste
for (const s of ['fr', 'it', 'en']) {
  const j = JSON.parse(fs.readFileSync(path.join(__dirname, '../i18n/' + s + '.json'), 'utf8'));
  for (const k of ['Anlaufstellen', 'Gemeinsam unterwegs', 'Heute beginnen']) assert(j[k] && !j[k].includes(' || '), s + ': ' + k);
}

const kurs = require('../lib/kurs');
const k = { start: '2026-12-01', tempo: 'woche', done: {} };
let L = kurs.lektionen(k, '2026-12-01');
assert(L[0].frei && !L[1].frei); assert.strictEqual(L[1].ab, '2026-12-08');
assert(!kurs.besprochen(k, 2, true, '2026-12-01'), 'Lektion 2 noch zu');
assert(kurs.besprochen(k, 1, true, '2026-12-01'));
assert(!kurs.lektionen(k, '2026-12-07')[1].frei, 'Wochentakt wartet');
assert(kurs.lektionen(k, '2026-12-08')[1].frei);
k.tempo = 'frei'; assert(kurs.lektionen(k, '2026-12-02')[1].frei, 'eigenes Tempo');
kurs.besprochen(k, 2, true, '2026-12-02'); kurs.besprochen(k, 1, false, '2026-12-02');
assert.deepStrictEqual(k.done, {}, 'Zurücknehmen nimmt spätere mit');
assert(!kurs.besprochen(k, 13, true, '2026-12-02'));
assert.strictEqual(kurs.lektionen({ start: '2026-03-25', done: {} }, '2026-03-25')[1].ab, '2026-04-01', 'Zeitumstellung');
// Hilfeseiten dürfen der Filter nie sperren (Lumen legt alle Anlaufstellen in die Erlaubt-Liste)
const filter = require('../lib/filter');
const hosts = [];
for (const x of A.stellen) for (const u of [x.web, x.chat, x.mail].flatMap(v => v && typeof v === 'object' ? Object.values(v) : [v]).filter(Boolean)) hosts.push(new URL(u).hostname.replace(/^www\./, ''));
const streng = { enabled: true, allowlist: hosts, blocklist: [], blockKeywords: true, blockDomains: true, blockExtended: true };
for (const h of hosts) assert.strictEqual(filter.check('https://' + h + '/', streng, path.join(__dirname, '../data')), 'allow', 'gesperrt: ' + h);
const ext = new Set(fs.readFileSync(path.join(__dirname, '../data/domains_extended.txt'), 'utf8').split('\n'));
for (const h of hosts) assert(!ext.has(h), 'Hilfeseite in Sperrliste: ' + h);
// Adressen: Hilfe-Namen offen, Porno-Seiten bleiben zu (ohne Erlaubt-Liste, ohne erweiterte Liste)
const locker = { enabled: true, allowlist: [], blocklist: [], blockKeywords: true, blockDomains: true, blockExtended: false };
const D = path.join(__dirname, '../data');
for (const h of ['porno-frei.ch', 'pornofrei.de', 'freivonporn.de', 'nofap.com', 'pornosucht-hilfe.de']) assert.strictEqual(filter.check('https://' + h + '/', locker, D), 'allow', 'Hilfe-Adresse gesperrt: ' + h);
for (const h of ['pornhub.com', 'freeporn.com', 'porno-frei-gratis.de', 'porno-frei-ansehen.pages.dev', 'non-stop-porn.com', 'beste-pornos.de', 'porn-free-videos.com']) assert.notStrictEqual(filter.check('https://' + h + '/', locker, D), 'allow', 'Porno-Adresse offen: ' + h);

// Seitentext: Urteil aus der Chrome-Erweiterung (gleich wie im Lumen-Browser)
const csrc = fs.readFileSync(path.join(__dirname, '../../chrome-erweiterung/src/content.js'), 'utf8');
const teil = csrc.slice(csrc.indexOf('// ---------- Texte: Themen-Erkennung'), csrc.indexOf('// SEITENURTEIL-ENDE'));
const seitenUrteil = new Function('let shopPage = false;\n' + teil + '\nreturn seitenUrteil;')();
const fuell = n => Array(n).fill('Heute schreibe ich über den Alltag, die Familie, die Arbeit und kleine Schritte im Leben.').join(' ');
const hilfe = [
  ['Endlich frei von Pornos – Free & Strong', 'Pornos Pornos Pornos Pornos Pornos Pornos Pornos Pornos Pornos Pornos Pornografie Porno Porno. Hilfe, Glaube und Gebet. ' + fuell(5)],
  ['Endlich frei von Pornos und Pornosucht | Free & Strong', 'Pornos versprechen viel. Viele Männer kämpfen mit Pornos. Pornosucht ist real. Porno zerstört Beziehungen. Der Kurs hilft dir, von Pornos loszukommen. Hilfe, Beratung, Glaube und Gebet begleiten dich. Studie zeigt: Porno verändert das Gehirn. ' + fuell(30)],
  ['Pornosucht überwinden: Wege aus der Abhängigkeit', 'Wer Porno schaut, merkt oft spät die Sucht. Pornografie, Porno und Rückfall: Therapie und Beratung helfen. Hilfe für Betroffene. ' + fuell(20)],
  ['NoFap: quit porn for good', 'Porn addiction recovery. Porn changes your brain. Many quit porn and find freedom. Research and therapy help. Recovery is possible. ' + fuell(20)],
  ['Libre de la pornographie – sortir de la dépendance', 'La pornographie et le porno: dépendance, thérapie et prière. Prévention et aide. ' + fuell(20)]
];
for (const [kopf, text] of hilfe) assert.strictEqual(seitenUrteil(kopf, text, '', true), false, 'Hilfeseite gesperrt: ' + kopf);
const porno = [
  ['Gratis Pornos – XXX Sexvideos', 'Porno Videos xxx. Neue Sexvideos jeden Tag. MILF, Gangbang, Blowjob, Creampie. Porno gratis ansehen. ' + fuell(5)],
  ['Pornos frei ansehen ohne Anmeldung', 'Porno, Porno, Porno. Sexfilm, Sexcam, Nacktvideo, Titten, Pussy. Jetzt geile Pornos ansehen. ' + fuell(5)],
  ['Pornosucht? Egal – hier die besten Pornos', 'Porno xxx hentai milf blowjob gangbang cumshot creampie dildo pussy titten sexvideo sexcam onlyfans. ' + fuell(5)],
  ['Porn recovery videos', 'xxx porn videos. Hot sex, MILF, blowjob, handjob, gangbang, creampie, threesome. Free porn. ' + fuell(5)]
];
for (const [kopf, text] of porno) assert.notStrictEqual(seitenUrteil(kopf, text, '', true), false, 'Porno-Seite offen: ' + kopf);
console.log('anlaufstellen-kurs: ok,', A.stellen.length, 'Stellen');
