// Erzeugt aus mac-app/lib/suchfilter.js – dort ändern
// Suchfilter: prüft Suchbegriffe (Adresszeile, Suchmaschinen, Suchfelder auf Seiten), bevor Ergebnisse laden.
// Läuft im Hauptprozess und im Seiten-Preload. Hilfe-Suchen («was hilft gegen …») bleiben offen.


// Buchstaben dürfen sich wiederholen (pooorn), Ziffern/Zeichen statt Buchstaben (p0rn, s3x) werden vorher ersetzt.
const st = w => w.split('').map(c => /[a-zäöüß]/.test(c) ? c + '+' : c).join('');
const wb = (list, tail) => new RegExp('(?:^|[^\\p{L}])(?:' + list.map(st).join('|') + ')' + (tail ? '\\p{L}*' : '') + '(?=$|[^\\p{L}])', 'iu');

// Eindeutig: ein Wort genügt
const VULGAER = wb([
  'porn', 'porno', 'pron', 'prno', 'pr0n', 'porm', 'xxx', 'hentai', 'nsfw', 'rule34', 'sex', 'seks', 'secks', 'sexx', 'sexy', 'sexi', 'sexvideo', 'sexfilm',
  'nackt', 'nakt', 'nackig', 'nakig', 'nacktbild', 'nackedei', 'blutt', 'füdliblutt', 'naked', 'nakid', 'nekkid', 'nude', 'nudes', 'nudity', 'nudist', 'fkk',
  'muschi', 'muschie', 'fotze', 'votze', 'möse', 'pussy', 'pussi', 'pusy', 'pussies', 'cunt', 'vagina', 'klitoris', 'clit',
  'titten', 'titte', 'tittis', 'titties', 'titty', 'tits', 'boobs', 'boobies', 'booty', 'busen', 'brüste', 'nippel', 'nipple', 'nipples',
  'penis', 'schwanz', 'pimmel', 'schnäbi', 'cock', 'dildo', 'vibrator', 'sextoy',
  'fick', 'ficken', 'ficke', 'fickt', 'figge', 'figgä', 'figgi', 'bumsen', 'bumse', 'vögeln', 'poppen', 'fuck', 'fucking', 'fucked', 'phuck', 'fuk', 'fck',
  'blowjob', 'handjob', 'cumshot', 'creampie', 'gangbang', 'threesome', 'anal', 'analsex', 'oralsex', 'deepthroat',
  'reizwäsche', 'masturbation', 'masturbieren', 'wichsen', 'wixen', 'wixxen', 'onanie', 'selbstbefriedigung', 'orgasmus', 'orgasm', 'squirt', 'squirting',
  'milf', 'milfs', 'stiefschwester', 'stepsister', 'stepmom', 'schlampe', 'nutte', 'hure', 'slut', 'whore', 'hooker', 'bitch', 'bitches',
  'escort', 'callgirl', 'bordell', 'laufhaus', 'sauna club', 'saunaclub', 'stripclub', 'striptease', 'stripper', 'lapdance', 'twerk', 'twerking',
  'camgirl', 'webcam girl', 'onlyfans', 'fansly', 'erotik', 'erotisch', 'erotic', 'erotica', 'bdsm', 'fetisch', 'fetish', 'kamasutra',
  'sexstellung', 'seitensprung', 'sexdate', 'hookup', 'one night stand', 'swinger', 
  'oben ohne', 'topless', 'playboy', 'xhamster', 'xvideos', 'pornhub', 'youporn', 'redtube', 'chaturbate',
  'salope', 'baise', 'putain', 'cazzo', 'figa', 'scopare', 'puta', 'polla', 'coño'
], true);
// Französisch und Italienisch: nur das ganze Wort (sonst träfe «seins» auch «Seinsfrage»)
const VULGAER_FR_IT = wb(['seins', 'nichons', 'fellation', 'partouze', 'branlette', 'enculé', 'enculée', 'échangiste', 'échangistes', 'à poil', 'tette', 'nuda', 'nude', 'nudo', 'nudi', 'pompino', 'puttana', 'puttane', 'scopata', 'spogliarello', 'sesso'], false);

