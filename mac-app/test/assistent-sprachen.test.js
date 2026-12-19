// Prüft «Hey Lumen» auf Französisch, Italienisch und Englisch. Start: node test/assistent-sprachen.test.js
const assert = require('assert');
const K = require('../ui/assistent-kern.js');
const jetzt = new Date(2026, 11, 19, 9, 41); // Samstag, 19.12.2026, 09:41
let n = 0; const ok = (name, f) => { try { f(); n++; } catch (e) { console.error('✗', name, '\n ', e.message); process.exitCode = 1; } };
const pruefe = (l, faelle) => { for (const [satz, soll] of faelle) ok(l + ': ' + satz, () => { const r = K.verstehen(satz, jetzt, l); for (const [k, v] of Object.entries(soll)) assert.deepStrictEqual(r[k], v, satz + ' → ' + JSON.stringify(r)); }); };

ok('Weckwort in allen Sprachen', () => { for (const s of ['Hé Lumen, ouvre le calendrier', 'Hey Lumen, open the calendar', 'Ehi Lumen, apri il calendario', 'Hello Lumen, what time is it', 'Eh Lumène, minuteur 5 minutes', 'Ok Lumen timer 5 minutes']) assert.ok(K.weckwort(s, 'mittel').gefunden, s); });
ok('Weckwort nicht ohne Lumen', () => { for (const s of ['Salut tout le monde', 'Hello there', 'Ehi ciao', 'I installed Lumen yesterday']) assert.ok(!K.weckwort(s, 'mittel').gefunden, s); });
ok('Deutsch bleibt Standard', () => { assert.strictEqual(K.verstehen('Öffne den Kalender', jetzt).seite, 'kalender'); assert.strictEqual(K.verstehen('Öffne den Kalender', jetzt, 'de').seite, 'kalender'); });

