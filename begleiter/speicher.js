// Kleiner Speicher für Sofort-Meldungen, den App und Service Worker teilen (IndexedDB; der Service Worker kennt
// kein localStorage). Bleibt nur auf diesem Handy.
'use strict';
const LumenSpeicher = (() => {
  const offen = () => new Promise((res, rej) => {
    const r = indexedDB.open('lumen-begleiter', 1);
    r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  async function lesen(k, standard) {
    const db = await offen();
    return new Promise(res => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result === undefined ? standard : q.result); q.onerror = () => res(standard); });
  }
  async function schreiben(k, v) {
    const db = await offen();
    return new Promise((res, rej) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
  }
  // Texte der Meldungen. n = Name der Person, g = Gerät, d = Zahl
  const UMGEHUNG = {
    geloescht: 'Lumen wurde gelöscht und sofort wiederhergestellt.',
    kopie: 'Eine Lumen-Kopie ohne Schutz wurde gestartet und beendet.',
    vpn: 'Ein VPN wurde verwendet. Lumen hat es getrennt.',
    browser: 'Ein fremder Browser wurde gestartet. Lumen hat ihn beendet.',
    proxy: 'Ein Proxy wurde eingeschaltet. Lumen hat ihn ausgeschaltet.',
    pin: 'Dein Passwort wurde mehrmals falsch eingegeben ({d} Versuche).',
    antrag: 'Ein Antrag zum Entfernen von Lumen wurde gestellt. Nach 24 Stunden Bedenkzeit kommt er zu dir.',
    antragGesendet: 'Der Antrag zum Entfernen von Lumen wartet jetzt auf deine Antwort.',
    schutzAus: 'Der Filter wurde ausgeschaltet.',
    waechterAus: 'Der Lumen-Wächter war {d} Minuten aus, obwohl der Mac lief.'
  };
  function text(m, n) {
    const ers = s => s.replace('{d}', m.d).replace('{g}', m.g || 'dem Mac').replace('{n}', n);
    switch (m.t) {
      case 'umgehung': return { titel: `${n}: Lumen wurde umgangen`, text: ers(UMGEHUNG[m.k] || 'Jemand wollte den Schutz umgehen.'), warn: true };
      case 'sperren': return { titel: `${n}: mehrere Sperren`, text: ers('In kurzer Zeit wurden {d} Seiten gesperrt.'), warn: true };
      case 'hilfe': return { titel: `${n} bittet dich um Hilfe`, text: 'Jetzt, im schwierigen Moment. Ruf am besten gleich an oder schreib kurz.', warn: true };
      case 'leben': return { titel: 'Lumen läuft', text: ers(+m.d ? 'Alles in Ordnung bei {n} auf {g}.' : 'Lumen läuft bei {n}, aber der Filter ist aus.'), leise: true, warn: !+m.d };
      case 'zurueck': return { titel: `${n}: Mac wieder da`, text: ers('{g} war {d} Tage aus oder im Ruhezustand. Lumen läuft wieder.') };
      case 'test': return { titel: 'Testmeldung', text: ers('Sofort-Meldungen von {n} kommen an.') };
      case 'verbunden': return { titel: 'Sofort-Meldungen eingeschaltet', text: ers('Du bekommst jetzt Meldungen von {n} ({g}).') };
    }
    return { titel: 'Lumen', text: 'Neue Meldung' };
  }
  return { lesen, schreiben, text };
})();
if (typeof self !== 'undefined') self.LumenSpeicher = LumenSpeicher;
