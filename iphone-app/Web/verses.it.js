// Jeden Tag ein anderes Wort: Bibel nach Allioli (Vulgata, gemeinfrei) und Worte von Heiligen
const VERSES = [
[
"Io sono la luce del mondo; chi segue me non cammina nelle tenebre, ma avrà la luce della vita.",
"Joh 8,12"
],
[
"Lampada ai miei passi è la tua parola, luce al mio cammino.",
"Ps 118,105"
],
[
"Beati i puri di cuore, perché vedranno Dio!",
"Mt 5,8"
],
[
"Il Signore è mia luce e mia salvezza: di chi avrò timore?",
"Ps 26,1"
],
[
"Voi siete la luce del mondo.",
"Mt 5,14"
],
[
"Tutto posso in colui che mi dà la forza.",
"Phil 4,13"
],
[
"Vegliate e pregate, per non entrare in tentazione; lo spirito è pronto, ma la carne è debole.",
"Mt 26,41"
],
[
"Il nostro cuore è inquieto finché non riposa in te.",
"Hl. Augustinus"
],
[
"Crea in me, o Dio, un cuore puro, e rinnova dentro di me uno spirito retto.",
"Ps 50,12"
],
[
"Dio è fedele e non permetterà che siate tentati oltre le vostre forze.",
"1 Kor 10,13"
],
[
"Non sapete che il vostro corpo è tempio dello Spirito Santo che è in voi e che avete da Dio, e che non appartenete a voi stessi?",
"1 Kor 6,19"
],
[
"Tutto quello che è vero, nobile, giusto, puro, amabile, onorato, questo sia oggetto dei vostri pensieri.",
"Phil 4,8"
],
[
"E la luce splende nelle tenebre, e le tenebre non l’hanno accolta.",
"Joh 1,5"
],
[
"Venite a me, voi tutti che siete affaticati e oppressi, e io vi ristorerò.",
"Mt 11,28"
],
[
"Non temere, perché io sono con te; non smarrirti, perché io sono il tuo Dio.",
"Jes 41,10"
],
[
"Ama, e fa’ ciò che vuoi.",
"Hl. Augustinus"
],
[
"Il Signore è il mio pastore: non manco di nulla.",
"Ps 22,1"
],
[
"Ti basta la mia grazia; la forza infatti si manifesta pienamente nella debolezza.",
"2 Kor 12,9"
],
[
"Ora siete luce nel Signore. Comportatevi perciò come figli della luce.",
"Eph 5,8-9"
],
[
"Sottomettetevi dunque a Dio; resistete al diavolo, ed egli fuggirà da voi.",
"Jak 4,7"
],
[
"Avvicinatevi a Dio ed egli si avvicinerà a voi.",
"Jak 4,8"
],
[
"Dio è luce e in lui non ci sono tenebre.",
"1 Joh 1,5"
],
[
"Se confessiamo i nostri peccati, egli è fedele e giusto da perdonarci i peccati e purificarci da ogni iniquità.",
"1 Joh 1,9"
],
[
"Nulla ti turbi, nulla ti spaventi. Chi ha Dio nulla gli manca. Solo Dio basta.",
"Hl. Teresa von Ávila"
],
[
"Ecco, io faccio nuove tutte le cose!",
"Offb 21,5"
],
[
"Siate forti, si rinfranchi il vostro cuore, voi tutti che sperate nel Signore!",
"Ps 30,25"
],
[
"Distogli i miei occhi dal guardare cose vane, fammi vivere nella tua via!",
"Ps 118,37"
],
[
"Come potrà un giovane tenere pura la sua via? Osservando la tua parola.",
"Ps 118,9"
],
[
"Custodisci il tuo cuore più di ogni altra cosa, perché da esso sgorga la vita.",
"Spr 4,23"
],
[
"Quelli che sperano nel Signore riacquistano forza, mettono ali come aquile.",
"Jes 40,31"
],
[
"Alzati, rivestiti di luce, perché viene la tua luce.",
"Jes 60,1"
],
[
"Signore, fa’ di me uno strumento della tua pace.",
"Gebet nach dem Hl. Franz von Assisi"
],
[
"Rallegratevi sempre nel Signore; ve lo ripeto, rallegratevi!",
"Phil 4,4"
],
[
"La carità è paziente, è benigna.",
"1 Kor 13,4"
],
[
"Come il Padre ha amato me, così anch’io ho amato voi. Rimanete nel mio amore.",
"Joh 15,9"
],
[
"Io sono la via, la verità e la vita.",
"Joh 14,6"
],
[
"La verità vi farà liberi.",
"Joh 8,32"
],
[
"Non sia turbato il vostro cuore. Abbiate fede in Dio e abbiate fede anche in me.",
"Joh 14,1"
],
[
"Chiedete e vi sarà dato; cercate e troverete; bussate e vi sarà aperto.",
"Mt 7,7"
],
[
"Prega, spera e non preoccuparti.",
"Hl. Pater Pio"
],
[
"Ecco, io sono con voi tutti i giorni, fino alla fine del mondo.",
"Mt 28,20"
],
[
"Non lasciarti vincere dal male, ma vinci il male con il bene.",
"Röm 12,21"
],
[
"Non conformatevi a questo mondo, ma lasciatevi trasformare rinnovando il vostro modo di pensare.",
"Röm 12,2"
],
[
"Il frutto dello Spirito è carità, gioia, pace, pazienza, benignità, bontà, longanimità, mitezza, fede, modestia, continenza, castità.",
"Gal 5,22-23"
],
[
"Il mio giogo infatti è dolce e il mio carico leggero.",
"Mt 11,30"
],
[
"Il Signore è vicino a chi ha il cuore ferito, egli salva gli spiriti affranti.",
"Ps 33,19"
],
[
"Getta sul Signore il tuo affanno ed egli ti sosterrà; mai permetterà che il giusto vacilli.",
"Ps 54,23"
],
[
"Gesù, confido in te.",
"Hl. Faustyna Kowalska"
],
[
"Gustate e vedete quanto è buono il Signore; beato l’uomo che in lui si rifugia!",
"Ps 33,9"
],
[
"È in te la sorgente della vita, alla tua luce vediamo la luce.",
"Ps 35,10"
],
[
"Manda la tua luce e la tua verità: siano esse a guidarmi.",
"Ps 42,3"
],
[
"Signore, tu mi scruti e mi conosci.",
"Ps 138,1"
],
[
"Scrutami, o Dio, e conosci il mio cuore.",
"Ps 138,23"
],
[
"Ti lodo, perché mi hai fatto come un prodigio; meravigliose sono le tue opere, la mia anima lo sa bene.",
"Ps 138,14"
],
[
"Non dormiamo dunque come gli altri, ma vigiliamo e siamo sobri.",
"1 Thess 5,6"
],
[
"Non abbiate paura! Spalancate le porte a Cristo!",
"Hl. Johannes Paul II."
],
[
"Esaminate ogni cosa, tenete ciò che è buono.",
"1 Thess 5,21"
],
[
"Questa infatti è la volontà di Dio, la vostra santificazione.",
"1 Thess 4,3"
],
[
"Fuggite l’impurità!",
"1 Kor 6,18"
],
[
"Fuggi le passioni giovanili; cerca la giustizia, la fede, la speranza, la carità e la pace.",
"2 Tim 2,22"
],
[
"Dio infatti non ci ha dato uno spirito di timidezza, ma di forza, di carità e di prudenza.",
"2 Tim 1,7"
],
[
"Corriamo con perseveranza nella corsa che ci sta davanti, tenendo fisso lo sguardo su Gesù, autore e perfezionatore della fede.",
"Hebr 12,1-2"
],
[
"Gesù Cristo è lo stesso ieri, oggi e sempre.",
"Hebr 13,8"
],
[
"Tutti nascono come originali, ma molti muoiono come fotocopie.",
"Hl. Carlo Acutis"
],
[
"Voi siete stirpe eletta, sacerdozio regale, nazione santa.",
"1 Petr 2,9"
],
[
"Siate sobri, vegliate; resistetegli saldi nella fede.",
"1 Petr 5,8-9"
],
[
"Gettate in lui ogni vostra preoccupazione, perché egli ha cura di voi.",
"1 Petr 5,7"
],
[
"L’amore perfetto scaccia il timore.",
"1 Joh 4,18"
],
[
"Noi amiamo Dio, perché egli ci ha amati per primo.",
"1 Joh 4,19"
],
[
"Ecco, sto alla porta e busso.",
"Offb 3,20"
],
[
"Maria, da parte sua, custodiva tutte queste cose, meditandole nel suo cuore.",
"Lk 2,19"
],
[
"Mio Signore e mio Dio, togli da me tutto ciò che mi impedisce di venire a te.",
"Hl. Bruder Klaus"
],
[
"Ecco la serva del Signore: avvenga per me secondo la tua parola.",
"Lk 1,38"
],
[
"Qualsiasi cosa vi dica, fatela.",
"Joh 2,5"
],
[
"Va’ e d’ora in poi non peccare più.",
"Joh 8,11"
],
[
"Io sono venuto perché abbiano la vita e l’abbiano in abbondanza.",
"Joh 10,10"
],
[
"Vi lascio la pace, vi do la mia pace.",
"Joh 14,27"
],
[
"Siate misericordiosi, come il Padre vostro è misericordioso.",
"Lk 6,36"
],
[
"Beati gli operatori di pace, perché saranno chiamati figli di Dio!",
"Mt 5,9"
],
[
"La pace è sempre in Dio.",
"Hl. Bruder Klaus"
],
[
"Così risplenda la vostra luce davanti agli uomini, perché vedano le vostre opere buone e rendano gloria al Padre vostro che è nei cieli.",
"Mt 5,16"
],
[
"La lampada del corpo è l’occhio; se dunque il tuo occhio è puro, tutto il tuo corpo sarà luminoso.",
"Mt 6,22"
],
[
"Cercate prima il regno di Dio e la sua giustizia, e tutte queste cose vi saranno date in aggiunta.",
"Mt 6,33"
],
[
"E non ci indurre in tentazione, ma liberaci dal male.",
"Mt 6,13"
],
[
"Nulla è impossibile a Dio.",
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
