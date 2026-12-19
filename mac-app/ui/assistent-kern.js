// Lumen – Sprachassistent «Hey Lumen»: erkennt das Weckwort und versteht feste Befehle (ohne KI-Gespräch).
// Läuft im Hauptprozess (Befehle ausführen), im Hörer (Weckwort) und in der Karte (Vorlesen, Rechnen). Alles lokal.
(function (root) {
  'use strict';
  const ZAHLEN = { null: 0, ein: 1, eins: 1, eine: 1, einen: 1, einem: 1, einer: 1, zwei: 2, zwo: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12,
    dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16, siebzehn: 17, achtzehn: 18, neunzehn: 19, zwanzig: 20, dreissig: 30, dreißig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90, hundert: 100 };
  const EINER = { ein: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9 };
  const ZEHNER = { zwanzig: 20, dreissig: 30, dreißig: 30, vierzig: 40, fünfzig: 50, sechzig: 60, siebzig: 70, achtzig: 80, neunzig: 90 };
  // «fünfundzwanzig» → 25, «zehn» → 10, «einhundert» → 100
  function zahlWort(w) {
    w = String(w || '').toLowerCase();
    if (/^\d+([.,]\d+)?$/.test(w)) return parseFloat(w.replace(',', '.'));
    if (w in ZAHLEN) return ZAHLEN[w];
    if (w === 'einhundert') return 100;
    const m = /^(ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun)und(zwanzig|dreissig|dreißig|vierzig|fünfzig|sechzig|siebzig|achtzig|neunzig)$/.exec(w);
    if (m) return EINER[m[1]] + ZEHNER[m[2]];
    return null;
  }
  // Zahlwörter im Satz durch Ziffern ersetzen (nur ganze Wörter)
  function ziffern(t) {
    return t.replace(/\b(ein(e[mnr]?)?|eins|zwei|zwo|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|[a-zäöüß]+zehn|[a-zäöüß]*und[a-zäöüß]+zig|[a-zäöüß]*ßig|zwanzig|dreissig|vierzig|fünfzig|sechzig|siebzig|achtzig|neunzig|hundert|einhundert)\b/g,
      w => { const z = zahlWort(w); return z == null ? w : String(z); });
  }
  const norm = t => String(t || '').toLowerCase().replace(/[„“"«»‚‘’`´]/g, '').replace(/\s+/g, ' ').trim();
  const ohneSatzzeichen = t => t.replace(/[!?;]+/g, ' ').replace(/[.,:](?!\d)/g, ' ').replace(/\s+/g, ' ').trim();

  // ---------- Weckwort ----------
  // Whisper schreibt «Hey Lumen» je nach Aussprache etwas anders. Empfindlichkeit: tief = genau, hoch = grosszügig.
  // Grüsse auch auf Französisch, Italienisch und Englisch («Hé Lumen», «Ehi Lumen», «Hello Lumen»)
  const GRUSS = '(?:hey|hei|hej|he|hé|hi|hay|hallo|hello|ehi|eh|ey|salut|ok|okay|o\\.k\\.)';
  const NAME_GENAU = '(?:lumen|lümen|lumène)';
  const NAME_LOCKER = '(?:l[uüo]{1,2}h?m{1,2}[eéèäaio]n{1,2}[se]?|lumina|loumen|loumène|lumien|lumon|lumin)';
  function weckwort(text, empf) {
    const tc = String(text || '').replace(/[„“"«»‚‘’`´]/g, '').replace(/[!?;,.:]+/g, ' ').replace(/\s+/g, ' ').trim(), t = tc.toLowerCase();
    const e = empf === 'tief' ? 0 : empf === 'hoch' ? 2 : 1;
    const muster = e === 0 ? [`^${GRUSS} ${NAME_GENAU}\\b`]
      // mittel (Standard): nur Gruss + Name ganz am Anfang. Ein blosses «Lumen …» oder ein Wort davor weckt nicht mehr (Fehlalarme 19.12.)
      : e === 1 ? [`^${GRUSS} ${NAME_LOCKER}\\b`, '^h[aeiy]{1,3}l{1,2}[uüo]h?m{1,2}[eaio]n\\b']
        : [`^(?:\\S+ ){0,3}${GRUSS}? ?${NAME_LOCKER}\\b`, '^h[aeiy]{1,3}l{1,2}[uüo]h?[mn]{1,2}g?[eaio]n\\b'];
    for (const m of muster) {
      const r = new RegExp(m).exec(t);
      if (r) return { gefunden: true, rest: t.slice(r[0].length).trim(), original: (t.length === tc.length ? tc : t).slice(r[0].length).trim() };
    }
    return { gefunden: false, rest: '', original: '' };
  }

  // ---------- Datum und Uhrzeit aus gesprochener Sprache ----------
  const TAGE = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];
  const MONATE = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const hm = (h, m) => String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  // Liefert { datum, zeit, rest }: den Text ohne die Zeitangaben
  function wann(text, jetzt, morgensStandard) {
    let t = ' ' + text + ' ', datum = '', zeit = '';
    const heute = new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate());
    const plus = n => { const d = new Date(heute); d.setDate(d.getDate() + n); return d; };
    const weg = r => { t = t.replace(r, ' '); };
    let m;
    if ((m = / (?:am |für )?übermorgen /.exec(t))) { datum = iso(plus(2)); weg(m[0]); }
    else if ((m = / (?:für )?morgen (?:früh|morgen)? ?/.exec(t)) && !/ guten morgen /.test(t)) { datum = iso(plus(1)); if (/früh/.test(m[0]) && !zeit) zeit = '08:00'; weg(m[0]); }
    else if ((m = / (?:für )?heute (?:abend|nachmittag|morgen|mittag)? ?/.exec(t))) { datum = iso(heute); weg(m[0]); if (/abend/.test(m[0])) t += ' abends '; if (/nachmittag/.test(m[0])) t += ' nachmittags '; }
    if ((m = / in (\d+) (tag|tagen|woche|wochen) /.exec(t))) { datum = iso(plus(+m[1] * (/woche/.test(m[2]) ? 7 : 1))); weg(m[0]); }
    if ((m = new RegExp(` (?:am |nächsten |kommenden |diesen )*(${TAGE.join('|')}) `).exec(t))) {
      const ziel = TAGE.indexOf(m[1]); let n = (ziel - heute.getDay() + 7) % 7; if (n === 0 || /nächsten/.test(m[0]) && n < 7 && false) n = 7;
      datum = iso(plus(n)); weg(m[0]);
    }
    if ((m = new RegExp(` (?:am |den )?(\\d{1,2})\\.? (${MONATE.join('|')})(?: (\\d{4}))? `).exec(t))) {
      const d = new Date(m[3] ? +m[3] : heute.getFullYear(), MONATE.indexOf(m[2]), +m[1]); if (!m[3] && d < heute) d.setFullYear(d.getFullYear() + 1);
      datum = iso(d); weg(m[0]);
    } else if ((m = / (?:am |den )?(\d{1,2})\.(\d{1,2})\.(\d{2,4})? /.exec(t)) && +m[2] >= 1 && +m[2] <= 12) {
      const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : heute.getFullYear(), d = new Date(y, +m[2] - 1, +m[1]); if (!m[3] && d < heute) d.setFullYear(d.getFullYear() + 1);
      datum = iso(d); weg(m[0]);
    }
    // Uhrzeit: «um 9», «um 9 uhr 30», «um 9:30», «um halb 10», «um viertel nach 8», «um viertel vor 8», «um 8 abends»
    const abends = / (abends|am abend|nachmittags|am nachmittag|in der nacht|nachts) /.test(t), morgens = / (morgens|früh|am morgen|vormittags) /.test(t);
    weg(/ (abends|am abend|nachmittags|am nachmittag|morgens|am morgen|vormittags|in der nacht|nachts) /);
    let h = null, mi = 0;
    if ((m = / um halb (\d{1,2}) (?:uhr )?/.exec(t))) { h = (+m[1] + 23) % 24; mi = 30; weg(m[0]); }
    else if ((m = / um viertel nach (\d{1,2}) (?:uhr )?/.exec(t))) { h = +m[1]; mi = 15; weg(m[0]); }
    else if ((m = / um (?:viertel vor|dreiviertel) (\d{1,2}) (?:uhr )?/.exec(t))) { h = (+m[1] + 23) % 24; mi = 45; weg(m[0]); }
    else if ((m = / (?:um |gegen |ab )(\d{1,2})(?:[:.](\d{2}))? ?(?:uhr)?(?: (\d{1,2}))? /.exec(t)) && +m[1] <= 24) { h = +m[1] % 24; mi = +(m[2] || m[3] || 0); if (mi > 59) mi = 0; weg(m[0]); }
    else if ((m = / (\d{1,2})(?:[:.](\d{2}))? uhr(?: (\d{1,2}))? /.exec(t)) && +m[1] <= 24) { h = +m[1] % 24; mi = +(m[2] || m[3] || 0); if (mi > 59) mi = 0; weg(m[0]); }
    if (h != null) {
      if (abends && h < 12) h += 12; else if (!morgensStandard && !morgens && !abends && h >= 1 && h <= 6 && !/ nachts /.test(text)) h += 12; // «um 3» heisst meist 15 Uhr
      zeit = hm(h, mi);
      if (!datum) { const d = new Date(heute); if (h * 60 + mi <= jetzt.getHours() * 60 + jetzt.getMinutes()) d.setDate(d.getDate() + 1); datum = iso(d); }
    }
    return { datum, zeit, rest: t.replace(/\s+/g, ' ').trim() };
  }
  // «10 Minuten», «eine halbe Stunde», «1 Stunde und 20 Minuten», «90 Sekunden» → Minuten (auch Bruchteile)
  function dauer(text) {
    const t = ' ' + ziffern(text) + ' ';
    let min = 0, gef = false, m;
    if (/ (eine )?viertelstunde /.test(t)) { min += 15; gef = true; }
    if (/ (eine )?dreiviertelstunde /.test(t)) { min += 45; gef = true; }
    if ((m = / (1 )?halbe stunde /.exec(t))) { min += 30; gef = true; }
    if ((m = / (anderthalb|eineinhalb|1 ?einhalb) stunden? /.exec(t))) { min += 90; gef = true; }
    else if ((m = / (\d+(?:[.,]\d+)?) ?(?:und ?(?:eine )?halbe? )?(stunden?|std|h)\b/.exec(t))) { min += parseFloat(m[1].replace(',', '.')) * 60 + (/halb/.test(m[0]) ? 30 : 0); gef = true; }
    if ((m = / (\d+(?:[.,]\d+)?) ?(minuten|minute|min)\b/.exec(t))) { min += parseFloat(m[1].replace(',', '.')); gef = true; }
    if ((m = / (\d+) ?(sekunden|sekunde|sek|s)\b/.exec(t))) { min += +m[1] / 60; gef = true; }
    return gef && min > 0 ? Math.min(600, Math.round(min * 100) / 100) : null;
  }
  const ohneDauer = t => (' ' + ziffern(t) + ' ').replace(/ (eine )?(viertelstunde|dreiviertelstunde|halbe stunde)| (anderthalb|eineinhalb) stunden?| \d+(?:[.,]\d+)? ?(?:und ?(?:eine )?halbe? )?(stunden?|std|minuten|minute|min|sekunden|sekunde|sek)\b| und\b(?= \d)/g, ' ').replace(/\s+/g, ' ').trim();

  // ---------- Seiten, die man öffnen kann ----------
  const SEITEN = [
    ['kalender', /^(der |den |dem |meinen? )?kalender|termine$/], ['notizen', /^(die |meine )?notiz(en)?$|^notizbuch/], ['aufgaben', /^(die |meine )?(aufgaben|to ?do|todo|erinnerungen|liste)/],
    ['tagebuch', /^(das |mein |im )?tagebuch/], ['mail', /^(die |meine )?(e-?mails?|mails?|post|nachrichten ?eingang|posteingang)/], ['karte', /^(die )?(land)?karte|^navi|^navigation/],
    ['wetter', /^(das )?wetter/], ['rechner', /^(den )?(taschen)?rechner/], ['timer', /^(den )?(timer|wecker|stoppuhr)/], ['bibel', /^(die )?bibel/],
    ['heute', /^(die )?(seite )?heute$|^(die )?lesungen|^(den )?tagesheiligen|^(das )?evangelium$/], ['einstellungen', /^(die )?einstellungen/], ['darstellung', /^(die )?darstellung|^(das )?aussehen/],
    ['passwoerter', /^(die |meine )?passw(ö|oe)rter/], ['profil', /^(mein |das )?profil/], ['programm', /^(mein(en)? )?(plan|programm)/], ['kurs', /^(den |meinen )?kurs|^gemeinsam unterwegs/], ['anlaufstellen', /^(die )?(anlaufstellen|hilfsangebote|notrufnummern|beratungsstellen)/], ['statistik', /^(die |meine )?statistik/],
    ['fokuszeiten', /^(die )?fokuszeit(en)?/], ['uebersetzer', /^(den )?(übersetzer|uebersetzer)/], ['dokumente', /^(die )?(dokumente|pdfs?)/], ['nachschlagen', /^(das )?(nachschlagen|lexikon|wörterbuch)/], ['ki', /^(die )?(ki|ki-hilfe|ki hilfe|künstliche intelligenz|lumi)$/],
    ['haushalt', /^(das |mein(en)? )?haushalt(sbuch)?|^(meine )?(ausgaben|finanzen)$/], ['kontakte', /^(die |meine )?(kontakte|adressen|adressbuch|geburtstage)$/], ['qr', /^(den )?qr/], ['patron', /^(meinen? )?patron/], ['status', /^(den )?status/], ['werkzeuge', /^(alle )?werkzeuge/], ['sprachassistent', /^(den )?sprachassistent/],
    ['whatsapp', /^whats ?app/], ['telegram', /^telegram/], ['threema', /^threema/], ['zoom', /^zoom/],
    ['startseite', /^(die )?(startseite|start|home)/], ['neuerTab', /^(einen )?neuen tab/], ['verlauf', /^(den )?verlauf/], ['downloads', /^(die )?downloads/]
  ];
  const NAMEN = { kalender: 'Kalender', notizen: 'Notizen', aufgaben: 'Aufgaben', tagebuch: 'Tagebuch', mail: 'Mail', karte: 'Karte', wetter: 'Wetter', rechner: 'Rechner', timer: 'Timer und Wecker', bibel: 'Bibel', heute: 'Heute',
    einstellungen: 'Einstellungen', darstellung: 'Darstellung', passwoerter: 'Passwörter', profil: 'Mein Profil', programm: 'Mein Plan', statistik: 'Statistik', fokuszeiten: 'Fokuszeiten', uebersetzer: 'Übersetzer', dokumente: 'Dokumente',
    nachschlagen: 'Nachschlagen', ki: 'Lumi', qr: 'QR-Codes', haushalt: 'Haushaltsbuch', kontakte: 'Kontakte', kurs: 'Gemeinsam unterwegs', anlaufstellen: 'Anlaufstellen', patron: 'Mein Patron', status: 'Status', werkzeuge: 'Werkzeuge', sprachassistent: 'Sprachassistent', whatsapp: 'WhatsApp', telegram: 'Telegram', threema: 'Threema', zoom: 'Zoom',
    startseite: 'Startseite', neuerTab: 'Neuer Tab', verlauf: 'Verlauf', downloads: 'Downloads' };
  function seite(t) { t = t.replace(/^(die|den|das|der|meine?n?|im|in den|zum|zur|zu)\s+/, ''); for (const [k, r] of SEITEN) if (r.test(t)) return k; return null; }

  // ---------- Rechnen: gesprochene Rechnung in Zeichen ----------
  function rechnung(t) {
    let r = ' ' + ziffern(t) + ' ';
    r = r.replace(/ (\d+) komma (\d+) /g, ' $1,$2 ').replace(/ prozent von /g, ' % * ').replace(/ prozent /g, ' % ').replace(/%\s*von /g, '% * ')
      .replace(/ (plus|und) /g, ' + ').replace(/ minus /g, ' - ').replace(/ (mal|x|×) /g, ' * ').replace(/ (geteilt durch|dividiert durch|durch|geteilt) /g, ' / ')
      .replace(/ hoch (\d)/g, ' ^ $1').replace(/ (zum )?quadrat /g, ' ^ 2 ').replace(/ (die )?(quadrat)?wurzel (aus|von) /g, ' √ ').replace(/ ist gleich| gleich /g, ' ');
    r = r.replace(/\s+/g, ' ').trim().replace(/[?=]+$/, '').trim();
    if (!/^[\d\s+\-*/^%(),.√π]+$/.test(r) || !/\d/.test(r) || !/[+\-*/^%√]/.test(r)) return null;
    return r;
  }

  // ---------- Befehle verstehen ----------
  const FUELL = /^(?:(?:bitte|kannst du|könntest du|würdest du|magst du|ich möchte|ich will|ich würde gern|ich hätte gern|ich brauche|sag mal|also|äh|ähm|okay|ok|und|dann|jetzt|mal|doch|mir|mich|uns)\b[ ,]*)+/;
  const KLEIN = t => t.replace(/\s*\b(bitte|mal|doch|kurz|schnell)\b\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const satzAnfang = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  // Befehle auf Französisch, Italienisch und Englisch (assistent-sprachen.js); ohne die Datei gilt Deutsch
  const SPR = typeof module === 'object' && module.exports ? require('./assistent-sprachen.js') : root.lumenAssistentSprachen;
  function verstehen(text, jetzt, sprache) {
    jetzt = jetzt || new Date();
    if (sprache && sprache !== 'de' && SPR) { const r = SPR.verstehen(sprache, text, jetzt); if (r) return r; }
    const roh = norm(text);
    // Gross- und Kleinschreibung aus dem Erkannten übernehmen (Whisper schreibt Nomen gross)
    const gesagt = ohneSatzzeichen(String(text || '').replace(/[„“"«»‚‘’`´]/g, '').replace(/\s+/g, ' ').trim()), klein = gesagt.toLowerCase();
    const gross = f => { if (!f) return f; const i = klein.lastIndexOf(f); return satzAnfang(i >= 0 && klein.length === gesagt.length ? gesagt.substr(i, f.length) : f); };
    let t = ohneSatzzeichen(roh).replace(FUELL, '').trim();
    t = t.replace(/^(?:lumen|hey lumen)\s+/, '');
    if (!t) return { art: 'leer' };
    let m;
    // Beenden
    if (/^(stopp?|stop|abbrechen|abbruch|halt|danke( schön| dir)?|vielen dank|nichts|nix|schon gut|egal|vergiss es|ruhe|sei still|still|tschüss|ade|nein danke|nein|schliessen|schließen|zu|fertig)$/.test(t)) return { art: 'stopp' };
    if (/(hör|höre) auf zuzuhören|(schalte?|mach) (dich|das zuhören|den sprachassistenten) aus|sprachassistent aus|nicht mehr zuhören/.test(t)) return { art: 'aus' };
    if (/^(was kannst du|was kann ich (dich fragen|sagen)|welche befehle|hilfe|wie funktionierst du|was verstehst du)/.test(t)) return { art: 'hilfe' };
    if (/\b(notfall|sos|notruf)\b|^hilf mir$|^ich brauche hilfe$|^(ich habe|ich hab) (eine )?versuchung|^ich werde schwach/.test(t)) return { art: 'notfall' };
    // Uhrzeit und Datum
    if (/wie spät|wie viel uhr|wieviel uhr|^uhrzeit|welche uhrzeit|^(die )?zeit$/.test(t)) return { art: 'uhrzeit' };
    if (/welcher tag|welches datum|der wievielte|den wievielten|was für ein tag|^datum|welchen tag haben|welche kalenderwoche|^kalenderwoche/.test(t)) return { art: 'datum' };
    // Timer
    if (/\b(timer|countdown|stoppuhr)\b/.test(t) && /\b(stopp|stoppe|stoppen|stop|beende|beenden|abbrechen|brich|aus|lösche|löschen|weg|ab)\b/.test(t)) return { art: 'timerStopp' };
    if (/(wie lange|wie viel zeit|wieviel zeit).*(noch|timer|übrig)|timer.*(noch|übrig|stand)/.test(t)) return { art: 'timerStand' };
    if ((m = /^(?:stell(?:e)?|setz(?:e)?|starte?|mach(?:e)?)?\s*(?:einen |den |ein |eine )?(?:timer|countdown|eieruhr|kurzzeitwecker)\b(.*)$/.exec(t)) || (m = /^(?:erinnere|weck(?:e)?)\s+mich\s+in\s+(.*)$/.exec(t)) || (m = /^(\d+|[a-zäöü]+) (minuten?|stunden?|sekunden?) timer\b(.*)$/.exec(t))) {
      const ganz = m[0], min = dauer(ganz);
      if (min) {
        let titel = ohneDauer(ganz).replace(/^(?:stell(?:e)?|setz(?:e)?|starte?|mach(?:e)?)?\s*(?:einen |den |ein |eine |1 )?(?:timer|countdown|eieruhr|kurzzeitwecker)\b/, '').replace(/^(?:erinnere|weck(?:e)?)\s+mich\s+in\b/, '')
          .replace(/^\s*(auf|für|von|über|mit)\b/, '').replace(/\b(timer|stellen|starten|setzen)\b/g, '').replace(/^\s*(an|für|zum|zur|um)\s+(den |die |das |dem )?/, '').replace(/\s+/g, ' ').trim();
        titel = titel.replace(/^(an|für|zum|zur|um|auf)\b\s*/, '').replace(/^(daran|dass)\s+/, '').replace(/^(den|die|das|dem|der|meine?n?)\s+/, '').trim();
        return { art: 'timer', min, titel: gross(titel).slice(0, 60) };
      }
      if (/timer$|^timer/.test(t)) return { art: 'oeffnen', seite: 'timer' };
    }
    // Wecker
    if ((m = /^(?:stell(?:e)?\s+)?(?:einen |den )?wecker\b(.*)$/.exec(t)) || (m = /^weck(?:e)? mich\b(.*)$/.exec(t))) {
      const w = wann(' ' + ziffern(m[1]) + ' ', jetzt, true);
      if (w.zeit) return { art: 'wecker', zeit: w.zeit, datum: w.datum };
      if (/^\s*$/.test(m[1])) return { art: 'oeffnen', seite: 'timer' };
    }
    // Rechnen (vor «was ist …»)
    const rp = t.replace(/^(was ist|was sind|was gibt|was macht|was ergibt|wie viel ist|wie viel sind|wie viel gibt|wieviel ist|wieviel sind|wieviel|wie viel|rechne|berechne|rechne aus|berechne mir)\s+/, '').replace(/\s+(aus|bitte)$/, '').replace(/\s+ist$/, '');
    const rr = rechnung(rp);
    if (rr) return { art: 'rechnen', ausdruck: rr, gesagt: rp };
    // Vorlesen und Heute
    if (/(heilige[rn]?|patron)\s*(des tages|von heute|ist heute|heute|feiern wir)|tagesheilige|welche[rn]? heilige|namenstag|^heilige[rn]?$/.test(t)) return { art: 'vorlesen', was: 'heiliger' };
    if (/evangelium/.test(t)) return { art: 'vorlesen', was: 'evangelium' };
    if (/(erste )?lesung/.test(t) && !/(vor)?lesen$/.test(t.replace(/lesung/, ''))) return { art: 'vorlesen', was: 'lesung' };
    if (/psalm/.test(t)) return { art: 'vorlesen', was: 'psalm' };
    if (/tagesvers|vers des tages|vers für heute|wort für heute|bibelwort|wort des tages|tageswort|weisheit für heute|^(den |einen )?vers$/.test(t)) return { art: 'vorlesen', was: 'vers' };
    if (/gedanke für heute|gedanken für heute|impuls|tagesimpuls|ermutig|motivier/.test(t)) return { art: 'vorlesen', was: 'impuls' };
    if (/kirchenjahr|liturgische farbe|welche festzeit|welche zeit im kirchenjahr/.test(t)) return { art: 'vorlesen', was: 'kirchenjahr' };
    // Wetter
    if (/\b(wetter|regnet|regnen|regen|schneit|schnee|temperatur|wie warm|wie kalt|grad|sonnig|regenschirm)\b/.test(t)) return { art: 'wetter', tag: /übermorgen/.test(t) ? 2 : /morgen/.test(t) ? 1 : 0 };
    // Aufgabe, Erinnerung, Termin
    const aufg = /^(?:(?:eine |neue |die )*aufgabe|to ?do|todo|erinnerung|neue erinnerung|termin|neuer termin|einen termin|kalendereintrag|trag(?:e)? (?:mir )?(?:einen termin )?(?:in (?:den|meinen) kalender )?ein|erinnere mich|erinner mich|merk(?:e)? (?:mir|dir) (?:als aufgabe)?|füge? (?:zu (?:den |meinen )?aufgaben )?hinzu|setz(?:e)? (?:auf (?:die|meine) (?:liste|aufgaben)))\b[: ]*(.*)$/.exec(t)
      || /^(?:setz(?:e)?|schreib(?:e)?|tu|pack(?:e)?|füg(?:e)?)?\s*(.+?) (?:auf (?:die|meine) (?:liste|aufgabenliste|aufgaben)|zu (?:den |meinen )?aufgaben)(?: (?:setzen|schreiben|hinzufügen|tun))?$/.exec(t)
      || /^(?:trag(?:e)?|schreib(?:e)?) (.+?) (?:in (?:den|meinen) kalender)(?: ein)?$/.exec(t);
    if (aufg) {
      const termin = /termin|kalender/.test(aufg[0]);
      const w = wann(' ' + ziffern(aufg[1] || '') + ' ', jetzt);
      let txt = w.rest.replace(/^(?:hinzufügen|hinzu|ein|eintragen|:)\s*/, '').replace(/^(?:dass ich|daran dass ich|daran,? dass)\s+/, '').replace(/^(?:an (?:den|die|das|dem|meinen|meine)?|daran|zum|zur|für)\s+/, '').replace(/\s+(?:hinzufügen|eintragen|ein|erinnern)$/, '').replace(/^mit\s+/, termin ? 'mit ' : '').trim();
      if (/\bdass ich\b/.test(txt)) txt = txt.replace(/^.*?dass ich\s+/, '');
      if (!txt) return { art: 'oeffnen', seite: termin ? 'kalender' : 'aufgaben' };
      return { art: 'aufgabe', t: gross(txt).slice(0, 200), datum: w.datum, zeit: w.zeit, termin };
    }
    // Notiz
    if ((m = /^(?:(?:eine )?neue notiz|notiz|notiere(?: mir)?|notier(?: mir)?|schreib(?:e)? (?:mir )?auf|halte? fest|merk(?:e)? dir|schreib(?:e)? (?:eine )?notiz)\b[: ]*(.*)$/.exec(t))) {
      const txt = m[1].replace(/^(dass|das)\s+/, '').trim();
      if (!txt) return { art: 'oeffnen', seite: 'notizen' };
      return { art: 'notiz', text: gross(txt).slice(0, 2000) };
    }
    // Übersetzen
    if ((m = /^(?:übersetze?|was heisst|was heißt|wie sagt man)\s+(.+?)\s+(?:auf|ins|in|im)\s+(englisch|französisch|italienisch|spanisch|deutsch|portugiesisch|latein)\??$/.exec(t))) return { art: 'q', seite: 'uebersetzer', q: m[1].replace(/^(den satz|das wort)\s+/, ''), ziel: m[2] };
    // Suchen und Nachschlagen
    if ((m = /^(?:such(?:e)?|google|finde?|schau nach|schaue nach)(?: (?:im internet|im netz|online|im web))?(?: nach)?\s+(.+)$/.exec(t))) return { art: 'suche', q: KLEIN(m[1]).slice(0, 300) };
    if ((m = /^(?:was (?:ist|sind|bedeutet|heisst|heißt|war) (?:ein |eine |der |die |das )?|wer (?:ist|war) |erkläre? (?:mir )?|schlag(?:e)? nach )(.+)$/.exec(t))) return { art: 'q', seite: 'nachschlagen', q: m[1].replace(/\?$/, '').slice(0, 80) };
    // Tagebuch
    if (/tagebuch/.test(t)) return { art: 'oeffnen', seite: 'tagebuch' };
    // Öffnen
    if ((m = /^(?:öffne|öffnen|mach(?:e)?|zeig(?:e)?(?: mir)?|geh(?:e)?(?: zu| zum| zur| in den| in die| auf)?|wechsle(?: zu| zum| zur)?|starte?|bring(?:e)? mich (?:zu|zum|zur)|ich will (?:zu|zum|zur)|wo (?:ist|sind))\s+(.+?)(?:\s+(?:auf|öffnen|an))?$/.exec(t))) {
      const k = seite(m[1]); if (k) return { art: 'oeffnen', seite: k };
    }
    const k = seite(t); if (k && t.split(' ').length <= 3) return { art: 'oeffnen', seite: k };
    if (/^zurück$|^geh(e)? zurück$/.test(t)) return { art: 'zurueck' };
    return { art: 'unbekannt', text: roh };
  }

  // ---------- Hilfs-Texte für die Antwort ----------
  const WORTE = {
    fr: { heute: "aujourd'hui", morgen: 'demain', ueber: 'après-demain', um: ' à ', loc: 'fr-CH', sek: 'secondes', min: ['minute', 'minutes'], std: ['heure', 'heures'], und: ' et ' },
    it: { heute: 'oggi', morgen: 'domani', ueber: 'dopodomani', um: ' alle ', loc: 'it-CH', sek: 'secondi', min: ['minuto', 'minuti'], std: ['ora', 'ore'], und: ' e ' },
    en: { heute: 'today', morgen: 'tomorrow', ueber: 'the day after tomorrow', um: ' at ', loc: 'en-GB', sek: 'seconds', min: ['minute', 'minutes'], std: ['hour', 'hours'], und: ' and ' }
  };
  function datumText(datum, zeit, jetzt, sprache) {
    if (!datum) return '';
    jetzt = jetzt || new Date();
    const h = iso(jetzt), m = new Date(jetzt); m.setDate(m.getDate() + 1); const u = new Date(jetzt); u.setDate(u.getDate() + 2);
    const [y, mo, d] = datum.split('-').map(Number), dt = new Date(y, mo - 1, d);
    const w = WORTE[sprache];
    if (w) {
      const wt = dt.toLocaleDateString(w.loc, { weekday: 'long' }), lang = dt.toLocaleDateString(w.loc, { weekday: 'long', day: 'numeric', month: 'long' });
      const tag = datum === h ? w.heute : datum === iso(m) ? w.morgen + ', ' + wt : datum === iso(u) ? w.ueber : lang;
      return tag + (zeit ? w.um + zeit : '');
    }
    const tag = datum === h ? 'heute' : datum === iso(m) ? 'morgen, ' + TAGE[dt.getDay()].replace(/^./, c => c.toUpperCase()) : datum === iso(u) ? 'übermorgen' : TAGE[dt.getDay()].replace(/^./, c => c.toUpperCase()) + ', ' + d + '. ' + MONATE[mo - 1].replace(/^./, c => c.toUpperCase());
    return tag + (zeit ? ' um ' + zeit + ' Uhr' : '');
  }
  function dauerText(min, sprache) {
    const w = WORTE[sprache];
    if (w) {
      const s = Math.round(min * 60); if (s < 60) return s + ' ' + w.sek;
      const h = Math.floor(s / 3600), mi = Math.floor((s % 3600) / 60), se = s % 60, teile = [];
      if (h) teile.push(h + ' ' + w.std[h === 1 ? 0 : 1]); if (mi) teile.push(mi + ' ' + w.min[mi === 1 ? 0 : 1]); if (se) teile.push(se + ' ' + w.sek);
      return teile.join(w.und);
    }
    const s = Math.round(min * 60); if (s < 60) return s + ' Sekunden';
    const h = Math.floor(s / 3600), mi = Math.floor((s % 3600) / 60), se = s % 60;
    const teile = []; if (h) teile.push(h === 1 ? '1 Stunde' : h + ' Stunden'); if (mi) teile.push(mi === 1 ? '1 Minute' : mi + ' Minuten'); if (se) teile.push(se + ' Sekunden');
    return teile.join(' und ');
  }
  const BEISPIELE = [
    ['Öffnen', '«Öffne den Kalender»'], ['Timer', '«Timer 10 Minuten»'], ['Aufgabe', '«Neue Aufgabe: Milch kaufen»'], ['Erinnerung', '«Erinnere mich morgen um 9 an den Arzt»'],
    ['Notiz', '«Notiere: Pfarrei anrufen»'], ['Termin', '«Termin Freitag 10 Uhr Zahnarzt»'], ['Wecker', '«Wecker um 6 Uhr 30»'], ['Rechnen', '«Wie viel sind 15 Prozent von 80?»'],
    ['Vorlesen', '«Lies mir den Tagesvers vor»'], ['Heute', '«Welcher Heilige ist heute?»'], ['Uhr', '«Wie spät ist es?»'], ['Wetter', '«Wie wird das Wetter morgen?»'],
    ['Suchen', '«Suche nach Rezept Zopf»'], ['Nachschlagen', '«Was ist ein Kolibri?»'], ['Übersetzen', '«Übersetze guten Morgen auf Englisch»'], ['Tagebuch', '«Öffne das Tagebuch»'],
    ['Hilfe', '«Notfall»'], ['Beenden', '«Danke» oder «Stopp»']
  ];
  // Beispiele je Sprache (Liste im Sprachassistenten und bei «Was kannst du?»)
  const BEISPIELE_SPRACHEN = {
    fr: [['Ouvrir', '«Ouvre le calendrier»'], ['Minuteur', '«Minuteur 10 minutes»'], ['Tâche', '«Nouvelle tâche : acheter du lait»'], ['Rappel', '«Rappelle-moi demain à 9 h d’appeler le médecin»'],
      ['Note', '«Note : appeler la paroisse»'], ['Rendez-vous', '«Rendez-vous vendredi à 10 h dentiste»'], ['Réveil', '«Réveil à 6 h 30»'], ['Calculer', '«Combien font 15 pour cent de 80 ?»'],
      ['Lire', '«Lis-moi le verset du jour»'], ['Aujourd’hui', '«Quel saint fête-t-on aujourd’hui ?»'], ['Heure', '«Quelle heure est-il ?»'], ['Météo', '«Quel temps fera-t-il demain ?»'],
      ['Chercher', '«Cherche recette de tresse»'], ['Définir', '«Qu’est-ce qu’un colibri ?»'], ['Traduire', '«Traduis bonjour en anglais»'], ['Journal', '«Ouvre le journal»'],
      ['Aide', '«Urgence»'], ['Terminer', '«Merci» ou «Stop»']],
    it: [['Aprire', '«Apri il calendario»'], ['Timer', '«Timer 10 minuti»'], ['Attività', '«Nuova attività: comprare il latte»'], ['Promemoria', '«Ricordami domani alle 9 di chiamare il medico»'],
      ['Nota', '«Prendi nota: chiamare la parrocchia»'], ['Appuntamento', '«Appuntamento venerdì alle 10 dentista»'], ['Sveglia', '«Sveglia alle 6 e 30»'], ['Calcolare', '«Quanto fa il 15 per cento di 80?»'],
      ['Leggere', '«Leggimi il versetto del giorno»'], ['Oggi', '«Qual è il santo di oggi?»'], ['Ora', '«Che ore sono?»'], ['Meteo', '«Che tempo farà domani?»'],
      ['Cercare', '«Cerca ricetta treccia»'], ['Consultare', '«Cos’è un colibrì?»'], ['Tradurre', '«Traduci buongiorno in inglese»'], ['Diario', '«Apri il diario»'],
      ['Aiuto', '«Emergenza»'], ['Chiudere', '«Grazie» o «Stop»']],
    en: [['Open', '“Open the calendar”'], ['Timer', '“Timer 10 minutes”'], ['Task', '“New task: buy milk”'], ['Reminder', '“Remind me tomorrow at 9 to call the doctor”'],
      ['Note', '“Note: call the parish”'], ['Appointment', '“Appointment Friday at 10 dentist”'], ['Alarm', '“Alarm at 6:30”'], ['Calculate', '“What is 15 percent of 80?”'],
      ['Read aloud', '“Read me the verse of the day”'], ['Today', '“Which saint is today?”'], ['Time', '“What time is it?”'], ['Weather', '“What will the weather be tomorrow?”'],
      ['Search', '“Search for braided bread recipe”'], ['Look up', '“What is a hummingbird?”'], ['Translate', '“Translate good morning into French”'], ['Journal', '“Open the journal”'],
      ['Help', '“Emergency”'], ['Close', '“Thanks” or “Stop”']]
  };
  const beispiele = sprache => BEISPIELE_SPRACHEN[sprache] || BEISPIELE;
  // Hinweis-Satz für Whisper je Sprache (damit «Hey Lumen» als solches erkannt wird) und Whisper-Sprachname
  const HINWEISE = {
    de: ['german', 'Hey Lumen, öffne den Kalender. Hey Lumen, Timer fünf Minuten.'],
    fr: ['french', 'Hey Lumen, ouvre le calendrier. Hey Lumen, minuteur cinq minutes.'],
    it: ['italian', 'Hey Lumen, apri il calendario. Hey Lumen, timer cinque minuti.'],
    en: ['english', 'Hey Lumen, open the calendar. Hey Lumen, timer five minutes.']
  };
  const api = { weckwort, verstehen, wann, dauer, rechnung, seite, ziffern, datumText, dauerText, NAMEN, BEISPIELE, beispiele, HINWEISE, iso };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.lumenAssistent = api;
})(typeof window !== 'undefined' ? window : globalThis);
