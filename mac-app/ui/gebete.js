// Gebete und Rosenkranz: lesen, anhören, im Wechsel beten. Alles lokal: eingebaute Aufnahmen (gebete-ton/) oder die Stimme des Mac.
'use strict';
const $ = id => document.getElementById(id);
const G = window.LUMEN_GEBETE, K = window.LumenGebete;
const SPR = ['de', 'fr', 'it', 'en'].includes(window.LUMEN_LANG) ? window.LUMEN_LANG : 'de';
const LOC = { de: 'de-CH', fr: 'fr-CH', it: 'it-CH', en: 'en-GB' }[SPR];
const T = s => (window.t ? window.t(s) : s);
const ICON_PLAY = '<svg width="18" height="18" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="#fff"/></svg>';
const ICON_PAUSE = '<svg width="18" height="18" viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1" fill="#fff"/><rect x="14" y="5" width="4" height="14" rx="1" fill="#fff"/></svg>';
const ar = () => window.lumenAusrichtung || 'katholisch';

// ---------- Einstellungen (nur auf diesem Mac, in den Lumen-Seiten gespeichert) ----------
const EIN = Object.assign({ tempo: 0.9, stimme: 'lumen', modus: 'wechsel' }, (() => { try { return JSON.parse(localStorage.getItem('lumen-gebete') || '{}'); } catch { return {}; } })());
const speichern = () => { try { localStorage.setItem('lumen-gebete', JSON.stringify(EIN)); } catch {} };

// ---------- Sprecher: Aufnahme abspielen oder Mac-Stimme ----------
const TON = (window.LUMEN_GEBETE_TON || {})[SPR] || {}; // Schlüssel → Dauer in s
const hatTon = Object.keys(TON).length > 0;
let macStimmen = [];
function stimmenLaden() {
  const alle = speechSynthesis.getVoices().filter(v => (v.lang || '').toLowerCase().startsWith(SPR));
  // Beste zuerst: Premium, dann Erweitert/Enhanced, dann lokale
  const rang = v => (/premium/i.test(v.name) ? 0 : /enhanced|erweitert|améliorée|migliorata/i.test(v.name) ? 1 : 2) + (v.localService ? 0 : 5);
  macStimmen = alle.sort((a, b) => rang(a) - rang(b) || a.name.localeCompare(b.name));
  zeichneStimmen();
}
function aktiveStimme() {
  if (EIN.stimme === 'lumen' && hatTon) return { art: 'lumen', name: T('Lumen-Stimme (natürlich)') };
  const v = macStimmen.find(x => x.name === EIN.stimme) || macStimmen[0];
  return v ? { art: 'mac', v, name: v.name.replace(/\s*\(.*\)/, '') + ' (Mac)' } : { art: 'keine', name: T('Keine Stimme gefunden') };
}
function zeichneStimmen() {
  const s = $('stimmeWahl'); if (!s) return;
  s.textContent = '';
  if (hatTon) s.append(new Option(T('Lumen-Stimme (natürlich)'), 'lumen'));
  for (const v of macStimmen) s.append(new Option(v.name + ' · Mac', v.name));
  const a = aktiveStimme(); s.value = a.art === 'lumen' ? 'lumen' : a.v ? a.v.name : '';
  $('stimmeInfo').textContent = a.art === 'mac' && !/premium|enhanced|erweitert/i.test(a.v.name)
    ? T('Tipp: Schönere Mac-Stimmen lädst du in den Systemeinstellungen unter Bedienungshilfen › Gesprochene Inhalte › Systemstimme › Stimmen verwalten.')
    : a.art === 'lumen' ? T('Die Aufnahmen sind in Lumen eingebaut. Nichts geht ins Internet.') + ' ' + T('Erzeugt mit Chatterbox (MIT-Lizenz); die deutsche Stimme folgt Thorsten-Voice (CC0).') : '';
  for (const id of ['gStimme', 'rkStimme']) if ($(id)) $(id).textContent = T('Stimme:') + ' ' + a.name;
}

