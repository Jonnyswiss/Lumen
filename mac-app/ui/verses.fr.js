// Jeden Tag ein anderes Wort: Bibel nach Allioli (Vulgata, gemeinfrei) und Worte von Heiligen
const VERSES = [
[
"Je suis la lumière du monde ; celui qui me suit ne marche pas dans les ténèbres, mais il aura la lumière de la vie.",
"Joh 8,12"
],
[
"Ta parole est une lampe devant mes pas, une lumière sur mon sentier.",
"Ps 118,105"
],
[
"Heureux les cœurs purs, car ils verront Dieu !",
"Mt 5,8"
],
[
"Le Seigneur est ma lumière et mon salut : de qui aurais-je crainte ?",
"Ps 26,1"
],
[
"Vous êtes la lumière du monde.",
"Mt 5,14"
],
[
"Je puis tout en celui qui me fortifie.",
"Phil 4,13"
],
[
"Veillez et priez, afin de ne pas entrer en tentation ; l’esprit est prompt, mais la chair est faible.",
"Mt 26,41"
],
[
"Notre cœur est sans repos tant qu’il ne repose en toi.",
"Hl. Augustinus"
],
[
"Ô Dieu, crée en moi un cœur pur, et renouvelle au-dedans de moi un esprit droit.",
"Ps 50,12"
],
[
"Dieu est fidèle ; il ne permettra pas que vous soyez tentés au-delà de vos forces.",
"1 Kor 10,13"
],
[
"Ne savez-vous pas que votre corps est le temple du Saint-Esprit qui est en vous, que vous avez reçu de Dieu, et que vous ne vous appartenez point ?",
"1 Kor 6,19"
],
[
"Tout ce qui est vrai, tout ce qui est honorable, tout ce qui est juste, tout ce qui est pur, tout ce qui est aimable, tout ce qui mérite l’approbation, voilà ce que vous devez avoir à cœur.",
"Phil 4,8"
],
[
"Et la lumière luit dans les ténèbres, et les ténèbres ne l’ont point reçue.",
"Joh 1,5"
],
[
"Venez à moi, vous tous qui êtes fatigués et chargés, et je vous soulagerai.",
"Mt 11,28"
],
[
"Ne crains pas, car je suis avec toi ; ne regarde pas avec inquiétude, car je suis ton Dieu.",
"Jes 41,10"
],
[
"Aime, et fais ce que tu veux.",
"Hl. Augustinus"
],
[
"Le Seigneur est mon berger, je ne manquerai de rien.",
"Ps 22,1"
],
[
"Ma grâce te suffit, car ma puissance s’accomplit dans la faiblesse.",
"2 Kor 12,9"
],
[
"Maintenant vous êtes lumière dans le Seigneur : marchez comme des enfants de lumière.",
"Eph 5,8-9"
],
[
"Soumettez-vous donc à Dieu ; résistez au diable, et il fuira loin de vous.",
"Jak 4,7"
],
[
"Approchez-vous de Dieu, et il s’approchera de vous.",
"Jak 4,8"
],
[
"Dieu est lumière, et il n’y a point en lui de ténèbres.",
"1 Joh 1,5"
],
[
"Si nous confessons nos péchés, il est fidèle et juste pour nous les pardonner et nous purifier de toute iniquité.",
"1 Joh 1,9"
],
[
"Que rien ne te trouble, que rien ne t’effraie. Qui a Dieu ne manque de rien. Dieu seul suffit.",
"Hl. Teresa von Ávila"
],
[
"Voici, je fais toutes choses nouvelles !",
"Offb 21,5"
],
[
"Soyez forts, et que votre cœur s’affermisse, vous tous qui espérez dans le Seigneur !",
"Ps 30,25"
],
[
"Détourne mes yeux de la vue des choses vaines, fais-moi vivre dans ta voie !",
"Ps 118,37"
],
[
"Comment le jeune homme rendra-t-il pure sa conduite ? En observant ta parole.",
"Ps 118,9"
],
[
"Garde ton cœur plus que toute autre chose, car de lui jaillissent les sources de la vie.",
"Spr 4,23"
],
[
"Ceux qui espèrent dans le Seigneur renouvellent leurs forces ; ils prennent des ailes comme les aigles.",
"Jes 40,31"
],
[
"Lève-toi, sois éclairée, car ta lumière est venue.",
"Jes 60,1"
],
[
"Seigneur, fais de moi un instrument de ta paix.",
"Gebet nach dem Hl. Franz von Assisi"
],
[
"Réjouissez-vous toujours dans le Seigneur ; je le répète, réjouissez-vous !",
"Phil 4,4"
],
[
"La charité est patiente, elle est bonne.",
"1 Kor 13,4"
],
[
"Comme le Père m’a aimé, moi aussi je vous ai aimés. Demeurez dans mon amour.",
"Joh 15,9"
],
[
"Je suis le chemin, la vérité et la vie.",
"Joh 14,6"
],
[
"La vérité vous rendra libres.",
"Joh 8,32"
],
[
"Que votre cœur ne se trouble point. Vous croyez en Dieu, croyez aussi en moi.",
"Joh 14,1"
],
[
"Demandez, et l’on vous donnera ; cherchez, et vous trouverez ; frappez, et l’on vous ouvrira.",
"Mt 7,7"
],
[
"Prie, espère et ne t’inquiète pas.",
"Hl. Pater Pio"
],
[
"Et voici que je suis avec vous tous les jours jusqu’à la fin du monde.",
"Mt 28,20"
],
[
"Ne te laisse pas vaincre par le mal, mais triomphe du mal par le bien.",
"Röm 12,21"
],
[
"Ne vous conformez pas au siècle présent, mais transformez-vous par le renouvellement de votre esprit.",
"Röm 12,2"
],
[
"Le fruit de l’Esprit, c’est la charité, la joie, la paix, la patience, la mansuétude, la bonté, la longanimité, la douceur, la foi, la modestie, la continence, la chasteté.",
"Gal 5,22-23"
],
[
"Car mon joug est doux, et mon fardeau léger.",
"Mt 11,30"
],
[
"Le Seigneur est proche de ceux qui ont le cœur brisé, et il sauve ceux qui ont l’esprit abattu.",
"Ps 33,19"
],
[
"Remets ton sort au Seigneur, et il te soutiendra ; il ne laissera jamais chanceler le juste.",
"Ps 54,23"
],
[
"Jésus, j’ai confiance en toi.",
"Hl. Faustyna Kowalska"
],
[
"Goûtez et voyez combien le Seigneur est bon ; heureux l’homme qui se confie en lui !",
"Ps 33,9"
],
[
"Car auprès de toi est la source de la vie ; par ta lumière nous voyons la lumière.",
"Ps 35,10"
],
[
"Envoie ta lumière et ta vérité : qu’elles me guident !",
"Ps 42,3"
],
[
"Seigneur, tu me sondes et tu me connais.",
"Ps 138,1"
],
[
"Sonde-moi, ô Dieu, et connais mon cœur.",
"Ps 138,23"
],
[
"Je te loue de ce que je suis une créature si merveilleuse ; tes œuvres sont admirables, et mon âme le reconnaît bien.",
"Ps 138,14"
],
[
"Ne dormons donc pas comme les autres, mais veillons et soyons sobres.",
"1 Thess 5,6"
],
[
"N’ayez pas peur ! Ouvrez grand les portes au Christ !",
"Hl. Johannes Paul II."
],
[
"Examinez tout ; retenez ce qui est bon.",
"1 Thess 5,21"
],
[
"Car ce que Dieu veut, c’est votre sanctification.",
"1 Thess 4,3"
],
[
"Fuyez l’impureté !",
"1 Kor 6,18"
],
[
"Fuis les passions de la jeunesse, et recherche la justice, la foi, l’espérance, la charité et la paix.",
"2 Tim 2,22"
],
[
"Car Dieu ne nous a pas donné un esprit de timidité, mais un esprit de force, d’amour et de maîtrise de soi.",
"2 Tim 1,7"
],
[
"Courons avec persévérance l’épreuve qui nous est proposée, les yeux fixés sur Jésus, l’auteur et le consommateur de la foi.",
"Hebr 12,1-2"
],
[
"Jésus-Christ est le même hier et aujourd’hui ; il le sera éternellement.",
"Hebr 13,8"
],
[
"Tous naissent comme des originaux, mais beaucoup meurent comme des photocopies.",
"Hl. Carlo Acutis"
],
[
"Vous êtes une race choisie, un sacerdoce royal, une nation sainte.",
"1 Petr 2,9"
],
[
"Soyez sobres et veillez ; résistez-lui, fermes dans la foi.",
"1 Petr 5,8-9"
],
[
"Déchargez-vous sur lui de toutes vos inquiétudes, car il prend soin de vous.",
"1 Petr 5,7"
],
[
"L’amour parfait bannit la crainte.",
"1 Joh 4,18"
],
[
"Aimons donc Dieu, puisque Dieu nous a aimés le premier.",
"1 Joh 4,19"
],
[
"Voici que je me tiens à la porte, et je frappe.",
"Offb 3,20"
],
[
"Marie conservait toutes ces choses, les méditant dans son cœur.",
"Lk 2,19"
],
[
"Mon Seigneur et mon Dieu, enlève de moi tout ce qui m’empêche d’aller vers toi.",
"Hl. Bruder Klaus"
],
[
"Voici la servante du Seigneur ; qu’il me soit fait selon ta parole !",
"Lk 1,38"
],
[
"Tout ce qu’il vous dira, faites-le.",
"Joh 2,5"
],
[
"Va, et désormais ne pèche plus.",
"Joh 8,11"
],
[
"Je suis venu pour qu’elles aient la vie, et qu’elles l’aient en abondance.",
"Joh 10,10"
],
[
"Je vous laisse la paix, je vous donne ma paix.",
"Joh 14,27"
],
[
"Soyez miséricordieux, comme votre Père est miséricordieux.",
"Lk 6,36"
],
[
"Heureux les artisans de paix, car ils seront appelés fils de Dieu !",
"Mt 5,9"
],
[
"La paix est toujours en Dieu.",
"Hl. Bruder Klaus"
],
[
"Que votre lumière brille ainsi devant les hommes, afin qu’ils voient vos bonnes œuvres et qu’ils glorifient votre Père qui est dans les cieux.",
"Mt 5,16"
],
[
"La lampe du corps, c’est l’œil. Si ton œil est sain, tout ton corps sera dans la lumière.",
"Mt 6,22"
],
[
"Cherchez d’abord le royaume de Dieu et sa justice, et tout cela vous sera donné par surcroît.",
"Mt 6,33"
],
[
"Et ne nous laissez pas succomber à la tentation, mais délivrez-nous du mal.",
"Mt 6,13"
],
[
"Rien n’est impossible à Dieu.",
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
