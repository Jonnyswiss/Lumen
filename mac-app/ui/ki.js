// KI-Hilfe: Seite für Gespräch und Aufgaben. Die Arbeit macht main.js (lib/ki.js) mit dem Modell auf dem Mac.
const $ = id => document.getElementById(id);
const K = (c, a) => window.lumen.ki(c, a);
const T = s => (window.t ? window.t(s) : s);
const F = (s, ...a) => a.reduce((r, x, i) => r.split('{' + i + '}').join(String(x)), T(s));
const GB = b => (b / 1e9).toLocaleString(window.LUMEN_LOCALE || 'de-CH', { maximumFractionDigits: 1 }) + ' GB';
let stand = null, modus = 'gespraech', gewaehlt = null, verlauf = [], laufId = null, ersetzen = false, letzte = null;

function zeigen() {
  const s = stand; if (!s) return;
  const da = !!s.aktiv;
  $('vNein').classList.toggle('hidden', s.geeignet);
  $('vEin').classList.toggle('hidden', !s.geeignet || da);
  $('vArb').classList.toggle('hidden', !s.geeignet || !da || !$('vMod').classList.contains('hidden'));
  $('mBtn').classList.toggle('hidden', !da);
  $('pills').classList.toggle('hidden', !s.geeignet);
  const m = s.modelle.find(x => x.id === s.aktiv); $('mName').textContent = m ? T(m.name) : T('Modell');
  $('pNetz').textContent = T(s.web ? 'Schaut im Internet nach' : 'Ohne Internet'); $('pNetz').classList.toggle('aus', !s.web);
  if (!s.geeignet) return;
  // Modellwahl
  if (!gewaehlt) gewaehlt = s.modelle.some(x => x.id === s.empfohlen) ? s.empfohlen : 'kompakt';
  const box = $('modelle'); box.textContent = '';
  for (const x of s.modelle) {
    const b = document.createElement('button'); b.className = 'mod' + (x.id === gewaehlt ? ' on' : ''); b.type = 'button';
    const zuWenig = s.ram && s.ram < x.ram;
    const n = document.createElement('b'); n.textContent = T(x.name); if (x.id === s.empfohlen) { const e = document.createElement('span'); e.className = 'badge'; e.textContent = T('passt zu deinem Mac'); n.append(e); }
    const z1 = document.createElement('span'); z1.className = 'z'; z1.textContent = ({ kompakt: T('Schnell, für Texte, Mails und kurze Fragen'), stark: T('Klüger, gut für die meisten Fragen'), sehrstark: T('Sehr klug, für anspruchsvolle Fragen') })[x.id];
    const z2 = document.createElement('span'); z2.className = 'z'; z2.textContent = GB(x.bytes) + ' · ' + F('ab {0} GB Arbeitsspeicher', x.ram) + (x.da ? ' · ' + T('schon geladen') : '');
    b.append(n, z1, z2);
    if (zuWenig) { const w = document.createElement('span'); w.className = 'w'; w.textContent = T('Für deinen Mac zu gross'); b.append(w); b.disabled = true; }
    b.onclick = () => { gewaehlt = x.id; zeigen(); };
    box.append(b);
  }
  const g = s.modelle.find(x => x.id === gewaehlt);
  $('platz').textContent = s.frei != null && g ? F('Frei auf dem Mac: {0}', GB(s.frei)) : '';
  // Herunterladen
  const l = s.laden;
  $('dl').classList.toggle('hidden', !l); $('laden').classList.toggle('hidden', !!l); $('abbr').classList.toggle('hidden', !l);
  if (l) {
    $('dlBar').style.width = Math.round(100 * l.geladen / l.gesamt) + '%';
    $('dlT').textContent = T(l.pruefen ? 'Wird geprüft …' : 'Wird heruntergeladen …');
    const rest = l.tempo ? Math.max(1, Math.round((l.gesamt - l.geladen) / l.tempo / 60)) : null;
    $('dlInfo').textContent = F('{0} von {1}', GB(l.geladen), GB(l.gesamt)) + (rest && !l.pruefen ? ' · ' + F('noch etwa {0} Minuten', rest) : '');
  }
  // Einstellungen Modell
  $('ram').textContent = F('Dein Mac hat {0} GB Arbeitsspeicher. Geladene Modelle kannst du jederzeit löschen, um Platz zu sparen.', s.ram); $('webStd').checked = s.web;
  const ml = $('mliste'); ml.textContent = '';
  for (const x of s.modelle) {
    const r = document.createElement('div'); r.className = 'm';
    const n = document.createElement('div'); n.className = 'n'; const b = document.createElement('b'); b.textContent = T(x.name) + (x.id === s.aktiv ? ' · ' + T('in Gebrauch') : '');
    const sm = document.createElement('small'); sm.textContent = x.modell + ' · ' + GB(x.bytes) + ' · ' + F('ab {0} GB Arbeitsspeicher', x.ram); n.append(b, sm); r.append(n);
    if (x.da) {
      if (x.id !== s.aktiv) { const w = document.createElement('button'); w.className = 'sec'; w.textContent = T('Verwenden'); w.onclick = async () => { stand = await K('waehlen', x.id); zeigen(); }; r.append(w); }
      const d = document.createElement('button'); d.className = 'sec'; d.textContent = T('Löschen'); d.onclick = async () => { stand = await K('loeschen', x.id); if (!stand.aktiv) $('vMod').classList.add('hidden'); zeigen(); }; r.append(d);
    } else if (!(s.ram && s.ram < x.ram)) { const h = document.createElement('button'); h.className = 'sec'; h.textContent = T('Herunterladen'); h.disabled = !!s.laden; h.onclick = () => { gewaehlt = x.id; $('vMod').classList.add('hidden'); laden(); }; r.append(h); }
    ml.append(r);
  }
}
async function laden() {
  $('eF').textContent = '';
  const r = await K('laden', gewaehlt);
  if (r && r.fehler) { $('eF').textContent = T(r.fehler); return; }
  stand = await K('stand'); zeigen();
}
$('laden').onclick = laden;
$('abbr').onclick = () => K('abbrechen');
$('mBtn').onclick = () => { const zu = $('vMod').classList.toggle('hidden'); $('vArb').classList.toggle('hidden', !zu); };
$('modZu').onclick = () => { $('vMod').classList.add('hidden'); zeigen(); };
$('webStd').onchange = async () => { stand = await K('setzen', { web: $('webStd').checked }); $('web').checked = stand.web; zeigen(); };

