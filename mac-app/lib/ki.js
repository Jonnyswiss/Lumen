// KI-Hilfe von Lumen (ab 1.98): ein eigenes KI-Modell, das ganz auf dem Mac läuft (llama.cpp mit Metal, Apple-Chip).
// - Das Modell ist nicht in der App. Wer die KI-Hilfe einschaltet, lädt es einmal von Hugging Face (feste Version, Prüfsumme).
// - Die Rechenarbeit läuft in einem eigenen Prozess (ki-motor/motor.mjs), der nach 10 Minuten Ruhe wieder beendet wird.
// - Eingaben und Antworten laufen durch den Lumen-Textfilter. Auf Wunsch schaut die KI im Internet nach (DuckDuckGo, sonst
//   Wikipedia); auch diese Seiten prüft der Filter, bevor die KI sie liest.
// - Haltung: neutral im Ton, Massstab katholisch, kein Therapeut (siehe systemText).
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');

// Alle drei: Apache-2.0. Grösse in Bytes, sha256 von Hugging Face (lfs). ram: empfohlen ab so viel Arbeitsspeicher (GB).
const MODELLE = {
  kompakt: { name: 'Kompakt', modell: 'Qwen3 4B Instruct', repo: 'unsloth/Qwen3-4B-Instruct-2507-GGUF', rev: 'a06e946bb6b655725eafa393f4a9745d460374c9',
    datei: 'Qwen3-4B-Instruct-2507-Q4_K_M.gguf', bytes: 2497281120, sha256: '3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597', ram: 8, kontext: 8192 },
  stark: { name: 'Stark', modell: 'Qwen3 8B', repo: 'Qwen/Qwen3-8B-GGUF', rev: '7c41481f57cb95916b40956ab2f0b139b296d974',
    datei: 'Qwen3-8B-Q4_K_M.gguf', bytes: 5027783488, sha256: 'd98cdcbd03e17ce47681435b5150e34c1417f50b5c0019dd560e4882c5745785', ram: 16, kontext: 12288 },
  sehrstark: { name: 'Sehr stark', modell: 'Qwen3 30B-A3B Instruct', repo: 'unsloth/Qwen3-30B-A3B-Instruct-2507-GGUF', rev: 'eea7b2be5805a5f151f8847ede8e5f9a9284bf77',
    datei: 'Qwen3-30B-A3B-Instruct-2507-Q4_K_M.gguf', bytes: 18556686752, sha256: '6c997b8af17debdfb01d890214400ccbab00db6acc0ba8da5de1cc906c4774d0', ram: 32, kontext: 16384 }
};
const modellUrl = m => `https://huggingface.co/${m.repo}/resolve/${m.rev}/${m.datei}`;
const ramGB = () => Math.round(os.totalmem() / 1073741824);
function empfohlen(ram = ramGB()) { return ram >= 32 ? 'sehrstark' : ram >= 16 ? 'stark' : 'kompakt'; }

const SPRACHEN = { de: 'Deutsch', fr: 'Französisch', it: 'Italienisch', en: 'Englisch' };
const ZIELE = { de: 'Deutsch', fr: 'Französisch', it: 'Italienisch', en: 'Englisch', es: 'Spanisch', pt: 'Portugiesisch', nl: 'Niederländisch', pl: 'Polnisch', hr: 'Kroatisch', uk: 'Ukrainisch', la: 'Latein' };
const TOENE = { freundlich: 'freundlich und klar', foermlich: 'höflich und förmlich (Sie-Form)', locker: 'locker und persönlich', kuerzer: 'deutlich kürzer, aber vollständig' };
const LAENGEN = { kurz: 'in zwei bis drei Sätzen', punkte: 'in höchstens fünf kurzen Stichpunkten (je eine Zeile mit «- »)', lang: 'ausführlich, mit kurzen Zwischentiteln' };

