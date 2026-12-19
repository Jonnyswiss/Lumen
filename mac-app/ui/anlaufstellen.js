// Anlaufstellen: Verzeichnis echter Hilfsangebote (Daten in anlaufstellen-daten.js, fest eingebaut).
// Anrufen über tel: (iPhone oder FaceTime), Webseiten im Lumen-Browser. Lumen sendet dabei nichts.
'use strict';
const $ = id => document.getElementById(id);
const D = window.LUMEN_ANLAUF;
const T = s => (window.t ? window.t(s) : s);
const L = window.LUMEN_LANG || 'de';
const A = (cmd, arg) => window.lumen && window.lumen.anlauf ? window.lumen.anlauf(cmd, arg) : null;
const ICON = {
  tel: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  mail: '<path d="M4 6h16v12H4z"/><path d="m4 7 8 6 8-6"/>',
  web: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z"/>',
  chat: '<path d="M5 5h14v10H9l-4 4z"/>',
  krise: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  seelsorge: '<path d="M12 3v18M7 8h10"/>',
  porno: '<path d="M4 20c4-1 6-4 8-8s4-7 8-8"/><path d="M14 4h6v6"/>',
  sucht: '<path d="M12 21a8 8 0 1 1 0-16 8 8 0 0 1 0 16z"/><path d="M12 9v4l2.5 2"/>',
  gruppen: '<circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M3 19c.6-3 2.6-5 5-5s4.4 2 5 5M11 19c.6-3 2.6-5 5-5s4.4 2 5 5"/>',
  psyche: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  jung: '<path d="M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.5-.8z"/>',
  familie: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
  gewalt: '<path d="M12 3 5 6v6c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6z"/>'
};
// Ermutigung je Thema: kurzer Untertitel für die Kachel und ein Satz über dem Abschnitt
const MUT = {
  krise: ['Reden, wenn es schwer ist', 'Du störst niemanden. Genau dafür sind sie da, Tag und Nacht.'],
  seelsorge: ['Glaube, Beichte, Begleitung', 'Bei Gott ist kein Fall hoffnungslos. Ein Gespräch kann der Anfang sein.'],
  porno: ['Wege in die Freiheit', 'Freiheit ist möglich. Viele sind diesen Weg schon gegangen, und keiner musste ihn allein gehen.'],
  sucht: ['Beratung ohne Urteil', 'Abhängigkeit ist keine Schwäche des Charakters. Man kann aussteigen, Schritt für Schritt.'],
  gruppen: ['Mit anderen unterwegs', 'In einer Gruppe merkst du schnell: Du bist nicht der Einzige.'],
  psyche: ['Fachleute, die verstehen', 'Hilfe für die Seele zu suchen, ist so normal wie zum Arzt zu gehen.'],
  jung: ['Für junge Menschen', 'Egal, worum es geht: Du darfst fragen.'],
  familie: ['Für Eltern und Paare', 'Gemeinsam findet sich oft ein Weg, den man allein nicht sieht.'],
  gewalt: ['Schutz und Hilfe', 'Was dir passiert ist, ist nicht deine Schuld.']
};
const BILDER = ['wald-fruehlingsweg', 'himmel-sonnenaufgang', 'himmel-baum-am-weg-bei-sonnenaufgang', 'berge-schneeberge-bei-sonnenaufgang', 'himmel-weizenfeld-im-abendlicht'];
const ico = n => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;
const TAGS = { gratis: ['gratis', 'g'], anonym: ['anonym', 'g'], '24h': ['rund um die Uhr', 'g'], christlich: ['christlich', 'c'], online: ['online', ''], englisch: ['auf Englisch', ''] };
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const fuerSprache = o => !o ? null : typeof o === 'string' ? o : (o[L] || o.de || o.en || o.fr || o.it || null);
const datum = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString(window.LUMEN_LOCALE || 'de-CH', { day: 'numeric', month: 'long', year: 'numeric' }); };

// Online-Angebote mit «ueberall» erscheinen in jedem Land (z. B. deutsche Programme, die man auch aus der Schweiz besucht)
const hier = x => x.land === land || (!!x.ueberall && land !== 'online');
let land = (() => { try { const l = localStorage.getItem('lumenAnlaufLand'); if (D.laender.some(x => x.id === l)) return l; } catch {} return 'ch'; })();
let gruppe = '', such = '';

function anrufen(nr) { A('anrufen', nr); }
function oeffnen(url) { if (url) A('oeffnen', url); }

function knopf(icon, text, fn, sec) {
  const b = el('button', sec ? 'sec' : ''); b.innerHTML = ico(icon); b.append(document.createTextNode(text)); b.onclick = fn; return b;
}

function sofort() {
  const box = $('sofort'); box.innerHTML = '';
  const liste = D.notfall[land] || [{ tel: '112', titel: 'Euronotruf', s: 'In ganz Europa, Lebensgefahr', rot: true }];
  for (const n of liste) {
    const b = el('button', 'sos' + (n.rot ? ' rot' : '')); b.setAttribute('role', 'listitem');
    const rund = el('div', 'rund'); rund.innerHTML = ico('tel');
    const tx = el('div');
    tx.append(el('div', 'nr' + (n.tel.length > 6 ? ' lang' : ''), n.tel), el('div', 't', T(n.titel)), el('div', 's', T(n.s)));
    b.append(rund, tx);
    b.setAttribute('aria-label', T(n.tel + ' anrufen') + ': ' + T(n.titel));
    b.onclick = () => anrufen(n.tel);
    box.append(b);
  }
  $('hinweis').textContent = land === 'online' ? T('Im Notfall gilt in ganz Europa die Nummer 112.') : land === 'ch' ? T('Im Ausland wählst du in ganz Europa 112.') : '';
  $('hinweis').classList.toggle('hidden', !$('hinweis').textContent);
}