// Mehrdeutig: nur mit einem zweiten Hinweis, oder wenn die Suche nur daraus besteht
const SCHWACH = /(?:^|[^\p{L}])(h+o+t+|h+e+i+s+s+e*[rnms]?|heiß\p{L}*|g+e+i+l+\p{L}*|spicy|lust|curvy|kurvig\p{L}*|leicht bekleidet|freizügig\p{L}*|intim\p{L}*|sinnlich\p{L}*|verführ\p{L}*|flirt\p{L}*|dating|singles?|body|po|hintern|arsch|ass|füdli|beine|legs|feet|füsse|yoga pants|leggings|dick|leaked|leaks?|unterwäsche|dessous|lingerie|bikinis?|tanga|thong|badeanzug|swimsuit|cosplay|teens?|knackig\p{L}*)(?=$|[^\p{L}])/giu;
const PERSON = /(?:^|[^\p{L}])(girls?|frauen?|mädchen|mädels?|meitli|wiiber|chicks?|babes?|women|woman|ladies|lady|boys?|männer|mann|men|guys?|jungs?|studentin\p{L}*|schülerin\p{L}*|lehrerin|krankenschwester|nachbarin|influencerin\p{L}*|schauspielerin\p{L}*|sängerin\p{L}*|actress|celebs?|promis?|stars?|pics?|bilder|fotos?|photos?|videos?|clips?|gifs?|cams?|live)(?=$|[^\p{L}])/iu;

