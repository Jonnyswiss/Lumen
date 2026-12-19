// Haushaltsbuch am iPhone: gleiche Logik wie am Mac (lib/haushalt.js + Befehle aus main.js).
// Erzeugt von Werkzeuge/mac-seiten-uebernehmen.py, nicht von Hand ändern.
var module = { exports: {} };
// Haushaltsbuch (1.91): Einnahmen und Ausgaben, Kategorien mit Budget, Sparziele, wiederkehrende Buchungen,
// Import von Bank-Auszügen (CSV) und Hinweise zum Monat. Reine Logik ohne Electron, damit sie sich testen lässt.
// Beträge immer in Rappen/Cent als ganze Zahlen (keine Rundungsfehler). Gespeichert wird verschlüsselt
// (lib/tagebuch-datei.js mit dem Schlüsselbund), nichts verlässt den Mac.
const crypto = { randomBytes: n => ({ toString: () => __zufall(n) }), createHash: () => { let s = ''; const h = { update: x => { s += x; return h; }, digest: () => __sha256(s) }; return h; } };

const FARBEN = ['#6fa3a0', '#8aa67a', '#a8781f', '#b8796f', '#9a86b8', '#6f8fb8', '#c27a9a', '#c9973a', '#7f9c6b', '#b08968', '#8a8a8a', '#c9b48c'];
const SYMBOLE = ['haus', 'korb', 'tasche', 'zug', 'herz', 'kreuz', 'schild', 'telefon', 'stern', 'hemd', 'buch', 'geschenk', 'sonne', 'waage', 'sparschwein', 'punkte', 'karte', 'plus', 'pfeil', 'blatt'];
const ZAHLARTEN = ['', 'karte', 'bar', 'twint', 'konto', 'kreditkarte'];
const RHYTHMEN = ['woche', 'monat', 'quartal', 'jahr'];
const WAEHRUNGEN = ['CHF', 'EUR', 'USD', 'GBP'];

const STANDARD_KAT = [
  ['wohnen', 'Wohnen', 'aus', 'haus'], ['lebensmittel', 'Lebensmittel', 'aus', 'korb'], ['haushalt', 'Haushalt', 'aus', 'tasche'],
  ['mobilitaet', 'Mobilität', 'aus', 'zug'], ['gesundheit', 'Gesundheit', 'aus', 'kreuz'], ['versicherungen', 'Versicherungen', 'aus', 'schild'],
  ['kommunikation', 'Handy und Internet', 'aus', 'telefon'], ['freizeit', 'Freizeit und Ausgang', 'aus', 'stern'], ['kleidung', 'Kleidung', 'aus', 'hemd'],
  ['bildung', 'Bildung', 'aus', 'buch'], ['spenden', 'Spenden', 'aus', 'herz'], ['geschenke', 'Geschenke', 'aus', 'geschenk'],
  ['ferien', 'Ferien', 'aus', 'sonne'], ['steuern', 'Steuern', 'aus', 'waage'], ['sparen', 'Sparen', 'aus', 'sparschwein'], ['uebriges', 'Übriges', 'aus', 'punkte'],
  ['lohn', 'Lohn', 'ein', 'karte'], ['nebeneinkommen', 'Nebeneinkommen', 'ein', 'plus'], ['rueckzahlung', 'Rückzahlungen', 'ein', 'pfeil'],
  ['geschenk_ein', 'Geschenke erhalten', 'ein', 'geschenk'], ['uebriges_ein', 'Übrige Einnahmen', 'ein', 'blatt']
];
// Sparen ist eine Umbuchung: zählt nicht zu den Ausgaben, sondern als «gespart»
const SPAREN = 'sparen';

