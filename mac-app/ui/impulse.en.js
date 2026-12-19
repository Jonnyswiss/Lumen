// Morgen-Impuls: ein Gedanke und eine Frage für den Tag, passend zur Phase des Weges.
(function () {
  const P = [
    { bis: 3, liste: [
      ["The beginning is the bravest step. You don’t have to be free forever today, only for today.", "What is the one thing today that helps me get through the day well?"],
      ["The old pattern is loud, but it isn’t you. You are more than your urge.", "In which situation am I most likely to be weak today, and what will I do instead?"],
      ["God doesn’t ask for perfection, but that you start again today.", "Whom can I tell honestly today how I’m doing?"],
      ["An empty evening is an open door. A planned evening is a closed one.", "What exactly will I do this evening from 9 pm?"]] },
    { bis: 14, liste: [
      ["Restlessness and boredom are signs that your brain is relearning. They pass.", "How will I deal with boredom today if it comes?"],
      ["Every urge you don’t give in to gets weaker. You’re training freedom right now.", "What exercise will I build in today to release pressure?"],
      ["Tiredness makes you weak. Sleep is part of your fight.", "When will I go to sleep today, and where will my device be?"],
      ["Feelings are messages. Behind the urge there is often something else: stress, loneliness, anger.", "What do I really feel this morning?"],
      ["You are not alone on this path. Community carries you.", "Whom will I deliberately spend time with today?"]] },
    { bis: 30, liste: [
      ["When it gets easy, it gets dangerous. “Just once” is the oldest trick.", "Which thought could lull me into false security today?"],
      ["Routines are like a handrail: you only notice how important they are when you stumble.", "Which routine will I keep on purpose today, even if it seems unnecessary?"],
      ["Your why is your anchor. Read it today before the day carries you off.", "Why does this path matter to me, in one sentence?"],
      ["Being watchful doesn’t mean being anxious, but prepared.", "What is my if-then plan today for the hardest moment?"]] },
    { bis: 90, liste: [
      ["Freedom grows in everyday life: in small faithful decisions no one sees.", "Which small faithful decision will I make today?"],
      ["Stress and success are both triggers. Both need a good balance.", "What gives me real rest today?"],
      ["Real relationships fill the emptiness that screens only numb.", "Whom will I call or meet today?"],
      ["Gratitude widens the heart and shrinks the urge.", "What am I already grateful for today, before the day begins?"],
      ["You are becoming a different person. That takes patience with yourself.", "Where do I already notice that I’ve changed?"]] },
    { bis: 1e9, liste: [
      ["Freedom is not a goal you reach but a path you walk every day.", "How will I look after my freedom today?"],
      ["Humility protects: whoever thinks they are safe takes down the fence.", "Which protection do I want to keep on purpose?"],
      ["What you have learned can give someone else hope.", "To whom could I give a good word or courage today?"],
      ["God works in secret. Many small days make a new life.", "What do I want to thank God for today?"]] }
  ];
  // Allgemeine Impulse für den Modus «Sicher surfen und im Glauben wachsen» (ohne Reinheitsthema)
  const ALLGEMEIN = [
    ["Whoever begins with gratitude sees the day with different eyes.", "What am I grateful for this morning?"],
    ["Not everything has to be finished today. First things first.", "What is my single most important task today?"],
    ["God is not only in church but also among us in everyday life.", "Where do I want to think of God on purpose today?"],
    ["A kind word costs nothing and can change a whole day.", "To whom can I do something good today?"],
    ["Silence is not an empty space but a place of encounter.", "When will I take five minutes of silence today?"],
    ["The screen is a good servant but a bad master.", "What do I want to use my device for today, and what not?"],
    ["Rest belongs to the day like work. God too rested on the seventh day.", "When will I allow myself a real break today?"],
    ["Whoever forgives becomes free themselves.", "Is there someone I’d like to forgive today?"],
    ["Small faithfulness in everyday life is bigger than it looks.", "Which small duty do I want to fulfil faithfully today?"],
    ["Exercise is good for body and soul.", "When will I take a few steps in the fresh air today?"],
    ["God often speaks softly, through people, words and encounters.", "What do I want to listen for attentively today?"],
    ["The evening belongs to the day. A good ending gives good sleep.", "How do I want to spend the evening today?"],
    ["Joy is a sign that God is near.", "What brought me joy yesterday?"],
    ["Every person I meet is a gift.", "Which person in my life do I want to pray for today?"]
  ];
  const KRITISCH = [
    ["Today is a day that has often been hard for you. Knowing that is your strength.", "What will I do differently today from the last times?"],
    ["On hard days, planning helps more than willpower.", "Where and with whom will I spend the critical hours today?"],
    ["Get in touch with your trusted person today, not only when things are on fire.", "When will I write to them today, and what will I say?"]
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