let laufId = 0, audio = null, pausiert = false;
function stopp() { laufId++; pausiert = false; try { speechSynthesis.cancel(); } catch {} if (audio) { audio.pause(); audio.src = ''; audio = null; } }
function pausieren() { pausiert = true; if (audio) audio.pause(); else try { speechSynthesis.pause(); } catch {} }
function weiterSprechen() { pausiert = false; if (audio) audio.play().catch(() => {}); else try { speechSynthesis.resume(); } catch {} }
// Einen Text sprechen. onSatz(i) meldet den Satz, der gerade dran ist. Löst auf, wenn fertig (false, wenn abgebrochen).
function sprich(text, tonKey, onSatz) {
  const id = ++laufId, saetze = K.saetze(text), st = aktiveStimme();
  if (!saetze.length || st.art === 'keine') return Promise.resolve(id === laufId);
  if (st.art === 'lumen' && TON[tonKey]) {
    return new Promise(ok => {
      audio = new Audio(`gebete-ton/${SPR}/${tonKey}.mp3`);
      audio.playbackRate = EIN.tempo < 0.85 ? 0.9 : 1; audio.preservesPitch = true;
      // Satz-Markierung nach Anteil der Buchstaben
      const len = saetze.map(s => s.length), ges = len.reduce((a, b) => a + b, 0); let zuletzt = -1;
      audio.ontimeupdate = () => { if (id !== laufId || !audio.duration) return; const p = audio.currentTime / audio.duration * ges; let acc = 0, i = 0; for (; i < len.length - 1; i++) { acc += len[i]; if (p < acc) break; } if (i !== zuletzt) { zuletzt = i; onSatz && onSatz(i); } };
      audio.onended = () => ok(id === laufId); audio.onerror = () => ok(id === laufId);
      onSatz && onSatz(0); zuletzt = 0;
      audio.play().catch(() => ok(false));
    });
  }
  return new Promise(async ok => {
    for (let i = 0; i < saetze.length; i++) {
      if (id !== laufId) return ok(false);
      onSatz && onSatz(i);
      await new Promise(fertig => {
        const u = new SpeechSynthesisUtterance(saetze[i].replace(/[«»„“…]/g, ''));
        u.lang = LOC; if (st.v) u.voice = st.v; u.rate = EIN.tempo;
        u.onend = fertig; u.onerror = fertig; speechSynthesis.speak(u);
      });
      if (id === laufId) await warte(260, id);
    }
    ok(id === laufId);
  });
}
const warte = (ms, id) => new Promise(r => { const t0 = Date.now(); const tick = () => { if (id !== undefined && id !== laufId) return r(false); if (pausiert) return setTimeout(tick, 150); if (Date.now() - t0 >= ms) return r(true); setTimeout(tick, 100); }; tick(); });