// Bekannte Schweizer Geschäfte und Stichwörter → Kategorie (eigene Zuordnungen haben Vorrang)
const STICHWORTE = [
  [/\b(migros|coop|denner|aldi|lidl|volg|spar|landi\s*laden|alnatura|bäckerei|baeckerei|metzgerei|lebensmittel|einkauf|wocheneinkauf|globus delicatessa|manor food|avec)\b/i, 'lebensmittel'],
  [/\b(sbb|cff|ffs|zvv|bls|postauto|bernmobil|vbz|bvb|tl\b|tpg|halbtax|ga\b|tankstelle|benzin|shell|avia|bp|socar|migrol|tamoil|parking|parkhaus|uber|taxi|velo|mobility|publibike)\b/i, 'mobilitaet'],
  [/\b(miete|mietzins|nebenkosten|hauswart|ewz|ekz|bkw|iwb|strom|gas|heizung|serafe|wasser)\b/i, 'wohnen'],
  [/\b(css|helsana|swica|sanitas|visana|concordia|kpt|groupe mutuel|assura|atupri|ökk|oekk|krankenkasse|apotheke|amavita|sun store|sunstore|coop vitality|arzt|ärztin|zahnarzt|spital|physio|optiker)\b/i, 'gesundheit'],
  [/\b(mobiliar|axa|zurich versicherung|allianz|generali|helvetia|baloise|vaudoise|smile|haftpflicht|hausrat|versicherung)\b/i, 'versicherungen'],
  [/\b(swisscom|sunrise|salt|wingo|yallo|m-budget mobile|coop mobile|quickline|init7|internet|handy|abo mobile)\b/i, 'kommunikation'],
  [/\b(ikea|jumbo|hornbach|do it|bauhaus|obi|digitec|galaxus|brack|interdiscount|media ?markt|fust|pfister|micasa|depot|qualipet|fressnapf)\b/i, 'haushalt'],
  [/\b(zalando|h&m|c&a|zara|ochsner|dosenbach|bata|manor|vögele|chicorée|tally weijl|kleider|schuhe|kleidung)\b/i, 'kleidung'],
  [/\b(restaurant|café|cafe|kaffee|starbucks|mcdonald|burger king|subway|pizzeria|kino|pathé|museum|zoo|bad|hallenbad|fitness|kletter|ausgang|konzert|ticketcorner|starticket)\b/i, 'freizeit'],
  [/\b(orell füssli|orell fuessli|ex libris|thalia|buch|kurs|schulgeld|semester|studium|weiterbildung|udemy)\b/i, 'bildung'],
  [/\b(kollekte|spende|pfarrei|kirche|caritas|missio|kirche in not|fastenaktion|heks|winterhilfe|glückskette|almosen)\b/i, 'spenden'],
  [/\b(geschenk|blumen|fleurop)\b/i, 'geschenke'],
  [/\b(hotel|airbnb|booking\.com|swiss|easyjet|edelweiss|flug|ferien|reise|jugendherberge)\b/i, 'ferien'],
  [/\b(steueramt|steuern|steuerverwaltung|gemeindesteuer|staatssteuer|bundessteuer)\b/i, 'steuern'],
  [/\b(sparkonto|säule 3a|saeule 3a|3a|sparen)\b/i, 'sparen'],
  [/\b(lohn|salär|salaer|gehalt|lohnzahlung|monatslohn|13\. ?monatslohn)\b/i, 'lohn'],
  [/\b(rückerstattung|rueckerstattung|rückzahlung|gutschrift|erstattung|rückvergütung)\b/i, 'rueckzahlung']
];

const id = () => Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
const istDatum = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(v + 'T12:00:00'));
const ganz = (v, max = 1e11) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; };
const tagKey = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const monatKey = d => tagKey(d).slice(0, 7);
const datumVon = k => { const [y, m, t] = k.split('-').map(Number); return new Date(y, m - 1, t || 1, 12); };

function neu() {
  return {
    v: 1, waehrung: 'CHF', verbergen: false, gesamtBudget: 0,
    kategorien: STANDARD_KAT.map(([kid, name, art, sym], i) => ({ id: kid, name, art, sym, farbe: FARBEN[i % FARBEN.length], budget: 0 })),
    buchungen: [], wiederkehrend: [], ziele: [], lernen: {}
  };
}

// Alles, was von aussen kommt (Datei, Umzug, Oberfläche), auf erlaubte Werte bringen
function bereinigen(d) {
  const n = neu();
  if (!d || typeof d !== 'object') return n;
  const out = { v: 1, waehrung: WAEHRUNGEN.includes(d.waehrung) ? d.waehrung : 'CHF', verbergen: !!d.verbergen, gesamtBudget: ganz(d.gesamtBudget) };
  const kats = Array.isArray(d.kategorien) ? d.kategorien : n.kategorien;
  out.kategorien = []; const ids = new Set();
  for (const k of kats.slice(0, 80)) {
    const kid = str(k && k.id, 40); if (!kid || ids.has(kid)) continue; ids.add(kid);
    out.kategorien.push({ id: kid, name: str(k.name, 40) || 'Kategorie', art: k.art === 'ein' ? 'ein' : 'aus', sym: SYMBOLE.includes(k.sym) ? k.sym : 'punkte', farbe: FARBEN.includes(k.farbe) ? k.farbe : FARBEN[out.kategorien.length % FARBEN.length], budget: ganz(k.budget), aus: k.aus ? true : undefined });
  }
  for (const [kid, name, art, sym] of [['uebriges', 'Übriges', 'aus', 'punkte'], ['uebriges_ein', 'Übrige Einnahmen', 'ein', 'blatt'], [SPAREN, 'Sparen', 'aus', 'sparschwein']])
    if (!ids.has(kid)) { out.kategorien.push({ id: kid, name, art, sym, farbe: FARBEN[out.kategorien.length % FARBEN.length], budget: 0 }); ids.add(kid); }
  out.ziele = (Array.isArray(d.ziele) ? d.ziele : []).slice(0, 30).map(z => ({ id: str(z && z.id, 40) || id(), name: str(z.name, 60) || 'Sparziel', ziel: ganz(z.ziel), farbe: FARBEN.includes(z.farbe) ? z.farbe : FARBEN[1], bis: /^\d{4}-\d{2}$/.test(z.bis || '') ? z.bis : '', erreicht: z.erreicht ? +z.erreicht || Date.now() : 0 }));
  const zielIds = new Set(out.ziele.map(z => z.id));
  out.wiederkehrend = (Array.isArray(d.wiederkehrend) ? d.wiederkehrend : []).slice(0, 200).map(w => wiederkehrendSauber(w, ids)).filter(Boolean);
  out.buchungen = (Array.isArray(d.buchungen) ? d.buchungen : []).slice(-50000).map(b => buchungSauber(b, ids, zielIds)).filter(Boolean);
  out.lernen = {};
  if (d.lernen && typeof d.lernen === 'object') for (const [w, k] of Object.entries(d.lernen).slice(0, 2000)) if (ids.has(k)) out.lernen[str(w, 40).toLowerCase()] = k;
  return out;
}