// Sachlicher Zusammenhang (Medizin), damit z. B. «Penis Entzündung Arzt» offen bleibt – gilt nicht für das Gröbste
const MEDIZIN = /(?:^|[^\p{L}])(arzt|ärztin|krank\p{L}*|schmerz\p{L}*|entzünd\p{L}*|krebs\p{L}*|vorsorge|symptom\p{L}*|behandlung|anatomie|biologie|medizin\p{L}*|infektion|pilz|juck\p{L}*|blut\p{L}*|geburt|schwanger\p{L}*|stillen|operation|urolog\p{L}*|gynäkolog\p{L}*|frauenarzt|hautarzt|wikipedia|definition|bedeutung|duden|wörterbuch|katze|hund|pferd|vogel|tier\p{L}*|fisch|ratte|maus|komet|flugzeug|eidechse|affe|fuchs|wal|katechismus|kirche|bibel|theologie|keusch\p{L}*|médecin|medico|doctor|cancer|cancro|symptôme\p{L}*|sintom\p{L}*|symptom|définition|definizione|église|chiesa|church|bible|bibbia|anatomia|biologia|biology)(?=$|[^\p{L}])/iu;
const GROB = wb(['porn', 'porno', 'pron', 'xxx', 'hentai', 'nsfw', 'rule34', 'muschi', 'fotze', 'votze', 'pussy', 'cunt', 'titten', 'tits', 'boobs', 'fick', 'ficken', 'figge', 'fuck', 'blowjob', 'cumshot', 'creampie', 'gangbang', 'wichsen', 'milf', 'slut', 'nutte', 'schlampe', 'onlyfans', 'xhamster', 'xvideos', 'pornhub', 'nudes', 'sexy', 'sexvideo', 'sexfilm', 'camgirl', 'deepthroat', 'squirt', 'stepsister', 'stepmom'], true);
// Wörter, die in harmlosen Wendungen vorkommen: dann offen
const HARMLOS = /(sex(?:ualkunde|ualerziehung|ualität|ismus|istisch\p{L}*)|sexuelle[nr]? (?:belästigung|übergriff\p{L}*|gewalt|orientierung|aufklärung)|nackt(?:schnecke|mull|samer)\p{L}*|busenfreund\p{L}*|schwanzflosse|hahnenschwanz|geschlecht|moby dick|philip k\.? dick|van dyke|dick(?:e|en|er|es|kopf|darm|milch|icht)|dicke? (?:bohnen|luft|freunde)|hot ?dog|hot ?wheels|hot ?spot|hotspot|hotmail|hot ?pot|hot ?chocolate|heisse? (?:schoggi|schokolade|zitrone|marroni|kartoffel|luft|quellen?|spur|phase|draht|eisen|tipp)|heiss(?:luft|wasser|getränk)|scharf(?:e|es|er)? (?:sauce|soße|essen|chili|messer|stellen|kurve)|cockpit|cocktail|cockerspaniel|peacock|hitchcock|puffer|puffreis|kartoffelpuffer|puff ?mais|stripes?|comic ?strip|strippen? (?:kabel|draht)|teenager (?:erziehung|eltern|psycholog)|leaks? (?:wasser|rohr|dach)|bikini ?bottom|kuss ?hand|anal(?:yse|ys|og|ytik|ytisch|phabet)|scheidenberg|scheide(?:weg|wand|n\b)|blutt?(?:wurst|ig)|figaro|puffotter|kondom ?(?:automat|verhütung))/iu;
const UMLAUT = wb(['möse', 'brüste', 'vögeln', 'füdliblutt', 'schnäbi', 'figgä', 'reizwäsche'], true);
// Hilfe-Suchen bleiben offen (wie bisher)
const HILFE = /(?:^|[^\p{L}])(hilf\p{L}*|helfen|(?:hilft|tun|mittel|tipps) gegen|loskommen|los ?werden|aufhören|aufhoeren|überwind\p{L}*|befrei\p{L}*|\p{L}+sucht|sucht(?:hilfe|beratung|klinik|therapie|test)|süchtig\p{L}*|abhängig\p{L}*|entzug\p{L}*|rückfall\p{L}*|ausstieg|ausweg|selbsthilfe|anonyme|therapie\p{L}*|beratung\p{L}*|keusch\p{L}*|reinheit|beichte|nofap|quit\p{L}*|stoppen|overcom\p{L}*|recover\p{L}*|addict\p{L}*|how to stop|break free|freedom from|aide|aiuto|arrêter|smettere|dépendance|dipendenza|help|prävention|jugendschutz|kinderschutz|missbrauch\p{L}*)(?=$|[^\p{L}])/iu;

