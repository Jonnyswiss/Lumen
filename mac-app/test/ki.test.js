// Prüft die KI-Hilfe ohne Modell: Suchergebnisse lesen, Seitentext, Anweisungen, Krisen-Erkennung. Start: node test/ki.test.js
const assert = require('assert');
const K = require('../lib/ki.js');
let n = 0; const ok = (name, f) => { try { f(); n++; } catch (e) { console.error('✗', name, '\n ', e.message); process.exitCode = 1; } };

// Ausschnitt einer echten Ergebnisseite von html.duckduckgo.com (19.12.2026)
const DDG = `<div id="links" class="results">
<div class="result results_links results_links_deep web-result "><div class="links_main links_deep result__body">
<h2 class="result__title"><a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.kirche%2Dund%2Dleben.de%2Fartikel%2Fdie%2Dfarben%2Ddes%2Dadvents%2Dkurz%2Derklaert&amp;rut=3967">Die Farben des Advents kurz erklärt - Kirche+Leben</a></h2>
<div class="result__extras"><div class="result__extras__url"><span class="result__icon"><a rel="nofollow" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.kirche%2Dund%2Dleben.de%2F&amp;rut=1"><img class="result__icon__img" src="x"></a></span>
<a class="result__url" href="//duckduckgo.com/l/?uddg=x">www.kirche-und-leben.de/artikel</a></div></div>
<a class="result__snippet" href="//duckduckgo.com/l/?uddg=x">Von den vier Adventsonntagen hat <b>der</b> dritte, mit <b>der</b> alten Bezeichnung „Gaudete&quot; (Freuet Euch!), eine besondere Bedeutung.</a>
<div class="clear"></div></div></div>
<div class="result results_links results_links_deep web-result "><div class="links_main links_deep result__body">
<h2 class="result__title"><a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fde.wikipedia.org%2Fwiki%2FLiturgische_Farben&amp;rut=4a74">Liturgische Farben - Wikipedia</a></h2>
<a class="result__snippet" href="//duckduckgo.com/l/?uddg=x">Als Aufhellung <b>der</b> Farbe <b>violett</b> symbolisiert sie den freudigen Charakter.</a>
</div></div>
<div class="result results_links result--ad"><h2 class="result__title"><a rel="nofollow" class="result__a" href="https://duckduckgo.com/y.js?ad_domain=werbung.ch&amp;u3=1">Werbung</a></h2></div>
</div>`;