// ---------- Text der KI schön darstellen (ohne fremdes HTML) ----------
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function hubsch(text, quellen) {
  const zeilen = esc(text).split('\n'); let html = '', liste = false;
  const inline = z => z.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>')
    .replace(/\[(\d)\]/g, (m, n) => quellen && quellen[n - 1] ? `<sup><a data-q="${n - 1}">[${n}]</a></sup>` : m);
  for (const z of zeilen) {
    const li = /^\s*(?:[-•*]|\d+[.)])\s+(.*)$/.exec(z);
    if (li) { if (!liste) { html += '<ul>'; liste = true; } html += '<li>' + inline(li[1]) + '</li>'; continue; }
    if (liste) { html += '</ul>'; liste = false; }
    const h = /^#{1,4}\s+(.*)$/.exec(z);
    if (h) html += '<h4>' + inline(h[1]) + '</h4>'; else if (z.trim()) html += '<p>' + inline(z) + '</p>';
  }
  if (liste) html += '</ul>';
  return html;
}

// ---------- Gespräch ----------
const vl = $('verlauf');
function leer() {
  vl.textContent = '';
  const d = document.createElement('div'); d.className = 'leer'; d.removeAttribute('translate'); d.setAttribute('translate', 'yes');
  const p = document.createElement('div'); p.textContent = T('Ich bin Lumi. Frag, was du wissen möchtest, oder lass dir bei einem Text helfen. Du kannst jederzeit nachfragen.');
  const bsp = document.createElement('div'); bsp.className = 'bsp';
  const BSP = document.documentElement.classList.contains('ar-ohne')
    ? ['Erkläre mir den Unterschied zwischen Wetter und Klima', 'Hilf mir, eine Woche besser zu planen', 'Wie schreibe ich eine gute Bewerbung?']
    : ['Warum feiern wir den Advent?', 'Wie bereite ich mich gut auf die Beichte vor?', 'Erkläre mir den Unterschied zwischen Wetter und Klima', 'Hilf mir, eine Woche besser zu planen'];
  for (const b of BSP) { const x = document.createElement('button'); x.textContent = T(b); x.onclick = () => { $('frage').value = x.textContent; senden(); }; bsp.append(x); }
  d.append(p, bsp); vl.append(d);
}
function blase(art) { const b = document.createElement('div'); b.className = 'b ' + art; vl.append(b); vl.scrollTop = vl.scrollHeight; return b; }
function laeuft(an) { $('senden').classList.toggle('hidden', an); $('stopp').classList.toggle('hidden', !an); $('los').classList.toggle('hidden', an); $('stopp2').classList.toggle('hidden', !an); $('bibLos').disabled = an; }
let aktuell = null; // { id, el, text, quellen, ziel: 'gespraech'|'aufgabe' }
function senden() {
  const text = $('frage').value.trim(); if (!text || laufId) return;
  if (vl.querySelector('.leer')) vl.textContent = '';
  blase('ich').textContent = text;
  const el = blase('ki'); const z = document.createElement('div'); z.className = 'zust'; z.setAttribute('translate', 'yes'); el.append(z);
  zustand(z, 'denkt');
  $('frage').value = ''; groesse();
  const id = 'g' + Date.now(); laufId = id; laeuft(true);
  aktuell = { id, el, z, text: '', quellen: [], ziel: 'gespraech', frage: text };
  K('fragen', { id, modus: 'gespraech', verlauf: verlauf.slice(), text, web: $('web').checked });
  verlauf.push({ rolle: 'nutzer', text });
}
function zustand(z, s) {
  z.textContent = '';
  const p = document.createElement('span'); p.className = 'punkte'; p.innerHTML = '<i></i><i></i><i></i>';
  const t = document.createElement('span'); t.textContent = T(s === 'suche' ? 'Schaut im Internet nach …' : 'Denkt nach …');
  z.append(p, t);
}
$('senden').onclick = senden;
$('frage').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); senden(); } });
const groesse = () => { const f = $('frage'); f.style.height = 'auto'; f.style.height = Math.min(180, f.scrollHeight) + 'px'; };
$('frage').addEventListener('input', groesse);
$('stopp').onclick = $('stopp2').onclick = () => { if (laufId) K('stoppen', laufId); };
$('neu').onclick = () => { if (laufId) K('stoppen', laufId); verlauf = []; laufId = null; laeuft(false); leer(); $('frage').focus(); };
vl.addEventListener('click', e => { const a = e.target.closest('a[data-q]'); const b = e.target.closest('.b.ki'); if (a && b && b._quellen) K('link', b._quellen[+a.dataset.q].url); });