// ---------- Haltung der KI ----------
function systemText({ sprache = 'de', ausrichtung = 'katholisch', jetzt = new Date() } = {}) {
  const datum = jetzt.toLocaleDateString('de-CH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return [
    'Du heisst Lumi und bist die KI-Hilfe in Lumen, einer App für sicheres Surfen, einen guten Alltag und ein Leben aus dem Glauben. Du läufst ganz auf dem Gerät der Person; nichts verlässt das Gerät.',
    'So antwortest du:',
    '- Sachlich, freundlich und neutral im Ton. Du predigst nicht und moralisierst nicht ungefragt.',
    '- Dein Massstab in Fragen von Glauben, Moral und Lebensführung ist die Lehre der katholischen Kirche (Katechismus der Katholischen Kirche). Gib sie korrekt und respektvoll wieder. Wenn nach anderen Sichtweisen gefragt wird, erkläre sie fair, sag aber klar, was die Kirche lehrt.',
    ausrichtung === 'ohne' ? '- Die Person hat Lumen ohne religiöse Inhalte eingestellt: Bring Glaubensthemen nur ein, wenn sie danach fragt.' : '',
    '- Du schreibst nichts Anzügliches, Sexuelles oder Unanständiges, auch nicht angedeutet, keine Liebesszenen mit Körperlichkeit, keine Gewaltverherrlichung und keine Anleitungen zu Gefährlichem oder Unrechtem. Lehne solche Bitten kurz und freundlich ab und biete etwas Gutes an.',
    '- Du bist eine Hilfe für Wissen, Texte, Lernen und Alltag. Du bist kein Therapeut, kein Seelsorger und kein Ersatz für Freunde. Wenn jemand von schwerer seelischer Not, Sucht, Selbstverletzung oder einer Krise erzählt, antworte kurz und warm, führe kein Therapiegespräch und verweise auf echte Menschen: die Vertrauensperson, einen Priester, eine Ärztin oder einen Arzt, Die Dargebotene Hand (Telefon 143), in Lebensgefahr 144 oder 112.',
    '- Wenn du etwas nicht sicher weisst, sag es offen. Erfinde keine Bibelstellen, Zitate, Quellen, Zahlen oder Links.',
    `- Antworte auf ${SPRACHEN[sprache] || 'Deutsch'}, ausser die Person schreibt in einer anderen Sprache oder wünscht eine andere. Schweizer Rechtschreibung mit ss statt ß, wenn du Deutsch schreibst.`,
    '- Fasse dich so kurz, wie es die Frage erlaubt. Einfache Formatierung: Absätze und Aufzählungen mit «- ». Keine Tabellen, kein HTML.',
    `Heute ist ${datum}.`
  ].filter(Boolean).join('\n');
}

// ---------- Aufgaben → Anweisung an das Modell ----------
// modus: gespraech | verbessern | zusammenfassen | uebersetzen | bibel
function aufgabeText(modus, text, o = {}) {
  const t = String(text || '').trim();
  const block = x => '"""\n' + x + '\n"""';
  if (modus === 'verbessern') return `Verbessere den folgenden Text: Rechtschreibung, Grammatik, Satzbau und Stil. Er soll ${TOENE[o.ton] || TOENE.freundlich} klingen. Behalte die Sprache, den Sinn und die Anrede bei. Gib nur den verbesserten Text aus, ohne Einleitung und ohne Erklärung.\n\n${block(t)}`;
  if (modus === 'zusammenfassen') return `Fasse den folgenden Text ${LAENGEN[o.laenge] || LAENGEN.punkte} zusammen. Halte dich an das, was im Text steht, und füge nichts hinzu.\n\n${block(t)}`;
  if (modus === 'uebersetzen') return `Übersetze den folgenden Text ins ${ZIELE[o.ziel] || 'Deutsch'}. Gib nur die Übersetzung aus, natürlich formuliert, ohne Erklärung.\n\n${block(t)}`;
  if (modus === 'bibel') {
    const wort = o.bibelText ? `\n\nWortlaut (${o.bibelQuelle || 'Bibel'}):\n${block(o.bibelText)}` : '';
    return `Erkläre die Bibelstelle «${t}» verständlich und nach katholischer Auslegung: 1. Zusammenhang (wer, wann, warum), 2. was die Stelle bedeutet, 3. was sie heute für das eigene Leben sagen kann. Halte dich an den Wortlaut, wenn er mitgegeben ist, und erfinde keine Verse.${wort}`;
  }
  return t;
}

function quellenText(quellen) {
  if (!quellen || !quellen.length) return '';
  return '\n\nAktuelle Auszüge aus dem Internet zu dieser Frage (von Lumen gefiltert). Nutze sie, wenn sie passen, und gib die Quelle mit [1], [2] … an. Passen sie nicht, sag das und antworte mit deinem Wissen.\n'
    + quellen.map((q, i) => `[${i + 1}] ${q.titel} (${q.domain})\n${q.text}`).join('\n\n');
}