// ---------- Seite «Gebete» ----------
let liste = [], gewaehlt = null, gLaeuft = false;
function zeichneListe() {
  liste = K.gebeteFuer(G, SPR, ar());
  const d = G[SPR], box = $('liste'); box.textContent = '';
  for (const gr of ['grund', 'tag', 'maria']) {
    const teil = liste.filter(g => g.g === gr); if (!teil.length) continue;
    const h = document.createElement('h4'); h.textContent = d.gruppen[gr]; box.append(h);
    for (const g of teil) { const b = document.createElement('button'); b.textContent = g.t; b.dataset.id = g.id; b.onclick = () => waehle(g.id); box.append(b); }
  }
  if (ar() === 'katholisch') {
    const h = document.createElement('h4'); h.textContent = T('Geführt'); box.append(h);
    const b = document.createElement('button'); b.innerHTML = `<span></span><small></small>`; b.firstChild.textContent = d.rk.titel; b.lastChild.textContent = T('mit Begleitung') + ' ›'; b.onclick = () => { location.hash = 'rosenkranz'; }; box.append(b);
  }
  waehle(gewaehlt && liste.some(g => g.id === gewaehlt) ? gewaehlt : (liste[0] || {}).id);
}
function waehle(id) {
  stopp(); gLaeuft = false; zeigePlay($('gPlay'), false);
  gewaehlt = id; const g = liste.find(x => x.id === id); if (!g) return;
  for (const b of $('liste').querySelectorAll('button[data-id]')) b.classList.toggle('on', b.dataset.id === id);
  $('gGruppe').textContent = G[SPR].gruppen[g.g]; $('gTitel').textContent = g.t; $('gPTitel').textContent = g.t;
  const box = $('gText'); box.textContent = ''; box.classList.remove('laeuft');
  const teile = [g.v, g.a].filter(Boolean);
  teile.forEach((t, ti) => { const p = document.createElement('span'); p.className = ti ? 'antw' : ''; p.style.padding = '0'; for (const s of K.saetze(t)) { const sp = document.createElement('span'); sp.textContent = s + ' '; p.append(sp); } box.append(p); });
}
function zeigePlay(b, laeuft) { b.innerHTML = laeuft ? ICON_PAUSE : ICON_PLAY; b.setAttribute('aria-label', laeuft ? T('Anhalten') : T('Vorlesen')); }
async function gebetSprechen() {
  const g = liste.find(x => x.id === gewaehlt); if (!g) return;
  stopp(); gLaeuft = true; zeigePlay($('gPlay'), true);
  const box = $('gText'); box.classList.add('laeuft');
  const alle = [...box.querySelectorAll('span > span')]; alle.forEach(s => s.className = '');
  const teile = [[g.v, g.id + '.v'], [g.a, (g.id === 'vater' && ar() === 'christlich' && TON['vater.a.c']) ? 'vater.a.c' : g.id + '.a']].filter(x => x[0]);
  let basis = 0;
  for (const [txt, key] of teile) {
    const n = K.saetze(txt).length;
    const ok = await sprich(txt, key, i => alle.forEach((s, j) => { s.className = j < basis + i ? 'war' : j === basis + i ? 'ist' : ''; }));
    if (!ok) return;
    basis += n; await warte(500);
  }
  alle.forEach(s => s.className = 'war'); gLaeuft = false; zeigePlay($('gPlay'), false);
}
$('gPlay').onclick = () => { if (!gLaeuft) return gebetSprechen(); if (pausiert) { weiterSprechen(); zeigePlay($('gPlay'), true); } else { pausieren(); zeigePlay($('gPlay'), false); } };
$('gNochmal').onclick = () => gebetSprechen();
for (const b of document.querySelectorAll('[data-tempo]')) b.onclick = () => { EIN.tempo = +b.dataset.tempo; speichern(); tempoZeigen(); };
function tempoZeigen() { for (const b of document.querySelectorAll('[data-tempo]')) b.classList.toggle('on', +b.dataset.tempo === EIN.tempo); }