function buchungSauber(b, katIds, zielIds) {
  if (!b || !istDatum(b.datum)) return null;
  const betrag = ganz(b.betrag); if (!betrag) return null;
  const art = b.art === 'ein' ? 'ein' : 'aus';
  const x = { id: str(b.id, 40) || id(), datum: b.datum, betrag, art, text: str(b.text, 120), kat: katIds.has(b.kat) ? b.kat : (art === 'ein' ? 'uebriges_ein' : 'uebriges') };
  if (ZAHLARTEN.includes(b.zahlart) && b.zahlart) x.zahlart = b.zahlart;
  if (b.notiz) x.notiz = str(b.notiz, 500);
  if (b.wdh) x.wdh = str(b.wdh, 40);
  if (b.ziel && zielIds && zielIds.has(b.ziel)) x.ziel = b.ziel;
  if (b.imp) x.imp = str(b.imp, 64);
  return x;
}
function wiederkehrendSauber(w, katIds) {
  if (!w || !istDatum(w.start)) return null;
  const betrag = ganz(w.betrag); if (!betrag) return null;
  const art = w.art === 'ein' ? 'ein' : 'aus';
  return { id: str(w.id, 40) || id(), text: str(w.text, 120) || 'Wiederkehrend', betrag, art, kat: katIds.has(w.kat) ? w.kat : (art === 'ein' ? 'uebriges_ein' : 'uebriges'), rhythmus: RHYTHMEN.includes(w.rhythmus) ? w.rhythmus : 'monat', start: w.start, ende: istDatum(w.ende) ? w.ende : '', letzte: istDatum(w.letzte) ? w.letzte : '', pause: !!w.pause, zahlart: ZAHLARTEN.includes(w.zahlart) ? w.zahlart : '' };
}

// Nächstes Datum eines Rhythmus. Monatlich am 31. → am letzten Tag kürzerer Monate.
function naechstes(start, n, rhythmus) {
  const s = datumVon(start);
  if (rhythmus === 'woche') { const d = new Date(s); d.setDate(d.getDate() + 7 * n); return tagKey(d); }
  const mon = rhythmus === 'jahr' ? 12 * n : rhythmus === 'quartal' ? 3 * n : n;
  const y = s.getFullYear(), m = s.getMonth() + mon, letzter = new Date(y, m + 1, 0).getDate();
  return tagKey(new Date(y, m, Math.min(s.getDate(), letzter), 12));
}
// Termine eines wiederkehrenden Eintrags im Bereich [von, bis]
function termine(w, von, bis, max = 400) {
  const out = [];
  for (let n = 0; n < 5000 && out.length < max; n++) {
    const t = naechstes(w.start, n, w.rhythmus);
    if (t > bis || (w.ende && t > w.ende)) break;
    if (t >= von) out.push(t);
  }
  return out;
}
// Fällige wiederkehrende Buchungen bis heute eintragen (holt verpasste nach, höchstens 2 Jahre zurück)
function faelligeBuchen(d, heute = tagKey(new Date())) {
  let neuGebucht = 0;
  const grenze = tagKey(new Date(datumVon(heute).getTime() - 730 * 864e5));
  for (const w of d.wiederkehrend) {
    if (w.pause) continue;
    const ab = w.letzte ? tagKey(new Date(datumVon(w.letzte).getTime() + 864e5)) : w.start;
    for (const t of termine(w, ab > grenze ? ab : grenze, heute)) {
      if (!d.buchungen.some(b => b.wdh === w.id && b.datum === t)) {
        d.buchungen.push({ id: id(), datum: t, betrag: w.betrag, art: w.art, text: w.text, kat: w.kat, wdh: w.id, ...(w.zahlart ? { zahlart: w.zahlart } : {}) });
        neuGebucht++;
      }
      w.letzte = t;
    }
  }
  return neuGebucht;
}