// Braucht die Frage das Internet? Nur bei Fragen nach Fakten, Aktuellem, Personen, Zahlen oder Daten.
// Für Gespräch, Rat, Erklärungen allgemeiner Art und Texte antwortet Lumi sofort aus dem eigenen Wissen (viel schneller).
const NETZ = /(\b(aktuell\w*|heute|gestern|morgen|neueste\w*|news|nachrichten|preis\w*|kostet|wetter|öffnungszeit\w*|fahrplan|resultat\w*|ergebnis\w*|gewonnen|gewählt|wahl(en)?|gestorben|wer (ist|war|hat|wurde)|wo (ist|liegt|gibt)|wann|wie (viele|viel|hoch|alt|lange|weit|gross)|wieviel\w*|einwohner|adresse|telefonnummer|internet|online|im netz|google|such\w*|quelle\w*|link\w*|actuel\w*|aujourd'hui|prix|qui (est|était)|quand|combien|où (est|se trouve)|oggi|attual\w*|prezz\w*|chi (è|era)|quando|quant[oi]|dove|latest|current|today|price|who (is|was)|when|how (many|much|old|long|far)|where (is|are))(?!\w)|\b(19|20)\d\d\b)/i;
const brauchtNetz = t => NETZ.test(String(t || ''));

// Grobe Erkennung einer Krise: dann zeigt Lumen zusätzlich Hilfe-Nummern (die KI ersetzt keine Menschen)
const KRISE = /\b(suizid|selbstmord|umbringen|nicht mehr leben|mich töten|mich toeten|ritzen|selbstverletz|suicide|kill myself|suicid|me tuer|uccidermi|togliermi la vita)/i;
const istKrise = t => KRISE.test(String(t || ''));

// ---------- Internet: suchen und Seiten lesen ----------
const entities = s => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;|&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (m, n) => { try { return String.fromCodePoint(+n); } catch { return ''; } }).replace(/&#x([0-9a-f]+);/gi, (m, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch { return ''; } });
const ohneTags = s => entities(String(s || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

function ddgErgebnisse(html) {
  const out = [];
  const re = /<a[^>]+class="[^"]*result__a[^"]*"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>([\s\S]*?)(?=<a[^>]+class="[^"]*result__a|$)/g;
  let m;
  while ((m = re.exec(html)) && out.length < 10) {
    let url = entities(m[1]);
    const u = /[?&]uddg=([^&]+)/.exec(url); if (u) { try { url = decodeURIComponent(u[1]); } catch {} }
    if (url.startsWith('//')) url = 'https:' + url;
    if (!/^https?:\/\//.test(url) || /duckduckgo\.com\/(y\.js|l\/)|[?&]ad_domain=/.test(url)) continue;
    const sn = /class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>/.exec(m[3]);
    out.push({ url, titel: ohneTags(m[2]).slice(0, 160), snippet: sn ? ohneTags(sn[1]).slice(0, 400) : '' });
  }
  return out;
}

function seitenText(html) {
  let h = String(html || '').replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|nav|header|footer|aside|form|iframe|button|select)\b[\s\S]*?<\/\1>/gi, ' ');
  const teil = /<article\b[\s\S]*?<\/article>/i.exec(h) || /<main\b[\s\S]*?<\/main>/i.exec(h);
  if (teil && ohneTags(teil[0]).length > 400) h = teil[0];
  else { const b = /<body\b[\s\S]*<\/body>/i.exec(h); if (b) h = b[0]; }
  h = h.replace(/<\/(p|div|li|h[1-6]|tr|section|br)>|<br\s*\/?>/gi, '\n');
  return entities(h.replace(/<[^>]+>/g, ' ')).split('\n').map(z => z.replace(/\s+/g, ' ').trim()).filter(z => z.length > 30).join('\n').slice(0, 20000);
}

// ---------- Hauptteil ----------
function erstellen({ app, net, utilityProcess, textfilter, urlOk, sprache, ausrichtung, motorDir }) {
  const dir = () => path.join(app.getPath('userData'), 'ki-modelle');
  const stFile = () => path.join(app.getPath('userData'), 'ki.json');
  let st = null;
  const laden = () => { if (!st) { try { st = JSON.parse(fs.readFileSync(stFile(), 'utf8')) || {}; } catch { st = {}; } } return st; };
  const speichern = () => { try { fs.writeFileSync(stFile(), JSON.stringify(st)); } catch {} };
  const pfad = id => path.join(dir(), MODELLE[id].datei);
  const vorhanden = id => { try { return fs.statSync(pfad(id)).size === MODELLE[id].bytes && (laden().geprueft || {})[id] === MODELLE[id].sha256; } catch { return false; } };
  const motorDa = () => fs.existsSync(path.join(motorDir, 'node_modules', 'node-llama-cpp', 'package.json'));
  const geeignet = () => (process.platform === 'darwin' && process.arch === 'arm64' && motorDa()) || (!!process.env.LUMEN_KI_TEST && motorDa());
  const aktiv = () => { const s = laden(); return s.modell && MODELLE[s.modell] && vorhanden(s.modell) ? s.modell : (Object.keys(MODELLE).find(vorhanden) || null); };

  function stand() {
    let frei = null; try { const f = fs.statfsSync(fs.existsSync(dir()) ? dir() : app.getPath('userData')); frei = f.bavail * f.bsize; } catch {}
    return {
      geeignet: geeignet(), apple: process.platform === 'darwin' && process.arch === 'arm64', ram: ramGB(), frei, empfohlen: empfohlen(),
      aktiv: aktiv(), web: laden().web !== false,
      modelle: Object.entries(MODELLE).map(([id, m]) => ({ id, name: m.name, modell: m.modell, bytes: m.bytes, ram: m.ram, da: vorhanden(id) })),
      laden: dl ? { id: dl.id, geladen: dl.geladen, gesamt: MODELLE[dl.id].bytes, tempo: dl.tempo, pruefen: dl.pruefen } : null
    };
  }

  // ----- Herunterladen (mit Fortsetzen nach Abbruch) -----
  let dl = null; const hoerer = new Set();
  const melden = m => { for (const f of hoerer) { try { f(m); } catch {} } };
  async function herunterladen(id) {
    const m = MODELLE[id]; if (!m || dl) return { fehler: dl ? 'Es wird schon ein Modell geladen.' : 'Unbekanntes Modell.' };
    if (!geeignet()) return { fehler: 'Lumi braucht einen Mac mit Apple-Chip (M1 oder neuer).' };
    fs.mkdirSync(dir(), { recursive: true });
    const ziel = pfad(id), teil = ziel + '.teil';
    let schon = 0; try { schon = fs.statSync(teil).size; } catch {}
    try { const f = fs.statfsSync(dir()); if (f.bavail * f.bsize < m.bytes - schon + 1e9) return { fehler: 'Auf dem Mac ist zu wenig Platz frei. Nötig sind etwa ' + Math.ceil((m.bytes - schon) / 1e9 + 1) + ' GB.' }; } catch {}
    const ac = new AbortController();
    dl = { id, geladen: schon, tempo: 0, ac, pruefen: false };
    (async () => {
      try {
        const r = await net.fetch(modellUrl(m), { headers: schon ? { Range: 'bytes=' + schon + '-' } : {}, signal: ac.signal, cache: 'no-store' });
        if (r.status === 200 && schon) { schon = 0; dl.geladen = 0; }
        else if (!(r.ok || r.status === 206)) throw new Error('HTTP ' + r.status);
        const out = fs.createWriteStream(teil, { flags: schon ? 'a' : 'w' });
        const reader = r.body.getReader();
        let t0 = Date.now(), b0 = dl.geladen, zuletzt = 0;
        for (;;) {
          const { done, value } = await reader.read(); if (done) break;
          if (!out.write(Buffer.from(value))) await new Promise(res => out.once('drain', res));
          dl.geladen += value.length;
          const jetzt = Date.now();
          if (jetzt - t0 > 2000) { dl.tempo = Math.round((dl.geladen - b0) / ((jetzt - t0) / 1000)); t0 = jetzt; b0 = dl.geladen; }
          if (jetzt - zuletzt > 500) { zuletzt = jetzt; melden({ typ: 'laden', ...stand().laden }); }
        }
        await new Promise((res, rej) => out.end(e => e ? rej(e) : res()));
        if (fs.statSync(teil).size !== m.bytes) throw new Error('Die Datei ist unvollständig. Bitte nochmals versuchen, Lumen setzt dort fort, wo es aufgehört hat.');
        dl.pruefen = true; melden({ typ: 'laden', ...stand().laden });
        const h = crypto.createHash('sha256');
        await new Promise((res, rej) => fs.createReadStream(teil, { highWaterMark: 8 << 20 }).on('data', d => h.update(d)).on('end', res).on('error', rej));
        if (h.digest('hex') !== m.sha256) { fs.rmSync(teil, { force: true }); throw new Error('Die Prüfsumme stimmt nicht. Die Datei wurde verworfen, bitte nochmals laden.'); }
        fs.renameSync(teil, ziel);
        const s = laden(); (s.geprueft ||= {})[id] = m.sha256; s.modell = id; speichern();
        dl = null; melden({ typ: 'fertig', stand: stand() });
      } catch (e) {
        const abbruch = ac.signal.aborted; dl = null;
        melden({ typ: 'fehler', abbruch, fehler: abbruch ? '' : (/HTTP|fetch|net::/i.test(String(e && e.message)) ? 'Das Herunterladen wurde unterbrochen. Prüfe die Internetverbindung und versuche es nochmals. Lumen setzt dort fort, wo es aufgehört hat.' : String((e && e.message) || e)), stand: stand() });
      }
    })();
    return { ok: true };
  }
  function abbrechen() { if (dl) dl.ac.abort(); return true; }
  async function loeschen(id) {
    if (!MODELLE[id]) return false;
    if (motorModell === id) beenden();
    for (const f of [pfad(id), pfad(id) + '.teil']) fs.rmSync(f, { force: true });
    const s = laden(); if (s.geprueft) delete s.geprueft[id]; if (s.modell === id) s.modell = Object.keys(MODELLE).find(vorhanden) || null; speichern();
    return stand();
  }
  function waehlen(id) { if (!MODELLE[id] || !vorhanden(id)) return false; laden().modell = id; speichern(); return stand(); }
  function setzen(o) { const s = laden(); if (o && 'web' in o) s.web = !!o.web; speichern(); return stand(); }

  // ----- Motor (eigener Prozess) -----
  let motor = null, motorModell = null, ruheT = null, nr = 0; const offen = new Map();
  function beenden() { clearTimeout(ruheT); if (motor) { try { motor.kill(); } catch {} } motor = null; motorModell = null; for (const [, o] of offen) o.fertig({ fehler: 'Die KI wurde beendet.' }); offen.clear(); }
  function ruhe() { clearTimeout(ruheT); ruheT = setTimeout(() => { if (!offen.size) beenden(); else ruhe(); }, 10 * 60e3); }
  function starten() {
    if (motor) return motor;
    motor = utilityProcess.fork(path.join(motorDir, 'motor.mjs'), [], { serviceName: 'Lumen Lumi', stdio: 'ignore' });
    motor.on('message', m => {
      const o = offen.get(m && m.id); if (!o) return;
      if (m.typ === 'stueck') o.stueck(m.text);
      else if (m.typ === 'fertig' || m.typ === 'fehler') { offen.delete(m.id); o.fertig(m); ruhe(); }
    });
    motor.on('exit', () => { const w = [...offen.values()]; offen.clear(); motor = null; motorModell = null; for (const o of w) o.fertig({ fehler: 'Die KI hat sich unerwartet beendet. Vielleicht reicht der Arbeitsspeicher nicht: Wähle ein kleineres Modell oder schliesse andere Programme.' }); });
    return motor;
  }
  // Rohe Anfrage an das Modell; stueck(text) für jedes Stück, Rückgabe: Promise mit { text, fehler, abgebrochen }
  function roh({ system, verlauf, frage, max, temp }, stueck = () => {}) {
    const id = aktiv(); if (!id) return { promise: Promise.resolve({ fehler: 'Noch kein KI-Modell geladen.' }), stopp: () => {} };
    const p = starten(); motorModell = id; clearTimeout(ruheT);
    const rid = 'k' + (++nr); let text = '';
    const promise = new Promise(res => offen.set(rid, { stueck: t => { text += t; stueck(t, text); }, fertig: m => res({ text, fehler: m.fehler, abgebrochen: m.abgebrochen }) }));
    p.postMessage({ typ: 'frage', id: rid, pfad: pfad(id), kontext: MODELLE[id].kontext, system, verlauf, frage, max, temp });
    return { promise, stopp: () => { if (motor) motor.postMessage({ typ: 'stopp', id: rid }); } };
  }

  // Beim Öffnen von Lumi schon laden und die Anweisungen vorausrechnen, damit die erste Antwort schnell kommt
  function vorwaermen() {
    const id = aktiv(); if (!id || !geeignet()) return false;
    const p = starten(); motorModell = id;
    p.postMessage({ typ: 'vorwaermen', pfad: pfad(id), kontext: MODELLE[id].kontext, system: systemText({ sprache: sprache(), ausrichtung: ausrichtung() }) });
    ruhe(); return true;
  }

  // ----- Internet -----
  const holen = async (url, ms = 8000, max = 2e6) => {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms);
    try {
      const r = await net.fetch(url, { signal: ac.signal, headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', 'Accept-Language': (sprache() || 'de') + ',en;q=0.5' } });
      if (!r.ok) return null;
      if (!/text\/html|application\/xhtml|json/.test(r.headers.get('content-type') || '')) return null;
      const reader = r.body.getReader(), teile = []; let n = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; teile.push(Buffer.from(value)); n += value.length; if (n > max) { try { ac.abort(); } catch {} break; } }
      return Buffer.concat(teile).toString('utf8');
    } catch { return null; } finally { clearTimeout(t); }
  };
  const domain = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  async function suchen(q) {
    const L = sprache() || 'de', kl = { de: 'ch-de', fr: 'ch-fr', it: 'it-it', en: 'uk-en' }[L] || 'ch-de';
    let treffer = [];
    const html = await holen('https://html.duckduckgo.com/html/?kp=1&kl=' + kl + '&q=' + encodeURIComponent(q), 5000);
    if (html) treffer = ddgErgebnisse(html);
    if (!treffer.length) { // Ersatz: Wikipedia
      const j = await holen(`https://${L}.wikipedia.org/w/rest.php/v1/search/page?limit=4&q=` + encodeURIComponent(q), 4000);
      try { treffer = (JSON.parse(j).pages || []).map(p => ({ url: `https://${L}.wikipedia.org/wiki/` + encodeURIComponent(p.key), titel: p.title, snippet: ohneTags(p.excerpt || '') })); } catch {}
    }
    return treffer.filter(t => urlOk(t.url) && !textfilter.bad(t.titel + ' ' + t.snippet, true));
  }
  async function quellenHolen(q) {
    const treffer = (await suchen(q)).slice(0, 6), quellen = [];
    const seiten = await Promise.all(treffer.slice(0, 4).map(async t => ({ t, html: await holen(t.url, 3500, 8e5) })));
    for (const { t, html } of seiten) {
      if (quellen.length >= 3) break; // höchstens drei kurze Auszüge: weniger Text heisst schnellere Antwort
      let text = html ? seitenText(html) : '';
      if (text.length < 200) text = t.snippet; // Seite nicht lesbar: wenigstens die Kurzbeschreibung
      if (!text || textfilter.bad(t.titel + ' ' + text, true)) continue;
      // Den Teil nehmen, der am besten zur Frage passt
      const woerter = q.toLowerCase().split(/\W+/u).filter(w => w.length > 3);
      const absaetze = text.split('\n'); let best = 0, bi = 0;
      absaetze.forEach((a, i) => { const s = woerter.reduce((n, w) => n + (a.toLowerCase().includes(w) ? 1 : 0), 0); if (s > best) { best = s; bi = i; } });
      const auszug = absaetze.slice(Math.max(0, bi - 1), bi + 8).join('\n').slice(0, 1400);
      quellen.push({ url: t.url, titel: t.titel, domain: domain(t.url), text: auszug });
    }
    return quellen;
  }

  // ----- Eine Anfrage aus Lumen (Seite «KI-Hilfe», Rechtsklick, «Hey Lumen») -----
  // ereignis(m): { typ: 'status' | 'quellen' | 'stueck' | 'fertig' | 'fehler', … }
  const laufend = new Map();
  function fragen({ id, modus = 'gespraech', verlauf = [], text, optionen = {}, web, kurz }, ereignis) {
    let gestoppt = false, stopp = () => {};
    laufend.set(id, () => { gestoppt = true; stopp(); });
    (async () => {
      const eingabe = String(text || '').slice(0, modus === 'gespraech' ? 6000 : 24000);
      if (!aktiv()) return ereignis({ typ: 'fehler', fehler: 'Lumi ist noch nicht eingeschaltet.' });
      if (!eingabe.trim()) return ereignis({ typ: 'fehler', fehler: 'Bitte zuerst etwas eingeben.' });
      if (textfilter.bad(eingabe, true)) return ereignis({ typ: 'fertig', text: 'Dabei helfe ich nicht. Der Text enthält Inhalte, die Lumen nicht bearbeitet.', gefiltert: true });
      const krise = istKrise(eingabe);
      let quellen = [];
      const letzteFrage = [...verlauf].reverse().find(v => v.rolle !== 'ki');
      // Kurze Rückfrage («und wann?»): die vorige Frage gehört mit zur Suche
      const kurzeRueckfrage = verlauf.length && letzteFrage && eingabe.trim().split(/\s+/).length < 7;
      const suchText = (kurzeRueckfrage ? String(letzteFrage.text || '').slice(0, 160) + ' ' : '') + eingabe;
      const imNetz = (modus === 'gespraech') && (web ?? laden().web !== false) && !krise && brauchtNetz(suchText);
      if (imNetz) {
        ereignis({ typ: 'status', status: 'suche' });
        const q = suchText.replace(/\s+/g, ' ').slice(0, 200);
        try { quellen = await quellenHolen(q); } catch { quellen = []; }
        if (gestoppt) return;
        ereignis({ typ: 'quellen', quellen: quellen.map(x => ({ url: x.url, titel: x.titel, domain: x.domain })) });
      }
      if (modus === 'bibel' && !optionen.bibelText && optionen.bibelHolen) { try { const b = optionen.bibelHolen(eingabe); if (b) { optionen.bibelText = b.text; optionen.bibelQuelle = b.quelle; } } catch {} }
      ereignis({ typ: 'status', status: 'denkt' });
      const system = systemText({ sprache: sprache(), ausrichtung: ausrichtung() }) + (kurz ? '\nAntworte in höchstens drei kurzen Sätzen, sie werden vorgelesen. Keine Aufzählungen.' : '');
      const frage = aufgabeText(modus, eingabe, optionen) + quellenText(quellen);
      const hist = modus === 'gespraech' ? verlauf.slice(-12).map(v => ({ rolle: v.rolle === 'ki' ? 'ki' : 'nutzer', text: String(v.text || '').slice(0, 4000) })) : [];
      let gesperrt = false, geprueft = 0;
      const r = roh({ system, verlauf: hist, frage, max: kurz ? 220 : (modus === 'gespraech' ? 1200 : 2000), temp: modus === 'gespraech' ? 0.6 : 0.3 }, (t, alles) => {
        if (gesperrt) return;
        if (alles.length - geprueft > 120) { geprueft = alles.length; if (textfilter.bad(alles, true)) { gesperrt = true; r.stopp(); return; } }
        ereignis({ typ: 'stueck', text: t });
      });
      stopp = r.stopp;
      const a = await r.promise;
      if (!gesperrt && a.text && textfilter.bad(a.text, true)) gesperrt = true;
      if (gesperrt) return ereignis({ typ: 'fertig', text: 'Diese Antwort hat der Lumen-Filter ausgeblendet.', gefiltert: true, quellen });
      if (a.fehler && !a.text) return ereignis({ typ: 'fehler', fehler: a.fehler });
      ereignis({ typ: 'fertig', text: a.text.trim(), abgebrochen: gestoppt || a.abgebrochen, krise, quellen: quellen.map(x => ({ url: x.url, titel: x.titel, domain: x.domain })) });
    })().catch(e => ereignis({ typ: 'fehler', fehler: String((e && e.message) || e) })).finally(() => laufend.delete(id));
  }
  function stoppen(id) { const f = laufend.get(id); if (f) f(); return true; }
  // Einfache Form für «Hey Lumen»: eine kurze Antwort als Promise
  function kurzeAntwort(text) {
    return new Promise(res => { let quellen = []; fragen({ id: 'as' + Date.now(), text, kurz: true }, m => { if (m.typ === 'quellen') quellen = m.quellen; if (m.typ === 'fertig') res({ text: m.text, gefiltert: m.gefiltert, quellen }); if (m.typ === 'fehler') res({ fehler: m.fehler }); }); });
  }

  return { stand, herunterladen, abbrechen, loeschen, waehlen, setzen, fragen, stoppen, kurzeAntwort, vorwaermen, bereit: () => !!aktiv() && geeignet(), beenden, hoeren: f => { hoerer.add(f); return () => hoerer.delete(f); } };
}

module.exports = { erstellen, MODELLE, empfohlen, systemText, aufgabeText, quellenText, ddgErgebnisse, seitenText, istKrise, brauchtNetz, modellUrl, ZIELE, TOENE, LAENGEN };