pruefe('en', [
  ['Set a timer for 10 minutes', { art: 'timer', min: 10, titel: '' }], ['Timer ten minutes', { min: 10 }], ['Set a timer for half an hour', { min: 30 }], ['Timer an hour and a half', { min: 90 }], ['Set a 5 minute timer', { min: 5 }],
  ['Timer 8 minutes for the pasta', { min: 8, titel: 'Pasta' }], ['Remind me in 20 minutes to take the laundry out', { art: 'timer', min: 20, titel: 'Take the laundry out' }],
  ['Stop the timer', { art: 'timerStopp' }], ['How much time is left on the timer?', { art: 'timerStand' }],
  ['Set an alarm for 6:30', { art: 'wecker', zeit: '06:30', datum: '2026-12-20' }], ['Wake me up tomorrow at seven', { art: 'wecker', zeit: '07:00' }],
  ['New task: buy milk', { art: 'aufgabe', t: 'Buy milk', datum: '', termin: false }], ['Add bread to the shopping list', { art: 'aufgabe', t: 'Bread' }],
  ['Remind me tomorrow at 9 to call the doctor', { t: 'Call the doctor', datum: '2026-12-20', zeit: '09:00' }], ['Remind me tonight at 8 to call mum', { t: 'Call mum', datum: '2026-12-19', zeit: '20:00' }],
  ['Appointment Friday at 10 dentist', { termin: true, t: 'Dentist', datum: '2026-12-25', zeit: '10:00' }], ['Add dentist on December 24th at 5:30 pm to my calendar', { termin: true, datum: '2026-12-24', zeit: '17:30' }],
  ['Note: call the parish', { art: 'notiz', text: 'Call the parish' }], ['Open the calendar', { art: 'oeffnen', seite: 'kalender' }], ['Show me my tasks', { seite: 'aufgaben' }], ['Go to the home page', { seite: 'startseite' }],
  ['Open the household budget', { seite: 'haushalt' }], ['Bible', { seite: 'bibel' }],
  ['What is 15 percent of 80?', { art: 'rechnen', ausdruck: '15 % * 80' }], ['What is twelve times seven', { ausdruck: '12 * 7' }], ['Calculate 100 divided by 8', { ausdruck: '100 / 8' }],
  ['What time is it?', { art: 'uhrzeit' }], ['What day is it today?', { art: 'datum' }],
  ['Read me the gospel', { was: 'evangelium' }], ['Read me the verse of the day', { was: 'vers' }], ['Which saint is today?', { was: 'heiliger' }], ['Read the first reading', { was: 'lesung' }],
  ['What will the weather be tomorrow?', { art: 'wetter', tag: 1 }], ['Is it raining today?', { tag: 0 }],
  ['Search for braided bread recipe', { art: 'suche', q: 'braided bread recipe' }], ['What is a hummingbird?', { seite: 'nachschlagen', q: 'hummingbird' }], ['Translate good morning into French', { seite: 'uebersetzer', q: 'good morning' }],
  ['Emergency', { art: 'notfall' }], ['Thanks', { art: 'stopp' }], ['What can you do?', { art: 'hilfe' }], ['Stop listening', { art: 'aus' }], ['Go back', { art: 'zurueck' }]
]);
pruefe('fr', [
  ['Mets un minuteur de 10 minutes', { art: 'timer', min: 10, titel: '' }], ['Minuteur dix minutes', { min: 10 }], ['Minuteur une demi-heure', { min: 30 }], ['Minuteur une heure et demie', { min: 90 }],
  ['Minuteur vingt-cinq minutes', { min: 25 }], ['Minuteur soixante-quinze minutes', { min: 75 }], ['Minuteur 8 minutes pour les pâtes', { titel: 'Pâtes' }],
  ['Rappelle-moi dans 20 minutes de sortir le linge', { art: 'timer', min: 20, titel: 'Sortir le linge' }], ['Arrête le minuteur', { art: 'timerStopp' }], ['Combien de temps reste-t-il sur le minuteur ?', { art: 'timerStand' }],
  ['Mets un réveil à 6 h 30', { art: 'wecker', zeit: '06:30' }], ['Réveille-moi demain à sept heures', { zeit: '07:00', datum: '2026-12-20' }],
  ['Nouvelle tâche : acheter du lait', { art: 'aufgabe', t: 'Acheter du lait' }], ['Ajoute du pain à la liste de courses', { t: 'Pain' }],
  ['Rappelle-moi demain à 9 h d’appeler le médecin', { t: 'Appeler le médecin', datum: '2026-12-20', zeit: '09:00' }], ['Rappelle-moi ce soir à 8 heures d’appeler maman', { zeit: '20:00', datum: '2026-12-19' }],
  ['Rendez-vous vendredi à 10 h dentiste', { termin: true, t: 'Dentiste', datum: '2026-12-25', zeit: '10:00' }],
  ['Nouveau rendez-vous le 24 décembre à 17 h 30 messe de minuit', { t: 'Messe de minuit', datum: '2026-12-24', zeit: '17:30' }],
  ['Note : appeler la paroisse', { art: 'notiz', text: 'Appeler la paroisse' }], ['Ouvre le calendrier', { seite: 'kalender' }], ['Montre-moi mes tâches', { seite: 'aufgaben' }], ['Va à la page d’accueil', { seite: 'startseite' }],
  ['Ouvre le journal', { seite: 'tagebuch' }], ['Ouvre le budget', { seite: 'haushalt' }],
  ['Combien font 15 pour cent de 80 ?', { ausdruck: '15 % * 80' }], ['Combien font douze fois sept', { ausdruck: '12 * 7' }], ['Combien font cinq et trois', { ausdruck: '5 + 3' }],
  ['Quelle heure est-il ?', { art: 'uhrzeit' }], ['Quel jour sommes-nous ?', { art: 'datum' }], ['Lis-moi l’évangile', { was: 'evangelium' }], ['Lis-moi le verset du jour', { was: 'vers' }], ['Quel saint fête-t-on aujourd’hui ?', { was: 'heiliger' }],
  ['Quel temps fera-t-il demain ?', { art: 'wetter', tag: 1 }], ['Cherche recette de tresse', { art: 'suche', q: 'recette de tresse' }], ['Qu’est-ce qu’un colibri ?', { q: 'colibri' }], ['Traduis bonjour en anglais', { seite: 'uebersetzer', q: 'bonjour' }],
  ['Urgence', { art: 'notfall' }], ['Merci', { art: 'stopp' }], ['Qu’est-ce que tu sais faire ?', { art: 'hilfe' }], ['Arrête d’écouter', { art: 'aus' }]
]);
pruefe('it', [
  ['Imposta un timer di 10 minuti', { art: 'timer', min: 10, titel: '' }], ['Timer dieci minuti', { min: 10 }], ['Timer mezz’ora', { min: 30 }], ['Timer un’ora e mezza', { min: 90 }], ['Timer venticinque minuti', { min: 25 }],
  ['Timer 8 minuti per la pasta', { titel: 'Pasta' }], ['Ricordami tra 20 minuti di stendere il bucato', { art: 'timer', min: 20, titel: 'Stendere il bucato' }], ['Ferma il timer', { art: 'timerStopp' }], ['Quanto manca al timer?', { art: 'timerStand' }],
  ['Metti la sveglia alle 6 e 30', { art: 'wecker', zeit: '06:30' }], ['Svegliami domani alle sette', { zeit: '07:00', datum: '2026-12-20' }], ['Svegliami all’una', { zeit: '01:00' }],
  ['Nuova attività: comprare il latte', { art: 'aufgabe', t: 'Comprare il latte' }], ['Aggiungi il pane alla lista della spesa', { t: 'Pane' }],
  ['Ricordami domani alle 9 di chiamare il medico', { t: 'Chiamare il medico', datum: '2026-12-20', zeit: '09:00' }], ['Ricordami stasera alle 8 di chiamare la mamma', { zeit: '20:00', datum: '2026-12-19' }],
  ['Appuntamento venerdì alle 10 dentista', { termin: true, t: 'Dentista', datum: '2026-12-25', zeit: '10:00' }], ['Nuovo appuntamento il 24 dicembre alle 17:30 messa di mezzanotte', { t: 'Messa di mezzanotte', datum: '2026-12-24', zeit: '17:30' }],
  ['Prendi nota: chiamare la parrocchia', { art: 'notiz', text: 'Chiamare la parrocchia' }], ['Apri il calendario', { seite: 'kalender' }], ['Mostrami le mie attività', { seite: 'aufgaben' }], ['Vai alla pagina iniziale', { seite: 'startseite' }],
  ['Apri il diario', { seite: 'tagebuch' }], ['Apri il bilancio familiare', { seite: 'haushalt' }],
  ['Quanto fa il 15 per cento di 80?', { ausdruck: '15 % * 80' }], ['Quanto fa dodici per sette', { ausdruck: '12 * 7' }], ['Calcola 100 diviso 8', { ausdruck: '100 / 8' }],
  ['Che ore sono?', { art: 'uhrzeit' }], ['Che giorno è oggi?', { art: 'datum' }], ['Leggimi il vangelo', { was: 'evangelium' }], ['Leggimi il versetto del giorno', { was: 'vers' }], ['Qual è il santo di oggi?', { was: 'heiliger' }],
  ['Che tempo farà domani?', { art: 'wetter', tag: 1 }], ['Piove oggi?', { tag: 0 }], ['Cerca ricetta treccia', { art: 'suche', q: 'ricetta treccia' }], ['Cos’è un colibrì?', { q: 'colibrì' }], ['Traduci buongiorno in inglese', { seite: 'uebersetzer', q: 'buongiorno' }],
  ['Emergenza', { art: 'notfall' }], ['Grazie', { art: 'stopp' }], ['Cosa sai fare?', { art: 'hilfe' }], ['Smetti di ascoltare', { art: 'aus' }]
]);
ok('Antworttexte je Sprache', () => {
  assert.strictEqual(K.dauerText(80, 'en'), '1 hour and 20 minutes'); assert.strictEqual(K.dauerText(10, 'fr'), '10 minutes'); assert.strictEqual(K.dauerText(61, 'it'), '1 ora e 1 minuto'); assert.strictEqual(K.dauerText(0.5, 'it'), '30 secondi');
  assert.strictEqual(K.datumText('2026-12-19', '09:00', jetzt, 'en'), 'today at 09:00'); assert.strictEqual(K.datumText('2026-12-20', '', jetzt, 'fr'), 'demain, dimanche'); assert.strictEqual(K.datumText('2026-12-21', '', jetzt, 'it'), 'dopodomani');
  assert.strictEqual(K.beispiele('fr').length, K.BEISPIELE.length); assert.strictEqual(K.beispiele('xx'), K.BEISPIELE);
});
if (!process.exitCode) console.log('Sprachassistent fr/it/en: alle ' + n + ' Prüfungen bestanden');