ok('DuckDuckGo: Treffer, Adressen entpackt, Werbung weg', () => {
  const r = K.ddgErgebnisse(DDG);
  assert.strictEqual(r.length, 2);
  assert.strictEqual(r[0].url, 'https://www.kirche-und-leben.de/artikel/die-farben-des-advents-kurz-erklaert');
  assert.strictEqual(r[0].titel, 'Die Farben des Advents kurz erklärt - Kirche+Leben');
  assert.ok(r[0].snippet.startsWith('Von den vier Adventsonntagen hat der dritte'));
  assert.ok(r[0].snippet.includes('„Gaudete"'));
  assert.strictEqual(r[1].url, 'https://de.wikipedia.org/wiki/Liturgische_Farben');
});
ok('Seitentext: Artikel statt Menü und Skripte', () => {
  const html = '<html><body><nav>Menü Start Kontakt Impressum und noch viel mehr Navigation hier</nav><script>var x = "geheim und lang genug, um zu stören";</script><article><h1>Advent</h1><p>Der Advent ist die Zeit der Vorbereitung auf Weihnachten, er beginnt vier Sonntage vorher.</p><p>Die liturgische Farbe ist Violett, am dritten Sonntag darf Rosa getragen werden &amp; das freut viele.</p>'
    + '<p>' + 'Mehr Text über das Kirchenjahr. '.repeat(15) + '</p></article><footer>Fusszeile mit Links und Copyright und so weiter</footer></body></html>';
  const t = K.seitenText(html);
  assert.ok(t.includes('Der Advent ist die Zeit der Vorbereitung'));
  assert.ok(t.includes('Rosa getragen werden & das freut'));
  assert.ok(!t.includes('Navigation'), 'Menü drin'); assert.ok(!t.includes('geheim'), 'Skript drin'); assert.ok(!t.includes('Fusszeile'), 'Fusszeile drin');
});
ok('Haltung: katholischer Massstab, kein Therapeut, Sprache', () => {
  const s = K.systemText({ sprache: 'fr', jetzt: new Date(2026, 11, 19) });
  assert.ok(/katholischen Kirche/.test(s)); assert.ok(/kein Therapeut/.test(s)); assert.ok(/143/.test(s)); assert.ok(/Französisch/.test(s)); assert.ok(/2026/.test(s));
  assert.ok(!/ohne religiöse Inhalte/.test(s));
  assert.ok(/ohne religiöse Inhalte/.test(K.systemText({ ausrichtung: 'ohne' })));
});
ok('Aufgaben', () => {
  assert.ok(/förmlich/.test(K.aufgabeText('verbessern', 'hallo', { ton: 'foermlich' })));
  assert.ok(/Italienisch/.test(K.aufgabeText('uebersetzen', 'Hallo', { ziel: 'it' })));
  assert.ok(/Stichpunkten/.test(K.aufgabeText('zusammenfassen', 'Text', {})));
  const b = K.aufgabeText('bibel', 'Joh 3,16', { bibelText: '16 Denn so sehr hat Gott die Welt geliebt', bibelQuelle: 'Allioli' });
  assert.ok(b.includes('«Joh 3,16»') && b.includes('Allioli') && b.includes('so sehr hat Gott'));
  assert.strictEqual(K.aufgabeText('gespraech', '  Was ist Advent? '), 'Was ist Advent?');
});
ok('Quellen werden nummeriert', () => {
  const q = K.quellenText([{ titel: 'A', domain: 'a.ch', text: 'eins' }, { titel: 'B', domain: 'b.ch', text: 'zwei' }]);
  assert.ok(q.includes('[1] A (a.ch)\neins') && q.includes('[2] B (b.ch)'));
  assert.strictEqual(K.quellenText([]), '');
});
ok('Krise erkannt', () => { assert.ok(K.istKrise('ich will nicht mehr leben')); assert.ok(K.istKrise('Ich denke an Suizid')); assert.ok(!K.istKrise('Wie lange dauert der Advent?')); });
ok('Modelle: Empfehlung nach Arbeitsspeicher, feste Versionen', () => {
  assert.strictEqual(K.empfohlen(8), 'kompakt'); assert.strictEqual(K.empfohlen(16), 'stark'); assert.strictEqual(K.empfohlen(24), 'stark'); assert.strictEqual(K.empfohlen(64), 'sehrstark');
  for (const m of Object.values(K.MODELLE)) { assert.ok(/^[0-9a-f]{40}$/.test(m.rev)); assert.ok(/^[0-9a-f]{64}$/.test(m.sha256)); assert.ok(K.modellUrl(m).startsWith('https://huggingface.co/')); }
});
ok('Internet nur, wenn die Frage es braucht', () => {
  for (const t of ['Wer ist der aktuelle Papst?', 'Wann ist Ostern 2027?', 'Wie viele Einwohner hat Zürich?', 'Was kostet ein GA?', 'Qui est le président de la Suisse ?', 'Chi è il sindaco di Lugano?', 'Who won the match today?']) assert.ok(K.brauchtNetz(t), t);
  for (const t of ['Hallo Lumi', 'Ich bin heute müde, hast du einen Tipp für mehr Ruhe am Abend?'.replace('heute ', ''), 'Erkläre mir die Dreifaltigkeit einfach', 'Schreib mir ein kurzes Gedicht über den Advent', 'Danke!']) assert.ok(!K.brauchtNetz(t), t);
});
console.log(process.exitCode ? 'Fehler' : `✓ ${n} Prüfungen KI-Hilfe`);