function krisenBox() {
  const k = document.createElement('div'); k.className = 'krise'; k.setAttribute('translate', 'yes');
  k.textContent = T('Du musst das nicht allein tragen. Die Dargebotene Hand ist Tag und Nacht da: Telefon 143. In Lebensgefahr: 144 oder 112. Sprich auch mit deiner Vertrauensperson.');
  return k;
}
function aktionen(el, text) {
  const a = document.createElement('div'); a.className = 'aktion'; a.setAttribute('translate', 'yes');
  const k = document.createElement('button'); k.textContent = T('Kopieren'); k.onclick = async () => { await K('kopieren', text); k.textContent = T('Kopiert'); setTimeout(() => { k.textContent = T('Kopieren'); }, 1500); };
  const n = document.createElement('button'); n.textContent = T('In Notizen'); n.onclick = async () => { await K('notiz', text); n.textContent = T('In Notizen gespeichert'); n.disabled = true; };
  a.append(k, n); el.append(a);
}

window.lumen.on('ki', m => {
  if (m.typ === 'download') {
    if (m.stand || !stand) { stand = m.stand || stand; zeigen(); start(); if (m.fehler) $('eF').textContent = T(m.fehler); return; }
    stand.laden = { id: m.id, geladen: m.geladen, gesamt: m.gesamt, tempo: m.tempo, pruefen: m.pruefen }; zeigen(); return;
  }
  const a = aktuell; if (!a || m.id !== a.id) return;
  if (m.typ === 'status') { if (a.ziel === 'gespraech') zustand(a.z, m.status); else $('ausH').textContent = T(m.status === 'suche' ? 'Schaut im Internet nach …' : 'Denkt nach …'); return; }
  if (m.typ === 'quellen') { a.quellen = m.quellen || []; return; }
  if (m.typ === 'stueck') {
    a.text += m.text;
    if (a.ziel === 'gespraech') { if (a.z) { a.z.remove(); a.z = null; } a.el.innerHTML = hubsch(a.text, a.quellen) + '<span class="cursor"></span>'; vl.scrollTop = vl.scrollHeight; }
    else { $('aus').textContent = a.text; $('ausH').textContent = ''; }
    return;
  }
  if (m.typ === 'fertig' || m.typ === 'fehler') {
    laufId = null; laeuft(false); aktuell = null;
    const text = m.typ === 'fehler' ? '' : (m.text || a.text || '').trim();
    if (a.ziel === 'gespraech') {
      a.el.textContent = '';
      if (m.krise) a.el.append(krisenBox());
      if (m.typ === 'fehler') { const f = document.createElement('div'); f.className = 'fehler'; f.textContent = T(m.fehler || 'Das hat nicht geklappt.'); a.el.append(f); verlauf.pop(); return; }
      const c = document.createElement('div'); c.innerHTML = hubsch(text || T('(abgebrochen)'), m.quellen); a.el.append(c); a.el._quellen = m.quellen;
      if (m.quellen && m.quellen.length) {
        const q = document.createElement('div'); q.className = 'quellen';
        m.quellen.forEach((x, i) => { const b = document.createElement('button'); b.textContent = '[' + (i + 1) + '] ' + x.domain; b.title = x.titel; b.onclick = () => K('link', x.url); q.append(b); });
        a.el.append(q);
      }
      if (text && !m.gefiltert) { aktionen(a.el, text); verlauf.push({ rolle: 'ki', text }); }
      else verlauf.pop();
      vl.scrollTop = vl.scrollHeight;
    } else {
      $('aus').textContent = m.typ === 'fehler' ? '' : (text || T('(abgebrochen)'));
      $('ausH').textContent = m.typ === 'fehler' ? T(m.fehler || 'Das hat nicht geklappt.') : (m.gefiltert ? '' : T('KI-Ergebnis, kann Fehler enthalten. Bitte prüfen.'));
      $('ausK').classList.toggle('hidden', !text || m.gefiltert); letzte = text;
    }
  }
});