// Kategorie vorschlagen: zuerst, was die Person früher gewählt hat, dann bekannte Geschäfte
const schluessel = text => (String(text || '').toLowerCase().normalize('NFC').match(/[\p{L}\p{N}&.'-]{3,}/gu) || []).slice(0, 4);
function vorschlag(d, text, art) {
  const ws = schluessel(text);
  for (const w of ws) { const k = d.lernen[w]; const kat = k && d.kategorien.find(x => x.id === k); if (kat && (!art || kat.art === art)) return k; }
  for (const [re, k] of STICHWORTE) if (re.test(text || '')) { const kat = d.kategorien.find(x => x.id === k); if (kat && (!art || kat.art === art)) return k; }
  return '';
}
function lernen(d, text, kat) {
  const ws = schluessel(text); if (!ws.length) return;
  d.lernen[ws[0]] = kat;
  const keys = Object.keys(d.lernen); if (keys.length > 2000) delete d.lernen[keys[0]];
}

// Betrag aus der Eingabe, mit Rechnen: «12.50 + 8,30», «3*4.20», «1'250», «(20+5)/2» → Rappen
function rechnen(eingabe) {
  let s = String(eingabe || '').replace(/\.[–-]+\s*$/, '').replace(/[’'`\s]|CHF|EUR|USD|Fr\.?|€|\$/gi, '').replace(/,/g, '.').replace(/[×x]/g, '*').replace(/÷|:/g, '/').replace(/−/g, '-');
  if (!s || s.length > 120 || !/^[\d.+\-*/()]+$/.test(s)) return null;
  let i = 0;
  const zahl = () => { const m = /^\d+\.?\d*|^\.\d+/.exec(s.slice(i)); if (!m) throw 0; i += m[0].length; return parseFloat(m[0]); };
  const faktor = () => { if (s[i] === '-') { i++; return -faktor(); } if (s[i] === '+') { i++; return faktor(); } if (s[i] === '(') { i++; const v = summe(); if (s[i] !== ')') throw 0; i++; return v; } return zahl(); };
  const produkt = () => { let v = faktor(); while (s[i] === '*' || s[i] === '/') { const op = s[i++]; const r = faktor(); if (op === '/' && r === 0) throw 0; v = op === '*' ? v * r : v / r; } return v; };
  const summe = () => { let v = produkt(); while (s[i] === '+' || s[i] === '-') { const op = s[i++]; const r = produkt(); v = op === '+' ? v + r : v - r; } return v; };
  try { const v = summe(); if (i !== s.length || !Number.isFinite(v)) return null; return Math.round(v * 100); } catch { return null; }
}

// ---------- Auswertungen ----------
const imMonat = (d, ym) => d.buchungen.filter(b => b.datum.startsWith(ym));
function summen(liste) {
  let ein = 0, aus = 0, gespart = 0; const proKat = {};
  for (const b of liste) {
    if (b.art === 'ein') { if (b.kat === SPAREN || b.ziel) gespart -= b.betrag; else ein += b.betrag; }
    else if (b.kat === SPAREN) gespart += b.betrag;
    else aus += b.betrag;
    if (b.kat !== SPAREN) proKat[b.kat] = (proKat[b.kat] || 0) + (b.art === 'aus' ? b.betrag : 0);
  }
  return { ein, aus, gespart, uebrig: ein - aus - gespart, proKat };
}
function monat(d, ym) {
  const liste = imMonat(d, ym), s = summen(liste);
  const einQuellen = {}; for (const b of liste) if (b.art === 'ein' && b.kat !== SPAREN && !b.ziel) einQuellen[b.kat] = (einQuellen[b.kat] || 0) + b.betrag;
  const budgetSumme = d.gesamtBudget || d.kategorien.filter(k => k.art === 'aus' && k.id !== SPAREN).reduce((a, k) => a + k.budget, 0);
  return { ...s, einQuellen, budget: budgetSumme, anzahl: liste.length };
}
function jahr(d, y) {
  const out = [];
  for (let m = 1; m <= 12; m++) { const ym = y + '-' + String(m).padStart(2, '0'); const s = summen(imMonat(d, ym)); out.push({ ym, ein: s.ein, aus: s.aus, gespart: s.gespart }); }
  return out;
}
function zielStand(d) {
  return d.ziele.map(z => {
    let stand = 0; for (const b of d.buchungen) if (b.ziel === z.id) stand += b.art === 'aus' ? b.betrag : -b.betrag;
    return { ...z, stand };
  });
}

// Hinweise zum Monat: freundlich, kurz, nur aus den eigenen Zahlen
function hinweise(d, ym, heute = tagKey(new Date()), fmt = c => (c / 100).toFixed(2)) {
  const out = [], m = monat(d, ym);
  const istJetzt = heute.startsWith(ym);
  // Budgets
  for (const k of d.kategorien) {
    if (k.art !== 'aus' || !k.budget || k.id === SPAREN) continue;
    const v = m.proKat[k.id] || 0;
    if (v > k.budget) out.push({ art: 'warn', text: `${k.name}: ${fmt(v - k.budget)} über dem Budget.` });
    else if (istJetzt && v >= k.budget * 0.85) out.push({ art: 'acht', text: `${k.name}: noch ${fmt(k.budget - v)} bis zum Budget.` });
  }
  // Pro Tag bis Monatsende
  if (istJetzt && m.budget) {
    const t = datumVon(heute), letzter = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(), rest = letzter - t.getDate() + 1;
    const frei = m.budget - m.aus;
    if (frei > 0) out.push({ art: 'info', text: `Bis Monatsende bleiben ${fmt(Math.floor(frei / rest))} pro Tag im Budget.` });
  }
  // Vergleich mit den letzten drei Monaten
  const vorher = []; for (let i = 1; i <= 3; i++) { const dt = datumVon(ym + '-01'); dt.setMonth(dt.getMonth() - i); const s = summen(imMonat(d, monatKey(dt))); if (s.aus || s.ein) vorher.push(s); }
  if (vorher.length >= 2 && !istJetzt) {
    for (const k of d.kategorien) {
      if (k.art !== 'aus' || k.id === SPAREN) continue;
      const schnitt = vorher.reduce((a, s) => a + (s.proKat[k.id] || 0), 0) / vorher.length, v = m.proKat[k.id] || 0;
      if (schnitt >= 3000 && v > schnitt * 1.3 && v - schnitt >= 2000) out.push({ art: 'acht', text: `${k.name}: ${Math.round((v / schnitt - 1) * 100)} % mehr als in den Monaten davor.` });
      else if (schnitt >= 5000 && v < schnitt * 0.75) out.push({ art: 'gut', text: `${k.name}: ${Math.round((1 - v / schnitt) * 100)} % weniger als üblich. Schön!` });
    }
  }
  // Sparquote
  if (m.ein > 0 && !istJetzt) {
    const q = Math.round(((m.uebrig + m.gespart) / m.ein) * 100);
    if (q >= 10) out.push({ art: 'gut', text: `Du hast ${q} % deiner Einnahmen behalten.` });
    else if (q < 0) out.push({ art: 'warn', text: `In diesem Monat ging ${fmt(-(m.uebrig + m.gespart))} mehr hinaus als herein.` });
  }
  // Spendenanteil (nur bei Glaubens-Ausrichtung sichtbar)
  if (m.ein > 0 && m.proKat.spenden) out.push({ art: 'spende', text: `Du hast ${(m.proKat.spenden / m.ein * 100).toFixed(1).replace('.0', '')} % deiner Einnahmen gespendet.` });
  // Bald fällig
  if (istJetzt) {
    const bis = tagKey(new Date(datumVon(heute).getTime() + 7 * 864e5)), morgen = tagKey(new Date(datumVon(heute).getTime() + 864e5));
    for (const w of d.wiederkehrend) {
      if (w.pause || w.art !== 'aus') continue;
      const t = termine(w, morgen, bis, 1)[0];
      if (t) out.push({ art: 'info', text: `Am ${datumVon(t).toLocaleDateString('de-CH', { weekday: 'long', day: 'numeric', month: 'long' })} kommt «${w.text}» (${fmt(w.betrag)}).` });
    }
  }
  // Sparziele erreicht
  for (const z of zielStand(d)) if (z.ziel && z.stand >= z.ziel && !z.erreicht) out.push({ art: 'gut', text: `Sparziel «${z.name}» erreicht. Herzlichen Glückwunsch!` });
  return out.slice(0, 8);
}

// Feste Kosten und Abos aufs Jahr gerechnet
function festeKosten(d) {
  const faktor = { woche: 52, monat: 12, quartal: 4, jahr: 1 };
  const liste = d.wiederkehrend.filter(w => !w.pause && w.art === 'aus').map(w => ({ ...w, proJahr: w.betrag * faktor[w.rhythmus], proMonat: Math.round(w.betrag * faktor[w.rhythmus] / 12) }));
  return { liste: liste.sort((a, b) => b.proJahr - a.proJahr), proMonat: liste.reduce((a, w) => a + w.proMonat, 0), proJahr: liste.reduce((a, w) => a + w.proJahr, 0) };
}

// ---------- CSV ----------
function csvZerlegen(text) {
  text = String(text || '').replace(/^\uFEFF/, '').slice(0, 5e6);
  const ersteZeilen = text.split(/\r?\n/).slice(0, 30).join('\n');
  const trenner = [';', ',', '\t'].map(t => [t, (ersteZeilen.match(new RegExp(t === '\t' ? '\t' : '\\' + t, 'g')) || []).length]).sort((a, b) => b[1] - a[1])[0][0];
  const zeilen = []; let zeile = [], feld = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) { if (c === '"') { if (text[i + 1] === '"') { feld += '"'; i++; } else inQ = false; } else feld += c; continue; }
    if (c === '"') inQ = true;
    else if (c === trenner) { zeile.push(feld.trim()); feld = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; zeile.push(feld.trim()); if (zeile.some(Boolean)) zeilen.push(zeile); zeile = []; feld = ''; if (zeilen.length > 20000) break; }
    else feld += c;
  }
  zeile.push(feld.trim()); if (zeile.some(Boolean)) zeilen.push(zeile);
  return zeilen;
}
function datumLesen(v) {
  v = String(v || '').trim(); let m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v))) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  if ((m = /^(\d{1,2})[./](\d{1,2})[./](\d{2,4})/.exec(v))) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; const k = `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return istDatum(k) ? k : ''; }
  return '';
}
function betragLesen(v) {
  let s = String(v || '').replace(/[’'`\s\u00a0]|CHF|EUR|USD/gi, ''); if (!s) return null;
  let neg = false; if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (s.endsWith('-')) { neg = true; s = s.slice(0, -1); }
  if (s.startsWith('-') || s.startsWith('−')) { neg = !neg; s = s.slice(1); } else if (s.startsWith('+')) s = s.slice(1);
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); // 1.234,50
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, ''); // 1,234.50
  else s = s.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const c = Math.round(parseFloat(s) * 100); return neg ? -c : c;
}
// Spalten erraten: Kopfzeile suchen (Bank-Auszüge haben oft einige Zeilen Vorspann)
function csvErkennen(zeilen) {
  const W = { datum: /^(datum|date|buchungsdatum|buchungstag|valuta|valutadatum|abschlussdatum|transaktionsdatum|booking date|value date|trade date|eingabedatum)/i,
    text: /(buchungstext|beschreibung|text|description|details|avisierungstext|mitteilung|verwendungszweck|empfänger|zahlungsempfänger|name|merchant|beschreibung1|transaktion)/i,
    betrag: /^(betrag|amount|summe|transaktionsbetrag|einzelbetrag)/i, soll: /(belastung|lastschrift|debit|soll|ausgang|abgang)/i, haben: /(gutschrift|credit|haben|eingang|zugang)/i };
  let kopf = -1;
  for (let i = 0; i < Math.min(zeilen.length, 40); i++) if (zeilen[i].some(c => W.datum.test(c)) && zeilen[i].length >= 3) { kopf = i; break; }
  const k = kopf >= 0 ? zeilen[kopf] : [];
  const find = re => k.findIndex(c => re.test(c));
  const map = { kopf, datum: find(W.datum), text: -1, betrag: find(W.betrag), soll: find(W.soll), haben: find(W.haben) };
  // Textspalte: bevorzugt die erste passende, die nicht Datum/Betrag ist
  map.text = k.findIndex((c, i) => W.text.test(c) && ![map.datum, map.betrag, map.soll, map.haben].includes(i));
  // Ohne Kopfzeile: aus dem Inhalt raten
  if (kopf < 0 && zeilen.length) {
    const z = zeilen[0];
    map.datum = z.findIndex(c => !!datumLesen(c));
    map.betrag = z.findIndex((c, i) => i !== map.datum && betragLesen(c) != null && /\d[.,]\d{2}$/.test(c));
    let lang = -1, best = 0; z.forEach((c, i) => { if (i !== map.datum && i !== map.betrag && c.length > best) { best = c.length; lang = i; } }); map.text = lang;
  }
  return map;
}
const impHash = (datum, betrag, art, text) => crypto.createHash('sha256').update([datum, betrag, art, String(text).toLowerCase().replace(/\s+/g, ' ')].join('|')).digest('hex').slice(0, 24);
// Zeilen in Buchungen umwandeln (noch nicht speichern), mit Kategorie-Vorschlag und Hinweis auf Doppelte
function csvVorschau(d, zeilen, map) {
  const out = []; const schon = new Set(d.buchungen.map(b => b.imp || impHash(b.datum, b.betrag, b.art, b.text)));
  for (let i = map.kopf + 1; i < zeilen.length && out.length < 5000; i++) {
    const z = zeilen[i], datum = datumLesen(z[map.datum]); if (!datum) continue;
    let c = null;
    if (map.betrag >= 0) c = betragLesen(z[map.betrag]);
    if (c == null || (c === 0 && (map.soll >= 0 || map.haben >= 0))) { const s = map.soll >= 0 ? betragLesen(z[map.soll]) : null, h = map.haben >= 0 ? betragLesen(z[map.haben]) : null; if (s) c = -Math.abs(s); else if (h) c = Math.abs(h); }
    if (!c) continue;
    const text = str(map.text >= 0 ? z[map.text] : '', 120).replace(/\s{2,}/g, ' ');
    const art = c < 0 ? 'aus' : 'ein', betrag = Math.abs(c), imp = impHash(datum, betrag, art, text);
    out.push({ datum, betrag, art, text, kat: vorschlag(d, text, art) || (art === 'ein' ? 'uebriges_ein' : 'uebriges'), imp, doppelt: schon.has(imp) });
  }
  return out;
}
function csvExport(d, von = '0000', bis = '9999') {
  const q = v => { v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const kat = id => (d.kategorien.find(k => k.id === id) || {}).name || '';
  const zeilen = [['Datum', 'Art', 'Betrag', 'Währung', 'Kategorie', 'Text', 'Zahlart', 'Notiz'].join(';')];
  for (const b of d.buchungen.filter(b => b.datum >= von && b.datum <= bis).sort((a, b) => a.datum.localeCompare(b.datum)))
    zeilen.push([b.datum, b.art === 'ein' ? 'Einnahme' : 'Ausgabe', (b.art === 'ein' ? '' : '-') + (b.betrag / 100).toFixed(2), d.waehrung, kat(b.kat), b.text, b.zahlart || '', b.notiz || ''].map(q).join(';'));
  return '\uFEFF' + zeilen.join('\r\n') + '\r\n';
}

module.exports = { neu, bereinigen, buchungSauber, wiederkehrendSauber, faelligeBuchen, termine, naechstes, vorschlag, lernen, rechnen, monat, jahr, summen, zielStand, hinweise, festeKosten, csvZerlegen, csvErkennen, csvVorschau, csvExport, datumLesen, betragLesen, impHash, id, tagKey, FARBEN, SYMBOLE, ZAHLARTEN, RHYTHMEN, WAEHRUNGEN, SPAREN };

const hbLib = module.exports;
let hbFile = null, hb = null, hbVerschl = false, hbFehler = false, hbT = null, hbImport = null;
const hbLoad = () => {
  if (hb) return hb;
  const r = __lesen(); // { daten, fehler } von der iPhone-App (entschlüsselt)
  hbFehler = !!(r && r.fehler);
  hb = hbLib.bereinigen(r && r.daten);
  return hb;
};
const hbSave = () => { if (!hbFehler) __schreiben(JSON.stringify(hb)); };
const hbKatIds = () => new Set(hb.kategorien.map(k => k.id));
function hbAnsicht(ym) {
  const a = hbLoad(); if (!/^\d{4}-\d{2}$/.test(ym || '')) ym = hbLib.tagKey(new Date()).slice(0, 7);
  const fmt = c => (c / 100).toLocaleString('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return { daten: a, ym, heute: hbLib.tagKey(new Date()), monat: hbLib.monat(a, ym), jahr: hbLib.jahr(a, ym.slice(0, 4)), hinweise: hbLib.hinweise(a, ym, undefined, fmt),
    ziele: hbLib.zielStand(a), feste: hbLib.festeKosten(a), fehler: hbFehler, farben: hbLib.FARBEN, symbole: hbLib.SYMBOLE };
}
var HB = {};
HB.handle = (cmd, arg) => {
  const a = hbLoad();
  if (hbFehler && cmd !== 'ansicht') return { fehler: 'Das Haushaltsbuch liess sich nicht entschlüsseln. Lumen ändert nichts daran.' };
  const ym = arg && arg.ym;
  if (cmd === 'ansicht') { if (!hbFehler && hbLib.faelligeBuchen(a)) hbSave(); return hbAnsicht(ym); }
  if (cmd === 'rechnen') return hbLib.rechnen(arg);
  if (cmd === 'vorschlag') return hbLib.vorschlag(a, arg && arg.text, arg && arg.art);
  if (cmd === 'buchen' && arg && arg.b) {
    const alt = arg.b.id ? a.buchungen.find(x => x.id === arg.b.id) : null;
    const x = hbLib.buchungSauber({ ...(alt || {}), ...arg.b, id: alt ? alt.id : hbLib.id() }, hbKatIds(), new Set(a.ziele.map(z => z.id)));
    if (!x) return { fehler: 'Bitte einen Betrag und ein gültiges Datum angeben.' };
    if (alt) Object.keys(alt).forEach(k => delete alt[k]), Object.assign(alt, x); else a.buchungen.push(x);
    if (x.text && x.kat !== hbLib.SPAREN) hbLib.lernen(a, x.text, x.kat);
    if (arg.wiederholen && hbLib.RHYTHMEN.includes(arg.wiederholen) && !x.wdh) {
      const w = hbLib.wiederkehrendSauber({ text: x.text, betrag: x.betrag, art: x.art, kat: x.kat, rhythmus: arg.wiederholen, start: x.datum, letzte: x.datum, zahlart: x.zahlart }, hbKatIds());
      if (w) { a.wiederkehrend.push(w); x.wdh = w.id; }
    }
    hbSave(); return hbAnsicht(ym);
  }
  if (cmd === 'loeschen') { a.buchungen = a.buchungen.filter(x => x.id !== arg.id); hbSave(); return hbAnsicht(ym); }
  if (cmd === 'kategorie' && arg && arg.k) {
    const k = arg.k, alt = a.kategorien.find(x => x.id === k.id);
    if (k.weg && alt) {
      if (['uebriges', 'uebriges_ein', hbLib.SPAREN].includes(alt.id)) return { fehler: 'Diese Kategorie braucht Lumen.' };
      const ziel = alt.art === 'ein' ? 'uebriges_ein' : 'uebriges';
      for (const b of a.buchungen) if (b.kat === alt.id) b.kat = ziel;
      for (const w of a.wiederkehrend) if (w.kat === alt.id) w.kat = ziel;
      a.kategorien = a.kategorien.filter(x => x !== alt);
    } else {
      const neu = { ...(alt || { id: hbLib.id(), art: k.art === 'ein' ? 'ein' : 'aus' }), ...(k.name != null ? { name: k.name } : {}), ...(k.sym ? { sym: k.sym } : {}), ...(k.farbe ? { farbe: k.farbe } : {}), ...(k.budget != null ? { budget: k.budget } : {}) };
      const sauber = hbLib.bereinigen({ ...a, kategorien: [...a.kategorien.filter(x => x !== alt), neu] }).kategorien.find(x => x.id === neu.id);
      if (alt) Object.assign(alt, sauber); else if (sauber && a.kategorien.length < 80) a.kategorien.push(sauber);
    }
    hbSave(); return hbAnsicht(ym);
  }
  if (cmd === 'wiederkehrend' && arg && arg.w) {
    const alt = a.wiederkehrend.find(x => x.id === arg.w.id);
    if (arg.w.weg) { a.wiederkehrend = a.wiederkehrend.filter(x => x !== alt); for (const b of a.buchungen) if (b.wdh === arg.w.id) delete b.wdh; }
    else {
      const heute = hbLib.tagKey(new Date());
      const w = hbLib.wiederkehrendSauber({ ...(alt || {}), ...arg.w, id: alt ? alt.id : hbLib.id(), letzte: alt ? alt.letzte : '' }, hbKatIds());
      if (!w) return { fehler: 'Bitte Betrag und Startdatum angeben.' };
      if (!alt && w.start <= heute && arg.w.nurKuenftig) w.letzte = heute; // bereits Bezahltes nicht doppelt
      if (alt) Object.assign(alt, w); else a.wiederkehrend.push(w);
      hbLib.faelligeBuchen(a);
    }
    hbSave(); return hbAnsicht(ym);
  }
  if (cmd === 'ziel' && arg && arg.z) {
    const alt = a.ziele.find(x => x.id === arg.z.id);
    if (arg.z.weg) { a.ziele = a.ziele.filter(x => x !== alt); for (const b of a.buchungen) if (b.ziel === arg.z.id) delete b.ziel; }
    else { const z = hbLib.bereinigen({ ...a, ziele: [{ ...(alt || {}), ...arg.z, id: alt ? alt.id : hbLib.id() }] }).ziele[0]; if (alt) Object.assign(alt, z); else if (a.ziele.length < 30) a.ziele.push(z); }
    hbSave(); return hbAnsicht(ym);
  }
  if (cmd === 'einzahlen' && arg) {
    const z = a.ziele.find(x => x.id === arg.ziel), betrag = Math.round(+arg.betrag);
    if (!z || !(betrag > 0)) return { fehler: 'Bitte einen Betrag angeben.' };
    a.buchungen.push({ id: hbLib.id(), datum: hbLib.tagKey(new Date()), betrag, art: arg.entnehmen ? 'ein' : 'aus', text: (arg.entnehmen ? 'Entnommen: ' : 'Gespart: ') + z.name, kat: hbLib.SPAREN, ziel: z.id });
    const st = hbLib.zielStand(a).find(x => x.id === z.id); if (z.ziel && st.stand >= z.ziel && !z.erreicht) z.erreicht = Date.now(); else if (st.stand < z.ziel) z.erreicht = 0;
    hbSave(); return hbAnsicht(ym);
  }
  if (cmd === 'einstellung' && arg) {
    if (hbLib.WAEHRUNGEN.includes(arg.waehrung)) a.waehrung = arg.waehrung;
    if ('verbergen' in arg) a.verbergen = !!arg.verbergen;
    if ('gesamtBudget' in arg) a.gesamtBudget = Math.max(0, Math.min(1e11, Math.round(+arg.gesamtBudget) || 0));
    hbSave(); return hbAnsicht(ym);
  }
  if (cmd === 'importText' && arg && typeof arg.text === 'string') { // Datei hat die iPhone-App gewählt
    if (arg.text.length > 5e6) return { fehler: 'Die Datei ist zu gross.' };
    const zeilen = hbLib.csvZerlegen(arg.text), map = hbLib.csvErkennen(zeilen);
    hbImport = { zeilen, name: String(arg.name || '') };
    return { name: hbImport.name, kopf: map.kopf >= 0 ? zeilen[map.kopf] : (zeilen[0] || []).map((_, i) => 'Spalte ' + (i + 1)), beispiel: zeilen.slice(map.kopf + 1, map.kopf + 4), map, vorschau: hbLib.csvVorschau(a, zeilen, map) };
  }
  if (cmd === 'importSpalten' && hbImport && arg && arg.map) {
    const m = arg.map, n = k => Number.isInteger(m[k]) ? m[k] : -1;
    return { vorschau: hbLib.csvVorschau(a, hbImport.zeilen, { kopf: n('kopf'), datum: n('datum'), text: n('text'), betrag: n('betrag'), soll: n('soll'), haben: n('haben') }) };
  }
  if (cmd === 'importUebernehmen' && Array.isArray(arg && arg.liste)) {
    const ids = hbKatIds(); let n = 0;
    for (const r of arg.liste.slice(0, 5000)) { const x = hbLib.buchungSauber({ ...r, id: hbLib.id(), imp: r.imp }, ids); if (x) { a.buchungen.push(x); n++; if (x.text) hbLib.lernen(a, x.text, x.kat); } }
    hbImport = null; hbSave(true); return { ...hbAnsicht(ym), importiert: n };
  }
  if (cmd === 'exportText' && arg) { // die iPhone-App sichert den Text als Datei
    const von = /^\d{4}(-\d{2})?$/.test(arg.von || '') ? arg.von : '0000', bis = /^\d{4}(-\d{2})?$/.test(arg.bis || '') ? arg.bis + '-99' : '9999';
    return { name: 'Haushaltsbuch ' + String(arg.name || von).replace(/[\/\\:*?"<>|]+/g, ' ') + '.csv', text: hbLib.csvExport(a, von, bis) };
  }
  return null;
};
