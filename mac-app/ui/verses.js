// Jeden Tag ein anderes Wort: Bibel nach Allioli (Vulgata, gemeinfrei) und Worte von Heiligen
const VERSES = [
[
"Ich bin das Licht der Welt; wer mir nachfolget, wandelt nicht in der Finsternis, sondern wird das Licht des Lebens haben.",
"Joh 8,12"
],
[
"Dein Wort ist meinen Füßen eine Leuchte auf meinen Wegen.",
"Ps 118,105"
],
[
"Selig, die reinen Herzens sind, denn sie werden Gott schauen!",
"Mt 5,8"
],
[
"Der Herr ist mein Licht und mein Heil, vor wem sollte ich mich fürchten?",
"Ps 26,1"
],
[
"Ihr seid das Licht der Welt.",
"Mt 5,14"
],
[
"Alles vermag ich in dem, der mich stark macht.",
"Phil 4,13"
],
[
"Wachet und betet, damit ihr nicht in Versuchung geratet! Der Geist zwar ist willig, das Fleisch aber ist schwach.",
"Mt 26,41"
],
[
"Unruhig ist unser Herz, bis es ruht in dir.",
"Hl. Augustinus"
],
[
"Erschaffe in mir ein reines Herz, o Gott! und erneuere den rechten Geist in meinem Innern.",
"Ps 50,12"
],
[
"Gott aber ist getreu; er wird euch nicht über eure Kräfte versuchen lassen.",
"1 Kor 10,13"
],
[
"Oder wisset ihr nicht, dass eure Glieder ein Tempel des Heiligen Geistes sind, der in euch ist, den ihr von Gott habt, und dass ihr nicht euer eigen seid?",
"1 Kor 6,19"
],
[
"Was immer wahr ist, was ehrbar, was gerecht, was heilig, was liebenswürdig, was rühmlich, darauf seid bedacht.",
"Phil 4,8"
],
[
"Und das Licht leuchtet in der Finsternis, aber die Finsternis hat es nicht erfasst.",
"Joh 1,5"
],
[
"Kommet zu mir alle, die ihr mühselig und beladen seid, und ich werde euch erquicken!",
"Mt 11,28"
],
[
"Fürchte dich nicht, denn ich bin mit dir; wanke nicht, denn ich bin dein Gott.",
"Jes 41,10"
],
[
"Liebe, und dann tu, was du willst.",
"Hl. Augustinus"
],
[
"Der Herr ist mein Hirt, mir wird nichts mangeln.",
"Ps 22,1"
],
[
"Es genügt dir meine Gnade; denn die Kraft kommt in der Schwachheit zur Vollendung.",
"2 Kor 12,9"
],
[
"Jetzt aber seid ihr Licht im Herrn. Wandelt als Kinder des Lichtes!",
"Eph 5,8-9"
],
[
"Unterwerfet euch also Gott; widerstehet dagegen dem Teufel, so wird er von euch fliehen.",
"Jak 4,7"
],
[
"Nahet euch Gott, so wird er sich euch nahen.",
"Jak 4,8"
],
[
"Gott ist Licht, und keine Finsternis ist in ihm.",
"1 Joh 1,5"
],
[
"Wenn wir unsere Sünden bekennen, so ist er treu und gerecht, dass er uns unsere Sünden vergibt, und uns reinigt von aller Ungerechtigkeit.",
"1 Joh 1,9"
],
[
"Nichts soll dich verwirren, nichts dich erschrecken. Wer Gott hat, dem fehlt nichts. Gott allein genügt.",
"Hl. Teresa von Ávila"
],
[
"Siehe, ich mache alles neu!",
"Offb 21,5"
],
[
"Handelt mannhaft und lasset euer Herz stark sein, ihr alle, die ihr auf den Herrn hoffet!",
"Ps 30,25"
],
[
"Wende meine Augen ab, dass sie nicht nach Eitlem schauen, belebe mich auf deinem Wege!",
"Ps 118,37"
],
[
"Wodurch kann ein Jüngling seinen Wandel gerade erhalten? Indem er deine Worte befolgt.",
"Ps 118,9"
],
[
"Wahre dein Herz mit aller Wachsamkeit, denn von ihm geht das Leben aus.",
"Spr 4,23"
],
[
"Die aber auf den Herrn hoffen, erneuern ihre Kraft, heben ihre Schwingen gleich Adlern.",
"Jes 40,31"
],
[
"Stehe auf, werde licht, denn es kommt dein Licht.",
"Jes 60,1"
],
[
"Herr, mach mich zu einem Werkzeug deines Friedens.",
"Gebet nach dem Hl. Franz von Assisi"
],
[
"Freuet euch im Herrn allezeit; abermals sage ich, freuet euch!",
"Phil 4,4"
],
[
"Die Liebe ist langmütig, ist gütig.",
"1 Kor 13,4"
],
[
"So wie mich der Vater geliebt hat, so habe auch ich euch geliebt. Bleibet in meiner Liebe!",
"Joh 15,9"
],
[
"Ich bin der Weg, die Wahrheit und das Leben.",
"Joh 14,6"
],
[
"Die Wahrheit wird euch frei machen.",
"Joh 8,32"
],
[
"Euer Herz bange nicht! Ihr glaubet an Gott; glaubet auch an mich!",
"Joh 14,1"
],
[
"Bittet, und es wird euch gegeben werden; suchet, und ihr werdet finden; klopfet an, und es wird euch aufgetan werden.",
"Mt 7,7"
],
[
"Bete, hoffe und sorge dich nicht.",
"Hl. Pater Pio"
],
[
"Siehe, ich bin bei euch alle Tage bis an das Ende der Welt.",
"Mt 28,20"
],
[
"Lass dich nicht vom Bösen überwinden, sondern überwinde durch das Gute das Böse!",
"Röm 12,21"
],
[
"Werdet dieser Welt nicht gleichförmig, sondern wandelt euch um durch die Erneuerung eures Geistes.",
"Röm 12,2"
],
[
"Die Frucht des Geistes aber ist: Liebe, Freude, Friede, Geduld, Milde, Güte, Langmut, Sanftmut, Treue, Bescheidenheit, Enthaltsamkeit, Keuschheit.",
"Gal 5,22-23"
],
[
"Denn mein Joch ist süß, und meine Bürde leicht.",
"Mt 11,30"
],
[
"Der Herr ist denen nahe, welche bedrängten Herzens sind, und hilft denen, die gebeugten Geistes sind.",
"Ps 33,19"
],
[
"Wirf deine Sorge auf den Herrn, und er wird dich erhalten; nicht auf immer wird er den Gerechten wanken lassen.",
"Ps 54,23"
],
[
"Jesus, ich vertraue auf dich.",
"Hl. Faustyna Kowalska"
],
[
"Kostet und sehet, dass der Herr gütig ist; glückselig der Mann, der auf ihn hofft!",
"Ps 33,9"
],
[
"Bei dir ist die Quelle des Lebens und in deinem Lichte schauen wir Licht.",
"Ps 35,10"
],
[
"Sende dein Licht und deine Wahrheit aus, sie sollen mich leiten.",
"Ps 42,3"
],
[
"Herr, du erforschest mich und erkennst mich.",
"Ps 138,1"
],
[
"Prüfe mich, o Gott! und erkenne mein Herz.",
"Ps 138,23"
],
[
"Ich preise dich, dass du so ehrfurchtgebietend bist; deine Werke sind wunderbar und meine Seele erkennt dies wohl.",
"Ps 138,14"
],
[
"So lasset uns denn nicht schlafen, wie die übrigen, sondern lasset uns wachen und nüchtern sein.",
"1 Thess 5,6"
],
[
"Habt keine Angst! Öffnet die Tore weit für Christus!",
"Hl. Johannes Paul II."
],
[
"Alles aber prüfet; was gut ist, behaltet!",
"1 Thess 5,21"
],
[
"Das nämlich ist der Wille Gottes, eure Heiligung.",
"1 Thess 4,3"
],
[
"Fliehet die Unzucht!",
"1 Kor 6,18"
],
[
"Die jugendlichen Gelüste aber fliehe; strebe dagegen nach Gerechtigkeit, Glaube, Hoffnung, Liebe und Friede.",
"2 Tim 2,22"
],
[
"Denn Gott hat uns nicht einen Geist der Verzagtheit, sondern der Stärke und Liebe und Selbstbeherrschung gegeben.",
"2 Tim 1,7"
],
[
"Lasset uns mit Ausdauer den uns obliegenden Wettkampf laufen, indem wir auf den Vorgänger und Vollender des Glaubens schauen, Jesus.",
"Hebr 12,1-2"
],
[
"Jesus Christus derselbe gestern und heute und in Ewigkeit.",
"Hebr 13,8"
],
[
"Alle werden als Originale geboren, aber viele sterben als Fotokopien.",
"Hl. Carlo Acutis"
],
[
"Ihr aber seid ein auserwähltes Geschlecht, ein königliches Priestertum, ein heiliges Volk.",
"1 Petr 2,9"
],
[
"Seid nüchtern und wachet; ihm widerstehet fest im Glauben.",
"1 Petr 5,8-9"
],
[
"Werfet alle eure Sorgen auf ihn; denn er sorgt für euch.",
"1 Petr 5,7"
],
[
"Die vollkommene Liebe treibt die Furcht aus.",
"1 Joh 4,18"
],
[
"Lasset uns also Gott lieben, weil Gott uns zuerst geliebt hat.",
"1 Joh 4,19"
],
[
"Siehe, ich stehe vor der Tür, und klopfe an.",
"Offb 3,20"
],
[
"Maria aber bewahrte alle diese Worte, und überlegte sie in ihrem Herzen.",
"Lk 2,19"
],
[
"Mein Herr und mein Gott, nimm alles von mir, was mich hindert zu dir.",
"Hl. Bruder Klaus"
],
[
"Siehe, ich bin die Magd des Herrn, mir geschehe nach deinem Worte!",
"Lk 1,38"
],
[
"Was immer er euch sagt, das tut!",
"Joh 2,5"
],
[
"Gehe hin, und sündige fortan nicht mehr!",
"Joh 8,11"
],
[
"Ich bin gekommen, damit sie das Leben haben, und überreichlich haben.",
"Joh 10,10"
],
[
"Frieden hinterlasse ich euch, meinen Frieden gebe ich euch.",
"Joh 14,27"
],
[
"Seid also barmherzig, wie auch euer Vater barmherzig ist!",
"Lk 6,36"
],
[
"Selig die Friedfertigen, denn sie werden Kinder Gottes genannt werden!",
"Mt 5,9"
],
[
"Fried ist allweg in Gott.",
"Hl. Bruder Klaus"
],
[
"So leuchte euer Licht vor den Menschen, auf dass sie eure guten Werke sehen, und euren Vater preisen, der im Himmel ist.",
"Mt 5,16"
],
[
"Die Leuchte deines Leibes ist dein Auge: ist nun dein Auge unverdorben, so wird dein ganzer Leib Licht sein.",
"Mt 6,22"
],
[
"Suchet also zuerst das Reich Gottes und seine Gerechtigkeit; und dieses alles wird euch zugegeben werden.",
"Mt 6,33"
],
[
"Und führe uns nicht in Versuchung, sondern erlöse uns von dem Übel.",
"Mt 6,13"
],
[
"Bei Gott ist kein Ding unmöglich.",
"Lk 1,37"
]
];
function lumenWord(date = new Date()) {
  const day = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(2026, 0, 1)) / 86400000);
  // Bei «christlich» und «ohne Konfession» nur Bibelworte, keine Worte von Heiligen
  const liste = (window.lumenAusrichtung && window.lumenAusrichtung !== 'katholisch') ? VERSES.filter(v => /\d+,\d+/.test(v[1]) && !/^(Hl\.|Gebet)/.test(v[1])) : VERSES;
  const [text, ref] = liste[((day % liste.length) + liste.length) % liste.length];
  const m = /^(\d? ?[A-ZÄÖÜ][a-zäöü]*) (\d+),(\d+)/.exec(ref);
  return { text, ref, bible: m && !ref.startsWith('Hl.') ? '#' + encodeURIComponent(m[1]) + '/' + m[2] + '/' + m[3] : null };
}
