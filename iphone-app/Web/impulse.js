// Morgen-Impuls: ein Gedanke und eine Frage für den Tag, passend zur Phase des Weges.
(function () {
  const P = [
    { bis: 3, liste: [
      ['Der Anfang ist der mutigste Schritt. Du musst heute nicht für immer frei sein, nur für heute.', 'Was ist heute meine eine Sache, die mir hilft, den Tag gut zu bestehen?'],
      ['Das alte Muster ist laut, aber es ist nicht du. Du bist mehr als dein Drang.', 'In welcher Situation werde ich heute am ehesten schwach, und was tue ich dann stattdessen?'],
      ['Gott verlangt nicht Vollkommenheit, sondern dass du heute wieder anfängst.', 'Wem kann ich heute ehrlich sagen, wie es mir geht?'],
      ['Ein leerer Abend ist ein offenes Tor. Ein geplanter Abend ist ein geschlossenes.', 'Was mache ich heute Abend ab 21 Uhr konkret?']] },
    { bis: 14, liste: [
      ['Unruhe und Langeweile sind Zeichen, dass dein Gehirn umlernt. Sie gehen vorbei.', 'Wie will ich heute mit Langeweile umgehen, wenn sie kommt?'],
      ['Jeder Drang, dem du nicht nachgibst, wird schwächer. Du trainierst gerade Freiheit.', 'Welche Bewegung baue ich heute ein, um Druck abzubauen?'],
      ['Müdigkeit macht schwach. Schlaf ist Teil deines Kampfes.', 'Wann gehe ich heute schlafen, und wo liegt mein Gerät dann?'],
      ['Gefühle sind Botschaften. Hinter dem Drang steckt oft etwas anderes: Stress, Einsamkeit, Ärger.', 'Was fühle ich heute Morgen wirklich?'],
      ['Du bist nicht allein auf diesem Weg. Gemeinschaft trägt.', 'Mit wem verbringe ich heute bewusst Zeit?']] },
    { bis: 30, liste: [
      ['Wenn es leicht wird, wird es gefährlich. «Nur einmal» ist der älteste Trick.', 'Welcher Gedanke könnte mich heute in falsche Sicherheit wiegen?'],
      ['Routinen sind wie ein Geländer: Man merkt erst, wie wichtig sie sind, wenn man stolpert.', 'Welche Routine will ich heute bewusst halten, auch wenn sie unnötig scheint?'],
      ['Dein Warum ist dein Anker. Lies es heute, bevor der Tag dich mitnimmt.', 'Warum ist mir dieser Weg wichtig, in einem Satz?'],
      ['Wachsam sein heisst nicht ängstlich sein, sondern vorbereitet.', 'Was ist heute mein Wenn-Dann-Plan für den schwierigsten Moment?']] },
    { bis: 90, liste: [
      ['Freiheit wächst im Alltag: in kleinen treuen Entscheidungen, die niemand sieht.', 'Welche kleine treue Entscheidung treffe ich heute?'],
      ['Stress und Erfolg sind beide Auslöser. Beide brauchen einen guten Ausgleich.', 'Was gibt mir heute echte Erholung?'],
      ['Echte Beziehungen füllen die Leere, die Bildschirme nur betäuben.', 'Wen rufe ich heute an oder treffe ich?'],
      ['Dankbarkeit macht das Herz weit und den Drang klein.', 'Wofür bin ich heute schon dankbar, bevor der Tag beginnt?'],
      ['Du bist dabei, ein anderer Mensch zu werden. Das braucht Geduld mit dir selbst.', 'Wo merke ich schon, dass ich mich verändert habe?']] },
    { bis: 1e9, liste: [
      ['Freiheit ist kein Ziel, das man erreicht, sondern ein Weg, den man täglich geht.', 'Wie pflege ich heute meine Freiheit?'],
      ['Demut schützt: Wer meint, er sei sicher, baut den Zaun ab.', 'Welchen Schutz will ich bewusst behalten?'],
      ['Was du gelernt hast, kann einem anderen Hoffnung geben.', 'Wem könnte ich heute ein gutes Wort oder Mut schenken?'],
      ['Gott wirkt im Verborgenen. Viele kleine Tage ergeben ein neues Leben.', 'Wofür will ich Gott heute danken?']] }
  ];
  const KRITISCH = [
    ['Heute ist ein Tag, an dem es für dich oft schwer wurde. Das zu wissen ist deine Stärke.', 'Was tue ich heute anders als die letzten Male?'],
    ['An schwierigen Tagen hilft Planung mehr als Willenskraft.', 'Wo und mit wem verbringe ich heute die kritischen Stunden?'],
    ['Melde dich heute bei deiner Vertrauensperson, nicht erst wenn es brennt.', 'Wann schreibe ich ihr heute, und was sage ich?']
  ];
  window.lumenImpulse = function (day, date, critical) {
    const d = date || new Date();
    const n = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
    const ph = P.find(p => (day || 1) <= p.bis) || P[P.length - 1];
    const liste = critical ? KRITISCH : ph.liste;
    const [gedanke, frage] = liste[n % liste.length];
    return { gedanke, frage, kritisch: !!critical };
  };
})();