function passt(x) {
  if (!hier(x)) return false;
  if (gruppe && x.gruppe !== gruppe) return false;
  if (!such) return true;
  const g = D.gruppen.find(y => y.id === x.gruppe);
  const t = [x.name, T(x.name), x.text, T(x.text), g ? T(g.name) : '', x.tel || '', (x.tags || []).map(k => T((TAGS[k] || [k])[0])).join(' ')].join(' ').toLowerCase();
  return such.split(/\s+/).every(w => t.includes(w));
}

function chips() {
  const box = $('chips'); box.innerHTML = '';
  const da = new Set(D.stellen.filter(hier).map(x => x.gruppe));
  if (gruppe && !da.has(gruppe)) gruppe = '';
  const mk = (id, name, unter) => {
    const b = el('button', 'thema' + (gruppe === id ? ' an' : '')); b.setAttribute('aria-pressed', String(gruppe === id));
    const k = el('span', 'k f-' + (id || 'seelsorge')); k.innerHTML = ico(id || 'psyche');
    b.append(k, el('b', '', T(name)), el('small', '', T(unter)));
    b.onclick = () => { gruppe = gruppe === id ? '' : id; zeichne(); }; box.append(b);
  };
  mk('', 'Alles zeigen', 'Alle Stellen in deinem Land');
  for (const g of D.gruppen) if (da.has(g.id)) mk(g.id, g.name, (MUT[g.id] || [''])[0]);
}

function karte(x) {
  const c = el('div', 'st');
  const l = c;
  l.append(el('h3', '', T(x.name)), el('p', '', T(x.text)));
  const pills = el('div', 'pills');
  for (const k of x.tags || []) { const [n, cls] = TAGS[k] || [k, '']; pills.append(el('span', 'pill ' + cls, T(n))); }
  if (x.sprachen) pills.append(el('span', 'pill', x.sprachen));
  if (pills.children.length) l.append(pills);
  const kn = el('div', 'kn');
  if (x.tel) kn.append(knopf('tel', x.tel, () => anrufen(x.tel)));
  const chat = fuerSprache(x.chat), mail = fuerSprache(x.mail), web = fuerSprache(x.web);
  if (chat) kn.append(knopf('chat', T('Chat'), () => oeffnen(chat), !!x.tel));
  if (mail) kn.append(knopf('mail', T(x.mailText || 'Mail schreiben'), () => oeffnen(mail), !!(x.tel || chat)));
  if (web) kn.append(knopf('web', T(x.webText || 'Webseite'), () => oeffnen(web), kn.children.length > 0));
  const q = el('div', 'quelle', T('Quelle: ' + x.quelle) + ' · ' + T('geprüft am ' + datum(D.geprueft)));
  c.append(kn, q);
  return c;
}

function zeichne() {
  chips();
  const box = $('liste'); box.innerHTML = '';
  const treffer = D.stellen.filter(passt);
  if (!treffer.length) { box.append(el('div', 'leer', T('Nichts gefunden. Versuch ein anderes Wort oder wähle «Alle».'))); return; }
  for (const g of D.gruppen) {
    const L2 = treffer.filter(x => x.gruppe === g.id); if (!L2.length) continue;
    const sec = el('section', 'grp');
    const gk = el('div', 'gk'), k = el('span', 'k f-' + g.id); k.innerHTML = ico(g.id);
    gk.append(k, el('h2', '', T(g.name))); sec.append(gk);
    if (MUT[g.id]) sec.append(el('p', 'mutsatz', T(MUT[g.id][1])));
    const ks = el('div', 'karten'); for (const x of L2) ks.append(karte(x)); sec.append(ks);
    box.append(sec);
  }
}

function start() {
  const tag = Math.floor(Date.now() / 864e5);
  $('held').style.backgroundImage = `url("bilder/${BILDER[tag % BILDER.length]}.jpg")`;
  if (window.lumenStelle) $('stelle').textContent = window.lumenStelle('Mt 11,28');
  const s = $('land');
  for (const l of D.laender) s.append(new Option(T(l.name), l.id));
  s.value = land;
  s.onchange = () => { land = s.value; try { localStorage.setItem('lumenAnlaufLand', land); } catch {} gruppe = ''; sofort(); zeichne(); };
  $('such').oninput = () => { such = $('such').value.trim().toLowerCase(); zeichne(); };
  $('fuss').textContent = T('Lumen schickt nichts davon irgendwohin. Die Liste ist fest in Lumen eingebaut und wird mit jedem Update nachgeführt. Stimmt eine Angabe nicht mehr? Schreib an kontakt.lumen@icloud.com.');
  const q = new URLSearchParams(location.search).get('gruppe'); if (q && D.gruppen.some(g => g.id === q)) gruppe = q;
  sofort(); zeichne();
}
start();
