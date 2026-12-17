// Kirchenjahr (allgemeiner römischer Kalender, deutschsprachiger Raum, vereinfacht), läuft offline.
// lumenKirchenjahr(date) -> { zeit, farbe, fest, rang, heilige, fasten, sonntag }
(function () {
  const D = (y, m, d) => new Date(y, m - 1, d);
  const add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const key = d => (d.getMonth() + 1) + '-' + d.getDate();
  const same = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  function easter(y) { // Gauss/Meeus
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    return D(y, Math.floor((h + l - 7 * m + 114) / 31), ((h + l - 7 * m + 114) % 31) + 1);
  }
  const advent1 = y => { const x = D(y, 12, 25); return add(x, -((x.getDay() || 7) + 21)); };
  const baptism = y => { const ep = D(y, 1, 6); return add(ep, 7 - ep.getDay() || 7); }; // Sonntag nach Erscheinung
  // Hochfeste (H), Feste (F), gebotene Gedenktage (G)
  const FIX = {
    '1-1': ['H', 'Hochfest der Gottesmutter Maria', 'w'], '1-2': ['G', 'Hl. Basilius und hl. Gregor von Nazianz'], '1-6': ['H', 'Erscheinung des Herrn', 'w'],
    '1-17': ['G', 'Hl. Antonius, Mönchsvater'], '1-21': ['G', 'Hl. Agnes'], '1-24': ['G', 'Hl. Franz von Sales'], '1-25': ['F', 'Bekehrung des hl. Apostels Paulus', 'w'],
    '1-26': ['G', 'Hl. Timotheus und hl. Titus'], '1-28': ['G', 'Hl. Thomas von Aquin'], '1-31': ['G', 'Hl. Johannes Bosco'],
    '2-2': ['F', 'Darstellung des Herrn (Mariä Lichtmess)', 'w'], '2-3': ['', 'Hl. Blasius'], '2-5': ['G', 'Hl. Agatha'], '2-10': ['G', 'Hl. Scholastika'], '2-11': ['', 'Unsere Liebe Frau in Lourdes'],
    '2-14': ['F', 'Hl. Cyrill und hl. Methodius, Patrone Europas', 'w'], '2-22': ['F', 'Kathedra Petri', 'w'], '2-23': ['G', 'Hl. Polykarp'],
    '3-7': ['G', 'Hl. Perpetua und hl. Felizitas'], '3-17': ['', 'Hl. Patrick'], '3-19': ['H', 'Hl. Josef, Bräutigam der Gottesmutter', 'w'], '3-25': ['H', 'Verkündigung des Herrn', 'w'],
    '4-25': ['F', 'Hl. Markus, Evangelist', 'r'], '4-29': ['F', 'Hl. Katharina von Siena, Patronin Europas', 'w'],
    '5-2': ['G', 'Hl. Athanasius'], '5-3': ['F', 'Hl. Philippus und hl. Jakobus, Apostel', 'r'], '5-14': ['F', 'Hl. Matthias, Apostel', 'r'], '5-26': ['G', 'Hl. Philipp Neri'], '5-31': ['F', 'Mariä Heimsuchung', 'w'],
    '6-1': ['G', 'Hl. Justin'], '6-3': ['G', 'Hl. Karl Lwanga und Gefährten'], '6-5': ['G', 'Hl. Bonifatius'], '6-11': ['G', 'Hl. Barnabas'], '6-13': ['G', 'Hl. Antonius von Padua'],
    '6-21': ['G', 'Hl. Aloisius Gonzaga'], '6-24': ['H', 'Geburt des hl. Johannes des Täufers', 'w'], '6-28': ['G', 'Hl. Irenäus'], '6-29': ['H', 'Hl. Petrus und hl. Paulus, Apostel', 'r'],
    '7-3': ['F', 'Hl. Thomas, Apostel', 'r'], '7-11': ['F', 'Hl. Benedikt von Nursia, Patron Europas', 'w'], '7-15': ['G', 'Hl. Bonaventura'], '7-22': ['F', 'Hl. Maria Magdalena', 'w'],
    '7-23': ['F', 'Hl. Birgitta von Schweden, Patronin Europas', 'w'], '7-25': ['F', 'Hl. Jakobus, Apostel', 'r'], '7-26': ['G', 'Hl. Joachim und hl. Anna'], '7-29': ['G', 'Hl. Marta, Maria und Lazarus'],
    '7-31': ['G', 'Hl. Ignatius von Loyola'], '8-1': ['G', 'Hl. Alfons Maria von Liguori'], '8-4': ['G', 'Hl. Johannes Maria Vianney'], '8-6': ['F', 'Verklärung des Herrn', 'w'],
    '8-8': ['G', 'Hl. Dominikus'], '8-9': ['F', 'Hl. Teresia Benedicta vom Kreuz (Edith Stein), Patronin Europas', 'r'], '8-10': ['F', 'Hl. Laurentius', 'r'], '8-11': ['G', 'Hl. Klara von Assisi'],
    '8-14': ['G', 'Hl. Maximilian Kolbe'], '8-15': ['H', 'Mariä Aufnahme in den Himmel', 'w'], '8-20': ['G', 'Hl. Bernhard von Clairvaux'], '8-21': ['G', 'Hl. Pius X.'], '8-22': ['G', 'Maria Königin'],
    '8-24': ['F', 'Hl. Bartholomäus, Apostel', 'r'], '8-27': ['G', 'Hl. Monika'], '8-28': ['G', 'Hl. Augustinus'], '8-29': ['G', 'Enthauptung Johannes des Täufers'],
    '9-3': ['G', 'Hl. Gregor der Grosse'], '9-8': ['F', 'Mariä Geburt', 'w'], '9-13': ['G', 'Hl. Johannes Chrysostomus'], '9-14': ['F', 'Kreuzerhöhung', 'r'], '9-15': ['G', 'Gedächtnis der Schmerzen Mariens'],
    '9-21': ['F', 'Hl. Matthäus, Apostel und Evangelist', 'r'], '9-23': ['G', 'Hl. Pio von Pietrelcina'], '9-25': ['F', 'Hl. Niklaus von Flüe, Landespatron der Schweiz', 'w'], '9-27': ['G', 'Hl. Vinzenz von Paul'],
    '9-29': ['F', 'Hl. Michael, Gabriel und Rafael, Erzengel', 'w'], '9-30': ['G', 'Hl. Hieronymus'], '10-1': ['G', 'Hl. Theresia vom Kinde Jesus'], '10-2': ['G', 'Heilige Schutzengel'],
    '10-4': ['G', 'Hl. Franz von Assisi'], '10-7': ['G', 'Unsere Liebe Frau vom Rosenkranz'], '10-15': ['G', 'Hl. Teresa von Ávila'], '10-17': ['G', 'Hl. Ignatius von Antiochien'],
    '10-18': ['F', 'Hl. Lukas, Evangelist', 'r'], '10-22': ['', 'Hl. Johannes Paul II.'], '10-28': ['F', 'Hl. Simon und hl. Judas, Apostel', 'r'],
    '11-1': ['H', 'Allerheiligen', 'w'], '11-2': ['', 'Allerseelen', 'v'], '11-4': ['G', 'Hl. Karl Borromäus'], '11-9': ['F', 'Weihetag der Lateranbasilika', 'w'], '11-10': ['G', 'Hl. Leo der Grosse'],
    '11-11': ['G', 'Hl. Martin von Tours'], '11-12': ['G', 'Hl. Josaphat'], '11-15': ['', 'Hl. Albert der Grosse'], '11-19': ['G', 'Hl. Elisabeth von Thüringen'], '11-21': ['G', 'Unsere Liebe Frau in Jerusalem'],
    '11-22': ['G', 'Hl. Cäcilia'], '11-30': ['F', 'Hl. Andreas, Apostel', 'r'], '12-3': ['G', 'Hl. Franz Xaver'], '12-6': ['', 'Hl. Nikolaus'], '12-7': ['G', 'Hl. Ambrosius'],
    '12-8': ['H', 'Hochfest der ohne Erbsünde empfangenen Jungfrau und Gottesmutter Maria', 'w'], '12-13': ['G', 'Hl. Luzia'], '12-14': ['G', 'Hl. Johannes vom Kreuz'],
    '12-24': ['', 'Heiliger Abend'], '12-25': ['H', 'Hochfest der Geburt des Herrn (Weihnachten)', 'w'], '12-26': ['F', 'Hl. Stephanus, erster Märtyrer', 'r'], '12-27': ['F', 'Hl. Johannes, Apostel und Evangelist', 'w'],
    '12-28': ['F', 'Unschuldige Kinder', 'r'], '12-31': ['', 'Hl. Silvester I.']
  };
  const FARBE = { w: 'weiss', r: 'rot', g: 'grün', v: 'violett', ro: 'rosa', s: 'schwarz' };
  window.lumenKirchenjahr = function (date) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate()), y = d.getFullYear();
    const E = easter(y), ash = add(E, -46), pent = add(E, 49), adv = advent1(y), advPrev = advent1(y - 1);
    const bapt = baptism(y), sun = d.getDay() === 0;
    let zeit, farbe;
    if (d >= adv && d < D(y, 12, 25)) { zeit = 'Advent'; farbe = 'v'; }
    else if (d >= D(y, 12, 25) || d <= bapt) { zeit = 'Weihnachtszeit'; farbe = 'w'; }
    else if (d >= ash && d < add(E, -3)) { zeit = 'Fastenzeit'; farbe = 'v'; }
    else if (d >= add(E, -3) && d < E) { zeit = 'Österliches Triduum'; farbe = same(d, add(E, -2)) ? 'r' : 'w'; }
    else if (d >= E && d <= pent) { zeit = 'Osterzeit'; farbe = 'w'; }
    else { zeit = 'Zeit im Jahreskreis'; farbe = 'g'; }
    const MOV = [
      [ash, 'H', 'Aschermittwoch', 'v'], [add(E, -7), 'H', 'Palmsonntag', 'r'], [add(E, -3), 'H', 'Gründonnerstag', 'w'], [add(E, -2), 'H', 'Karfreitag', 'r'],
      [add(E, -1), 'H', 'Karsamstag', 'v'], [E, 'H', 'Ostersonntag, Hochfest der Auferstehung des Herrn', 'w'], [add(E, 1), 'H', 'Ostermontag', 'w'], [add(E, 7), 'F', 'Zweiter Sonntag der Osterzeit (Barmherzigkeitssonntag)', 'w'],
      [add(E, 39), 'H', 'Christi Himmelfahrt', 'w'], [pent, 'H', 'Pfingsten', 'r'], [add(E, 50), 'H', 'Pfingstmontag', 'r'], [add(E, 56), 'H', 'Dreifaltigkeitssonntag', 'w'],
      [add(E, 60), 'H', 'Fronleichnam', 'w'], [add(E, 68), 'H', 'Heiligstes Herz Jesu', 'w'], [add(E, 69), 'G', 'Unbeflecktes Herz Mariä', 'w'], [add(pent, 1), 'G', 'Maria, Mutter der Kirche', 'w'],
      [add(adv, -7), 'H', 'Christkönigssonntag', 'w'], [bapt, 'F', 'Taufe des Herrn', 'w'],
      [adv, '', '1. Adventssonntag', 'v'], [add(adv, 7), '', '2. Adventssonntag', 'v'], [add(adv, 14), '', '3. Adventssonntag (Gaudete)', 'ro'], [add(adv, 21), '', '4. Adventssonntag', 'v'],
      [add(ash, 25), '', '4. Fastensonntag (Laetare)', 'ro']
    ];
    // Heilige Familie: Sonntag in der Weihnachtsoktav, sonst 30.12.
    let hf = null; for (let i = 26; i <= 31; i++) if (D(y, 12, i).getDay() === 0) hf = D(y, 12, i); if (!hf) hf = D(y, 12, 30);
    MOV.push([hf, 'F', 'Fest der Heiligen Familie', 'w']);
    let fest = null, rang = '', festFarbe = null;
    for (const [md, r, n, f] of MOV) if (same(md, d)) { fest = n; rang = r || (sun ? 'S' : ''); festFarbe = f; break; }
    const fx = FIX[key(d)];
    let heilige = '';
    if (fx) {
      const [r, n, f] = fx;
      const strong = r === 'H' || (r === 'F' && !sun);
      const blocked = zeit === 'Österliches Triduum' || (d > add(E, -7) && d < add(E, 8)) || (zeit === 'Fastenzeit' && r !== 'H') || (sun && r !== 'H' && zeit !== 'Zeit im Jahreskreis');
      if (!fest && strong && !blocked) { fest = n; rang = r; festFarbe = f || null; }
      else heilige = n;
    }
    if (!fest && sun) { fest = 'Sonntag'; rang = 'S'; }
    if (festFarbe && (rang === 'H' || rang === 'F' || (fest && rang === 'S') || rang === '' && fest)) farbe = festFarbe;
    // Fasten- und Abstinenztage
    let fasten = '';
    if (same(d, ash) || same(d, add(E, -2))) fasten = 'Fast- und Abstinenztag';
    else if (d.getDay() === 5 && rang !== 'H') fasten = zeit === 'Fastenzeit' ? 'Freitag der Fastenzeit: Verzicht und Busse' : 'Freitag: Tag der Busse (Verzicht)';
    return { zeit, farbe: FARBE[farbe] || farbe, farbCode: farbe, fest, rang, heilige, fasten, sonntag: sun };
  };
  window.lumenOstern = easter;
  // Ausrichtung «christlich» (ohne Heilige, ohne Bussfreitage) und «ohne Konfession» (nur grosse Feste und Jahreszeiten)
  window.lumenJahr = function (date, ar) {
    ar = ar || window.lumenAusrichtung || 'katholisch';
    const k = window.lumenKirchenjahr(date);
    if (ar === 'katholisch') return k;
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate()), y = d.getFullYear(), E = easter(y), sun = d.getDay() === 0;
    const bisWeihnacht = Math.round((D(y, 12, 25) - d) / 864e5);
    const FE = { '1-1': 'Neujahr', '1-6': ar === 'ohne' ? 'Dreikönigstag' : 'Epiphanias (Erscheinung des Herrn)', '12-24': 'Heiliger Abend', '12-25': 'Weihnachten', '12-26': ar === 'ohne' ? 'Stephanstag' : 'Zweiter Weihnachtstag', '12-31': 'Silvester' };
    const MV = [[add(E, -2), 'Karfreitag'], [E, 'Ostern'], [add(E, 1), 'Ostermontag'], [add(E, 39), ar === 'ohne' ? 'Auffahrt' : 'Christi Himmelfahrt'], [add(E, 49), 'Pfingsten'], [add(E, 50), 'Pfingstmontag']];
    if (ar === 'christlich') MV.push([add(E, -46), 'Aschermittwoch'], [add(E, -7), 'Palmsonntag'], [add(E, -3), 'Gründonnerstag'], [add(E, -1), 'Karsamstag'], [add(E, 56), 'Trinitatis'],
      [advent1(y), '1. Advent'], [add(advent1(y), 7), '2. Advent'], [add(advent1(y), 14), '3. Advent'], [add(advent1(y), 21), '4. Advent']);
    let fest = FE[key(d)] || null;
    for (const [md, n] of MV) if (same(md, d)) fest = n;
    let zeit;
    if (ar === 'christlich') zeit = { 'Fastenzeit': 'Passionszeit', 'Österliches Triduum': 'Karwoche und Ostern', 'Zeit im Jahreskreis': 'Zeit im Kirchenjahr' }[k.zeit] || k.zeit;
    else if (k.zeit === 'Advent') zeit = 'Adventszeit';
    else if (k.zeit === 'Weihnachtszeit' && (d.getMonth() === 11 || d.getDate() <= 6)) zeit = 'Weihnachtszeit';
    else if (k.zeit === 'Fastenzeit') zeit = '40 Tage vor Ostern';
    else if (d >= add(E, -3) && d <= add(E, 1)) zeit = 'Ostern';
    else { const m = d.getMonth(); zeit = m < 2 || m === 11 ? 'Winter' : m < 5 ? 'Frühling' : m < 8 ? 'Sommer' : 'Herbst'; }
    const extra = (k.zeit === 'Advent' && bisWeihnacht > 1) ? `noch ${bisWeihnacht} Tage bis Weihnachten` : '';
    return { zeit, farbe: k.farbe, farbCode: ar === 'christlich' ? k.farbCode : null, fest: fest || (sun && ar === 'christlich' ? 'Sonntag' : null), rang: fest ? 'H' : (sun ? 'S' : ''), heilige: '', fasten: '', sonntag: sun, extra };
  };
})();
