// Gebete und Rosenkranz in vier Sprachen. Feste kirchliche Wortlaute, darum nicht über das Wörterbuch übersetzt.
// Jedes Gebet: t = Titel, g = Gruppe, ar = für welche Ausrichtung ('k' nur katholisch, 'g' katholisch + christlich),
// v = Vorbeter-Teil, a = Antwort-Teil (für das Wechselgebet). Ohne a wird das ganze Gebet gesprochen.
// Im Ave Maria steht {E} für den eingeschobenen Satz (Rosenkranz-Geheimnis), nur auf Deutsch üblich.
(typeof window !== "undefined" ? window : globalThis).LUMEN_GEBETE = {
  de: {
    gruppen: { grund: 'Grundgebete', tag: 'Durch den Tag', maria: 'Maria und die Heiligen' },
    gebete: {
      kreuz: { t: 'Kreuzzeichen', g: 'grund', ar: 'g', v: 'Im Namen des Vaters und des Sohnes und des Heiligen Geistes. Amen.' },
      vater: { t: 'Vater unser', g: 'grund', ar: 'g', v: 'Vater unser im Himmel, geheiligt werde dein Name. Dein Reich komme. Dein Wille geschehe, wie im Himmel, so auf Erden.', a: 'Unser tägliches Brot gib uns heute. Und vergib uns unsere Schuld, wie auch wir vergeben unsern Schuldigern. Und führe uns nicht in Versuchung, sondern erlöse uns von dem Bösen. Amen.' },
      ave: { t: 'Ave Maria', g: 'grund', ar: 'k', v: 'Gegrüsset seist du, Maria, voll der Gnade, der Herr ist mit dir. Du bist gebenedeit unter den Frauen, und gebenedeit ist die Frucht deines Leibes, Jesus{E}.', a: 'Heilige Maria, Mutter Gottes, bitte für uns Sünder, jetzt und in der Stunde unseres Todes. Amen.' },
      ehre: { t: 'Ehre sei dem Vater', g: 'grund', ar: 'g', v: 'Ehre sei dem Vater und dem Sohn und dem Heiligen Geist,', a: 'wie im Anfang, so auch jetzt und alle Zeit und in Ewigkeit. Amen.' },
      credo: { t: 'Glaubensbekenntnis', g: 'grund', ar: 'g', v: 'Ich glaube an Gott, den Vater, den Allmächtigen, den Schöpfer des Himmels und der Erde, und an Jesus Christus, seinen eingeborenen Sohn, unsern Herrn, empfangen durch den Heiligen Geist, geboren von der Jungfrau Maria, gelitten unter Pontius Pilatus, gekreuzigt, gestorben und begraben, hinabgestiegen in das Reich des Todes, am dritten Tage auferstanden von den Toten, aufgefahren in den Himmel; er sitzt zur Rechten Gottes, des allmächtigen Vaters; von dort wird er kommen, zu richten die Lebenden und die Toten. Ich glaube an den Heiligen Geist, die heilige katholische Kirche, Gemeinschaft der Heiligen, Vergebung der Sünden, Auferstehung der Toten und das ewige Leben. Amen.' },
      fatima: { t: 'O mein Jesus', g: 'grund', ar: 'k', v: 'O mein Jesus, verzeih uns unsere Sünden, bewahre uns vor dem Feuer der Hölle, führe alle Seelen in den Himmel, besonders jene, die deiner Barmherzigkeit am meisten bedürfen.' },
      morgen: { t: 'Morgengebet', g: 'tag', ar: 'g', v: 'Herr, ich danke dir für die Ruhe der Nacht und für diesen neuen Tag. Ich lege ihn in deine Hände: meine Arbeit, meine Begegnungen, meine Freuden und meine Sorgen. Gib mir ein waches Herz und die Kraft, das Gute zu tun. Bewahre mich heute vor jeder Sünde und lass mich dir in allem gefallen. Amen.' },
      engel: { t: 'Der Engel des Herrn', g: 'tag', ar: 'k', v: 'Der Engel des Herrn brachte Maria die Botschaft, und sie empfing vom Heiligen Geist. Gegrüsset seist du, Maria … Maria sprach: Siehe, ich bin die Magd des Herrn, mir geschehe nach deinem Wort. Gegrüsset seist du, Maria … Und das Wort ist Fleisch geworden und hat unter uns gewohnt. Gegrüsset seist du, Maria … Bitte für uns, heilige Gottesmutter, dass wir würdig werden der Verheissungen Christi. Lasset uns beten. Allmächtiger Gott, giesse deine Gnade in unsere Herzen ein. Durch die Botschaft des Engels haben wir die Menschwerdung Christi, deines Sohnes, erkannt. Lass uns durch sein Leiden und Kreuz zur Herrlichkeit der Auferstehung gelangen. Darum bitten wir durch Christus, unsern Herrn. Amen.' },
      tisch: { t: 'Tischgebet', g: 'tag', ar: 'g', v: 'Segne, Herr, uns und diese Gaben, die wir von deiner Güte nun empfangen, durch Christus, unsern Herrn. Amen.' },
      abend: { t: 'Abendgebet', g: 'tag', ar: 'g', v: 'Herr, der Tag geht zu Ende. Ich danke dir für alles Gute, das ich heute empfangen habe. Verzeih mir, wo ich gefehlt habe, und heile, was verwundet ist. Behüte in dieser Nacht mich und alle, die ich liebe. In deine Hände lege ich meinen Geist. Amen.' },
      salve: { t: 'Salve Regina', g: 'maria', ar: 'k', v: 'Sei gegrüsst, o Königin, Mutter der Barmherzigkeit, unser Leben, unsre Wonne und unsere Hoffnung, sei gegrüsst! Zu dir rufen wir verbannte Kinder Evas, zu dir seufzen wir trauernd und weinend in diesem Tal der Tränen. Wohlan denn, unsre Fürsprecherin, deine barmherzigen Augen wende uns zu, und nach diesem Elend zeige uns Jesus, die gebenedeite Frucht deines Leibes. O gütige, o milde, o süsse Jungfrau Maria.' },
      schutzengel: { t: 'Schutzengelgebet', g: 'maria', ar: 'k', v: 'Heiliger Schutzengel mein, lass mich dir empfohlen sein. In allen Nöten steh mir bei und halte mich von Sünden frei. An diesem Tag, in dieser Nacht, nimm mich in deine Hut und Wacht. Amen.' },
      michael: { t: 'Gebet zum heiligen Michael', g: 'maria', ar: 'k', v: 'Heiliger Erzengel Michael, verteidige uns im Kampfe; gegen die Bosheit und die Nachstellungen des Teufels sei unser Schutz. Gott gebiete ihm, so bitten wir flehentlich; du aber, Fürst der himmlischen Heerscharen, stosse den Satan und die anderen bösen Geister, die zum Verderben der Seelen die Welt durchstreifen, durch die Kraft Gottes in die Hölle. Amen.' }
    },
    rk: {
      titel: 'Rosenkranz', anfangE: [', der in uns den Glauben vermehre', ', der in uns die Hoffnung stärke', ', der in uns die Liebe entzünde'],
      reihen: {
        freud: { t: 'Die freudenreichen Geheimnisse', k: 'Freudenreich', g: [
          ['Die Verkündigung', ', den du, o Jungfrau, vom Heiligen Geist empfangen hast', 'Lk 1,26–38'],
          ['Die Heimsuchung', ', den du, o Jungfrau, zu Elisabeth getragen hast', 'Lk 1,39–56'],
          ['Die Geburt Jesu', ', den du, o Jungfrau, geboren hast', 'Lk 2,1–20'],
          ['Die Darstellung im Tempel', ', den du, o Jungfrau, im Tempel aufgeopfert hast', 'Lk 2,22–38'],
          ['Das Wiederfinden im Tempel', ', den du, o Jungfrau, im Tempel wiedergefunden hast', 'Lk 2,41–52']] },
        licht: { t: 'Die lichtreichen Geheimnisse', k: 'Lichtreich', g: [
          ['Die Taufe im Jordan', ', der von Johannes getauft worden ist', 'Mt 3,13–17'],
          ['Die Hochzeit zu Kana', ', der sich bei der Hochzeit in Kana offenbart hat', 'Joh 2,1–12'],
          ['Die Verkündigung des Reiches Gottes', ', der uns das Reich Gottes verkündet hat', 'Mk 1,14–15'],
          ['Die Verklärung', ', der auf dem Berg verklärt worden ist', 'Mt 17,1–8'],
          ['Die Einsetzung der Eucharistie', ', der uns die Eucharistie geschenkt hat', 'Mt 26,26–29']] },
        schmerz: { t: 'Die schmerzhaften Geheimnisse', k: 'Schmerzhaft', g: [
          ['Das Gebet am Ölberg', ', der für uns Blut geschwitzt hat', 'Lk 22,39–46'],
          ['Die Geisselung', ', der für uns gegeisselt worden ist', 'Mk 15,15'],
          ['Die Dornenkrönung', ', der für uns mit Dornen gekrönt worden ist', 'Mt 27,27–31'],
          ['Die Kreuztragung', ', der für uns das schwere Kreuz getragen hat', 'Joh 19,17'],
          ['Die Kreuzigung', ', der für uns gekreuzigt worden ist', 'Lk 23,33–46']] },
        glorreich: { t: 'Die glorreichen Geheimnisse', k: 'Glorreich', g: [
          ['Die Auferstehung', ', der von den Toten auferstanden ist', 'Mt 28,1–10'],
          ['Die Himmelfahrt', ', der in den Himmel aufgefahren ist', 'Apg 1,6–11'],
          ['Die Sendung des Heiligen Geistes', ', der uns den Heiligen Geist gesandt hat', 'Apg 2,1–13'],
          ['Die Aufnahme Mariens in den Himmel', ', der dich, o Jungfrau, in den Himmel aufgenommen hat', 'Offb 12,1'],
          ['Die Krönung Mariens', ', der dich, o Jungfrau, im Himmel gekrönt hat', 'Offb 12,1']] }
      }
    }
  },
  fr: {
    gruppen: { grund: 'Prières de base', tag: 'Au fil du jour', maria: 'Marie et les saints' },
    gebete: {
      kreuz: { t: 'Signe de croix', g: 'grund', ar: 'g', v: 'Au nom du Père, et du Fils, et du Saint-Esprit. Amen.' },
      vater: { t: 'Notre Père', g: 'grund', ar: 'g', v: 'Notre Père, qui es aux cieux, que ton nom soit sanctifié, que ton règne vienne, que ta volonté soit faite sur la terre comme au ciel.', a: 'Donne-nous aujourd’hui notre pain de ce jour. Pardonne-nous nos offenses, comme nous pardonnons aussi à ceux qui nous ont offensés. Et ne nous laisse pas entrer en tentation, mais délivre-nous du Mal. Amen.' },
      ave: { t: 'Je vous salue, Marie', g: 'grund', ar: 'k', v: 'Je vous salue, Marie, pleine de grâce ; le Seigneur est avec vous. Vous êtes bénie entre toutes les femmes, et Jésus, le fruit de vos entrailles, est béni.', a: 'Sainte Marie, Mère de Dieu, priez pour nous, pauvres pécheurs, maintenant et à l’heure de notre mort. Amen.' },
      ehre: { t: 'Gloire au Père', g: 'grund', ar: 'g', v: 'Gloire au Père, et au Fils, et au Saint-Esprit,', a: 'comme il était au commencement, maintenant et toujours, et pour les siècles des siècles. Amen.' },
      credo: { t: 'Je crois en Dieu', g: 'grund', ar: 'g', v: 'Je crois en Dieu, le Père tout-puissant, Créateur du ciel et de la terre. Et en Jésus-Christ, son Fils unique, notre Seigneur, qui a été conçu du Saint-Esprit, est né de la Vierge Marie, a souffert sous Ponce Pilate, a été crucifié, est mort et a été enseveli, est descendu aux enfers, le troisième jour est ressuscité des morts, est monté aux cieux, est assis à la droite de Dieu le Père tout-puissant, d’où il viendra juger les vivants et les morts. Je crois en l’Esprit-Saint, à la sainte Église catholique, à la communion des saints, à la rémission des péchés, à la résurrection de la chair, à la vie éternelle. Amen.' },
      fatima: { t: 'Ô mon Jésus', g: 'grund', ar: 'k', v: 'Ô mon Jésus, pardonnez-nous nos péchés, préservez-nous du feu de l’enfer, et conduisez au ciel toutes les âmes, surtout celles qui ont le plus besoin de votre miséricorde.' },
      morgen: { t: 'Prière du matin', g: 'tag', ar: 'g', v: 'Seigneur, je te rends grâce pour le repos de la nuit et pour ce jour nouveau. Je le remets entre tes mains : mon travail, mes rencontres, mes joies et mes soucis. Donne-moi un cœur éveillé et la force de faire le bien. Garde-moi aujourd’hui de tout péché et fais que je te plaise en toute chose. Amen.' },
      engel: { t: 'L’Angélus', g: 'tag', ar: 'k', v: 'L’ange du Seigneur apporta l’annonce à Marie, et elle conçut du Saint-Esprit. Je vous salue, Marie … Voici la servante du Seigneur, qu’il me soit fait selon votre parole. Je vous salue, Marie … Et le Verbe s’est fait chair, et il a habité parmi nous. Je vous salue, Marie … Priez pour nous, sainte Mère de Dieu, afin que nous soyons rendus dignes des promesses du Christ. Prions. Que ta grâce, Seigneur notre Père, se répande en nos cœurs : par le message de l’ange, tu nous as fait connaître l’incarnation de ton Fils bien-aimé ; conduis-nous, par sa passion et par sa croix, jusqu’à la gloire de la résurrection. Par Jésus, le Christ, notre Seigneur. Amen.' },
      tisch: { t: 'Bénédicité', g: 'tag', ar: 'g', v: 'Bénissez-nous, Seigneur, bénissez ce repas, ceux qui l’ont préparé, et procurez du pain à ceux qui n’en ont pas. Amen.' },
      abend: { t: 'Prière du soir', g: 'tag', ar: 'g', v: 'Seigneur, le jour s’achève. Merci pour tout le bien que j’ai reçu aujourd’hui. Pardonne-moi là où j’ai manqué, et guéris ce qui est blessé. Garde-moi cette nuit, ainsi que tous ceux que j’aime. Entre tes mains, je remets mon esprit. Amen.' },
      salve: { t: 'Salve Regina', g: 'maria', ar: 'k', v: 'Salut, ô Reine, Mère de miséricorde, notre vie, notre douceur, notre espérance, salut ! Enfants d’Ève, exilés, nous crions vers vous ; vers vous nous soupirons, gémissant et pleurant dans cette vallée de larmes. Ô vous, notre avocate, tournez vers nous vos regards miséricordieux. Et après cet exil, montrez-nous Jésus, le fruit béni de vos entrailles. Ô clémente, ô miséricordieuse, ô douce Vierge Marie.' },
      schutzengel: { t: 'Prière à l’ange gardien', g: 'maria', ar: 'k', v: 'Ange de Dieu, qui êtes mon gardien, et à qui j’ai été confié par la bonté divine, éclairez-moi, protégez-moi, dirigez-moi et gouvernez-moi. Amen.' },
      michael: { t: 'Prière à saint Michel', g: 'maria', ar: 'k', v: 'Saint Michel Archange, défendez-nous dans le combat ; soyez notre secours contre la malice et les embûches du démon. Que Dieu exerce sur lui son empire, nous le demandons en suppliant ; et vous, Prince de la milice céleste, par la puissance divine, repoussez en enfer Satan et les autres esprits mauvais qui rôdent dans le monde pour la perte des âmes. Amen.' }
    },
    rk: {
      titel: 'Chapelet', anfangE: ['', '', ''],
      reihen: {
        freud: { t: 'Les mystères joyeux', k: 'Joyeux', g: [['L’Annonciation', '', 'Lc 1,26–38'], ['La Visitation', '', 'Lc 1,39–56'], ['La Nativité', '', 'Lc 2,1–20'], ['La Présentation au Temple', '', 'Lc 2,22–38'], ['Le Recouvrement de Jésus au Temple', '', 'Lc 2,41–52']] },
        licht: { t: 'Les mystères lumineux', k: 'Lumineux', g: [['Le Baptême de Jésus', '', 'Mt 3,13–17'], ['Les Noces de Cana', '', 'Jn 2,1–12'], ['L’Annonce du Royaume', '', 'Mc 1,14–15'], ['La Transfiguration', '', 'Mt 17,1–8'], ['L’Institution de l’Eucharistie', '', 'Mt 26,26–29']] },
        schmerz: { t: 'Les mystères douloureux', k: 'Douloureux', g: [['L’Agonie à Gethsémani', '', 'Lc 22,39–46'], ['La Flagellation', '', 'Mc 15,15'], ['Le Couronnement d’épines', '', 'Mt 27,27–31'], ['Le Portement de croix', '', 'Jn 19,17'], ['La Crucifixion', '', 'Lc 23,33–46']] },
        glorreich: { t: 'Les mystères glorieux', k: 'Glorieux', g: [['La Résurrection', '', 'Mt 28,1–10'], ['L’Ascension', '', 'Ac 1,6–11'], ['La Pentecôte', '', 'Ac 2,1–13'], ['L’Assomption de Marie', '', 'Ap 12,1'], ['Le Couronnement de Marie', '', 'Ap 12,1']] }
      }
    }
  },
  it: {
    gruppen: { grund: 'Preghiere di base', tag: 'Durante il giorno', maria: 'Maria e i santi' },
    gebete: {
      kreuz: { t: 'Segno della croce', g: 'grund', ar: 'g', v: 'Nel nome del Padre e del Figlio e dello Spirito Santo. Amen.' },
      vater: { t: 'Padre nostro', g: 'grund', ar: 'g', v: 'Padre nostro, che sei nei cieli, sia santificato il tuo nome, venga il tuo regno, sia fatta la tua volontà, come in cielo così in terra.', a: 'Dacci oggi il nostro pane quotidiano, e rimetti a noi i nostri debiti come anche noi li rimettiamo ai nostri debitori, e non abbandonarci alla tentazione, ma liberaci dal male. Amen.' },
      ave: { t: 'Ave Maria', g: 'grund', ar: 'k', v: 'Ave, o Maria, piena di grazia, il Signore è con te. Tu sei benedetta fra le donne e benedetto è il frutto del tuo seno, Gesù.', a: 'Santa Maria, Madre di Dio, prega per noi peccatori, adesso e nell’ora della nostra morte. Amen.' },
      ehre: { t: 'Gloria al Padre', g: 'grund', ar: 'g', v: 'Gloria al Padre e al Figlio e allo Spirito Santo.', a: 'Come era nel principio, e ora e sempre, nei secoli dei secoli. Amen.' },
      credo: { t: 'Credo', g: 'grund', ar: 'g', v: 'Io credo in Dio, Padre onnipotente, creatore del cielo e della terra; e in Gesù Cristo, suo unico Figlio, nostro Signore, il quale fu concepito di Spirito Santo, nacque da Maria Vergine, patì sotto Ponzio Pilato, fu crocifisso, morì e fu sepolto; discese agli inferi; il terzo giorno risuscitò da morte; salì al cielo, siede alla destra di Dio Padre onnipotente; di là verrà a giudicare i vivi e i morti. Credo nello Spirito Santo, la santa Chiesa cattolica, la comunione dei santi, la remissione dei peccati, la risurrezione della carne, la vita eterna. Amen.' },
      fatima: { t: 'O Gesù mio', g: 'grund', ar: 'k', v: 'O Gesù mio, perdona le nostre colpe, preservaci dal fuoco dell’inferno, porta in cielo tutte le anime, specialmente le più bisognose della tua misericordia.' },
      morgen: { t: 'Preghiera del mattino', g: 'tag', ar: 'g', v: 'Signore, ti ringrazio per il riposo della notte e per questo nuovo giorno. Lo metto nelle tue mani: il mio lavoro, i miei incontri, le mie gioie e le mie preoccupazioni. Dammi un cuore vigile e la forza di fare il bene. Custodiscimi oggi da ogni peccato e fa’ che in tutto io ti sia gradito. Amen.' },
      engel: { t: 'Angelus', g: 'tag', ar: 'k', v: 'L’angelo del Signore portò l’annuncio a Maria, ed ella concepì per opera dello Spirito Santo. Ave Maria … Eccomi, sono la serva del Signore, si compia in me la tua parola. Ave Maria … E il Verbo si fece carne, e venne ad abitare in mezzo a noi. Ave Maria … Prega per noi, santa Madre di Dio, perché siamo resi degni delle promesse di Cristo. Preghiamo. Infondi nel nostro spirito la tua grazia, o Padre; tu, che nell’annunzio dell’angelo ci hai rivelato l’incarnazione del tuo Figlio, per la sua passione e la sua croce guidaci alla gloria della risurrezione. Per Cristo nostro Signore. Amen.' },
      tisch: { t: 'Preghiera prima dei pasti', g: 'tag', ar: 'g', v: 'Benedici, Signore, noi e questi doni che stiamo per ricevere dalla tua bontà. Per Cristo nostro Signore. Amen.' },
      abend: { t: 'Preghiera della sera', g: 'tag', ar: 'g', v: 'Signore, il giorno volge al termine. Ti ringrazio per tutto il bene che oggi ho ricevuto. Perdonami dove ho mancato e guarisci ciò che è ferito. Custodisci in questa notte me e tutti quelli che amo. Nelle tue mani affido il mio spirito. Amen.' },
      salve: { t: 'Salve Regina', g: 'maria', ar: 'k', v: 'Salve, Regina, madre di misericordia, vita, dolcezza e speranza nostra, salve. A te ricorriamo, esuli figli di Eva; a te sospiriamo, gementi e piangenti in questa valle di lacrime. Orsù dunque, avvocata nostra, rivolgi a noi gli occhi tuoi misericordiosi. E mostraci, dopo questo esilio, Gesù, il frutto benedetto del tuo seno. O clemente, o pia, o dolce Vergine Maria.' },
      schutzengel: { t: 'Angelo di Dio', g: 'maria', ar: 'k', v: 'Angelo di Dio, che sei il mio custode, illumina, custodisci, reggi e governa me, che ti fui affidato dalla pietà celeste. Amen.' },
      michael: { t: 'Preghiera a san Michele', g: 'maria', ar: 'k', v: 'San Michele Arcangelo, difendici nella battaglia; contro le malvagità e le insidie del diavolo sii nostro aiuto. Ti preghiamo supplici: che il Signore lo comandi! E tu, principe della milizia celeste, con la potenza che ti viene da Dio, ricaccia nell’inferno Satana e gli altri spiriti maligni che si aggirano per il mondo a perdizione delle anime. Amen.' }
    },
    rk: {
      titel: 'Rosario', anfangE: ['', '', ''],
      reihen: {
        freud: { t: 'I misteri gaudiosi', k: 'Gaudiosi', g: [['L’Annunciazione', '', 'Lc 1,26–38'], ['La Visitazione', '', 'Lc 1,39–56'], ['La Nascita di Gesù', '', 'Lc 2,1–20'], ['La Presentazione al Tempio', '', 'Lc 2,22–38'], ['Il Ritrovamento di Gesù nel Tempio', '', 'Lc 2,41–52']] },
        licht: { t: 'I misteri luminosi', k: 'Luminosi', g: [['Il Battesimo di Gesù', '', 'Mt 3,13–17'], ['Le Nozze di Cana', '', 'Gv 2,1–12'], ['L’Annuncio del Regno', '', 'Mc 1,14–15'], ['La Trasfigurazione', '', 'Mt 17,1–8'], ['L’Istituzione dell’Eucaristia', '', 'Mt 26,26–29']] },
        schmerz: { t: 'I misteri dolorosi', k: 'Dolorosi', g: [['L’Agonia nell’orto', '', 'Lc 22,39–46'], ['La Flagellazione', '', 'Mc 15,15'], ['La Coronazione di spine', '', 'Mt 27,27–31'], ['La Salita al Calvario', '', 'Gv 19,17'], ['La Crocifissione', '', 'Lc 23,33–46']] },
        glorreich: { t: 'I misteri gloriosi', k: 'Gloriosi', g: [['La Risurrezione', '', 'Mt 28,1–10'], ['L’Ascensione', '', 'At 1,6–11'], ['La Pentecoste', '', 'At 2,1–13'], ['L’Assunzione di Maria', '', 'Ap 12,1'], ['L’Incoronazione di Maria', '', 'Ap 12,1']] }
      }
    }
  },
  en: {
    gruppen: { grund: 'Basic prayers', tag: 'Through the day', maria: 'Mary and the saints' },
    gebete: {
      kreuz: { t: 'Sign of the Cross', g: 'grund', ar: 'g', v: 'In the name of the Father, and of the Son, and of the Holy Spirit. Amen.' },
      vater: { t: 'Our Father', g: 'grund', ar: 'g', v: 'Our Father, who art in heaven, hallowed be thy name; thy kingdom come, thy will be done on earth as it is in heaven.', a: 'Give us this day our daily bread, and forgive us our trespasses, as we forgive those who trespass against us; and lead us not into temptation, but deliver us from evil. Amen.' },
      ave: { t: 'Hail Mary', g: 'grund', ar: 'k', v: 'Hail Mary, full of grace, the Lord is with thee. Blessed art thou amongst women, and blessed is the fruit of thy womb, Jesus.', a: 'Holy Mary, Mother of God, pray for us sinners, now and at the hour of our death. Amen.' },
      ehre: { t: 'Glory Be', g: 'grund', ar: 'g', v: 'Glory be to the Father, and to the Son, and to the Holy Spirit,', a: 'as it was in the beginning, is now, and ever shall be, world without end. Amen.' },
      credo: { t: 'Apostles’ Creed', g: 'grund', ar: 'g', v: 'I believe in God, the Father almighty, Creator of heaven and earth, and in Jesus Christ, his only Son, our Lord, who was conceived by the Holy Spirit, born of the Virgin Mary, suffered under Pontius Pilate, was crucified, died and was buried; he descended into hell; on the third day he rose again from the dead; he ascended into heaven, and is seated at the right hand of God the Father almighty; from there he will come to judge the living and the dead. I believe in the Holy Spirit, the holy catholic Church, the communion of saints, the forgiveness of sins, the resurrection of the body, and life everlasting. Amen.' },
      fatima: { t: 'O my Jesus', g: 'grund', ar: 'k', v: 'O my Jesus, forgive us our sins, save us from the fires of hell, lead all souls to heaven, especially those most in need of thy mercy.' },
      morgen: { t: 'Morning prayer', g: 'tag', ar: 'g', v: 'Lord, I thank you for the rest of the night and for this new day. I place it in your hands: my work, the people I meet, my joys and my worries. Give me a watchful heart and the strength to do good. Keep me from all sin today, and let me please you in everything. Amen.' },
      engel: { t: 'The Angelus', g: 'tag', ar: 'k', v: 'The Angel of the Lord declared unto Mary, and she conceived of the Holy Spirit. Hail Mary … Behold the handmaid of the Lord; be it done unto me according to thy word. Hail Mary … And the Word was made flesh, and dwelt among us. Hail Mary … Pray for us, O holy Mother of God, that we may be made worthy of the promises of Christ. Let us pray. Pour forth, we beseech thee, O Lord, thy grace into our hearts, that we, to whom the incarnation of Christ thy Son was made known by the message of an angel, may by his passion and cross be brought to the glory of his resurrection. Through the same Christ our Lord. Amen.' },
      tisch: { t: 'Grace before meals', g: 'tag', ar: 'g', v: 'Bless us, O Lord, and these thy gifts, which we are about to receive from thy bounty, through Christ our Lord. Amen.' },
      abend: { t: 'Evening prayer', g: 'tag', ar: 'g', v: 'Lord, the day is ending. Thank you for all the good I have received today. Forgive me where I have failed, and heal what is wounded. Watch over me tonight and over all whom I love. Into your hands I commend my spirit. Amen.' },
      salve: { t: 'Hail, Holy Queen', g: 'maria', ar: 'k', v: 'Hail, holy Queen, Mother of mercy, our life, our sweetness and our hope. To thee do we cry, poor banished children of Eve; to thee do we send up our sighs, mourning and weeping in this valley of tears. Turn then, most gracious advocate, thine eyes of mercy toward us; and after this our exile, show unto us the blessed fruit of thy womb, Jesus. O clement, O loving, O sweet Virgin Mary.' },
      schutzengel: { t: 'Guardian Angel Prayer', g: 'maria', ar: 'k', v: 'Angel of God, my guardian dear, to whom God’s love commits me here, ever this day be at my side, to light and guard, to rule and guide. Amen.' },
      michael: { t: 'Prayer to Saint Michael', g: 'maria', ar: 'k', v: 'Saint Michael the Archangel, defend us in battle. Be our protection against the wickedness and snares of the devil. May God rebuke him, we humbly pray; and do thou, O Prince of the heavenly host, by the power of God, cast into hell Satan and all the evil spirits who prowl about the world seeking the ruin of souls. Amen.' }
    },
    rk: {
      titel: 'Rosary', anfangE: ['', '', ''],
      reihen: {
        freud: { t: 'The Joyful Mysteries', k: 'Joyful', g: [['The Annunciation', '', 'Lk 1:26–38'], ['The Visitation', '', 'Lk 1:39–56'], ['The Nativity', '', 'Lk 2:1–20'], ['The Presentation in the Temple', '', 'Lk 2:22–38'], ['The Finding in the Temple', '', 'Lk 2:41–52']] },
        licht: { t: 'The Luminous Mysteries', k: 'Luminous', g: [['The Baptism in the Jordan', '', 'Mt 3:13–17'], ['The Wedding at Cana', '', 'Jn 2:1–12'], ['The Proclamation of the Kingdom', '', 'Mk 1:14–15'], ['The Transfiguration', '', 'Mt 17:1–8'], ['The Institution of the Eucharist', '', 'Mt 26:26–29']] },
        schmerz: { t: 'The Sorrowful Mysteries', k: 'Sorrowful', g: [['The Agony in the Garden', '', 'Lk 22:39–46'], ['The Scourging at the Pillar', '', 'Mk 15:15'], ['The Crowning with Thorns', '', 'Mt 27:27–31'], ['The Carrying of the Cross', '', 'Jn 19:17'], ['The Crucifixion', '', 'Lk 23:33–46']] },
        glorreich: { t: 'The Glorious Mysteries', k: 'Glorious', g: [['The Resurrection', '', 'Mt 28:1–10'], ['The Ascension', '', 'Acts 1:6–11'], ['The Descent of the Holy Spirit', '', 'Acts 2:1–13'], ['The Assumption of Mary', '', 'Rev 12:1'], ['The Coronation of Mary', '', 'Rev 12:1']] }
      }
    }
  }
};
// Geheimnisse je Wochentag (0 = Sonntag)
(typeof window !== "undefined" ? window : globalThis).LUMEN_RK_TAG = ['glorreich', 'freud', 'schmerz', 'glorreich', 'licht', 'schmerz', 'freud'];