// ---------- Aufgaben ----------
function modusSetzen(m) {
  modus = m;
  for (const c of document.querySelectorAll('.chip')) c.classList.toggle('on', c.dataset.m === m);
  $('gGespraech').classList.toggle('hidden', m !== 'gespraech'); $('gAufgabe').classList.toggle('hidden', m === 'gespraech');
  $('optVerb').classList.toggle('hidden', m !== 'verbessern'); $('optZus').classList.toggle('hidden', m !== 'zusammenfassen'); $('optUeb').classList.toggle('hidden', m !== 'uebersetzen'); $('optBib').classList.toggle('hidden', m !== 'bibel');
  $('feldEin').classList.toggle('hidden', m === 'bibel'); $('feldAus').style.gridColumn = m === 'bibel' ? '1 / -1' : '';
  $('ausT').textContent = T(({ verbessern: 'Verbessert', zusammenfassen: 'Zusammenfassung', uebersetzen: 'Übersetzung', bibel: 'Erklärung' })[m] || 'Ergebnis');
  $('ers').classList.toggle('hidden', !ersetzen || !['verbessern', 'uebersetzen'].includes(m));
  if (m === 'gespraech') $('frage').focus(); else if (m === 'bibel') $('stelle').focus(); else $('ein').focus();
}
for (const c of document.querySelectorAll('.chip')) c.onclick = () => { if (!laufId) modusSetzen(c.dataset.m); };
function aufgabe() {
  if (laufId) return;
  const text = modus === 'bibel' ? $('stelle').value.trim() : $('ein').value.trim(); if (!text) return;
  const optionen = { ton: $('ton').value, laenge: $('laenge').value, ziel: $('ziel').value };
  const id = 'a' + Date.now(); laufId = id; laeuft(true);
  $('aus').textContent = ''; $('ausK').classList.add('hidden'); $('ausH').textContent = T('Denkt nach …');
  aktuell = { id, text: '', quellen: [], ziel: 'aufgabe' };
  K('fragen', { id, modus, text, optionen });
}
$('los').onclick = aufgabe; $('bibLos').onclick = aufgabe; $('nochmal').onclick = aufgabe;
$('stelle').addEventListener('keydown', e => { if (e.key === 'Enter') aufgabe(); });
$('ein').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) aufgabe(); });
['ton', 'laenge', 'ziel'].forEach(i => { $(i).onchange = () => { if ($('ein').value.trim() && letzte != null) aufgabe(); }; });
$('kop').onclick = async () => { if (!letzte) return; await K('kopieren', letzte); $('kop').textContent = T('Kopiert'); setTimeout(() => { $('kop').textContent = T('Kopieren'); }, 1500); };
$('notiz').onclick = async () => { if (!letzte) return; await K('notiz', letzte); $('notiz').textContent = T('In Notizen gespeichert'); setTimeout(() => { $('notiz').textContent = T('In Notizen'); }, 2000); };
$('ers').onclick = async () => { if (!letzte) return; const r = await K('ersetzen', letzte); if (r && r.kopiert) $('ausH').textContent = T('Der Text ist kopiert. Setze ihn mit ⌘V ein.'); };

