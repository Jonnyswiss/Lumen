// Jeden Tag ein anderes Wort: Bibel nach Allioli (Vulgata, gemeinfrei) und Worte von Heiligen
const VERSES = [
[
"I am the light of the world: he that followeth me walketh not in darkness, but shall have the light of life.",
"Joh 8,12"
],
[
"Thy word is a lamp to my feet, and a light to my paths.",
"Ps 118,105"
],
[
"Blessed are the clean of heart: for they shall see God.",
"Mt 5,8"
],
[
"The Lord is my light and my salvation, whom shall I fear?",
"Ps 26,1"
],
[
"You are the light of the world.",
"Mt 5,14"
],
[
"I can do all things in him who strengtheneth me.",
"Phil 4,13"
],
[
"Watch ye, and pray that ye enter not into temptation. The spirit indeed is willing, but the flesh weak.",
"Mt 26,41"
],
[
"Our heart is restless until it rests in you.",
"Hl. Augustinus"
],
[
"Create a clean heart in me, O God: and renew a right spirit within my bowels.",
"Ps 50,12"
],
[
"God is faithful, who will not suffer you to be tempted above that which you are able.",
"1 Kor 10,13"
],
[
"Know you not that your members are the temple of the Holy Ghost, who is in you, whom you have from God; and you are not your own?",
"1 Kor 6,19"
],
[
"Whatsoever things are true, whatsoever modest, whatsoever just, whatsoever holy, whatsoever lovely, whatsoever of good fame, think on these things.",
"Phil 4,8"
],
[
"And the light shineth in darkness, and the darkness did not comprehend it.",
"Joh 1,5"
],
[
"Come to me, all you that labour, and are burdened, and I will refresh you.",
"Mt 11,28"
],
[
"Fear not, for I am with thee: turn not aside, for I am thy God.",
"Jes 41,10"
],
[
"Love, and do what you will.",
"Hl. Augustinus"
],
[
"The Lord ruleth me: and I shall want nothing.",
"Ps 22,1"
],
[
"My grace is sufficient for thee; for power is made perfect in infirmity.",
"2 Kor 12,9"
],
[
"Now you are light in the Lord. Walk then as children of the light.",
"Eph 5,8-9"
],
[
"Be subject therefore to God, but resist the devil, and he will fly from you.",
"Jak 4,7"
],
[
"Draw nigh to God, and he will draw nigh to you.",
"Jak 4,8"
],
[
"God is light, and in him there is no darkness.",
"1 Joh 1,5"
],
[
"If we confess our sins, he is faithful and just, to forgive us our sins, and to cleanse us from all iniquity.",
"1 Joh 1,9"
],
[
"Let nothing disturb you, let nothing frighten you. Whoever has God lacks nothing. God alone suffices.",
"Hl. Teresa von Ávila"
],
[
"Behold, I make all things new.",
"Offb 21,5"
],
[
"Do ye manfully, and let your heart be strengthened, all ye that hope in the Lord.",
"Ps 30,25"
],
[
"Turn away my eyes that they may not behold vanity: quicken me in thy way.",
"Ps 118,37"
],
[
"By what doth a young man correct his way? By observing thy words.",
"Ps 118,9"
],
[
"With all watchfulness keep thy heart, because life issueth out from it.",
"Spr 4,23"
],
[
"They that hope in the Lord shall renew their strength, they shall take wings as eagles.",
"Jes 40,31"
],
[
"Arise, be enlightened, for thy light is come.",
"Jes 60,1"
],
[
"Lord, make me an instrument of your peace.",
"Gebet nach dem Hl. Franz von Assisi"
],
[
"Rejoice in the Lord always; again, I say, rejoice.",
"Phil 4,4"
],
[
"Charity is patient, is kind.",
"1 Kor 13,4"
],
[
"As the Father hath loved me, I also have loved you. Abide in my love.",
"Joh 15,9"
],
[
"I am the way, and the truth, and the life.",
"Joh 14,6"
],
[
"The truth shall make you free.",
"Joh 8,32"
],
[
"Let not your heart be troubled. You believe in God, believe also in me.",
"Joh 14,1"
],
[
"Ask, and it shall be given you: seek, and you shall find: knock, and it shall be opened to you.",
"Mt 7,7"
],
[
"Pray, hope and don’t worry.",
"Hl. Pater Pio"
],
[
"Behold I am with you all days, even to the consummation of the world.",
"Mt 28,20"
],
[
"Be not overcome by evil, but overcome evil by good.",
"Röm 12,21"
],
[
"Be not conformed to this world; but be reformed in the newness of your mind.",
"Röm 12,2"
],
[
"The fruit of the Spirit is charity, joy, peace, patience, benignity, goodness, longanimity, mildness, faith, modesty, continency, chastity.",
"Gal 5,22-23"
],
[
"For my yoke is sweet and my burden light.",
"Mt 11,30"
],
[
"The Lord is nigh unto them that are of a contrite heart: and he will save the humble of spirit.",
"Ps 33,19"
],
[
"Cast thy care upon the Lord, and he shall sustain thee: he shall not suffer the just to waver for ever.",
"Ps 54,23"
],
[
"Jesus, I trust in you.",
"Hl. Faustyna Kowalska"
],
[
"O taste, and see that the Lord is sweet: blessed is the man that hopeth in him.",
"Ps 33,9"
],
[
"For with thee is the fountain of life; and in thy light we shall see light.",
"Ps 35,10"
],
[
"Send forth thy light and thy truth: they have conducted me.",
"Ps 42,3"
],
[
"Lord, thou hast proved me, and known me.",
"Ps 138,1"
],
[
"Prove me, O God, and know my heart.",
"Ps 138,23"
],
[
"I will praise thee, for thou art fearfully magnified: wonderful are thy works, and my soul knoweth right well.",
"Ps 138,14"
],
[
"Therefore, let us not sleep, as others do; but let us watch, and be sober.",
"1 Thess 5,6"
],
[
"Do not be afraid! Open wide the doors for Christ!",
"Hl. Johannes Paul II."
],
[
"Prove all things; hold fast that which is good.",
"1 Thess 5,21"
],
[
"For this is the will of God, your sanctification.",
"1 Thess 4,3"
],
[
"Fly fornication.",
"1 Kor 6,18"
],
[
"But flee thou youthful desires, and pursue justice, faith, hope, charity, and peace.",
"2 Tim 2,22"
],
[
"For God hath not given us the spirit of fear: but of power, and of love, and of sobriety.",
"2 Tim 1,7"
],
[
"Let us run by patience to the fight proposed to us: looking on Jesus, the author and finisher of faith.",
"Hebr 12,1-2"
],
[
"Jesus Christ, yesterday, and today; and the same for ever.",
"Hebr 13,8"
],
[
"All are born as originals, but many die as photocopies.",
"Hl. Carlo Acutis"
],
[
"But you are a chosen generation, a kingly priesthood, a holy nation.",
"1 Petr 2,9"
],
[
"Be sober and watch; whom resist ye, strong in faith.",
"1 Petr 5,8-9"
],
[
"Casting all your care upon him, for he hath care of you.",
"1 Petr 5,7"
],
[
"Perfect charity casteth out fear.",
"1 Joh 4,18"
],
[
"Let us therefore love God, because God first hath loved us.",
"1 Joh 4,19"
],
[
"Behold, I stand at the gate, and knock.",
"Offb 3,20"
],
[
"But Mary kept all these words, pondering them in her heart.",
"Lk 2,19"
],
[
"My Lord and my God, take from me everything that keeps me from you.",
"Hl. Bruder Klaus"
],
[
"Behold the handmaid of the Lord; be it done to me according to thy word.",
"Lk 1,38"
],
[
"Whatsoever he shall say to you, do ye.",
"Joh 2,5"
],
[
"Go, and now sin no more.",
"Joh 8,11"
],
[
"I am come that they may have life, and may have it more abundantly.",
"Joh 10,10"
],
[
"Peace I leave with you, my peace I give unto you.",
"Joh 14,27"
],
[
"Be ye therefore merciful, as your Father also is merciful.",
"Lk 6,36"
],
[
"Blessed are the peacemakers: for they shall be called the children of God.",
"Mt 5,9"
],
[
"Peace is always in God.",
"Hl. Bruder Klaus"
],
[
"So let your light shine before men, that they may see your good works, and glorify your Father who is in heaven.",
"Mt 5,16"
],
[
"The light of thy body is thy eye. If thy eye be single, thy whole body shall be lightsome.",
"Mt 6,22"
],
[
"Seek ye therefore first the kingdom of God, and his justice, and all these things shall be added unto you.",
"Mt 6,33"
],
[
"And lead us not into temptation. But deliver us from evil.",
"Mt 6,13"
],
[
"No word shall be impossible with God.",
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
