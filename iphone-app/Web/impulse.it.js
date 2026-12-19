// Morgen-Impuls: ein Gedanke und eine Frage für den Tag, passend zur Phase des Weges.
(function () {
  const P = [
    { bis: 3, liste: [
      ["L’inizio è il passo più coraggioso. Oggi non devi essere libero per sempre, solo per oggi.", "Qual è oggi l’unica cosa che mi aiuta a superare bene la giornata?"],
      ["Il vecchio schema è rumoroso, ma non sei tu. Sei più del tuo impulso.", "In quale situazione oggi sarò più debole, e che cosa farò invece?"],
      ["Dio non chiede la perfezione, ma che tu ricominci oggi.", "A chi posso dire oggi onestamente come sto?"],
      ["Una serata vuota è una porta aperta. Una serata pianificata è una porta chiusa.", "Che cosa faccio concretamente stasera dalle 21?"]] },
    { bis: 14, liste: [
      ["Inquietudine e noia sono segni che il tuo cervello sta reimparando. Passano.", "Come voglio affrontare la noia oggi, se arriva?"],
      ["Ogni impulso a cui non cedi si indebolisce. Stai allenando la libertà.", "Quale movimento inserisco oggi per scaricare la pressione?"],
      ["La stanchezza rende deboli. Il sonno fa parte della tua lotta.", "Quando vado a dormire oggi, e dove sarà il mio dispositivo?"],
      ["I sentimenti sono messaggi. Dietro l’impulso c’è spesso altro: stress, solitudine, rabbia.", "Che cosa sento davvero stamattina?"],
      ["Non sei solo su questo cammino. La comunità sostiene.", "Con chi passo oggi consapevolmente del tempo?"]] },
    { bis: 30, liste: [
      ["Quando diventa facile, diventa pericoloso. «Solo una volta» è il trucco più vecchio.", "Quale pensiero potrebbe cullarmi oggi in una falsa sicurezza?"],
      ["Le routine sono come un corrimano: ti accorgi di quanto sono importanti solo quando inciampi.", "Quale routine voglio mantenere oggi consapevolmente, anche se sembra inutile?"],
      ["Il tuo «perché» è la tua àncora. Leggilo oggi, prima che la giornata ti travolga.", "Perché questo cammino è importante per me, in una frase?"],
      ["Essere vigili non significa essere ansiosi, ma preparati.", "Qual è oggi il mio piano «se… allora» per il momento più difficile?"]] },
    { bis: 90, liste: [
      ["La libertà cresce nella vita quotidiana: in piccole decisioni fedeli che nessuno vede.", "Quale piccola decisione fedele prendo oggi?"],
      ["Stress e successo sono entrambi fattori scatenanti. Entrambi hanno bisogno di un buon equilibrio.", "Che cosa mi dà oggi un vero riposo?"],
      ["Le relazioni vere riempiono il vuoto che gli schermi si limitano a stordire.", "Chi chiamo o incontro oggi?"],
      ["La gratitudine allarga il cuore e rimpicciolisce l’impulso.", "Per che cosa sono già grato oggi, prima che inizi la giornata?"],
      ["Stai diventando un’altra persona. Questo richiede pazienza con te stesso.", "Dove noto già di essere cambiato?"]] },
    { bis: 1e9, liste: [
      ["La libertà non è una meta che si raggiunge, ma un cammino che si percorre ogni giorno.", "Come mi prendo cura oggi della mia libertà?"],
      ["L’umiltà protegge: chi si crede al sicuro smonta il recinto.", "Quale protezione voglio mantenere consapevolmente?"],
      ["Ciò che hai imparato può dare speranza a qualcun altro.", "A chi potrei donare oggi una buona parola o coraggio?"],
      ["Dio opera nel nascosto. Tanti piccoli giorni fanno una vita nuova.", "Per che cosa voglio ringraziare Dio oggi?"]] }
  ];
  // Allgemeine Impulse für den Modus «Sicher surfen und im Glauben wachsen» (ohne Reinheitsthema)
  const ALLGEMEIN = [
    ["Chi comincia con gratitudine vede la giornata con occhi diversi.", "Per che cosa sono grato stamattina?"],
    ["Non tutto deve essere finito oggi. Prima le cose importanti.", "Qual è oggi il mio compito più importante?"],
    ["Dio non è solo in chiesa, ma anche in mezzo a noi nella vita di ogni giorno.", "Dove voglio pensare consapevolmente a Dio oggi?"],
    ["Una parola gentile non costa nulla e può cambiare un’intera giornata.", "A chi posso fare del bene oggi?"],
    ["Il silenzio non è uno spazio vuoto, ma un luogo d’incontro.", "Quando mi prendo oggi cinque minuti di silenzio?"],
    ["Lo schermo è un buon servitore, ma un cattivo padrone.", "Per che cosa voglio usare oggi il mio dispositivo, e per che cosa no?"],
    ["Il riposo fa parte della giornata come il lavoro. Anche Dio si riposò il settimo giorno.", "Quando mi concedo oggi una vera pausa?"],
    ["Chi perdona diventa libero.", "C’è qualcuno a cui vorrei perdonare oggi?"],
    ["La piccola fedeltà quotidiana è più grande di quanto sembri.", "Quale piccolo dovere voglio compiere fedelmente oggi?"],
    ["Il movimento fa bene al corpo e all’anima.", "Quando faccio oggi qualche passo all’aria aperta?"],
    ["Dio parla spesso sottovoce, attraverso persone, parole e incontri.", "A che cosa voglio prestare ascolto oggi?"],
    ["La sera fa parte della giornata. Una buona conclusione regala un buon sonno.", "Come voglio trascorrere la serata oggi?"],
    ["La gioia è un segno che Dio è vicino.", "Che cosa mi ha dato gioia ieri?"],
    ["Ogni persona che incontro è un dono.", "Per quale persona della mia vita voglio pregare oggi?"]
  ];
  const KRITISCH = [
    ["Oggi è un giorno in cui per te spesso è stato difficile. Saperlo è la tua forza.", "Che cosa faccio oggi diversamente dalle ultime volte?"],
    ["Nei giorni difficili la pianificazione aiuta più della forza di volontà.", "Dove e con chi passo oggi le ore critiche?"],
    ["Fatti sentire oggi dalla tua persona di fiducia, non solo quando brucia.", "Quando le scrivo oggi, e che cosa dico?"]
  ];
  window.lumenImpulse = function (day, date, critical) {
    const d = date || new Date();
    const n = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
    const ph = P.find(p => (day || 1) <= p.bis) || P[P.length - 1];
    const glaube = document.documentElement.classList.contains('modus-glaube');
    const liste = glaube ? ALLGEMEIN : critical ? KRITISCH : ph.liste;
    critical = critical && !glaube;
    const [gedanke, frage] = liste[n % liste.length];
    return { gedanke, frage, kritisch: !!critical };
  };
})();