const ZIELE = { de: 'Deutsch', fr: 'Französisch', it: 'Italienisch', en: 'Englisch', es: 'Spanisch', pt: 'Portugiesisch', nl: 'Niederländisch', pl: 'Polnisch', hr: 'Kroatisch', uk: 'Ukrainisch', la: 'Latein' };
for (const [k, n] of Object.entries(ZIELE)) { const o = document.createElement('option'); o.value = k; o.textContent = T(n); $('ziel').append(o); }

let gestartet = false;
function start() {
  if (gestartet || !stand || !stand.aktiv) return; gestartet = true;
  $('web').checked = stand.web; leer();
  const q = window.__kiQ; window.__kiQ = null;
  if (q && q.text) {
    ersetzen = !!q.ersetzen;
    if (q.modus === 'gespraech') { modusSetzen('gespraech'); $('frage').value = q.text; senden(); }
    else {
      modusSetzen(['verbessern', 'zusammenfassen', 'uebersetzen', 'bibel'].includes(q.modus) ? q.modus : 'verbessern');
      const o = q.optionen || {};
      if (o.ton) $('ton').value = o.ton; if (o.laenge) $('laenge').value = o.laenge;
      $('ziel').value = o.ziel || (q.modus === 'uebersetzen' && (window.LUMEN_LANG || 'de') === 'de' ? 'en' : (window.LUMEN_LANG || 'de'));
      if (q.modus === 'bibel') $('stelle').value = q.text; else $('ein').value = q.text;
      if (q.modus !== 'uebersetzen' || o.ziel) aufgabe();
    }
  } else modusSetzen('gespraech');
}
K('start').then(r => { stand = r.stand; window.__kiQ = r.q; zeigen(); start(); });