// ---------- Rosenkranz ----------
const RK = { reihe: K.reiheFuerTag(new Date()), schritte: [], i: 0, laeuft: false };
try { const s = JSON.parse(localStorage.getItem('lumen-rk') || 'null'); if (s && s.tag === new Date().toDateString() && s.reihe) { RK.reihe = s.reihe; RK.i = s.i || 0; } } catch {}
const rkMerken = () => { try { localStorage.setItem('lumen-rk', JSON.stringify({ tag: new Date().toDateString(), reihe: RK.reihe, i: RK.i })); } catch {} };
function rkLaden() { RK.schritte = K.rosenkranz(G, SPR, RK.reihe); if (RK.i >= RK.schritte.length) RK.i = 0; }
function rkZeichnen(antwortJetzt) {
  const d = G[SPR].rk, r = d.reihen[RK.reihe], x = RK.schritte[RK.i]; if (!x) return;
  $('rkTitel').textContent = d.titel;
  $('rkUnter').textContent = new Date().toLocaleDateString(window.LUMEN_LOCALE || LOC, { weekday: 'long' }) + ' · ' + r.t;
  const gs = Math.min(5, Math.max(1, x.g || 1)), rest = RK.schritte.slice(RK.i).reduce((a, s) => a + K.dauer(s.v + ' ' + s.a, EIN.tempo) + 1.5, 0);
  $('rkStand').innerHTML = ''; $('rkStand').append(x.g === 0 ? T('Eröffnung') : x.g === 6 ? T('Abschluss') : `${T('Gesätz')} ${gs} / 5`, ` · ${T('noch etwa {0} Min.').replace('{0}', Math.max(1, Math.round(rest / 60)))}`);
  const m = x.g >= 1 && x.g <= 5 ? r.g[x.g - 1] : null;
  $('rkLab').textContent = m ? `${x.g}. ${T('Geheimnis')}` : x.g === 0 ? T('Eröffnung') : T('Abschluss');
  $('rkName').textContent = m ? m[0] : x.titel; $('rkStelle').textContent = m ? m[2] : '';
  // Perlen des Gesätzes: Vater unser, 10 Ave, Ehre sei
  const ring = $('rkRing'); ring.textContent = '';
  const n = x.g === 0 ? 3 : 10, perlen = RK.schritte.filter(s => s.g === x.g && s.id === 'ave');
  const vor = document.createElement('b'); vor.textContent = 'V'; const vIdx = RK.schritte.findIndex(s => s.g === x.g && s.id === 'vater'); vor.className = RK.i > vIdx && vIdx >= 0 ? 'ok' : RK.i === vIdx ? 'ist' : ''; if (x.g !== 6) ring.append(vor);
  perlen.slice(0, n).forEach(p => { const i = document.createElement('i'); const pi = RK.schritte.indexOf(p); i.className = pi < RK.i ? 'ok' : pi === RK.i ? 'ist' : ''; ring.append(i); });
  const eIdx = RK.schritte.findIndex(s => s.g === x.g && s.id === 'ehre'); const eh = document.createElement('b'); eh.textContent = 'E'; eh.className = RK.i > eIdx && eIdx >= 0 ? 'ok' : RK.i === eIdx ? 'ist' : ''; if (x.g !== 6) ring.append(eh);
  $('rkZahl').textContent = x.id === 'ave' ? `${G[SPR].gebete.ave.t} ${x.n} / ${n}` : x.titel;
  const vb = $('rkVor'); vb.textContent = '';
  const v = document.createElement('span'); v.textContent = x.v; vb.append(v);
  if (x.a) { const a = document.createElement('span'); a.className = 'du' + (antwortJetzt ? ' jetzt' : ''); a.textContent = EIN.modus === 'wechsel' ? `${T('Jetzt du:')} «${x.a.split(/[,.]/)[0]} …»` : x.a; vb.append(a); }
  $('rkGes').textContent = antwortJetzt ? T('Lumen wartet, bis du fertig bist, und betet dann weiter.') : '';
  $('rkPTitel').textContent = r.t;
  zeigePlay($('rkPlay'), RK.laeuft && !pausiert);
  // Liste der Geheimnisse
  const li = $('rkListe'); li.textContent = '';
  r.g.forEach((mm, k) => { const b = document.createElement('button'); const nr = k + 1; b.className = x.g > nr ? 'ok' : x.g === nr ? 'on' : ''; b.innerHTML = '<span></span>'; b.firstChild.textContent = x.g > nr ? '✓' : nr; b.append(mm[0].replace(/^(Die|Das|Der|La|Le|L’|Il|I|The)\s+/, '')); b.onclick = () => { rkStopp(); RK.i = RK.schritte.findIndex(s => s.art === 'geheimnis' && s.g === nr); rkMerken(); rkZeichnen(); }; li.append(b); });
  const rb = $('rkReihen'); rb.textContent = '';
  for (const k of ['freud', 'licht', 'schmerz', 'glorreich']) { const b = document.createElement('button'); b.className = 'chip' + (k === RK.reihe ? ' on' : ''); b.textContent = d.reihen[k].k; b.onclick = () => { rkStopp(); RK.reihe = k; RK.i = 0; rkLaden(); rkMerken(); rkZeichnen(); }; rb.append(b); }
  for (const b of $('rkModus').querySelectorAll('button')) b.classList.toggle('on', b.dataset.m === EIN.modus);
  $('rkHint').textContent = EIN.modus === 'zaehlen' ? T('Tippe auf «Weiter» oder drücke die Leertaste bei jeder Perle.') : T('Mit der Leertaste anhalten und weiter. «Weiter» springt zum nächsten Gebet.');
}
function rkStopp() { stopp(); RK.laeuft = false; zeigePlay($('rkPlay'), false); }
async function rkLauf() {
  RK.laeuft = true; pausiert = false; zeigePlay($('rkPlay'), true);
  while (RK.laeuft && RK.i < RK.schritte.length) {
    const x = RK.schritte[RK.i];
    rkZeichnen(false);
    if (EIN.modus === 'zaehlen') { RK.laeuft = false; break; }
    let ok = await sprich(x.v, x.ton.v);
    if (!ok || !RK.laeuft) return;
    if (x.a) {
      if (EIN.modus === 'wechsel') { rkZeichnen(true); ok = await warte(K.dauer(x.a, EIN.tempo) * 1000 + 600, laufId); }
      else { await warte(250, laufId); ok = await sprich(x.a, x.ton.a); }
      if (!ok || !RK.laeuft) return;
    }
    await warte(x.art === 'geheimnis' ? 1500 : 450, laufId);
    if (!RK.laeuft) return;
    RK.i++; rkMerken();
  }
  if (RK.i >= RK.schritte.length) { RK.i = RK.schritte.length - 1; RK.laeuft = false; rkZeichnen(); $('rkGes').textContent = T('Amen. Der Rosenkranz ist gebetet.'); RK.i = 0; rkMerken(); }
  zeigePlay($('rkPlay'), false);
}
$('rkPlay').onclick = () => {
  if (EIN.modus === 'zaehlen') { schritt(1); return; }
  if (!RK.laeuft) return rkLauf();
  if (pausiert) { weiterSprechen(); zeigePlay($('rkPlay'), true); } else { pausieren(); zeigePlay($('rkPlay'), false); }
};
function schritt(d) { const lief = RK.laeuft && EIN.modus !== 'zaehlen'; rkStopp(); RK.i = Math.max(0, Math.min(RK.schritte.length - 1, RK.i + d)); rkMerken(); rkZeichnen(); if (lief) rkLauf(); }
$('rkWeiter').onclick = () => schritt(1); $('rkZurueck').onclick = () => schritt(-1);
for (const b of $('rkModus').querySelectorAll('button')) b.onclick = () => { rkStopp(); EIN.modus = b.dataset.m; speichern(); rkZeichnen(); };
$('stimmeWahl').onchange = e => { EIN.stimme = e.target.value; speichern(); stopp(); zeichneStimmen(); };
$('stimmeProbe').onclick = () => { stopp(); const t = K.text(G, SPR, 'kreuz', ar()); sprich(t.v, 'kreuz.v'); };

