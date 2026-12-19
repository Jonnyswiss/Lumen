// Anlaufstellen: geprüfte Hilfsangebote, fest in Lumen eingebaut (nichts wird nachgeladen oder gesendet).
// Jede Stelle mit Quelle und Prüfdatum. Texte auf Deutsch, übersetzt über i18n. web/chat/mail können je Sprache verschieden sein ({ de, fr, it, en }).
// tags: gratis, anonym, 24h, christlich, online, englisch; sprachen: Sprachen des Angebots (falls bekannt)
window.LUMEN_ANLAUF = {
  geprueft: '2026-12-19',
  laender: [
    { id: 'ch', name: 'Schweiz' }, { id: 'de', name: 'Deutschland' }, { id: 'at', name: 'Österreich' },
    { id: 'fr', name: 'Frankreich' }, { id: 'it', name: 'Italien' }, { id: 'online', name: 'Online, überall' }
  ],
  gruppen: [
    { id: 'krise', name: 'Krise und Gespräch' }, { id: 'seelsorge', name: 'Seelsorge' }, { id: 'porno', name: 'Pornografie und Sexsucht' },
    { id: 'sucht', name: 'Sucht' }, { id: 'gruppen', name: 'Selbsthilfegruppen' }, { id: 'psyche', name: 'Psyche' },
    { id: 'jung', name: 'Junge Menschen' }, { id: 'familie', name: 'Familie' }, { id: 'gewalt', name: 'Gewalt' }
  ],
  // Notfall-Kacheln oben (rot = Lebensgefahr)
  notfall: {
    ch: [
      { tel: '144', titel: 'Sanität', s: 'Lebensgefahr, Unfall', rot: true },
      { tel: '117', titel: 'Polizei', s: 'Akute Gefahr, Gewalt', rot: true },
      { tel: '143', titel: 'Die Dargebotene Hand', s: 'Tag und Nacht, anonym', mehr: 'krise-143' },
      { tel: '147', titel: 'Pro Juventute', s: 'Für junge Menschen, 24 Stunden', mehr: 'jung-147' }
    ],
    de: [
      { tel: '112', titel: 'Rettungsdienst und Feuerwehr', s: 'Lebensgefahr, Unfall', rot: true },
      { tel: '110', titel: 'Polizei', s: 'Akute Gefahr, Gewalt', rot: true },
      { tel: '0800 111 0 111', titel: 'TelefonSeelsorge', s: 'Tag und Nacht, gratis', mehr: 'de-ts' },
      { tel: '116 111', titel: 'Nummer gegen Kummer', s: 'Für Kinder und Jugendliche', mehr: 'de-ngk' }
    ],
    at: [
      { tel: '144', titel: 'Rettung', s: 'Lebensgefahr, Unfall', rot: true },
      { tel: '133', titel: 'Polizei', s: 'Akute Gefahr, Gewalt', rot: true },
      { tel: '142', titel: 'Telefonseelsorge', s: 'Tag und Nacht, gratis', mehr: 'at-ts' },
      { tel: '147', titel: 'Rat auf Draht', s: 'Für junge Menschen, 24 Stunden', mehr: 'at-147' }
    ],
    fr: [
      { tel: '15', titel: 'SAMU', s: 'Lebensgefahr, Unfall', rot: true },
      { tel: '17', titel: 'Polizei', s: 'Akute Gefahr, Gewalt', rot: true },
      { tel: '3114', titel: 'Suizidprävention', s: 'Tag und Nacht, gratis', mehr: 'fr-3114' },
      { tel: '09 72 39 40 50', titel: 'SOS Amitié', s: 'Tag und Nacht, anonym', mehr: 'fr-sosa' }
    ],
    it: [
      { tel: '112', titel: 'Notruf', s: 'Lebensgefahr, Unfall', rot: true },
      { tel: '118', titel: 'Rettungsdienst', s: 'Medizinischer Notfall', rot: true },
      { tel: '02 2327 2327', titel: 'Telefono Amico', s: 'Tag und Nacht, gratis', mehr: 'it-ta' },
      { tel: '19696', titel: 'Telefono Azzurro', s: 'Für Kinder und Jugendliche, 24 Stunden', mehr: 'it-az' }
    ]
  },
  stellen: [
    // ---------- Schweiz ----------
    { id: 'krise-143', land: 'ch', gruppe: 'krise', name: 'Die Dargebotene Hand', tel: '143',
      text: 'Ein offenes Ohr bei Sorgen, Einsamkeit und Krisen, am Telefon, im Chat und per Mail. Ein Anruf kostet 20 Rappen. Auf Englisch: «Heart2Heart», 0800 143 000, täglich 18 bis 23 Uhr.',
      chat: { de: 'https://www.143.ch/chat-deutschschweiz/', it: 'https://www.143.ch/it/chat-svizzera-italiana/' },
      mail: { de: 'https://www.143.ch/mail-beratung/' },
      web: { de: 'https://www.143.ch/', fr: 'https://www.143.ch/fr/', it: 'https://www.143.ch/it/', en: 'https://www.143.ch/en/' },
      tags: ['anonym', '24h'], sprachen: 'DE · FR · IT · EN', quelle: '143.ch, ch.ch' },
    { id: 'krise-rkr', land: 'ch', gruppe: 'krise', name: 'Reden kann retten',
      text: 'Suizidprävention von Bund und Kantonen: Hilfe bei Suizidgedanken, für Angehörige und Hinterbliebene.',
      web: { de: 'https://www.reden-kann-retten.ch/', fr: 'https://www.parler-peut-sauver.ch/', it: 'https://www.parlare-puo-salvare.ch/' },
      tags: ['gratis'], sprachen: 'DE · FR · IT', quelle: 'reden-kann-retten.ch' },
    { id: 'seel-net', land: 'ch', gruppe: 'seelsorge', name: 'Seelsorge.net',
      text: 'Schriftliche Seelsorge der reformierten und katholischen Kirchen. Du schreibst dein Anliegen, eine Seelsorgerin oder ein Seelsorger antwortet dir persönlich und bleibt deine Ansprechperson.',
      mail: { de: 'https://www.seelsorge.net/neue-seelsorgeanfrage' }, mailText: 'Anliegen schreiben',
      web: { de: 'https://www.seelsorge.net/' }, tags: ['gratis', 'anonym', 'christlich'], sprachen: 'DE', quelle: 'seelsorge.net' },
    { id: 'seel-livenet', land: 'ch', gruppe: 'seelsorge', name: 'Livenet-Beratung',
      text: 'Christliche Lebensberatung: Fragen schriftlich stellen, Gebet und eine Liste mit Beratungsstellen. Offen für alle, unabhängig vom Glauben.',
      mail: { de: 'https://www.livenet-beratung.ch/frage' }, mailText: 'Frage stellen',
      web: { de: 'https://www.livenet-beratung.ch/' }, tags: ['christlich'], sprachen: 'DE', quelle: 'livenet-beratung.ch' },
    { id: 'porno-escape', land: 'ch', gruppe: 'porno', name: 'ESCAPE.jetzt',
      text: 'Christliche Begleitung aus dem Pornokonsum: ein Jahr Einzelbegleitung mit unverbindlichem Erstgespräch, Freiheitsgruppen, Hilfe für Angehörige.',
      web: { de: 'https://www.escape.jetzt/' }, mail: { de: 'https://www.escape.jetzt/kontakt/' }, mailText: 'Kontakt aufnehmen',
      tags: ['christlich'], sprachen: 'DE', quelle: 'escape.jetzt, jesus.ch' },
    { id: 'porno-frei', land: 'ch', gruppe: 'porno', name: 'Porno-frei.ch',
      text: '«30 Tage pornofrei»: einen Monat lang jeden Tag eine ermutigende Mail. Dazu Informationen und Schweizer Adressen für Beratung und Gruppen, auch für Ehefrauen.',
      web: { de: 'https://porno-frei.ch/' }, tags: ['gratis', 'christlich'], sprachen: 'DE', quelle: 'porno-frei.ch' },
    { id: 'sucht-safezone', land: 'ch', gruppe: 'sucht', name: 'SafeZone.ch',
      text: 'Online-Suchtberatung von Bund und Kantonen: Alkohol, Glücksspiel, Online- und Kaufsucht und weitere. Antwort innert drei Arbeitstagen, mit Selbsttests.',
      mail: { de: 'https://www.safezone.ch/de/', fr: 'https://www.safezone.ch/fr/', it: 'https://www.safezone.ch/it/' }, mailText: 'Beratung online',
      tags: ['gratis', 'anonym', 'online'], sprachen: 'DE · FR · IT', quelle: 'bag.admin.ch, safezone.ch' },
    { id: 'sucht-spiel', land: 'ch', gruppe: 'sucht', name: 'SOS Spielsucht', tel: '0800 040 080',
      text: 'Telefonberatung bei Problemen mit Glücksspiel, auch für Angehörige.',
      web: { de: 'https://www.sos-spielsucht.ch/', en: 'https://sos-spielsucht.ch/en' }, tags: ['gratis', 'anonym', '24h'], quelle: 'sos-spielsucht.ch' },
    { id: 'sucht-aa', land: 'ch', gruppe: 'sucht', name: 'Anonyme Alkoholiker', tel: '0848 848 885',
      text: 'Selbsthilfegruppen in der ganzen Schweiz für Menschen, die mit dem Trinken aufhören wollen. Telefon rund um die Uhr.',
      web: { de: 'https://www.anonyme-alkoholiker.ch/' }, tags: ['anonym', '24h'], quelle: 'zh.ch' },
    { id: 'gr-ch', land: 'ch', gruppe: 'gruppen', name: 'Selbsthilfe Schweiz', tel: '061 333 86 01',
      text: 'Vermittelt Gruppen in deiner Region, auch zu Sex- und Liebessucht (zum Beispiel SA, SLAA). Der erste Kontakt läuft über ein regionales Selbsthilfezentrum.',
      web: { de: 'https://www.selbsthilfeschweiz.ch/shch/de/selbsthilfeangebote/suche.html', fr: 'https://www.selbsthilfeschweiz.ch/shch/fr.html', it: 'https://www.selbsthilfeschweiz.ch/shch/it.html' }, webText: 'Gruppe suchen',
      tags: ['gratis'], sprachen: 'DE · FR · IT', quelle: 'bag.admin.ch, selbsthilfeschweiz.ch' },
    { id: 'gr-zh', land: 'ch', gruppe: 'gruppen', name: 'Selbsthilfe Zürich', tel: '043 288 88 88',
      text: 'Kennt die Gruppen im Raum Zürich, darunter Sexaholics Anonymous und SLAA (auch online), und hilft bei der Kontaktaufnahme.',
      tags: ['gratis'], sprachen: 'DE', quelle: 'Gruppenliste Selbsthilfe Zürich 2025' },
    { id: 'psy-pms', land: 'ch', gruppe: 'psyche', name: 'Pro Mente Sana', tel: '0848 800 858',
      text: 'Beratungstelefon für Menschen mit psychischen Belastungen und ihre Angehörigen: Fragen zu Gesundheit, Recht und Hilfsangeboten.',
      web: { de: 'https://promentesana.ch/', it: 'https://promentesana.ch/it/', en: 'https://promentesana.ch/english' }, quelle: 'promentesana.ch' },
    { id: 'jung-147', land: 'ch', gruppe: 'jung', name: 'Pro Juventute 147', tel: '147',
      text: 'Beratung für Kinder und Jugendliche: Telefon rund um die Uhr, WhatsApp täglich 7.30 bis 22 Uhr, Mail an beratung@147.ch, Peer-Chat am Abend.',
      web: { de: 'https://www.147.ch/de/', fr: 'https://www.147.ch/fr/', it: 'https://www.147.ch/it/' },
      tags: ['gratis', '24h'], sprachen: 'DE · FR · IT', quelle: '147.ch' },
    { id: 'fam-enr', land: 'ch', gruppe: 'familie', name: 'Elternnotruf', tel: '0848 35 45 55',
      text: 'Hilfe für Eltern und Bezugspersonen bei Erziehungsfragen, Stress und Krisen. Telefon rund um die Uhr, dazu Mail und Chat.',
      web: { de: 'https://www.elternnotruf.ch/', en: 'https://www.elternnotruf.ch/en/' }, mail: { de: 'https://mailberatung.elternnotruf.ch/' },
      tags: ['gratis', 'anonym', '24h'], quelle: 'elternnotruf.ch' },
    { id: 'gew-142', land: 'ch', gruppe: 'gewalt', name: 'Opferhilfe 142', tel: '142',
      text: 'Für alle, die körperliche, psychische oder sexuelle Gewalt erlebt haben, und ihre Angehörigen. Eine Anzeige ist nicht nötig. Bei akuter Gefahr: 117.',
      tags: ['gratis', '24h'], quelle: 'sg.ch, beobachter.ch' },
    { id: 'tox-145', land: 'ch', gruppe: 'krise', name: 'Tox Info Suisse', tel: '145',
      text: 'Notfallnummer bei Vergiftungen und Verdacht auf Vergiftung.', web: { de: 'https://www.toxinfo.ch/' }, tags: ['24h'], quelle: 'bag.admin.ch, ch.ch' },

    // ---------- Deutschland ----------
    { id: 'de-ts', land: 'de', gruppe: 'krise', name: 'TelefonSeelsorge', tel: '0800 111 0 111',
      text: 'Getragen von evangelischer und katholischer Kirche: am Telefon (auch 0800 111 0 222 und 116 123), im Chat und per Mail, rund um die Uhr.',
      web: { de: 'https://www.telefonseelsorge.de/' }, tags: ['gratis', 'anonym', '24h', 'christlich'], quelle: 'telefonseelsorge.de' },
    { id: 'de-ngk', land: 'de', gruppe: 'jung', name: 'Nummer gegen Kummer', tel: '116 111',
      text: 'Kinder- und Jugendtelefon, Montag bis Samstag 14 bis 20 Uhr. Elterntelefon: 0800 111 0 550.',
      web: { de: 'https://www.nummergegenkummer.de/' }, tags: ['gratis', 'anonym'], quelle: 'nummergegenkummer.de' },
    { id: 'de-wk', land: 'de', gruppe: 'porno', name: 'Weisses Kreuz',
      text: 'Lebens- und Beziehungsberatung nach christlichen Werten, auch zum Thema Internet-Sexsucht. Beratungsstellen in ganz Deutschland, teils per Telefon, Mail oder Video.',
      web: { de: 'https://www.weisses-kreuz.de/' }, tags: ['christlich'], sprachen: 'DE', quelle: 'weisses-kreuz.de' },
    { id: 'de-caritas', land: 'de', gruppe: 'sucht', name: 'Caritas Online-Suchtberatung',
      text: 'Anonyme Online-Beratung der Caritas bei Suchtfragen, mit Chat.',
      mail: { de: 'https://www.caritas.de/hilfeundberatung/onlineberatung/suchtberatung/start' }, mailText: 'Beratung online',
      tags: ['gratis', 'anonym', 'online', 'christlich'], quelle: 'caritas.de' },
    { id: 'de-116016', land: 'de', gruppe: 'gewalt', name: 'Hilfetelefon Gewalt gegen Frauen', tel: '116 016',
      text: 'Rund um die Uhr, in 18 Sprachen, auch für Angehörige und Freunde.', web: { de: 'https://www.hilfetelefon.de/' }, tags: ['gratis', 'anonym', '24h'], quelle: 'hilfetelefon.de' },

    // ---------- Österreich ----------
    { id: 'at-ts', land: 'at', gruppe: 'krise', name: 'Telefonseelsorge', tel: '142',
      text: 'Rund um die Uhr am Telefon, Chat täglich 16 bis 23 Uhr, auch per Mail und WhatsApp. Getragen von den Diözesen und Partnern.',
      web: { de: 'https://www.telefonseelsorge.at/' }, tags: ['gratis', '24h', 'christlich'], quelle: 'telefonseelsorge.at, oesterreich.gv.at' },
    { id: 'at-147', land: 'at', gruppe: 'jung', name: 'Rat auf Draht', tel: '147',
      text: 'Für Kinder, Jugendliche und junge Erwachsene, rund um die Uhr.', web: { de: 'https://www.rataufdraht.at/' }, tags: ['gratis', 'anonym', '24h'], quelle: 'rataufdraht.at' },
    { id: 'at-116006', land: 'at', gruppe: 'gewalt', name: 'Opfer-Notruf', tel: '116 006',
      text: 'Beratung für Opfer von Straftaten.', tags: ['gratis'], quelle: 'oesterreich.gv.at' },
    { id: 'at-141', land: 'at', gruppe: 'krise', name: 'Ärztenotdienst', tel: '141',
      text: 'Ärztliche Hilfe, wenn es nicht lebensbedrohlich ist. Gesundheitsberatung: 1450. Lebensgefahr: 144.', quelle: 'oesterreich.gv.at' },

    // ---------- Frankreich ----------
    { id: 'fr-3114', land: 'fr', gruppe: 'krise', name: '3114', tel: '3114',
      text: 'Nationale Nummer zur Suizidprävention, rund um die Uhr, mit Fachleuten für Krisen.', web: { de: 'https://3114.fr/' }, tags: ['gratis', '24h'], sprachen: 'FR', quelle: '3114.fr, sante.fr' },
    { id: 'fr-sosa', land: 'fr', gruppe: 'krise', name: 'SOS Amitié', tel: '09 72 39 40 50',
      text: 'Zuhören rund um die Uhr. Auf Englisch: 01 46 21 46 46, täglich 15 bis 23 Uhr. Chat täglich 13 bis 3 Uhr.', tags: ['gratis', 'anonym', '24h'], sprachen: 'FR · EN', quelle: 'sante.fr' },
    { id: 'fr-fsj', land: 'fr', gruppe: 'jung', name: 'Fil Santé Jeunes', tel: '0 800 235 236',
      text: 'Für junge Menschen von 12 bis 25 Jahren, täglich 9 bis 23 Uhr, auch im Chat.', tags: ['gratis', 'anonym'], sprachen: 'FR', quelle: 'sante.fr' },
    { id: 'fr-dis', land: 'fr', gruppe: 'sucht', name: 'Drogues Info Service', tel: '0 800 23 13 13',
      text: 'Hilfe bei Drogen und Alkohol, täglich 8 bis 2 Uhr. Bei Glücksspiel: Joueurs Info Service, 09 74 75 13 13.', tags: ['gratis', 'anonym'], sprachen: 'FR', quelle: 'sante.fr' },

    // ---------- Italien ----------
    { id: 'it-ta', land: 'it', gruppe: 'krise', name: 'Telefono Amico', tel: '02 2327 2327',
      text: 'Zuhören rund um die Uhr. WhatsApp 324 011 72 52, täglich 18 bis 21 Uhr.', web: { de: 'https://www.telefonoamico.it/' }, tags: ['gratis', '24h'], sprachen: 'IT', quelle: 'telefonoamico.it' },
    { id: 'it-az', land: 'it', gruppe: 'jung', name: 'Telefono Azzurro', tel: '19696',
      text: 'Für Kinder, Jugendliche und Familien, rund um die Uhr. Kindernotruf: 114.', web: { de: 'https://azzurro.it/' }, tags: ['gratis', '24h'], sprachen: 'IT', quelle: 'azzurro.it' },
    { id: 'it-1522', land: 'it', gruppe: 'gewalt', name: '1522', tel: '1522',
      text: 'Nationale Nummer gegen Gewalt und Stalking, rund um die Uhr.', tags: ['gratis', '24h'], sprachen: 'IT', quelle: 'istat.it' },

    // ---------- Online, überall ----------
    { id: 'on-ir', land: 'online', gruppe: 'porno', name: 'Integrity Restored',
      text: 'Katholische Hilfe bei Pornografie für Betroffene und Ehepartner.', web: { de: 'https://www.integrityrestored.com/' }, tags: ['christlich', 'englisch'], sprachen: 'EN', quelle: 'usccb.org' },
    { id: 'on-cir', land: 'online', gruppe: 'porno', name: 'Catholic in Recovery',
      text: 'Katholische Zwölf-Schritte-Gruppen online, auch für Pornografie und für Angehörige.', web: { de: 'https://catholicinrecovery.com/' }, tags: ['christlich', 'englisch', 'online'], sprachen: 'EN', quelle: 'usccb.org' },
    { id: 'on-ex90', land: 'online', gruppe: 'porno', name: 'Exodus 90',
      text: 'Katholisches 90-Tage-Programm für Männer in kleinen Gruppen.', web: { de: 'https://exodus90.com/' }, tags: ['christlich', 'englisch'], sprachen: 'EN', quelle: 'usccb.org' },
    { id: 'on-fi', land: 'online', gruppe: 'porno', name: 'Free Indeed!',
      text: 'Christliche App mit Gemeinschaft und Werkzeugen gegen Pornografie, gratis mit freiwilligem Abo.', web: { de: 'https://apps.apple.com/app/free-indeed/id1669226287' }, webText: 'Im App Store', tags: ['christlich', 'englisch'], sprachen: 'EN', quelle: 'apps.apple.com' },
    { id: 'on-sa', land: 'online', gruppe: 'gruppen', name: 'Sexaholics Anonymous',
      text: 'Weltweite Zwölf-Schritte-Gemeinschaft bei Sexsucht, mit Treffen vor Ort und online.', web: { de: 'https://www.sa.org/' }, tags: ['gratis', 'anonym', 'englisch'], quelle: 'usccb.org, sa.org' },
    { id: 'on-ftnd', land: 'online', gruppe: 'porno', name: 'Fight the New Drug',
      text: 'Nicht religiös: Aufklärung über die Folgen von Pornografie, mit dem Begleitprogramm Fortify.', web: { de: 'https://fightthenewdrug.org/' }, tags: ['englisch'], sprachen: 'EN', quelle: 'usccb.org' }
  ]
};
