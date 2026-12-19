// Kern für Gebete und Rosenkranz: Texte wählen, Sätze trennen, Rosenkranz-Schritte bauen. Ohne Fenster prüfbar (test/gebete-kern.test.js).
(function (wurzel) {
  'use strict';
  const DOX = { de: ' Denn dein ist das Reich und die Kraft und die Herrlichkeit in Ewigkeit. Amen.', fr: ' Car c’est à toi qu’appartiennent le règne, la puissance et la gloire, pour les siècles des siècles. Amen.', it: ' Tuo è il regno, tua la potenza e la gloria nei secoli. Amen.', en: ' For the kingdom, the power and the glory are yours, now and for ever. Amen.' };

  function daten(G, sprache) { return G[sprache] || G.de; }

  // Gebete für eine Ausrichtung (katholisch: alle, christlich: nur 'g', ohne: keine)
  function gebeteFuer(G, sprache, ar) {
    if (ar === 'ohne') return [];
    const d = daten(G, sprache), aus = [];
    for (const [id, g] of Object.entries(d.gebete)) {
      if (ar === 'christlich' && g.ar !== 'g') continue;
      aus.push({ id, ...text(G, sprache, id, ar) });
    }
    return aus;
  }

  // Ein Gebet mit Vorbeter- und Antwortteil; {E} (Einschub) wird entfernt oder ersetzt
  function text(G, sprache, id, ar, einschub) {
    const d = daten(G, sprache), g = d.gebete[id];
    if (!g) return null;
    const e = s => (s || '').replace('{E}', einschub || '');
    let a = e(g.a);
    if (id === 'vater' && ar === 'christlich') a = a.replace(/\s*Amen\.\s*$/, '') + (DOX[sprache] || DOX.de);
    return { t: g.t, g: g.g, v: e(g.v), a, ganz: (e(g.v) + (a ? ' ' + a : '')).trim() };
  }

  // In Sätze teilen, damit der gesprochene Satz markiert werden kann. «…» bleibt beim Satz.
  function saetze(s) {
    const t = String(s || '').replace(/\s+/g, ' ').trim();
    if (!t) return [];
    const teile = t.match(/[^.!?;:]+(?:[.!?;:]+|$)(?:\s*…)?/g) || [t];
    const aus = [];
    for (let x of teile) { x = x.trim(); if (!x) continue; if (aus.length && x.length < 4) aus[aus.length - 1] += ' ' + x; else aus.push(x); }
    return aus;
  }

  function reiheFuerTag(datum) { return (wurzel.LUMEN_RK_TAG || ['glorreich', 'freud', 'schmerz', 'glorreich', 'licht', 'schmerz', 'freud'])[datum.getDay()]; }

  // Alle Schritte eines Rosenkranzes. art: gebet | geheimnis. perle: { g: Gesätz 0–5 (0 = Anfang), n: Ave 1–10 }
  function rosenkranz(G, sprache, reihe) {
    const d = daten(G, sprache), r = d.rk.reihen[reihe] || d.rk.reihen.freud, S = [];
    const geb = (id, extra, einschub, ek) => { const x = text(G, sprache, id, 'katholisch', einschub); S.push({ art: 'gebet', id, titel: x.t, v: x.v, a: x.a, ton: { v: id + '.v' + (einschub && ek ? '.' + ek : ''), a: x.a ? id + '.a' : '' }, ...extra }); };
    geb('kreuz', { g: 0 }); geb('credo', { g: 0 }); geb('vater', { g: 0 });
    for (let i = 0; i < 3; i++) geb('ave', { g: 0, n: i + 1 }, d.rk.anfangE[i], 'a' + (i + 1));
    geb('ehre', { g: 0 });
    r.g.forEach((m, i) => {
      const nr = i + 1;
      S.push({ art: 'geheimnis', g: nr, titel: m[0], stelle: m[2], v: ansage(sprache, nr, m[0]), a: '', ton: { v: 'rk.' + reihe + nr, a: '' } });
      geb('vater', { g: nr });
      for (let n = 1; n <= 10; n++) geb('ave', { g: nr, n }, m[1], reihe + nr);
      geb('ehre', { g: nr }); geb('fatima', { g: nr });
    });
    geb('salve', { g: 6 }); geb('kreuz', { g: 6 });
    return S;
  }
  function ansage(sprache, nr, titel) {
    const o = { de: ['Erstes', 'Zweites', 'Drittes', 'Viertes', 'Fünftes'], fr: ['Premier', 'Deuxième', 'Troisième', 'Quatrième', 'Cinquième'], it: ['Primo', 'Secondo', 'Terzo', 'Quarto', 'Quinto'], en: ['First', 'Second', 'Third', 'Fourth', 'Fifth'] }[sprache] || [];
    const w = { de: 'Geheimnis', fr: 'mystère', it: 'mistero', en: 'Mystery' }[sprache] || 'Geheimnis';
    return `${o[nr - 1] || nr + '.'} ${w}: ${titel}.`;
  }
  // Geschätzte Sprechdauer in Sekunden (für das Warten im Wechselgebet)
  function dauer(s, tempo) { const w = String(s || '').split(/\s+/).filter(Boolean).length; return Math.max(2, w / (2.3 * (tempo || 1))); }

  // Alle Aufnahmen einer Sprache: Schlüssel → Text (für das Erzeugen und Prüfen der Ton-Dateien)
  function tonListe(G, sprache) {
    const d = daten(G, sprache), L = {};
    for (const id of Object.keys(d.gebete)) { const x = text(G, sprache, id, 'katholisch'); L[id + '.v'] = x.v; if (x.a) L[id + '.a'] = x.a; }
    { const c = text(G, sprache, 'vater', 'christlich'); if (c.a !== text(G, sprache, 'vater', 'katholisch').a) L['vater.a.c'] = c.a; }
    for (const r of Object.keys(d.rk.reihen)) for (const x of rosenkranz(G, sprache, r)) { if (x.ton.v && !L[x.ton.v]) L[x.ton.v] = x.v; }
    return L;
  }
  const K = { tonListe, gebeteFuer, text, saetze, rosenkranz, reiheFuerTag, ansage, dauer, DOX };
  if (typeof module !== 'undefined' && module.exports) module.exports = K; else wurzel.LumenGebete = K;
})(typeof window !== 'undefined' ? window : globalThis);
