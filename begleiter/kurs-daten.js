// Kurs «Gemeinsam unterwegs»: zwölf Lektionen, eine pro Woche, mit Gesprächsfragen für die Vertrauensperson.
// Gleicher Inhalt im Begleiter (begleiter/kurs-daten.js, Test prüft Gleichheit). Texte auf Deutsch, übersetzt über i18n.
// Felder: t Titel, kurz (eine Zeile für die Vertrauensperson), p Absätze, gl Satz für die Glaubens-Ausrichtungen,
// v Bibelwort [Text, Stelle] (Allioli), g Gedanke für «ohne Konfession», u Übung, f Fragen (ich), vp Fragen (du), tip für die Vertrauensperson
window.LUMEN_KURS = {
  titel: 'Gemeinsam unterwegs',
  lektionen: [
    {
      t: 'Warum gemeinsam?',
      kurz: 'Allein bleibt man in der Scham stecken. Zu zweit wird der Weg leichter.',
      p: [
        'Viele versuchen lange, allein von einer Gewohnheit loszukommen, und scheitern immer wieder. Das liegt nicht an mangelndem Willen. Was im Verborgenen bleibt, behält seine Macht. Sobald ein anderer Mensch davon weiss und trotzdem zu dir hält, verliert die Scham ihren Griff.',
        'Deine Vertrauensperson ist kein Richter und kein Aufpasser. Sie ist jemand, der dich mag und dir den Rücken stärkt. In diesem Kurs nehmt ihr euch jede Woche ein paar Minuten Zeit für ein ehrliches Gespräch.'
      ],
      gl: 'Auch Jesus schickte seine Jünger zu zweit aus. Niemand muss den Weg allein gehen.',
      v: ['Fällt der eine, so unterstützt ihn der andere; wehe dem, der allein ist!', 'Koh 4,10'],
      g: 'Wer nicht allein kämpft, hält länger durch.',
      u: 'Vereinbart einen festen Zeitpunkt für eure wöchentlichen Gespräche, zum Beispiel jeden Sonntagabend für 20 Minuten.',
      f: ['Warum habe ich gerade dich als Vertrauensperson gewählt?', 'Was wünsche ich mir von unseren Gesprächen, und was lieber nicht?', 'Wann und wie wollen wir uns jede Woche austauschen?'],
      vp: ['Warum hast du gerade mich gewählt?', 'Was wünschst du dir von unseren Gesprächen, und was lieber nicht?', 'Wann und wie wollen wir uns jede Woche austauschen?'],
      tip: 'Sag gleich am Anfang, dass nichts, was du hörst, eure Freundschaft beschädigt. Dieser Satz trägt durch den ganzen Kurs.'
    },
    {
      t: 'Ehrlich ohne Scham',
      kurz: 'Schuld sagt «ich habe etwas falsch gemacht», Scham sagt «ich bin falsch». Nur das Erste hilft weiter.',
      p: [
        'Schuld und Scham fühlen sich ähnlich an, wirken aber gegensätzlich. Schuld sagt: «Ich habe etwas falsch gemacht.» Daraus kann man lernen. Scham sagt: «Ich bin falsch.» Sie treibt in den Rückzug und oft genau zurück in die alte Gewohnheit.',
        'Ehrlichkeit gelingt leichter, wenn du über Situationen sprichst, nicht über deinen Wert als Mensch. Du bist mehr als deine schwächsten Momente.'
      ],
      gl: 'Gott sieht dich nicht durch die Brille deiner Fehler, sondern als sein geliebtes Kind.',
      v: ['Bekennet denn einander eure Sünden, und betet füreinander, damit ihr das Heil erlanget.', 'Jak 5,16'],
      g: 'Was ausgesprochen ist, verliert seine Macht.',
      u: 'Schreib dir diese Woche jeden Abend einen Satz ins Tagebuch: «Heute war ich ehrlich, als …»',
      f: ['Was fällt mir am schwersten, dir zu erzählen?', 'Woran merke ich, dass Scham statt Schuld spricht?', 'Wie kannst du reagieren, damit ich ehrlich bleiben kann?'],
      vp: ['Was fällt dir am schwersten, mir zu erzählen?', 'Woran merkst du, dass Scham statt Schuld spricht?', 'Wie soll ich reagieren, damit du ehrlich bleiben kannst?'],
      tip: 'Bedanke dich für jede ehrliche Antwort, bevor du irgendetwas anderes sagst. Ruhe in deiner Stimme ist wichtiger als die richtigen Worte.'
    },
    {
      t: 'Meine Auslöser',
      kurz: 'Hunger, Ärger, Einsamkeit, Müdigkeit: Wer seine Auslöser kennt, kann früher handeln.',
      p: [
        'Ein Rückfall beginnt selten im Moment selbst, sondern Stunden davor. Häufige Auslöser lassen sich mit vier Worten merken: hungrig, ärgerlich, einsam, müde. Dazu kommen Langeweile, Stress und bestimmte Orte oder Uhrzeiten.',
        'Lumen zeigt dir in der Statistik, zu welchen Zeiten es schwieriger ist. Wer seine Muster kennt, kann vorher etwas ändern, statt erst im letzten Moment zu kämpfen.'
      ],
      gl: 'Wachsam sein heisst nicht ängstlich sein, sondern klug mit den eigenen Kräften umgehen.',
      v: ['Wachet und betet, damit ihr nicht in Versuchung geratet! Der Geist zwar ist willig, das Fleisch aber ist schwach.', 'Mt 26,41'],
      g: 'Wer seine Muster kennt, ist ihnen nicht mehr ausgeliefert.',
      u: 'Notiere bei jedem schwierigen Moment kurz, wie du dich vorher gefühlt hast und wo du warst.',
      f: ['Welche Auslöser kenne ich bei mir am besten?', 'Zu welchen Zeiten oder an welchen Orten wird es schwierig?', 'Was könnte ich in diesen Momenten stattdessen tun?'],
      vp: ['Welche Auslöser kennst du bei dir am besten?', 'Zu welchen Zeiten oder an welchen Orten wird es schwierig?', 'Was könntest du in diesen Momenten stattdessen tun?'],
      tip: 'Frag nach dem Moment davor, nicht nach Einzelheiten danach. Das hilft mehr und beschämt nicht.'
    },
    {
      t: 'Der Drang ist eine Welle',
      kurz: 'Ein Drang steigt an und klingt nach 15 bis 20 Minuten von selbst ab. Wer das erlebt, verliert Angst davor.',
      p: [
        'Ein starker Drang fühlt sich an, als würde er nie aufhören. Die Forschung zeigt etwas anderes: Er steigt an, erreicht einen Höhepunkt und klingt nach etwa 15 bis 20 Minuten von selbst ab, wenn wir ihm nicht folgen. Wer das einmal bewusst erlebt hat, verliert ein Stück Angst vor dem nächsten Mal.',
        'Du musst den Drang nicht wegdrücken. Es reicht, ihn zu bemerken, ihm einen Namen zu geben und ruhig zu atmen, bis die Welle vorbeizieht.'
      ],
      gl: 'Du bist in diesem Moment nicht allein. Ein kurzes Gebet kann der Anker sein, der dich hält.',
      v: ['Gott aber ist getreu; er wird euch nicht über eure Kräfte versuchen lassen.', '1 Kor 10,13'],
      g: 'Jede Welle läuft aus. Du bist stärker als dieser Moment.',
      u: 'Wenn ein Drang kommt: Öffne in Lumen den Notfall und begleite die Welle. Gib danach ein, wie stark sie vorher und nachher war.',
      f: ['Wann habe ich diese Woche einen Drang bemerkt, und wie lange hat er gedauert?', 'Was hat mir geholfen, nicht nachzugeben, oder was hätte geholfen?', 'Wie kannst du mich in so einem Moment unterstützen?'],
      vp: ['Wann hast du diese Woche einen Drang bemerkt, und wie lange hat er gedauert?', 'Was hat dir geholfen, oder was hätte geholfen?', 'Wie kann ich dich in so einem Moment unterstützen?'],
      tip: 'Hör zuerst zu, bevor du Rat gibst. Lob jede ehrliche Antwort, auch wenn sie schwer ist.'
    },
    {
      t: 'Gedanken, die lügen',
      kurz: '«Nur noch einmal» und «Es ist eh egal»: Solche Sätze erkennen und ihnen widersprechen.',
      p: [
        'Vor einem Rückfall melden sich oft bestimmte Gedanken: «Nur noch einmal.» «Ich habe es verdient.» «Es merkt ja niemand.» «Jetzt ist es eh egal.» Sie klingen vernünftig, sind aber Ausreden des Drangs.',
        'Hilfreich ist, solche Sätze aufzuschreiben und eine ehrliche Antwort daneben zu setzen. Wer die Lüge schon kennt, fällt seltener darauf herein.'
      ],
      gl: 'Die Wahrheit macht frei. Halte den Lügen ein Wort entgegen, das du dir merken kannst.',
      v: ['Wandelt euch um durch die Erneuerung eures Geistes.', 'Röm 12,2'],
      g: 'Nicht jeder Gedanke sagt die Wahrheit.',
      u: 'Schreib deine drei häufigsten Ausreden auf und zu jeder eine ehrliche Antwort. Lege die Liste in Lumen als Wenn-Dann-Plan an.',
      f: ['Welcher Satz geht mir vor einem schwachen Moment am häufigsten durch den Kopf?', 'Was würde ich einem Freund antworten, der so denkt?', 'Welche Antwort will ich mir künftig selbst geben?'],
      vp: ['Welcher Satz geht dir vor einem schwachen Moment am häufigsten durch den Kopf?', 'Was würdest du einem Freund antworten, der so denkt?', 'Welche Antwort willst du dir künftig selbst geben?'],
      tip: 'Du musst die Gedanken nicht widerlegen. Es hilft schon, sie gemeinsam beim Namen zu nennen.'
    },
    {
      t: 'Wenn es passiert ist',
      kurz: 'Ein Rückfall ist kein Absturz. Entscheidend ist, wie schnell man wieder aufsteht.',
      p: [
        'Auf jedem Weg gibt es Rückschläge. Gefährlich ist weniger der Rückfall selbst als der Gedanke danach: «Jetzt ist alles verloren.» Er macht aus einem Ausrutscher eine lange Phase.',
        'Hilfreich ist ein fester Plan für danach: ehrlich sagen, was passiert ist, verstehen, was davor los war, und am selben Tag wieder neu beginnen. Jeder Tag zählt neu.'
      ],
      gl: 'Gottes Barmherzigkeit ist grösser als jeder Fall. Die Beichte ist ein Ort, an dem man wirklich neu beginnen kann.',
      v: ['Denn siebenmal fällt der Gerechte und steht wieder auf.', 'Spr 24,16'],
      g: 'Hinfallen gehört dazu. Aufstehen macht den Unterschied.',
      u: 'Schreib deinen Plan für danach auf: Wem sage ich es, was mache ich in der ersten Stunde, wie beginne ich neu?',
      f: ['Was ging mir nach dem letzten Rückfall durch den Kopf?', 'Was hilft mir, schnell wieder aufzustehen?', 'Wie möchte ich, dass du reagierst, wenn ich dir davon erzähle?'],
      vp: ['Was ging dir nach dem letzten Rückfall durch den Kopf?', 'Was hilft dir, schnell wieder aufzustehen?', 'Wie möchtest du, dass ich reagiere, wenn du mir davon erzählst?'],
      tip: 'Kein Vorwurf, keine Predigt. Erinnere an das, was schon gelungen ist, und hilf beim nächsten kleinen Schritt.'
    },
    {
      t: 'Die Leere füllen',
      kurz: 'Eine Gewohnheit lässt sich nicht nur weglassen. Es braucht etwas Gutes an ihrer Stelle.',
      p: [
        'Wer eine Gewohnheit aufgibt, spürt oft eine Lücke: Langeweile, Unruhe, ein leerer Abend. Wird sie nicht gefüllt, kehrt die alte Gewohnheit gern zurück.',
        'Bewegung, Musik, Handwerk, Freunde, ein Buch, Zeit draussen: Gute Ersatztätigkeiten geben dem Körper und dem Herzen etwas, das wirklich nährt. Plane sie bewusst ein, besonders zu deinen schwierigen Zeiten.'
      ],
      gl: 'Gott will dir nicht etwas wegnehmen, sondern dir ein volleres Leben schenken.',
      v: ['Ich bin gekommen, damit sie das Leben haben, und überreichlich haben.', 'Joh 10,10'],
      g: 'Was du nährst, wächst.',
      u: 'Trag in Lumen drei eigene Ersatztätigkeiten ein und plane eine davon fest für deine schwierigste Tageszeit.',
      f: ['Was hat mir früher Freude gemacht, das ich vernachlässigt habe?', 'Welche Zeiten fühlen sich am leersten an?', 'Was könnten wir einmal zusammen unternehmen?'],
      vp: ['Was hat dir früher Freude gemacht, das du vernachlässigt hast?', 'Welche Zeiten fühlen sich am leersten an?', 'Was könnten wir einmal zusammen unternehmen?'],
      tip: 'Schlag konkret etwas vor, das ihr gemeinsam machen könnt. Gemeinsame Zeit ist eine der stärksten Hilfen.'
    },
    {
      t: 'Würde und echte Nähe',
      kurz: 'Jeder Mensch hat eine Würde und ist kein Objekt. Echte Nähe braucht Zeit, Vertrauen und Treue.',
      p: [
        'Bilder und Filme zeigen Menschen oft, als wären sie nur Körper. Jeder Mensch auf einem Bildschirm hat aber eine Geschichte, eine Familie und eine Würde. Wer das sieht, schaut anders hin.',
        'Echte Nähe entsteht nicht auf Knopfdruck. Sie wächst durch Zeit, Ehrlichkeit, Rücksicht und Treue. Sie ist anspruchsvoller als jeder Ersatz, aber unendlich viel reicher.'
      ],
      gl: 'Jeder Mensch ist nach dem Bild Gottes geschaffen. Darin liegt seine Würde, und auch deine.',
      v: ['Und Gott schuf den Menschen nach seinem Bilde; nach dem Bilde Gottes schuf er ihn.', 'Gen 1,27'],
      g: 'Jeder Mensch ist ein Jemand, nie ein Etwas.',
      u: 'Wenn dir diese Woche ein Bild ins Auge springt, sag dir innerlich: «Das ist ein Mensch mit einer Würde.» Und schau dann bewusst weg.',
      f: ['Wie hat mein Blick auf andere Menschen sich verändert?', 'Was bedeutet echte Nähe für mich?', 'Wo wünsche ich mir mehr echte Beziehung in meinem Leben?'],
      vp: ['Wie hat dein Blick auf andere Menschen sich verändert?', 'Was bedeutet echte Nähe für dich?', 'Wo wünschst du dir mehr echte Beziehung in deinem Leben?'],
      tip: 'Dieses Thema kann persönlich werden. Teile ruhig, was dir selbst geholfen hat, ohne zu belehren.'
    },
    {
      t: 'Schlaf, Körper, Bildschirm',
      kurz: 'Wer müde ist, hat weniger Kraft. Schlaf, Bewegung und Bildschirmzeiten sind stille Verbündete.',
      p: [
        'Müdigkeit schwächt die Selbstkontrolle stärker als fast alles andere. Spätabends allein vor einem Bildschirm ist für viele die schwierigste Zeit.',
        'Feste Schlafenszeiten, Bewegung am Tag und ein Handy, das nachts nicht neben dem Bett liegt, sind unscheinbare, aber wirksame Schritte. Lumen hilft dir mit Schlafenszeit und Fokuszeiten.'
      ],
      gl: 'Dein Körper ist ein Geschenk. Gut für ihn zu sorgen ist auch eine Form von Dankbarkeit.',
      v: ['Oder wisset ihr nicht, dass eure Glieder ein Tempel des Heiligen Geistes sind?', '1 Kor 6,19'],
      g: 'Ein ausgeruhter Kopf trifft bessere Entscheidungen.',
      u: 'Stell in Lumen eine Schlafenszeit ein und leg dein Handy diese Woche nachts ausserhalb des Schlafzimmers.',
      f: ['Wie viel schlafe ich wirklich, und wie geht es mir damit?', 'Wann bin ich abends noch am Bildschirm, ohne es zu wollen?', 'Welche kleine Änderung probiere ich diese Woche aus?'],
      vp: ['Wie viel schläfst du wirklich, und wie geht es dir damit?', 'Wann bist du abends noch am Bildschirm, ohne es zu wollen?', 'Welche kleine Änderung probierst du diese Woche aus?'],
      tip: 'Frag in einer Woche nach, wie die kleine Änderung lief. Nachfragen zeigt, dass es dir wichtig ist.'
    },
    {
      t: 'Vergebung annehmen',
      kurz: 'Sich selbst zu vergeben ist kein Freibrief, sondern die Kraft für den nächsten Schritt.',
      p: [
        'Manche können anderen leicht vergeben, sich selbst aber kaum. Sie tragen alte Fehler mit sich herum und fühlen sich dauerhaft schuldig. Das raubt Kraft, die für den Weg nach vorn fehlt.',
        'Vergebung annehmen heisst nicht, etwas kleinzureden. Es heisst: Ich nehme es ernst, ich habe es bereut, und ich darf jetzt weitergehen.'
      ],
      gl: 'Wer Gott um Vergebung bittet, wird nicht abgewiesen. Lass dir das zusprechen, zum Beispiel in der Beichte.',
      v: ['Wenn wir unsere Sünden bekennen, so ist er treu und gerecht, dass er uns unsere Sünden vergibt.', '1 Joh 1,9'],
      g: 'Du darfst gnädig mit dir sein, so wie mit einem guten Freund.',
      u: 'Schreib einen kurzen Brief an dich selbst, so wie du einem guten Freund schreiben würdest, der sich Vorwürfe macht.',
      f: ['Wofür fällt es mir schwer, mir selbst zu vergeben?', 'Was würde sich ändern, wenn ich es könnte?', 'Was hilft mir, Vergebung wirklich anzunehmen?'],
      vp: ['Wofür fällt es dir schwer, dir selbst zu vergeben?', 'Was würde sich ändern, wenn du es könntest?', 'Was hilft dir, Vergebung wirklich anzunehmen?'],
      tip: 'Manchmal braucht es einen Menschen, der laut sagt: «Es ist gut, du darfst neu anfangen.» Das kannst du sein.'
    },
    {
      t: 'Für andere da sein',
      kurz: 'Freiheit wächst, wenn der Blick sich von sich selbst auf andere richtet.',
      p: [
        'Wer lange mit einer Gewohnheit ringt, kreist oft um sich selbst. Ein starker Schritt aus diesem Kreis ist, für andere da zu sein: helfen, zuhören, sich einsetzen.',
        'Das kann klein beginnen: jemanden anrufen, der allein ist, in einem Verein mithelfen, einem Nachbarn etwas abnehmen. Wer gebraucht wird, erlebt Sinn, und Sinn macht stark.'
      ],
      gl: 'Freiheit ist nicht nur Freiheit von etwas, sondern Freiheit für die Liebe.',
      v: ['Denn ihr seid zur Freiheit berufen, Brüder! … dienet einander durch die Liebe des Geistes.', 'Gal 5,13'],
      g: 'Wer anderen hilft, findet oft selbst Halt.',
      u: 'Tu diese Woche bewusst etwas Gutes für einen anderen Menschen, ohne dass er dafür etwas zurückgeben muss.',
      f: ['Für wen könnte ich diese Woche da sein?', 'Wann habe ich mich zuletzt richtig gebraucht gefühlt?', 'Wo könnte ich mich längerfristig einsetzen?'],
      vp: ['Für wen könntest du diese Woche da sein?', 'Wann hast du dich zuletzt richtig gebraucht gefühlt?', 'Wo könntest du dich längerfristig einsetzen?'],
      tip: 'Erzähl, wo du selbst erlebt hast, wie gut es tut, gebraucht zu werden.'
    },
    {
      t: 'Mein Weg weiter',
      kurz: 'Rückblick auf zwölf Wochen und ein eigener Plan für die Zeit danach.',
      p: [
        'Zwölf Wochen liegen hinter euch. Schau zurück: Was hat sich verändert? Was hat am meisten geholfen? Wo bist du noch unterwegs?',
        'Freiheit ist kein Ziel, das man einmal erreicht, sondern ein Weg, den man jeden Tag geht. Macht miteinander aus, wie ihr in Verbindung bleibt, zum Beispiel mit einem Gespräch pro Monat.'
      ],
      gl: 'Der dich bis hierher geführt hat, geht auch weiter mit.',
      v: ['Dass der, welcher in euch das gute Werk angefangen hat, es auch vollenden wird.', 'Phil 1,6'],
      g: 'Jeder Tag in Freiheit ist ein Geschenk, auch der nächste.',
      u: 'Schreib deinen Plan für die nächsten drei Monate: drei Dinge, die du beibehältst, und eine Sache, die du neu angehst.',
      f: ['Was hat sich in diesen zwölf Wochen verändert?', 'Was hat mir am meisten geholfen?', 'Wie wollen wir in Verbindung bleiben?'],
      vp: ['Was hat sich in diesen zwölf Wochen verändert?', 'Was hat dir am meisten geholfen?', 'Wie wollen wir in Verbindung bleiben?'],
      tip: 'Feiert den Abschluss, zum Beispiel mit einem gemeinsamen Essen. Sag, was dich an diesem Weg beeindruckt hat.'
    }
  ]
};