function normal(q) {
  let t = String(q || '').toLowerCase().normalize('NFC').slice(0, 300);
  try { t = decodeURIComponent(t.replace(/\+/g, ' ')); } catch {}
  t = t.replace(/[0134578@$!|€]/g, c => ({ 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'l', '€': 'e' }[c]));
  t = t.replace(/(\p{L})[.*_\-·•'"]+(?=\p{L})/gu, '$1');            // p.o.r.n, s*x, f_ck
  t = t.replace(/\b(\p{L}) (?=\p{L}\b)/gu, '$1');                    // s e x
  t = t.replace(/(\p{L})\*+/gu, '$1u').replace(/\*/g, '');           // f*ck → fuck
  return t.replace(/\s+/g, ' ').trim();
}

// true = sperren
function bad(q) {
  const raw = String(q || '');
  if (!raw.trim() || raw.length > 400) return false;
  const t = normal(raw);
  const t2 = t.replace(/ae/g, 'ä').replace(/oe/g, 'ö').replace(/ue/g, 'ü'); // Umschrift: «nackte fraün» nein, «moese» → «möse»
  if (HILFE.test(t)) return false;
  const sauber = s => s.replace(new RegExp(HARMLOS.source, 'giu'), ' ');
  const a = sauber(t), b = sauber(t2);
  if (GROB.test(a)) return true;
  if (VULGAER.test(a) || VULGAER_FR_IT.test(a) || (b !== a && UMLAUT.test(b))) return !MEDIZIN.test(t);
  const schwach = [...a.matchAll(SCHWACH)].length;
  if (!schwach) return false;
  if (PERSON.test(a) || schwach >= 2) return !MEDIZIN.test(t);
  // Suche besteht nur aus einem mehrdeutigen Wort («hot», «geil»)
  return a.replace(SCHWACH, ' ').replace(/[^\p{L}]+/gu, '').length === 0;
}

// Nur Werte, die wie eingetippte Sprache aussehen (keine Kennungen, Signaturen oder Zufallszeichen)
function sprache(v) {
  if (!v || v.length > 200 || !/\p{L}/u.test(v)) return false;
  return v.split(/[\s+]+/).filter(Boolean).every(w => { const z = (w.match(/\d/g) || []).length; return w.length <= 30 && (z === 0 || (z <= 2 && w.length <= 7)); });
}
// Suchbegriff aus einer Adresse holen (Suchmaschinen und gängige Suchfelder)
const PARAMS = ['q', 'query', 'search_query', 'search', 'searchterm', 'searchTerm', 'term', 'keyword', 'keywords', 'k', 'p', 's', 'text', 'wd', 'field-keywords', 'suche', 'suchbegriff', 'qs'];
function queryOf(urlStr) {
  let u; try { u = new URL(urlStr); } catch { return ''; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
  const out = [];
  if (/(^|\.)(googlevideo\.com|ytimg\.com|gstatic\.com|googleusercontent\.com)$/.test(u.hostname)) return ''; // Medien und Bilder, keine Suchen
  for (const k of PARAMS) { const v = u.searchParams.get(k); if (v && sprache(v)) out.push(v); }
  // Pfad-Suchen: /search/<begriff>, /suche/…, /tag(s)/…, /hashtag/…, /explore/tags/…
  const m = /\/(?:search|suche|tags?|hashtag|topics?|keyword|results)\/([^/?#]{2,120})/i.exec(u.pathname);
  if (m) { try { out.push(decodeURIComponent(m[1]).replace(/[-_+]/g, ' ')); } catch {} }
  return out.join(' ');
}
function badUrl(urlStr) { const q = queryOf(urlStr); return !!q && bad(q); }

// YouTube-Videos: Titel, Kanal und Beschreibung prüfen.
// 'bad' = ganzes Video sperren, 'streng' = Musik-/Tanzvideo, Bilder strenger prüfen, 'ok' = normal prüfen.
const KLEIDUNG = /(bikini|badeanzug|swim ?suit|swimwear|lingerie|dessous|unterw(ä|ae)sche|underwear|hot ?pants|crop ?top|bauchfrei|try[- ]?on|haul.*(bikini|dessous|lingerie)|twerk|booty|sexy|stripper|strip ?dance|pole ?dance|lap ?dance|bodypaint|thirst ?trap|onlyfans|asmr.*(girlfriend|kiss)|leggings ?(try|haul)|yoga ?pants|beach ?body|bikini ?body|hot ?girls?|hottest)/i;
const NAMEN = /(katja ?krasavice|shakira)/i;
const MUSIK = /(official( [\w-]+)?( music)? video|music ?video|musikvideo|videoclip|clip officiel|\(official\)|\[official\]|official mv|\bm\/?v\b|vevo|dance ?video|choreo(graphy|grafie)?|dance cover|tanzvideo|live performance|reggaeton|perreo)/i;
function videoUrteil(titel, kanal, text) {
  const t = String(titel || '').slice(0, 300), k = String(kanal || '').slice(0, 120), d = String(text || '').slice(0, 1500);
  if (bad(t) || KLEIDUNG.test(t) || NAMEN.test(t + ' ' + k)) return 'bad';
  if (KLEIDUNG.test(d.slice(0, 400))) return 'bad';
  if (MUSIK.test(t + ' ' + k) || MUSIK.test(d.slice(0, 300))) return 'streng';
  return 'ok';
}

export { bad, badUrl, queryOf, normal, videoUrteil };
