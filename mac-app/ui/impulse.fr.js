// Morgen-Impuls: ein Gedanke und eine Frage für den Tag, passend zur Phase des Weges.
(function () {
  const P = [
    { bis: 3, liste: [
      ["Le commencement est le pas le plus courageux. Tu n’as pas besoin d’être libre pour toujours aujourd’hui, seulement pour aujourd’hui.", "Quelle est aujourd’hui la chose qui m’aide à bien traverser la journée ?"],
      ["L’ancien schéma est bruyant, mais ce n’est pas toi. Tu es plus que ton envie.", "Dans quelle situation serai-je le plus faible aujourd’hui, et que ferai-je à la place ?"],
      ["Dieu ne demande pas la perfection, mais que tu recommences aujourd’hui.", "À qui puis-je dire honnêtement aujourd’hui comment je vais ?"],
      ["Une soirée vide est une porte ouverte. Une soirée planifiée est une porte fermée.", "Que fais-je concrètement ce soir à partir de 21 h ?"]] },
    { bis: 14, liste: [
      ["L’agitation et l’ennui sont des signes que ton cerveau réapprend. Ils passent.", "Comment veux-je faire face à l’ennui aujourd’hui s’il vient ?"],
      ["Chaque envie à laquelle tu ne cèdes pas s’affaiblit. Tu es en train d’entraîner la liberté.", "Quel mouvement j’intègre aujourd’hui pour faire baisser la pression ?"],
      ["La fatigue rend faible. Le sommeil fait partie de ton combat.", "Quand vais-je dormir aujourd’hui, et où sera alors mon appareil ?"],
      ["Les sentiments sont des messages. Derrière l’envie se cache souvent autre chose : stress, solitude, colère.", "Qu’est-ce que je ressens vraiment ce matin ?"],
      ["Tu n’es pas seul sur ce chemin. La communauté porte.", "Avec qui je passe consciemment du temps aujourd’hui ?"]] },
    { bis: 30, liste: [
      ["Quand cela devient facile, cela devient dangereux. « Juste une fois » est le plus vieux piège.", "Quelle pensée pourrait me bercer aujourd’hui d’une fausse sécurité ?"],
      ["Les routines sont comme une rampe : on ne remarque leur importance que quand on trébuche.", "Quelle routine veux-je garder consciemment aujourd’hui, même si elle semble inutile ?"],
      ["Ton « pourquoi » est ton ancre. Lis-le aujourd’hui avant que la journée ne t’emporte.", "Pourquoi ce chemin est-il important pour moi, en une phrase ?"],
      ["Être vigilant ne veut pas dire être anxieux, mais préparé.", "Quel est aujourd’hui mon plan « si… alors » pour le moment le plus difficile ?"]] },
    { bis: 90, liste: [
      ["La liberté grandit au quotidien : dans de petites décisions fidèles que personne ne voit.", "Quelle petite décision fidèle je prends aujourd’hui ?"],
      ["Le stress et le succès sont tous deux des déclencheurs. Tous deux ont besoin d’un bon équilibre.", "Qu’est-ce qui me repose vraiment aujourd’hui ?"],
      ["Les vraies relations remplissent le vide que les écrans ne font qu’engourdir.", "Qui j’appelle ou je rencontre aujourd’hui ?"],
      ["La gratitude élargit le cœur et rend l’envie petite.", "Pour quoi suis-je déjà reconnaissant aujourd’hui, avant que la journée commence ?"],
      ["Tu es en train de devenir une autre personne. Cela demande de la patience avec toi-même.", "Où est-ce que je remarque déjà que j’ai changé ?"]] },
    { bis: 1e9, liste: [
      ["La liberté n’est pas un but qu’on atteint, mais un chemin qu’on parcourt chaque jour.", "Comment je prends soin de ma liberté aujourd’hui ?"],
      ["L’humilité protège : celui qui se croit en sécurité démonte la clôture.", "Quelle protection veux-je garder consciemment ?"],
      ["Ce que tu as appris peut donner de l’espoir à quelqu’un d’autre.", "À qui pourrais-je offrir aujourd’hui une bonne parole ou du courage ?"],
      ["Dieu agit dans le secret. Beaucoup de petits jours donnent une vie nouvelle.", "Pour quoi veux-je remercier Dieu aujourd’hui ?"]] }
  ];
  // Allgemeine Impulse für den Modus «Sicher surfen und im Glauben wachsen» (ohne Reinheitsthema)
  const ALLGEMEIN = [
    ["Celui qui commence avec gratitude voit la journée avec d’autres yeux.", "Pour quoi suis-je reconnaissant ce matin ?"],
    ["Tout ne doit pas être fini aujourd’hui. L’important d’abord.", "Quelle est aujourd’hui ma tâche la plus importante ?"],
    ["Dieu n’est pas seulement à l’église, mais aussi au milieu de nous dans le quotidien.", "Où veux-je penser consciemment à Dieu aujourd’hui ?"],
    ["Un mot aimable ne coûte rien et peut changer toute une journée.", "À qui puis-je faire du bien aujourd’hui ?"],
    ["Le silence n’est pas un espace vide, mais un lieu de rencontre.", "Quand je prends aujourd’hui cinq minutes de silence ?"],
    ["L’écran est un bon serviteur, mais un mauvais maître.", "Pour quoi veux-je utiliser mon appareil aujourd’hui, et pour quoi pas ?"],
    ["Le repos fait partie de la journée comme le travail. Dieu aussi s’est reposé le septième jour.", "Quand je m’accorde aujourd’hui une vraie pause ?"],
    ["Celui qui pardonne devient lui-même libre.", "Y a-t-il quelqu’un à qui je voudrais pardonner aujourd’hui ?"],
    ["La petite fidélité au quotidien est plus grande qu’elle n’en a l’air.", "Quel petit devoir veux-je accomplir fidèlement aujourd’hui ?"],
    ["Le mouvement fait du bien au corps et à l’âme.", "Quand fais-je aujourd’hui quelques pas au grand air ?"],
    ["Dieu parle souvent doucement, à travers des personnes, des paroles et des rencontres.", "À quoi veux-je être attentif aujourd’hui ?"],
    ["Le soir fait partie de la journée. Une bonne fin offre un bon sommeil.", "Comment veux-je passer la soirée aujourd’hui ?"],
    ["La joie est un signe que Dieu est proche.", "Qu’est-ce qui m’a fait plaisir hier ?"],
    ["Chaque personne que je rencontre est un cadeau.", "Pour quelle personne de ma vie veux-je prier aujourd’hui ?"]
  ];
  const KRITISCH = [
    ["Aujourd’hui est un jour où c’était souvent difficile pour toi. Le savoir est ta force.", "Que fais-je aujourd’hui autrement que les dernières fois ?"],
    ["Les jours difficiles, la planification aide plus que la volonté.", "Où et avec qui je passe aujourd’hui les heures critiques ?"],
    ["Contacte aujourd’hui ta personne de confiance, pas seulement quand ça brûle.", "Quand vais-je lui écrire aujourd’hui, et que vais-je dire ?"]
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