// ---------- Ansicht, Tasten, Ausrichtung ----------
function ansicht() {
  stopp(); RK.laeuft = false;
  const keine = ar() === 'ohne', rk = location.hash === '#rosenkranz' && ar() === 'katholisch';
  $('keine').classList.toggle('hidden', !keine);
  $('seiteGebete').classList.toggle('hidden', keine || rk); $('seiteRk').classList.toggle('hidden', keine || !rk);
  // Die Stimmwahl steht auf beiden Ansichten
  const karte = $('stimmeWahl').closest('.card');
  if (!rk && !keine) document.querySelector('#seiteGebete .grid > div:last-child').append(karte); else $('seiteRk').querySelector('.rk > div:last-child').append(karte);
  if (keine) return;
  if (rk) { rkLaden(); rkZeichnen(); } else zeichneListe();
  scrollTo(0, 0);
}
addEventListener('hashchange', ansicht);
document.addEventListener('lumen-ausrichtung', ansicht);
addEventListener('keydown', e => {
  if (e.key !== ' ' || /INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement && document.activeElement.tagName)) return;
  e.preventDefault();
  if (!$('seiteRk').classList.contains('hidden')) { if (EIN.modus === 'zaehlen') schritt(1); else $('rkPlay').click(); } else $('gPlay').click();
});
addEventListener('pagehide', stopp);
speechSynthesis.onvoiceschanged = stimmenLaden;
zeigePlay($('gPlay'), false); zeigePlay($('rkPlay'), false); tempoZeigen(); stimmenLaden(); ansicht();
