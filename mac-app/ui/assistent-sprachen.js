// Lumen – «Hey Lumen» auf Französisch, Italienisch und Englisch: feste Befehle wie auf Deutsch (assistent-kern.js),
// gleiche Antworten ({ art, … }), damit main.js sie gleich ausführt. Kein KI-Gespräch, alles lokal.
(function (root) {
  'use strict';
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const hm = (h, m) => String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  // Apostrophe vereinheitlichen (Whisper schreibt ’ oder '), übrige Anführungszeichen weg
  const norm = t => String(t || '').replace(/[’‘´`]/g, "'").toLowerCase().replace(/[„“"«»‚]/g, '').replace(/\s+/g, ' ').trim();
  const ohneSatzzeichen = t => t.replace(/[!?;¿¡]+/g, ' ').replace(/[.,:](?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
  const satzAnfang = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const W = '(?![\\p{L}\\d])'; // Wortende, auch nach é, à, ì …
  const V = '(?<![\\p{L}\\d])'; // Wortanfang

  // ---------- Zahlwörter ----------
  // woerter: { wort: wert }; verbinder: was zwischen den Teilen einer Zahl stehen darf («twenty-five», «vingt et un»).
  // Teile werden nur zusammengezählt, wo es eine Zahl ergibt («seven thirty» bleibt «7 30», «cinq et trois» bleibt «5 et 3»).
  function zahlenMitWoertern(woerter, verbinder, ohne = []) {
    const alt = Object.keys(woerter).sort((a, b) => b.length - a.length).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    const re = new RegExp(V + '((?:' + alt + ')(?:(?:' + verbinder + ')(?:' + alt + '))*)' + W, 'gu');
    const trenner = new RegExp('(' + verbinder + ')', 'u');
    const passt = (cur, next) => next === 100 ? cur < 100 : cur >= 100 && cur % 100 === 0 ? next < 100
      : cur >= 20 && cur < 100 && cur % 10 === 0 ? next < (cur === 60 || cur === 80 ? 20 : 10) : cur === 10 ? next >= 7 && next <= 9 : false;
    return t => t.replace(re, w => {
      if (ohne.includes(w)) return w;
      const teile = w.split(trenner), out = []; let cur = null, sep = '';
      for (let i = 0; i < teile.length; i += 2) {
        const v = woerter[teile[i]]; if (v == null) return w;
        if (cur != null && passt(cur, v)) cur = v === 100 ? cur * 100 : cur + v;
        else { if (cur != null) out.push(String(cur), sep); cur = v; }
        sep = teile[i + 1] || '';
      }
      out.push(String(cur)); return out.join('');
    });
  }
  const EN_Z = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
    twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };
  const FR_Z = { zéro: 0, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16,
    vingt: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60, septante: 70, huitante: 80, octante: 80, nonante: 90, 'quatre-vingt': 80, 'quatre-vingts': 80, cent: 100, un: 1, une: 1 };
  const IT_Z = (() => {
    const z = { zero: 0, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12, tredici: 13, quattordici: 14, quindici: 15, sedici: 16, diciassette: 17, diciotto: 18, diciannove: 19, cento: 100 };
    const zehner = { venti: 20, trenta: 30, quaranta: 40, cinquanta: 50, sessanta: 60, settanta: 70, ottanta: 80, novanta: 90 };
    const einer = { uno: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9 };
    for (const [t, tv] of Object.entries(zehner)) {
      z[t] = tv;
      for (const [e, ev] of Object.entries(einer)) { const w = (/^[uo]/.test(e) ? t.slice(0, -1) : t) + e; z[w] = tv + ev; if (e === 'tre') z[w.slice(0, -1) + 'é'] = tv + ev; }
    }
    return z;
  })();
  const enZiffern = zahlenMitWoertern(EN_Z, '-| ');
  // «un» und «une» allein bleiben Artikel, nur in «vingt et un» sind sie eine Zahl
  const frZiffern = zahlenMitWoertern(FR_Z, '-et-| et |-', ['un', 'une']);
  const itZiffern = zahlenMitWoertern(IT_Z, '\u0000');

  // ---------- Seiten ----------
  function seiteMit(liste, artikel) {
    return t => { let x = t; for (let i = 0; i < 3; i++) x = x.replace(artikel, ''); x = x.trim(); for (const [k, r] of liste) if (r.test(x)) return k; return null; };
  }
  const SEITEN = {
    en: [['kalender', /^calendar|^appointments$/], ['notizen', /^notes?$|^notebook/], ['aufgaben', /^(tasks?|to ?dos?|todo list|reminders|list)\b/], ['tagebuch', /^(journal|diary)/], ['mail', /^(e-?mails?|mails?|inbox)/],
      ['karte', /^(map|navigation|directions)/], ['wetter', /^weather/], ['rechner', /^calculator/], ['timer', /^(timer|alarm|stopwatch)/], ['bibel', /^bible/], ['heute', /^today$|^(today page|readings|saint of the day|gospel)$/],
      ['einstellungen', /^settings/], ['darstellung', /^(appearance|display|look)$/], ['passwoerter', /^passwords?/], ['profil', /^profile/], ['programm', /^(plan|program|programme)$/], ['statistik', /^stat(istic)?s/],
      ['fokuszeiten', /^focus times?/], ['uebersetzer', /^translator/], ['dokumente', /^(documents|pdfs?)$/], ['nachschlagen', /^(dictionary|encyclopedia|look ?up)$/], ['haushalt', /^(household budget|budget|budget book|finances|expenses)/],
      ['qr', /^qr/], ['patron', /^patron/], ['gebete', /^(prayers|rosary)$/], ['status', /^status/], ['werkzeuge', /^(all )?tools/], ['sprachassistent', /^voice assistant/], ['whatsapp', /^whats ?app/], ['telegram', /^telegram/], ['threema', /^threema/], ['zoom', /^zoom/],
      ['startseite', /^(home ?page|start ?page|home|start)$/], ['neuerTab', /^new tab/], ['verlauf', /^history/], ['downloads', /^downloads/]],
    fr: [['kalender', /^(calendrier|agenda)|^rendez-vous$/], ['notizen', /^notes?$|^bloc-notes/], ['aufgaben', /^(tâches?|to ?do|liste de tâches|rappels|liste)/], ['tagebuch', /^journal/], ['mail', /^(e-?mails?|mails?|courriels?|messagerie|boîte de réception)/],
      ['karte', /^(carte|plan$|navigation|gps)/], ['wetter', /^météo/], ['rechner', /^(calculatrice|calculette)/], ['timer', /^(minuteur|minuterie|réveil|chrono)/], ['bibel', /^bible/], ['heute', /^aujourd'hui$|^(lectures|saint du jour|évangile)$/],
      ['einstellungen', /^(réglages|paramètres)/], ['darstellung', /^(affichage|apparence)/], ['passwoerter', /^mots? de passe/], ['profil', /^profil/], ['programm', /^(plan|programme)$/], ['statistik', /^statistiques?/],
      ['fokuszeiten', /^(heures|temps|plages?) de concentration/], ['uebersetzer', /^traducteur/], ['dokumente', /^(documents|pdfs?)$/], ['nachschlagen', /^(dictionnaire|encyclopédie|recherche de mots)/], ['haushalt', /^(budget|livre de comptes|comptes|finances|dépenses)/],
      ['qr', /^(codes? )?qr/], ['patron', /^(saint )?patron/], ['gebete', /^(les )?(prières|chapelet)$/], ['status', /^(statut|état)$/], ['werkzeuge', /^(tous les )?outils/], ['sprachassistent', /^assistant vocal/], ['whatsapp', /^whats ?app/], ['telegram', /^telegram/], ['threema', /^threema/], ['zoom', /^zoom/],
      ['startseite', /^(page d'accueil|accueil|démarrage)/], ['neuerTab', /^nouvel onglet/], ['verlauf', /^historique/], ['downloads', /^téléchargements/]],
    it: [['kalender', /^(calendario|agenda)|^appuntamenti$/], ['notizen', /^(note|nota|blocco note)$/], ['aufgaben', /^(attività|compiti|cose da fare|to ?do|promemoria|lista)/], ['tagebuch', /^diario/], ['mail', /^(e-?mail|mail|posta)/],
      ['karte', /^(mappa|cartina|navigatore|navigazione)/], ['wetter', /^meteo/], ['rechner', /^calcolatrice/], ['timer', /^(timer|sveglia|cronometro)/], ['bibel', /^bibbia/], ['heute', /^oggi$|^(letture|santo del giorno|vangelo)$/],
      ['einstellungen', /^impostazioni/], ['darstellung', /^(aspetto|visualizzazione)/], ['passwoerter', /^password/], ['profil', /^profilo/], ['programm', /^(piano|programma)$/], ['statistik', /^statistiche?/],
      ['fokuszeiten', /^(orari|tempi) di concentrazione/], ['uebersetzer', /^traduttore/], ['dokumente', /^(documenti|pdf)$/], ['nachschlagen', /^(dizionario|enciclopedia|consultazione)/], ['haushalt', /^(bilancio( familiare)?|budget|finanze|spese|libro dei conti)/],
      ['qr', /^(codic[ei] )?qr/], ['patron', /^(santo )?patrono/], ['gebete', /^(le )?(preghiere|rosario)$/], ['status', /^stato$/], ['werkzeuge', /^(tutti gli )?strumenti/], ['sprachassistent', /^assistente vocale/], ['whatsapp', /^whats ?app/], ['telegram', /^telegram/], ['threema', /^threema/], ['zoom', /^zoom/],
      ['startseite', /^(pagina iniziale|home|inizio)$/], ['neuerTab', /^nuova scheda/], ['verlauf', /^cronologia/], ['downloads', /^download/]]
  };
  const ARTIKEL = {
    en: /^(?:the|my|a|an|to the|to)\s+/,
    fr: /^(?:(?:le|la|les|un|une|mon|ma|mes|au|aux|du|des|à la) |l'|à l')/,
    it: /^(?:(?:il|lo|la|i|gli|le|un|uno|una|mio|mia|miei|mie|al|alla|ai|alle|nel|nella|del|della) |l'|un')/
  };

  // ---------- Datum und Uhrzeit ----------
  // Jede Sprache liefert ihre Muster; der Ablauf ist gleich wie auf Deutsch: { datum, zeit, rest }
  const SPR = {
    en: {
      tage: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'],
      monate: ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'],
      rel: [[/ (?:on |for )?(?:the )?day after tomorrow /, 2], [/ (?:for )?tomorrow morning /, 1, '08:00', ' in the morning '], [/ (?:for )?tomorrow /, 1], [/ tonight /, 0, '', ' in the evening '], [/ this (evening|afternoon|morning) /, 0, '', m => ' in the ' + m[1] + ' '], [/ (?:for )?today /, 0]],
      inTagen: / in (\d+) (days?|weeks?) /, woche: /week/,
      tagMuster: t => new RegExp(` (?:on |next |this |coming )*(${t}) `),
      monatMuster: [m => new RegExp(` (?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${m})(?: (\\d{4}))? `), m => new RegExp(` (?:on )?(${m}) (?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: (\\d{4}))? `)],
      abends: / (in the evening|tonight|in the afternoon|at night|p ?m|p\.m\.) /, morgens: / (in the morning|a ?m|a\.m\.) /,
      zeitWoerter: / (in the evening|in the afternoon|in the morning|at night) /,
      zeiten: [
        [/ at noon /, () => [12, 0, 'fest']], [/ at midnight /, () => [0, 0, 'fest']],
        [/ (?:at )?half past (\d{1,2}) /, m => [+m[1], 30]], [/ (?:at )?(?:a )?quarter past (\d{1,2}) /, m => [+m[1], 15]], [/ (?:at )?(?:a )?quarter to (\d{1,2}) /, m => [(+m[1] + 23) % 24, 45]],
        [/ (?:at |around |from |for )(\d{1,2})(?:[:.](\d{2}))? ?(?:o'?clock)?(?: (\d{2}))? ?(a ?m|p ?m|a\.m\.|p\.m\.)? /, m => [+m[1], +(m[2] || m[3] || 0), m[4]]],
        [/ (\d{1,2})(?:[:.](\d{2}))? ?(a ?m|p ?m|a\.m\.|p\.m\.|o'?clock) /, m => [+m[1], +(m[2] || 0), m[3]]],
        [/ (\d{1,2}):(\d{2}) /, m => [+m[1], +m[2]]]
      ]
    },
    fr: {
      tage: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
      monate: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
      rel: [[/ (?:pour )?après-demain /, 2], [/ (?:pour )?demain matin /, 1, '08:00', ' le matin '], [/ (?:pour )?demain /, 1], [/ ce soir /, 0, '', ' le soir '], [/ cet après-midi /, 0, '', " l'après-midi "], [/ ce matin /, 0, '', ' le matin '], [/ (?:pour )?aujourd'hui /, 0]],
      inTagen: / dans (\d+) (jours?|semaines?) /, woche: /semaine/,
      tagMuster: t => new RegExp(` (?:ce |le |prochain )*(${t})(?: prochain)? `),
      monatMuster: [m => new RegExp(` (?:le )?(\\d{1,2}|1er|premier) (${m})(?: (\\d{4}))? `)],
      abends: / (du soir|le soir|de l'après-midi|l'après-midi|cette nuit|de la nuit) /, morgens: / (du matin|le matin) /,
      zeitWoerter: / (du soir|le soir|de l'après-midi|l'après-midi|du matin|le matin|cette nuit|de la nuit) /,
      zeiten: [
        [/ (?:à |vers )?(\d{1,2}) ?(?:h|heures?) et demie? /, m => [+m[1], 30]], [/ (?:à |vers )?(\d{1,2}) ?(?:h|heures?) et quart /, m => [+m[1], 15]], [/ (?:à |vers )?(\d{1,2}) ?(?:h|heures?) moins (?:le )?quart /, m => [(+m[1] + 23) % 24, 45]],
        [/ (?:à |vers |dès )(\d{1,2}) ?(?:h|heures?|:)(?: ?(\d{2}))? /, m => [+m[1], +(m[2] || 0)]],
        [/ (\d{1,2}) ?(?:h|heures?)(?: ?(\d{2}))? /, m => [+m[1], +(m[2] || 0)]],
        [/ (?:à |vers )midi et demie? /, () => [12, 30, 'fest']], [/ (?:à |vers )midi /, () => [12, 0, 'fest']], [/ (?:à |vers )minuit /, () => [0, 0, 'fest']],
        [/ (\d{1,2}):(\d{2}) /, m => [+m[1], +m[2]]]
      ]
    },
    it: {
      tage: ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'],
      monate: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
      rel: [[/ (?:per )?dopodomani /, 2], [/ (?:per )?domani mattina /, 1, '08:00', ' di mattina '], [/ (?:per )?domani /, 1], [/ (?:stasera|stanotte) /, 0, '', ' di sera '], [/ (?:oggi pomeriggio|questo pomeriggio) /, 0, '', ' del pomeriggio '], [/ (?:stamattina|stamani|questa mattina) /, 0, '', ' di mattina '], [/ (?:per )?oggi /, 0]],
      inTagen: / (?:tra|fra) (\d+) (giorni|giorno|settimane|settimana) /, woche: /settiman/,
      tagMuster: t => new RegExp(` (?:il |questo |questa |prossimo |prossima )*(${t})(?: prossim[oa])? `),
      monatMuster: [m => new RegExp(` (?:il |l')?(\\d{1,2}|primo) (${m})(?: (\\d{4}))? `)],
      abends: / (di sera|la sera|del pomeriggio|di pomeriggio|il pomeriggio|di notte) /, morgens: / (di mattina|del mattino|la mattina|di mattino) /,
      zeitWoerter: / (di sera|la sera|del pomeriggio|di pomeriggio|il pomeriggio|di notte|di mattina|del mattino|la mattina|di mattino) /,
      zeiten: [
        [/ (?:alle |all'|verso le )(\d{1,2}) e mezz[ao] /, m => [+m[1], 30]], [/ (?:alle |all'|verso le )(\d{1,2}) e un quarto /, m => [+m[1], 15]], [/ (?:alle |all'|verso le )(\d{1,2}) meno un quarto /, m => [(+m[1] + 23) % 24, 45]],
        [/ (?:alle |all'|verso le |dalle )(\d{1,2})(?:[:.](\d{2})| e (\d{1,2}))? /, m => [+m[1], +(m[2] || m[3] || 0)]],
        [/ (?:a |verso )mezzogiorno(?: e mezz[ao])? /, m => [12, / e mezz/.test(m[0]) ? 30 : 0, 'fest']], [/ (?:a |verso )mezzanotte /, () => [0, 0, 'fest']],
        [/ (\d{1,2}):(\d{2}) /, m => [+m[1], +m[2]]]
      ]
    }
  };
  for (const s of Object.values(SPR)) {
    const tg = s.tage.map(x => x.replace(/ì$/, '[iì]')).join('|');
    s.tagRe = s.tagMuster(tg); s.monatRe = s.monatMuster.map(f => f(s.monate.join('|')));
  }

  function wann(sprache, text, jetzt, morgensStandard) {
    const S = SPR[sprache];
    let t = ' ' + text + ' ', datum = '', zeit = '';
    if (sprache === 'it') t = t.replace(/ all'una /g, ' alle 1 ').replace(/ l'una /g, ' le 1 ');
    const heute = new Date(jetzt.getFullYear(), jetzt.getMonth(), jetzt.getDate());
    const plus = n => { const d = new Date(heute); d.setDate(d.getDate() + n); return d; };
    const weg = r => { t = t.replace(r, ' '); };
    let m;
    for (const [re, n, z, extra] of S.rel) {
      if ((m = re.exec(t))) { datum = iso(plus(n)); if (z) zeit = z; weg(m[0]); if (extra) t += typeof extra === 'function' ? extra(m) : extra; break; }
    }
    if ((m = S.inTagen.exec(t))) { datum = iso(plus(+m[1] * (S.woche.test(m[2]) ? 7 : 1))); weg(m[0]); }
    if ((m = S.tagRe.exec(t))) {
      const name = m[1].replace(/i$/, 'ì'), ziel = S.tage.indexOf(S.tage.includes(m[1]) ? m[1] : name);
      let n = (ziel - heute.getDay() + 7) % 7; if (n === 0) n = 7;
      datum = iso(plus(n)); weg(m[0]);
    }
    let gefunden = false;
    for (const re of S.monatRe) {
      if ((m = re.exec(t))) {
        const tagZuerst = /^\d|^1er|^premier|^primo/.test(m[1]);
        const tag = tagZuerst ? (/^\d/.test(m[1]) ? parseInt(m[1], 10) : 1) : +m[2], mon = S.monate.indexOf(tagZuerst ? m[2] : m[1]);
        const d = new Date(m[3] ? +m[3] : heute.getFullYear(), mon, tag); if (!m[3] && d < heute) d.setFullYear(d.getFullYear() + 1);
        datum = iso(d); weg(m[0]); gefunden = true; break;
      }
    }
    if (!gefunden && (m = / (?:on |le |il |the )?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))? /.exec(t)) && +m[2] >= 1 && +m[2] <= 12) {
      const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : heute.getFullYear(), d = new Date(y, +m[2] - 1, +m[1]); if (!m[3] && d < heute) d.setFullYear(d.getFullYear() + 1);
      datum = iso(d); weg(m[0]);
    }
    const abends = S.abends.test(t), morgens = S.morgens.test(t);
    weg(S.zeitWoerter);
    let h = null, mi = 0, fest = false, ampm = '';
    for (const [re, f] of S.zeiten) {
      if ((m = re.exec(t))) { const r = f(m); if (r[0] > 24 || r[1] > 59) continue; h = r[0] % 24; mi = r[1]; fest = r[2] === 'fest'; ampm = r[2] && r[2] !== 'fest' ? r[2] : ''; weg(m[0]); break; }
    }
    if (h != null) {
      if (/^p/.test(ampm)) { if (h < 12) h += 12; }
      else if (/^a/.test(ampm)) { if (h === 12) h = 0; }
      else if (/o'?clock/.test(ampm) || !ampm) {
        if (!fest && abends && h < 12) h += 12;
        else if (!fest && !morgensStandard && !morgens && !abends && h >= 1 && h <= 6) h += 12; // «at 3» heisst meist 15 Uhr
      }
      zeit = hm(h, mi);
      if (!datum) { const d = new Date(heute); if (h * 60 + mi <= jetzt.getHours() * 60 + jetzt.getMinutes()) d.setDate(d.getDate() + 1); datum = iso(d); }
    }
    t = t.replace(/ (?:a ?m|p ?m|a\.m\.|p\.m\.) /g, ' ');
    return { datum, zeit, rest: t.replace(/\s+/g, ' ').trim() };
  }

  // ---------- Dauer («10 minutes», «une demi-heure», «un'ora e mezza») → Minuten ----------
  const DAUER = {
    en: { fest: [[/ (?:a |one )?quarter (?:of an )?hour /, 15], [/ (?:three|3) quarters of an hour /, 45], [/ (?:half an hour|a half hour|half hour|half an) /, 30], [/ (?:an|1) hour and a half | 1 and a half hours? | 1\.5 hours? /, 90]],
      std: / (\d+(?:\.\d+)?) ?(?:and a half )?(?:hours?|hrs?|h)(?![\p{L}])/u, eineStd: / an hour /, min: / (\d+(?:\.\d+)?) ?(?:minutes?|mins?)(?![\p{L}])/u, eineMin: / a minute /, sek: / (\d+) ?(?:seconds?|secs?|s)(?![\p{L}])/u, halb: /and a half/,
      weg: / (?:a |one )?quarter (?:of an )?hour| (?:three|3) quarters of an hour| (?:half an hour|a half hour|half hour)| (?:an|1) hour and a half| 1 and a half hours?| \d+(?:\.\d+)? ?(?:and a half )?(?:hours?|hrs?|minutes?|mins?|seconds?|secs?)(?![\p{L}])| an hour| a minute| and(?= \d)/gu },
    fr: { fest: [[/ (?:un )?quart d'heure /, 15], [/ (?:trois|3) quarts d'heure /, 45], [/ (?:une )?demi-heure /, 30], [/ (?:une|1) heure et demie /, 90]],
      std: / (\d+(?:[.,]\d+)?) ?(?:heures?|h)(?: et demie)?(?![\p{L}])/u, eineStd: / une heure /, min: / (\d+(?:[.,]\d+)?) ?(?:minutes?|min)(?![\p{L}])/u, eineMin: / une minute /, sek: / (\d+) ?(?:secondes?|sec|s)(?![\p{L}])/u, halb: /et demie/,
      weg: / (?:un )?quart d'heure| (?:trois|3) quarts d'heure| (?:une )?demi-heure| (?:une|1) heure et demie| \d+(?:[.,]\d+)? ?(?:heures?|minutes?|min|secondes?|sec)(?: et demie)?(?![\p{L}])| une heure| une minute| et(?= \d)/gu },
    it: { fest: [[/ (?:un )?quarto d'ora /, 15], [/ (?:tre|3) quarti d'ora /, 45], [/ (?:mezz'ora|mezzora|mezza ora) /, 30], [/ (?:un'ora|1 ora) e mezz[ao] /, 90]],
      std: / (\d+(?:[.,]\d+)?) ?(?:ore|ora|h)(?: e mezz[ao])?(?![\p{L}])/u, eineStd: / un'ora /, min: / (\d+(?:[.,]\d+)?) ?(?:minuti|minuto|min)(?![\p{L}])/u, eineMin: / un minuto /, sek: / (\d+) ?(?:secondi|secondo|sec)(?![\p{L}])/u, halb: /e mezz/,
      weg: / (?:un )?quarto d'ora| (?:tre|3) quarti d'ora| (?:mezz'ora|mezzora|mezza ora)| (?:un'ora|1 ora) e mezz[ao]| \d+(?:[.,]\d+)? ?(?:ore|ora|minuti|minuto|min|secondi|secondo|sec)(?: e mezz[ao])?(?![\p{L}])| un'ora| un minuto| e(?= \d)/gu }
  };
  const ZIFFERN = { en: enZiffern, fr: frZiffern, it: itZiffern };
  function dauer(sprache, text) {
    const D = DAUER[sprache], t = ' ' + ZIFFERN[sprache](text) + ' ';
    let min = 0, gef = false, festStd = false, m;
    for (const [re, v] of D.fest) if (re.test(t)) { min += v; gef = true; festStd = true; } // feste Ausdrücke enthalten schon die Stunde
    if (!festStd && (m = D.std.exec(t))) { min += parseFloat(m[1].replace(',', '.')) * 60 + (D.halb.test(m[0]) ? 30 : 0); gef = true; }
    else if (!festStd && D.eineStd.test(t)) { min += 60; gef = true; }
    if ((m = D.min.exec(t))) { min += parseFloat(m[1].replace(',', '.')); gef = true; } else if (D.eineMin.test(t)) { min += 1; gef = true; }
    if ((m = D.sek.exec(t))) { min += +m[1] / 60; gef = true; }
    return gef && min > 0 ? Math.min(600, Math.round(min * 100) / 100) : null;
  }
  const ohneDauer = (sprache, t) => (' ' + ZIFFERN[sprache](t) + ' ').replace(DAUER[sprache].weg, ' ').replace(/\s+/g, ' ').trim();

  // ---------- Rechnen ----------
  const RECHNEN = {
    en: [[/ (\d+) point (\d+) /g, ' $1.$2 '], [/ percent of /g, ' % * '], [/ percent /g, ' % '], [/%\s*of /g, '% * '], [/ (plus|and) /g, ' + '], [/ minus /g, ' - '], [/ (times|multiplied by|x|×) /g, ' * '],
      [/ (divided by|over) /g, ' / '], [/ to the power of (\d)/g, ' ^ $1'], [/ squared /g, ' ^ 2 '], [/ (the )?square root of /g, ' √ '], [/ equals| equal /g, ' ']],
    fr: [[/ (\d+) virgule (\d+) /g, ' $1,$2 '], [/ pour ?cent de /g, ' % * '], [/ pour ?cent /g, ' % '], [/%\s*de /g, '% * '], [/ (plus|et) /g, ' + '], [/ moins /g, ' - '], [/ (fois|multiplié par|x|×) /g, ' * '],
      [/ (divisé par|sur) /g, ' / '], [/ puissance (\d)/g, ' ^ $1'], [/ au carré /g, ' ^ 2 '], [/ (la )?racine (carrée )?de /g, ' √ '], [/ égale?| égal /g, ' ']],
    it: [[/ (\d+) virgola (\d+) /g, ' $1,$2 '], [/ per ?cento di /g, ' % * '], [/ per ?cento /g, ' % '], [/%\s*di /g, '% * '], [/ (più|e) /g, ' + '], [/ meno /g, ' - '], [/ (per|moltiplicato per|x|×|volte) /g, ' * '],
      [/ (diviso per|diviso|fratto) /g, ' / '], [/ alla (\d)/g, ' ^ $1'], [/ al quadrato /g, ' ^ 2 '], [/ (la )?radice (quadrata )?di /g, ' √ '], [/ uguale /g, ' ']]
  };
  const PROZENT = { en: [/ per ?cent /g, ' percent '], fr: [/ pour ?cent /g, ' % '], it: [/ per ?cento /g, ' % '] };
  const RECHEN_ARTIKEL = { en: /^(?:the )/, fr: /^(?:le |la |l')/, it: /^(?:il |lo |la |l')/ };
  function rechnung(sprache, t) {
    // «pour cent» und «per cento» zuerst, sonst wird «cent»/«cento» zur Zahl 100
    let r = ' ' + t.replace(RECHEN_ARTIKEL[sprache], '') + ' ';
    r = ' ' + ZIFFERN[sprache](r.replace(PROZENT[sprache][0], PROZENT[sprache][1]).trim()) + ' ';
    for (const [re, x] of RECHNEN[sprache]) r = r.replace(re, x);
    r = r.replace(/\s+/g, ' ').trim().replace(/[?=]+$/, '').trim();
    if (!/^[\d\s+\-*/^%(),.√π]+$/.test(r) || !/\d/.test(r) || !/[+\-*/^%√]/.test(r)) return null;
    return r;
  }

  // ---------- Befehle je Sprache ----------
  const ZIEL = { english: 'englisch', french: 'französisch', italian: 'italienisch', spanish: 'spanisch', german: 'deutsch', portuguese: 'portugiesisch', latin: 'latein',
    anglais: 'englisch', français: 'französisch', italien: 'italienisch', espagnol: 'spanisch', allemand: 'deutsch', portugais: 'portugiesisch',
    inglese: 'englisch', francese: 'französisch', italiano: 'italienisch', spagnolo: 'spanisch', tedesco: 'deutsch', portoghese: 'portugiesisch', latino: 'latein' };
  const B = {
    en: {
      fuell: /^(?:(?:please|can you|could you|would you|will you|i want to|i'd like to|i would like to|i need to|i'd like|i want|i need|let's|lets|ok|okay|so|um|uh|and|then|now|just|hey lumen|lumen)\b[ ,]*)+/,
      klein: t => t.replace(/\s*\b(please|quickly|just)\b\s*/g, ' ').replace(/\s+/g, ' ').trim(),
      stopp: /^(stop|cancel|never ?mind|nothing|thanks|thank you( very much| so much)?|thanks a lot|that's all|that's it|be quiet|quiet|bye|goodbye|no thanks|no thank you|no|close|done|forget it)$/,
      aus: /stop listening|(turn|switch) (yourself|the voice assistant|the assistant) off|turn off the (voice )?assistant|voice assistant off|don't listen/,
      hilfe: /^(what can you do|what can i (say|ask)|which commands|what commands|help|how do you work|what do you understand)/,
      notfall: /\b(emergency|sos)\b|^help me$|^i need help$|^i('m| am) (being |so )?tempted|^i('m| am) (feeling|getting) weak/,
      uhrzeit: /what time|what's the time|whats the time|^(the )?time$|current time/,
      datum: /what day|what's the date|whats the date|what is the date|today's date|^(the )?date$|which date|what week|calendar week|week number/,
      timerWort: /\b(timer|countdown|stopwatch)\b/, stoppWort: /\b(stop|cancel|end|delete|remove|off|kill|clear)\b/,
      timerStand: /how (long|much time).*(left|remaining|timer)|timer.*(left|remaining|status)/,
      timer: [/^(?:set|start|make|create)?\s*(?:a |the |an |1 )?(?:timer|countdown)\b(.*)$/, /^(?:remind me|wake me(?: up)?|alert me) in\s+(.*)$/, /^(?:set|start|make)?\s*(?:a |an )?(\d+)[ -](?:minutes?|hours?|seconds?|min) timer\b(.*)$/],
      timerTitel: t => t.replace(/^(?:set|start|make|create)?\s*(?:a |the |an |1 )?(?:timer|countdown)\b/, '').replace(/^(?:remind me|wake me(?: up)?|alert me) in\b/, '').replace(/\b(timer|set|start)\b/g, '')
        .replace(/^\s*(?:(?:for|on|of|to|about|called|named|with)(?:\s+|$))+/, '').replace(/^(?:the|my|a|an)\s+/, '').replace(/\s+/g, ' ').trim(),
      timerOeffnen: /timer$|^timer/,
      wecker: [/^(?:set\s+)?(?:an |the |my |a )?alarm(?: clock)?\b(.*)$/, /^wake me(?: up)?\b(.*)$/],
      rechnenVor: /^(what is|what's|whats|how much is|how much are|how much|calculate|compute|work out)\s+/,
      vorlesen: [[/(saint|patron)s? (of the day|for today|today)|today's saint|which saint|name ?day|^saints?$/, 'heiliger'], [/gospel/, 'evangelium'], [/\b(first )?reading\b/, 'lesung'], [/psalm/, 'psalm'],
        [/verse (of the day|for today)|daily verse|bible verse|word (of the day|for today)|today's (verse|word)|wisdom for today|^(the |a )?verse$/, 'vers'], [/thoughts? (for|of) (today|the day)|impulse|inspir|encourag|motivat/, 'impuls'], [/church year|liturgical (colou?r|season)|which season/, 'kirchenjahr']],
      wetter: /\b(weather|rain|raining|snow|snowing|temperature|how warm|how cold|degrees|sunny|umbrella|forecast)\b/, morgen: /tomorrow/, uebermorgen: /day after tomorrow/,
      aufgabe: [/^(?:put|add|write)\s+(.+?) (?:on|to) (?:the|my) (?:list|to ?do list|tasks|task list|shopping list)$/, /^(?:put|add|write) (.+?) (?:in|to|on|into) (?:the|my) calendar$/,
        /^(?:(?:a |new |the )*task|to ?do|reminder|new reminder|appointment|new appointment|an appointment|calendar entry|new event|event|add (?:an? )?(?:appointment|event)(?: to (?:the|my) calendar)?|remind me|put (?:in|on) (?:the|my) calendar|add to (?:my |the )?(?:tasks|to ?do list|list)|add)\b[: ]*(.*)$/],
      terminWort: /appointment|calendar|event/,
      aufgabeRest: t => t.replace(/^(?:add|:)\s*/, '').replace(/^(?:that i (?:need to |have to |must )?|to |about |of )/, '').replace(/^(?:the|my)\s+(?=\S+$)/, '').trim(),
      notiz: /^(?:(?:a )?new note|take a note|make a note|note down|jot down|write down|note|remember that)\b[: ]*(.*)$/, notizRest: t => t.replace(/^(?:that)\s+/, ''),
      uebersetzen: /^(?:translate|how do you say|how do i say|what's|what is)\s+(.+?)\s+(?:in|into|to)\s+(english|french|italian|spanish|german|portuguese|latin)$/,
      suche: /^(?:search|google|find|look online)(?: (?:the internet|the web|online))?(?: for)?\s+(.+)$/,
      bedeutet: /^what does (.+?) mean$/,
      nachschlagen: /^(?:what (?:is|are|was|were) (?:an? |the )?|who (?:is|was) |explain (?:to me )?|define |look up |tell me about )(.+)$/,
      tagebuch: /journal|diary/,
      oeffnen: /^(?:open|show(?: me)?|go to|switch to|start|take me to|bring up|where (?:is|are)|launch)\s+(.+?)(?:\s+(?:up|please))?$/,
      zurueck: /^(?:go )?back$/
    },
    fr: {
      fuell: /^(?:(?:s'il te plaît|s'il te plait|s'il vous plaît|stp|est-ce que tu peux|est-ce que tu pourrais|tu peux|peux-tu|pourrais-tu|tu pourrais|je veux|je voudrais|j'aimerais|il me faut|j'ai besoin de|alors|euh|bon|ok|okay|d'accord|et|puis|maintenant|vas-y|hey lumen|lumen)(?![\p{L}'-])[ ,]*)+/u,
      klein: t => t.replace(/\s*(?<![\p{L}])(s'il te plaît|s'il te plait|stp|vite)(?![\p{L}])\s*/gu, ' ').replace(/\s+/g, ' ').trim(),
      stopp: /^(stop|stoppe|arrête|annule|annuler|laisse tomber|rien|merci( beaucoup| bien)?|c'est tout|c'est bon|tais-toi|silence|au revoir|salut|non merci|non|ferme|fermer|fini|terminé|oublie)$/,
      aus: /arrête d'écouter|n'écoute plus|ne m'écoute plus|(éteins|désactive)(-toi| l'assistant)|assistant vocal (éteint|off|désactivé)/,
      hilfe: /^(qu'est-ce que tu sais faire|qu'est-ce que tu peux faire|que sais-tu faire|tu sais faire quoi|qu'est-ce que je peux (te )?dire|quelles commandes|aide|comment tu fonctionnes|qu'est-ce que tu comprends)/,
      notfall: /(^| )(urgence|sos)( |$)|^aide-moi$|^aidez-moi$|^j'ai besoin d'aide$|^(je suis|je me sens) tenté|^j'ai une tentation|^je me sens faible/,
      uhrzeit: /quelle heure|l'heure qu'il est|^(l')?heure$/,
      datum: /quel jour|quelle date|on est le combien|^(la )?date|quelle semaine|numéro de (la )?semaine/,
      timerWort: /(^| )(minuteur|minuterie|timer|compte à rebours|chrono|chronomètre)( |$)/, stoppWort: /(^| )(arrête|arrêter|stop|stoppe|annule|annuler|supprime|supprimer|éteins|coupe|enlève)( |$)/,
      timerStand: /(combien de temps|il reste combien).*(reste|minuteur|timer)|(minuteur|timer).*(reste|restant)/,
      timer: [/^(?:mets|mettre|règle|régler|lance|lancer|démarre|démarrer|programme|crée)?\s*(?:un |le |une |1 )?(?:minuteur|minuterie|timer|compte à rebours)(?= |$)(.*)$/, /^(?:rappelle-moi|réveille-moi|préviens-moi) dans\s+(.*)$/, /^(\d+) (?:minutes?|heures?|secondes?) (?:de )?(?:minuteur|timer)(.*)$/],
      timerTitel: t => t.replace(/^(?:mets|mettre|règle|régler|lance|lancer|démarre|démarrer|programme|crée)?\s*(?:un |le |une |1 )?(?:minuteur|minuterie|timer|compte à rebours)/, '').replace(/^(?:rappelle-moi|réveille-moi|préviens-moi) dans/, '')
        .replace(/^\s*(?:(?:de|pour|sur|à|pendant|d')\s*)+/, '').replace(/^(?:(?:le|la|les|mon|ma|mes) |l')/, '').replace(/\s+/g, ' ').trim(),
      timerOeffnen: /(minuteur|timer)$|^(minuteur|timer)/,
      wecker: [/^(?:mets|mettre|règle|régler|programme)?\s*(?:un |le |mon |1 )?(?:réveil|alarme)(.*)$/, /^réveille-moi(.*)$/],
      rechnenVor: /^(combien font|combien fait|combien égale|c'est combien|ça fait combien|calcule|combien|quel est le résultat de|que fait|que font|qu'est-ce que)\s+/,
      vorlesen: [[/(saint|sainte|patron)s? (du jour|d'aujourd'hui|de ce jour|aujourd'hui)|quel saint|quelle sainte|fête du jour|^saints?$/, 'heiliger'], [/évangile/, 'evangelium'], [/(première )?lecture/, 'lesung'], [/psaume/, 'psalm'],
        [/verset (du jour|d'aujourd'hui|pour aujourd'hui)|parole (du jour|pour aujourd'hui|d'aujourd'hui)|^(le |un )?verset$|sagesse du jour/, 'vers'], [/pensée (du jour|pour aujourd'hui)|impulsion|encourage|motive/, 'impuls'], [/année liturgique|couleur liturgique|temps liturgique/, 'kirchenjahr']],
      wetter: /(^| )(météo|quel temps|temps fera|temps fait|pleut|pleuvoir|pleuvra|pluie|neige|neiger|neigera|température|chaud|froid|degrés|soleil|parapluie)( |$)/, morgen: /demain/, uebermorgen: /après-demain/,
      aufgabe: [/^(?:mets|ajoute|écris|note)\s+(.+?) (?:sur|à|dans) (?:la|ma) liste(?: de courses| de tâches)?$/, /^(?:mets|ajoute|écris|note|inscris) (.+?) (?:dans|à) (?:l'agenda|le calendrier|mon agenda|mon calendrier)$/,
        /^(?:(?:une |nouvelle |la )*tâche|to ?do|rappel|nouveau rappel|rendez-vous|nouveau rendez-vous|un rendez-vous|rdv|événement|nouvel événement|ajoute (?:un rendez-vous )?(?:à|dans) (?:l'agenda|le calendrier|mon agenda|mon calendrier)|rappelle-moi|note dans (?:l'agenda|le calendrier|mon agenda)|ajoute (?:à|aux) (?:mes |les )?tâches|ajoute)(?= |:|$)[: ]*(.*)$/],
      terminWort: /rendez-vous|rdv|agenda|calendrier|événement/,
      aufgabeRest: t => t.replace(/^(?:ajouter|ajoute|:)\s*/, '').replace(/^(?:de |d'|que je dois |que je |que |qu'il faut )/, '').replace(/^(?:du |de la |de l'|des )/, '').trim(),
      notiz: /^(?:(?:une )?nouvelle note|prends note(?: que)?|prends en note|note que|note|écris|retiens(?: que)?|mémorise)(?= |:|$)[: ]*(.*)$/, notizRest: t => t.replace(/^(?:que |qu')/, ''),
      uebersetzen: /^(?:traduis|traduire|traduit|comment dit-on|comment on dit|comment dire)\s+(.+?)\s+en\s+(anglais|français|italien|espagnol|allemand|portugais|latin)$/,
      suche: /^(?:cherche|recherche|google|trouve)(?: (?:sur internet|sur le web|en ligne))?\s+(.+)$/,
      bedeutet: /^(?:que veut dire|que signifie|ça veut dire quoi) (.+)$/,
      nachschlagen: /^(?:qu'est-ce que c'est (?:qu'|que )?(?:un |une )?|qu'est-ce qu'(?:un |une )?|qu'est-ce que (?:le |la |les |l')?|c'est quoi (?:un |une |le |la |les |l')?|qui est |qui était |explique(?:-moi)? |définis |définition de |parle-moi de )(.+)$/,
      tagebuch: /journal/,
      oeffnen: /^(?:ouvre|ouvrir|affiche|montre(?:-moi)?|va (?:à|au|aux|sur|dans)|aller (?:à|au|sur)|passe (?:à|au)|lance|démarre|emmène-moi (?:à|au|sur)|où (?:est|sont))\s+(.+)$/,
      zurueck: /^(?:retour|reviens|reviens en arrière|en arrière|précédent|page précédente)$/
    },
    it: {
      fuell: /^(?:(?:per favore|per piacere|puoi|potresti|vorrei|voglio|mi serve|ho bisogno di|allora|ehm|beh|ok|okay|va bene|e|poi|adesso|dai|hey lumen|lumen)(?![\p{L}'])[ ,]*)+/u,
      klein: t => t.replace(/\s*(?<![\p{L}])(per favore|per piacere|subito)(?![\p{L}])\s*/gu, ' ').replace(/\s+/g, ' ').trim(),
      stopp: /^(stop|ferma|fermati|annulla|lascia perdere|niente|nulla|grazie( mille| tante)?|basta|è tutto|silenzio|zitto|ciao|arrivederci|no grazie|no|chiudi|fatto|finito)$/,
      aus: /smetti di ascoltare|non ascoltare più|non ascoltarmi più|spegniti|disattivati|(spegni|disattiva) l'assistente|assistente vocale (spento|off|disattivato)/,
      hilfe: /^(cosa sai fare|che cosa sai fare|cosa puoi fare|cosa posso dir(ti|e)|quali comandi|aiuto|come funzioni|cosa capisci)/,
      notfall: /(^| )(emergenza|sos)( |$)|^aiutami$|^ho bisogno di aiuto$|^(sono|mi sento) tentat|^ho una tentazione|^mi sento debole/,
      uhrzeit: /che or[ae]|^(l')?ora esatta$|^(l')?ora$|^orario$/,
      datum: /che giorno|che data|quanti ne abbiamo|^(la )?data|che settimana|numero della settimana/,
      timerWort: /(^| )(timer|conto alla rovescia|cronometro|contaminuti)( |$)/, stoppWort: /(^| )(ferma|fermare|stop|annulla|annullare|cancella|spegni|togli|elimina)( |$)/,
      timerStand: /quanto (tempo )?(manca|resta|rimane)|timer.*(manca|resta|rimane)/,
      timer: [/^(?:imposta|metti|avvia|fai partire|fai|crea)?\s*(?:un |il |uno |1 )?(?:timer|conto alla rovescia|contaminuti)(?= |$)(.*)$/, /^(?:ricordami|svegliami|avvisami) (?:tra|fra)\s+(.*)$/, /^(\d+) (?:minuti|minuto|ore|ora|secondi|secondo) (?:di )?timer(.*)$/],
      timerTitel: t => t.replace(/^(?:imposta|metti|avvia|fai partire|fai|crea)?\s*(?:un |il |uno |1 )?(?:timer|conto alla rovescia|contaminuti)/, '').replace(/^(?:ricordami|svegliami|avvisami) (?:tra|fra)/, '')
        .replace(/^\s*(?:(?:di|per|da|a|su|che|d')\s*)+/, '').replace(/^(?:(?:il|lo|la|i|gli|le|mio|mia) |l')/, '').replace(/\s+/g, ' ').trim(),
      timerOeffnen: /timer$|^timer/,
      wecker: [/^(?:imposta|metti)?\s*(?:una |la |la mia |un |1 )?(?:sveglia|allarme)(.*)$/, /^svegliami(.*)$/],
      rechnenVor: /^(quanto fa|quanto fanno|quanto è|quant'è|calcola|quanto|qual è il risultato di)\s+/,
      vorlesen: [[/(santo|santa|santi|patrono) (del giorno|di oggi|oggi)|quale santo|che santo|onomastico|^santi?$/, 'heiliger'], [/vangelo/, 'evangelium'], [/(prima )?lettura/, 'lesung'], [/salmo/, 'psalm'],
        [/versetto (del giorno|di oggi|per oggi)|parola (del giorno|di oggi|per oggi)|^(il |un )?versetto$|saggezza (del giorno|di oggi)/, 'vers'], [/pensiero (del giorno|di oggi|per oggi)|spunto|incoraggia|motiva/, 'impuls'], [/anno liturgico|colore liturgico|tempo liturgico/, 'kirchenjahr']],
      wetter: /(^| )(meteo|che tempo|piove|piovere|pioverà|pioggia|neve|nevica|nevicherà|temperatura|caldo|freddo|gradi|sole|ombrello|previsioni)( |$)/, morgen: /domani/, uebermorgen: /dopodomani/,
      aufgabe: [/^(?:metti|aggiungi|scrivi|segna)\s+(.+?) (?:sulla|nella|alla) (?:lista|mia lista)(?: della spesa| delle cose da fare)?$/, /^(?:metti|aggiungi|scrivi|segna) (.+?) (?:nel|sul|al) (?:calendario|mio calendario)$/,
        /^(?:(?:un |una |nuovo |nuova |il |la |l')*(?:attività|compito)|to ?do|promemoria|nuovo promemoria|appuntamento|nuovo appuntamento|un appuntamento|evento|nuovo evento|aggiungi (?:un appuntamento )?(?:al|nel) (?:calendario|mio calendario)|ricordami|segna (?:nel|sul) calendario|aggiungi (?:alle|ai) (?:mie |miei )?(?:attività|compiti)|aggiungi)(?= |:|$)[: ]*(.*)$/],
      terminWort: /appuntamento|calendario|evento/,
      aufgabeRest: t => t.replace(/^(?:aggiungere|aggiungi|:)\s*/, '').replace(/^(?:di |che devo |che |d')/, '').replace(/^(?:il |lo |la |l'|i |gli |le |del |dello |della |dei |degli |delle )(?=\S)/, '').trim(),
      notiz: /^(?:(?:una )?nuova nota|prendi nota(?: che)?|annota(?: che)?|nota|scrivi|segnati|ricorda che)(?= |:|$)[: ]*(.*)$/, notizRest: t => t.replace(/^(?:che )/, ''),
      uebersetzen: /^(?:traduci|tradurre|come si dice|come dico)\s+(.+?)\s+in\s+(inglese|francese|italiano|spagnolo|tedesco|portoghese|latino)$/,
      suche: /^(?:cerca|ricerca|google|trova)(?: (?:su internet|sul web|online|in rete))?\s+(.+)$/,
      bedeutet: /^(?:cosa significa|che cosa significa|cosa vuol dire|che vuol dire) (.+)$/,
      nachschlagen: /^(?:che cos'è (?:un |una |uno |il |la |lo |l'|un')?|cos'è (?:un |una |uno |il |la |lo |l'|un')?|cosa è (?:un |una )?|cosa sono (?:i |le |gli )?|chi è |chi era |spiegami |spiega |definisci |parlami di )(.+)$/,
      tagebuch: /diario/,
      oeffnen: /^(?:apri|aprire|mostra(?:mi)?|fammi vedere|vai (?:alla |alle |all'|al |ai |a |sulla |sul |su |nella |nel )|passa (?:alla |all'|al |a )|avvia|portami (?:alla |all'|al |a )|dov'è|dove sono)\s*(.+)$/,
      zurueck: /^(?:indietro|torna indietro|torna)$/
    }
  };
  for (const l of Object.keys(B)) B[l].seite = seiteMit(SEITEN[l], ARTIKEL[l]);

  function verstehen(sprache, text, jetzt) {
    const S = B[sprache]; if (!S) return null;
    jetzt = jetzt || new Date();
    const roh = norm(text);
    const gesagt = ohneSatzzeichen(String(text || '').replace(/[’‘´`]/g, "'").replace(/[„“"«»‚]/g, '').replace(/\s+/g, ' ').trim()), klein = gesagt.toLowerCase();
    const gross = f => { if (!f) return f; const i = klein.lastIndexOf(f); return satzAnfang(i >= 0 && klein.length === gesagt.length ? gesagt.substr(i, f.length) : f); };
    let t = ohneSatzzeichen(roh).replace(S.fuell, '').trim();
    if (!t) return { art: 'leer' };
    let m;
    if (S.stopp.test(t)) return { art: 'stopp' };
    if (S.aus.test(t)) return { art: 'aus' };
    if (S.hilfe.test(t)) return { art: 'hilfe' };
    if (S.notfall.test(t)) return { art: 'notfall' };
    if (S.uhrzeit.test(t)) return { art: 'uhrzeit' };
    if (S.datum.test(t)) return { art: 'datum' };
    // Timer
    if (S.timerWort.test(t) && S.stoppWort.test(t)) return { art: 'timerStopp' };
    if (S.timerStand.test(t)) return { art: 'timerStand' };
    const tz = ZIFFERN[sprache](t);
    for (const re of S.timer) {
      if (!(m = re.exec(tz))) continue;
      const ganz = m[0], min = dauer(sprache, ganz);
      if (min) return { art: 'timer', min, titel: gross(S.timerTitel(ohneDauer(sprache, ganz))).slice(0, 60) };
      if (S.timerOeffnen.test(t)) return { art: 'oeffnen', seite: 'timer' };
      break;
    }
    // Wecker
    for (const re of S.wecker) {
      if (!(m = re.exec(t))) continue;
      const w = wann(sprache, ' ' + ZIFFERN[sprache](m[1]) + ' ', jetzt, true);
      if (w.zeit) return { art: 'wecker', zeit: w.zeit, datum: w.datum };
      if (/^\s*$/.test(m[1])) return { art: 'oeffnen', seite: 'timer' };
      break;
    }
    // Rechnen
    const rp = t.replace(S.rechnenVor, '').replace(/\s+(please)$/, '');
    const rr = rechnung(sprache, rp);
    if (rr) return { art: 'rechnen', ausdruck: rr, gesagt: rp };
    // Vorlesen
    for (const [re, was] of S.vorlesen) if (re.test(t)) return { art: 'vorlesen', was };
    // Wetter
    if (S.wetter.test(t)) return { art: 'wetter', tag: S.uebermorgen.test(t) ? 2 : S.morgen.test(t) ? 1 : 0 };
    // Aufgabe, Erinnerung, Termin
    let aufg = null; for (const re of S.aufgabe) if ((aufg = re.exec(t))) break;
    if (aufg) {
      const termin = S.terminWort.test(aufg[0]);
      const w = wann(sprache, ' ' + ZIFFERN[sprache](aufg[1] || '') + ' ', jetzt);
      const txt = S.aufgabeRest(w.rest);
      if (!txt) return { art: 'oeffnen', seite: termin ? 'kalender' : 'aufgaben' };
      return { art: 'aufgabe', t: gross(txt).slice(0, 200), datum: w.datum, zeit: w.zeit, termin };
    }
    // Notiz
    if ((m = S.notiz.exec(t))) {
      const txt = S.notizRest(m[1].trim()).trim();
      if (!txt) return { art: 'oeffnen', seite: 'notizen' };
      return { art: 'notiz', text: gross(txt).slice(0, 2000) };
    }
    // Übersetzen, Suchen, Nachschlagen
    if ((m = S.uebersetzen.exec(t))) return { art: 'q', seite: 'uebersetzer', q: m[1], ziel: ZIEL[m[2]] || m[2] };
    if ((m = S.suche.exec(t))) return { art: 'suche', q: S.klein(m[1]).slice(0, 300) };
    if ((m = S.bedeutet.exec(t))) return { art: 'q', seite: 'nachschlagen', q: m[1].slice(0, 80) };
    if ((m = S.nachschlagen.exec(t))) return { art: 'q', seite: 'nachschlagen', q: m[1].slice(0, 80) };
    if (S.tagebuch.test(t)) return { art: 'oeffnen', seite: 'tagebuch' };
    if ((m = S.oeffnen.exec(t))) { const k = S.seite(m[1]); if (k) return { art: 'oeffnen', seite: k }; }
    const k = S.seite(t); if (k && t.split(' ').length <= 3) return { art: 'oeffnen', seite: k };
    if (S.zurueck.test(t)) return { art: 'zurueck' };
    return { art: 'unbekannt', text: roh };
  }

  const api = { verstehen, wann, dauer, rechnung, ziffern: (l, t) => ZIFFERN[l] ? ZIFFERN[l](t) : t, seite: (l, t) => B[l] ? B[l].seite(t) : null, SPRACHEN: ['fr', 'it', 'en'] };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.lumenAssistentSprachen = api;
})(typeof window !== 'undefined' ? window : globalThis);
