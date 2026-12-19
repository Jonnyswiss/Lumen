# Datenschutzerklärung für Lumen

Stand: 19. Dezember 2026

Diese Erklärung gilt für die App **Lumen** für Mac und Windows, die **Lumen-Chrome-Erweiterung**, die Web-App **Lumen Begleiter** und die **Website von Lumen**. Sie richtet sich nach dem Schweizer Datenschutzgesetz (DSG). Wer Lumen in der EU nutzt, findet hier auch die Angaben nach der Datenschutz-Grundverordnung (DSGVO).

## Kurz gesagt

- Lumen hat **keinen eigenen Server**, **kein Benutzerkonto**, **keine Werbung**, **keine Nutzungsstatistik** und **keine Absturzberichte**.
- Alles, was du in Lumen schreibst und einstellst (Tagebuch, Notizen, Termine, Kontakte, Haushaltsbuch, Dateitresor, Verlauf, Aufgaben, Passwörter, Einstellungen), bleibt **auf deinem Mac oder PC**. Nur wenn du den **Abgleich zwischen Geräten** einschaltest, liegt eine **Ende-zu-Ende-verschlüsselte** Kopie in deinem eigenen iCloud Drive, die nur deine Geräte öffnen können.
- Die Prüfung von Bildern, Videos (auch Livestreams) und Texten macht eine **künstliche Intelligenz direkt auf deinem Gerät**. Dafür wird nichts ins Internet geschickt. Auch das **Diktieren** und der **Sprachassistent «Hey Lumen»** wandeln deine Sprache direkt auf dem Gerät in Text um; deine Stimme wird weder gesendet noch gespeichert. Die **KI-Hilfe «Lumi»** (ein eigenes KI-Modell zum Fragen und für Texte, nur wenn du sie einschaltest) rechnet ebenfalls ganz auf dem Mac; deine Fragen und Texte gehen an niemanden. Nur wenn sie im Internet nachschaut, gehen Suchbegriffe an DuckDuckGo. Ebenso erkennt Lumen den **Text in gescannten Dokumenten** auf dem Gerät.
- Der Herausgeber von Lumen bekommt **keine** deiner Daten zu sehen.
- Manche Werkzeuge (z. B. Wetter, Karte, Übersetzen, Wechselkurse im Rechner) holen Daten von fremden Diensten. Welche das sind und was sie dabei erfahren, steht unten.
- **Sofort-Meldungen** an die Vertrauensperson (nur wenn sie sie einschaltet) gehen **Ende-zu-Ende-verschlüsselt** über den Mitteilungsdienst ihres Handys (Apple oder Google) und enthalten nur die Art der Meldung, die Uhrzeit und den Namen des Macs, nie eine Adresse oder ein Bild.

## 1. Verantwortlich

Jonathan Schweizer, Schweiz  
E-Mail: kontakt.lumen@icloud.com

Für Fragen zum Datenschutz schreibst du an dieselbe Adresse.

## 2. Grundsatz: Lumen läuft auf deinem Gerät

Lumen ist so gebaut, dass der Herausgeber keine Personendaten bearbeitet. Es gibt keine Datenbank, in der Nutzerinnen und Nutzer gespeichert werden, und Lumen meldet nichts über deine Nutzung an den Herausgeber.

Weil Lumen beim Tagebuch, bei Rückfällen oder beim Glauben sehr persönliche Dinge festhalten kann (das sind **besonders schützenswerte Personendaten**), bleiben diese Einträge ausschliesslich bei dir.

## 3. Was auf deinem Gerät gespeichert wird

Lumen speichert seine Daten in deinem Benutzerordner, am Mac unter `~/Library/Application Support/Lumen/`, unter Windows unter `%APPDATA%\Lumen\`. Die Schutz-Einstellungen liegen am Mac in `/Library/Application Support/Lumen/`, unter Windows in `C:\ProgramData\Lumen\`.

| Daten | Speicherung |
|---|---|
| Tagebuch, Gewohnheiten, Wenn-Dann-Pläne, Meilensteine | lokal, als Datei im Benutzerordner, **verschlüsselt** (am Mac mit dem eigenen Lumen-Schlüssel, siehe unten, unter Windows mit der Datenverschlüsselung von Windows). Ein anderes Konto auf dem Gerät kann es nicht lesen. Zusätzlich empfehlen wir, die Verschlüsselung des Geräts einzuschalten (Mac: FileVault unter Systemeinstellungen → Datenschutz & Sicherheit; Windows: BitLocker oder Geräteverschlüsselung). Ob sie eingeschaltet ist, prüft Lumen nur auf dem Gerät. |
| Gespeicherte Passwörter, «Mein Profil» (auch dein Profilbild), Zugang zum Mail-Konto | lokal, **verschlüsselt** auf dem Mac mit einem eigenen Schlüssel, der in einer nur für dein Benutzerkonto lesbaren Datei im Lumen-Ordner liegt (früher im Schlüsselbund von macOS, siehe unten), bzw. mit der Datenverschlüsselung von Windows. Ein Profilbild prüft der Bildfilter auf dem Gerät, bevor Lumen es speichert; es wird verkleinert und nie hochgeladen. |
| Haushaltsbuch (Einnahmen, Ausgaben, Kategorien, Budgets, Sparziele, wiederkehrende Buchungen) | lokal, als Datei im Benutzerordner, **verschlüsselt** (am Mac mit dem eigenen Lumen-Schlüssel, siehe unten, unter Windows mit der Datenverschlüsselung von Windows). Einen Kontoauszug (CSV), den du importierst, liest Lumen nur auf dem Gerät; übernommen werden Datum, Betrag und Buchungstext, die Datei selbst wird nicht kopiert. Kategorie-Vorschläge lernt Lumen nur aus deinen eigenen Einträgen auf dem Gerät. «Als Tabelle sichern» schreibt eine unverschlüsselte CSV-Datei an den Ort, den du wählst. Es gibt keine Verbindung zu deiner Bank. |
| Dateitresor: deine Dokumente (PDFs, Bilder, Scans), ihr Name, Kategorie, Ablaufdatum, Nummer, Notiz, erkannter Text und ein kleines Vorschaubild | lokal im Ordner «dateitresor» im Benutzerordner, jede Datei und die Liste einzeln **verschlüsselt** (AES-256-GCM mit einem zufälligen Schlüssel, der selbst mit dem eigenen Lumen-Schlüssel bzw. der Datenverschlüsselung von Windows geschützt ist). Die Dateinamen verraten nichts über den Inhalt. Am Mac zusätzlich hinter Touch ID oder deinem eigenen Code. Beim Hereinlegen und Anzeigen prüft der Bildfilter auf dem Gerät die Bilder und Seiten. Erinnerungen an ein Ablaufdatum zeigt Lumen als Mitteilung auf dem Gerät; wenn du «Auch im Kalender» wählst, steht das Datum zusätzlich als Termin im Lumen-Kalender. «Kopie sichern» legt eine **unverschlüsselte** Kopie dort ab, wo du sie hinlegst. Löschen entfernt die verschlüsselte Datei |
| Verlauf, Favoriten, Aufgaben, Notizen (auch eingefügte Bilder), Timer, Darstellung, eigene Web-Apps | lokal |
| Kalender: eigene Termine (Titel, Zeit, Ort, Notiz, Farbe, Erinnerung) | lokal. Erinnerungen zeigt Lumen als Mitteilung auf dem Gerät |
| Apple-Kalender (nur wenn du ihn im Lumen-Kalender verbindest) | Lumen liest über die Kalender-App von macOS deine Termine (Titel, Zeit, Ort, Name des Kalenders), zeigt sie an und behält sie höchstens fünf Minuten im Arbeitsspeicher; gespeichert wird nur, welche Kalender du ausgeblendet hast. Wenn du einen Termin in Lumen in einen Apple-Kalender speicherst, änderst oder löschst, macht das die Kalender-App, und dein Kalender gleicht es wie gewohnt ab (z. B. über iCloud). Lumen schickt dafür selbst nichts ins Internet. Den Zugriff erlaubst du in macOS und kannst ihn dort jederzeit wieder entziehen (Systemeinstellungen → Datenschutz & Sicherheit → Automation) |
| Kontakte (Name, Firma, Beziehung, Gruppe, Telefonnummern, E-Mail-Adressen, Adressen, Geburtstag, eigener Namenstag, Notiz, Favoriten) | lokal, als Datei im Benutzerordner, **verschlüsselt** wie das Haushaltsbuch. Es sind Angaben über andere Menschen; sie bleiben auf deinem Gerät und gehen an niemanden. Geburtstage und Namenstage zeigt Lumen im Lumen-Kalender und erinnert daran mit einer Mitteilung auf dem Gerät. Namenstage berechnet Lumen auf dem Gerät aus den Festen der Heiligen. Beim Schreiben einer Mail schlägt Lumen die E-Mail-Adressen deiner Kontakte vor. «Anrufen» übergibt die Nummer an macOS (z. B. FaceTime oder dein iPhone). Eine Kontakte-Datei (.vcf), die du importierst, liest Lumen nur auf dem Gerät. «Als Datei sichern» und «Als Datei teilen» schreiben eine **unverschlüsselte** .vcf-Datei an den Ort, den du wählst |
| Apple-Kontakte (nur wenn du sie in Lumen verknüpfst) | Lumen liest über die Kontakte-App von macOS deine Kontakte (Name, Firma, Nummern, E-Mail-Adressen, Adressen, Geburtstag, Notiz) und speichert sie verschlüsselt in Lumen, zusammen mit einer Kennung, damit derselbe Kontakt wiedererkannt wird. Im Modus «In beide Richtungen abgleichen» schreibt Lumen neue, geänderte und in Lumen gelöschte Kontakte über die Kontakte-App zurück; im Modus «Nur nach Lumen holen» ändert Lumen dort nichts. Die Kontakte-App gleicht wie gewohnt ab (z. B. über iCloud mit deinem iPhone). Lumen schickt dafür selbst nichts ins Internet. Den Zugriff erlaubst du in macOS und kannst ihn dort jederzeit wieder entziehen (Systemeinstellungen → Datenschutz & Sicherheit → Automation). «Verknüpfung lösen» lässt die Kontakte in Lumen und in der Kontakte-App, wie sie sind |
| Kurs «Gemeinsam unterwegs» (Beginn, besprochene Lektionen, Tempo) | lokal, zusammen mit dem Tagebuch **verschlüsselt** und, wenn eingeschaltet, im Abgleich zwischen Geräten. «Fragen an Vertrauensperson schicken» öffnet eine fertige Mail in **deinem** Mail-Programm; du schickst sie selbst ab |
| Anlaufstellen (zuletzt gewähltes Land) | Die Liste der Hilfsangebote ist fest in Lumen eingebaut und wird nicht aus dem Internet geladen. Gespeichert wird nur das zuletzt gewählte Land, lokal. «Anrufen» übergibt die Nummer an macOS (z. B. FaceTime oder dein iPhone). Chat, Mail und Webseiten der Stellen öffnen sich im Lumen-Browser; was du dort schreibst, geht direkt an diese Stelle und unterliegt deren Datenschutz |
| Rechner (Verlauf, zuletzt geholte Wechselkurse), zuletzt gelesene QR-Codes | lokal |
| Mikrofon beim Diktieren | Nur solange du diktierst. Der Ton wird auf dem Gerät von einer eingebauten Spracherkennung in Text umgewandelt und gleich danach verworfen; gespeichert wird nur der Text, und zwar dort, wo du ihn hineindiktierst (z. B. Notizen, Tagebuch). Nichts davon verlässt das Gerät |
| Mikrofon beim Sprachassistenten «Hey Lumen» | Nur wenn du ihn einschaltest (Standard: aus), nur solange Lumen offen und der Bildschirm entsperrt ist, oder einmalig nach ⌥ Leertaste. Der Ton liegt nur wenige Sekunden im Arbeitsspeicher und wird auf dem Gerät erkannt. Ein Satz wird nur ausgewertet, wenn er mit «Hey Lumen» beginnt; alles andere wird sofort verworfen. Gespeichert wird nur, was du ausdrücklich sagst (z. B. eine Aufgabe, eine Notiz, ein Termin), und zwar dort. Antworten liest die eingebaute Mac-Stimme vor. Nichts davon verlässt das Gerät. Nur «Wie wird das Wetter?» und «Suche nach …» nutzen dieselben Dienste wie die Seite «Wetter» und die Suche im Browser |
| Kamera beim Scannen von Dokumenten (Dateitresor, Dokumente) | Nur solange das Fenster «Dokument scannen» offen ist; du kannst auch ein iPhone als Kamera wählen (Integrationskamera von macOS). Lumen sucht im Bild auf dem Gerät nach den Blatträndern; gespeichert werden nur die Seiten, die du aufnimmst, und zwar erst beim Sichern: als PDF im Dateitresor oder dort, wo du es in «Dokumente» hinlegst. Den Text erkennt eine eingebaute Texterkennung (Tesseract) auf dem Gerät; nichts davon verlässt das Gerät |
| Kamera beim Lesen von QR-Codes | Nur solange die Kamera im QR-Werkzeug eingeschaltet ist (nach zwei Minuten ohne Code schaltet sie sich selbst aus). Die Bilder werden auf dem Gerät nach einem Code abgesucht und nicht gespeichert. Ein Link aus einem Code öffnet sich nur im Lumen-Browser, mit allen Schutzregeln |
| Dokumente: Markierungen, Notizen und noch nicht gesicherte Änderungen an PDFs, deine gespeicherten Unterschriften (höchstens vier) | lokal. Lumen schreibt Änderungen erst in eine PDF, wenn du «Sichern» drückst, und behält dann die vorherige Fassung als Sicherung im Benutzerordner (die letzten 20). Umwandeln (z. B. PDF in Word, Word oder Bilder in PDF) geschieht ganz auf dem Gerät, ohne Internet; Bilder und Texte prüft dabei der Filter auf dem Gerät. Auch «Text bearbeiten» und die Texterkennung gescannter Seiten laufen nur auf dem Gerät; dafür liest Lumen die Schriftdateien des Macs, um fehlende Buchstaben zu ergänzen. Neuer Text wird vom Textfilter geprüft. |
| KI-Hilfe «Lumi» (nur wenn du sie einschaltest, nur Mac mit Apple-Chip) | Das KI-Modell liegt nach dem einmaligen Herunterladen im Lumen-Ordner (`ki-modelle`, je nach Wahl 2,5 bis 18,6 GB) und rechnet ganz auf dem Mac, auch ohne Internet. Deine Fragen, Texte und die Antworten liegen nur im Arbeitsspeicher, solange die Seite offen ist; Lumen speichert Gespräche **nicht**. Gespeichert werden nur das gewählte Modell und ob die KI im Internet nachschauen darf (`ki.json`). Eingaben und Antworten prüft der Lumen-Textfilter auf dem Gerät. Was du mit «In Notizen» oder «Im Text ersetzen» übernimmst, liegt danach dort. Modelle kannst du auf der Seite «Lumi» jederzeit löschen |
| Wochenbericht-Zahlen | lokal, nur Zahlen (keine Seiten, keine Texte) |
| Passwort der Vertrauensperson, Freigabe-Schlüssel | lokal, nur als Prüfwert (Hash), für normale Benutzer nicht lesbar |
| Touch ID und eigener Code für private Bereiche (Mac) | Deinen Fingerabdruck prüft macOS selbst; Lumen erhält ihn nie, nur die Antwort «erkannt» oder «nicht erkannt». Dein eigener Code liegt lokal nur als Prüfwert (Hash). Öffnest du mit dem Passwort deines Mac-Benutzerkontos, fragt Lumen macOS, ob es stimmt, und speichert es nicht |
| Laufende Programme (für App-Sperren und Zeitlimits) | Der Lumen-Wächter liest auf dem Gerät, welche Programme gerade laufen. Gespeichert werden nur die Minuten pro begrenzter App am heutigen Tag; nichts davon verlässt das Gerät |
| Unbekannte Browser, VPN und Proxy | Der Lumen-Wächter schaut sich gestartete Programme an (ob sie Webadressen öffnen, einen Browser-Kern oder eine VPN-Funktion haben) und prüft die Netzwerk-Einstellungen auf aktive VPN-Verbindungen und Proxys. Gespeichert werden nur die Namen der letzten acht gesperrten Programme, damit die Vertrauensperson sie in den Einstellungen sieht; nichts davon verlässt das Gerät |
| Sicherung des Tagebuchs, Umzug auf ein neues Gerät | Datei, die du selbst speicherst, **verschlüsselt** mit deinem Passwort |
| Abgleich zwischen Geräten (nur wenn eingeschaltet) | Der Schlüssel für den Abgleich liegt **verschlüsselt** im Schlüsselbund-Speicher deines Geräts. Daneben merkt sich Lumen nur Prüfwerte (Hashes) des letzten Abgleichs, aus denen sich der Inhalt nicht zurückrechnen lässt |

**Zum Schlüssel am Mac:** Bis Version 1.89 lag dieser Schlüssel im Schlüsselbund von macOS (Eintrag «Lumen Safe Storage»). Ohne Apple-Entwicklerkonto erkennt macOS Lumen nach jedem Update nicht wieder und fragte deshalb jedes Mal nach dem Passwort. Darum übernimmt Lumen den Schlüssel beim ersten Start einer neueren Version einmalig aus dem Schlüsselbund in die Datei `.tresor-schluessel` im Lumen-Ordner (nur für dein Benutzerkonto lesbar). Der Schlüssel verlässt das Gerät nicht, auch nicht beim Abgleich oder in einer Umzugsdatei. Wer an deinem Mac mit deinem Benutzerkonto angemeldet ist, könnte ihn lesen; schalte darum FileVault ein und sperre den Mac, wenn du weggehst. Bei Sicherungen (z. B. Time Machine) liegt der Schlüssel neben den Daten; verschlüssle die Sicherung, wenn sie sensible Daten enthält.

Du kannst alles löschen, indem du Lumen entfernst und die beiden oben genannten Ordner löschst. Den Verlauf kannst du jederzeit in der App löschen.

## 4. Wann Lumen mit dem Internet spricht

Bei jeder Verbindung ins Internet erfährt der angefragte Dienst technisch bedingt deine **IP-Adresse**, die Uhrzeit und die angefragte Adresse. Das ist bei jedem Browser so. Darüber hinaus gilt:

| Funktion | Dienst | Was der Dienst erfährt |
|---|---|---|
| Updates (stündlich) | GitHub (GitHub Inc., USA) | dass eine Lumen-Installation nach der neuesten Version fragt |
| Webseiten, die du öffnest | die jeweilige Webseite | was jede Webseite erfährt; Lumen blockiert dabei Werbung, Tracker und Cookie-Banner |
| Suche | Google (mit SafeSearch) oder die Suchmaschine, die du nutzt | deine Suchbegriffe |
| YouTube | Google / YouTube | was YouTube bei jedem Besuch erfährt |
| Seite übersetzen, Übersetzer | Google Übersetzer | die Adresse der Seite oder der Text, den du übersetzen lässt |
| Nachschlagen | Wikipedia und Wiktionary (Wikimedia Foundation, USA) | das gesuchte Wort |
| KI-Hilfe: Modell herunterladen (einmalig, wenn du sie einschaltest oder ein anderes Modell wählst) | Hugging Face (Hugging Face Inc., USA) und dessen Speicherdienst | nur, dass jemand die Modelldatei herunterlädt (Qwen3 von Alibaba, Apache-2.0-Lizenz); Lumen prüft die Datei mit einer festen Prüfsumme. Deine Fragen und Texte erfährt Hugging Face **nicht** |
| KI-Hilfe «Lumi»: «Im Internet nachschauen» (nur im Gespräch und nur bei Fragen nach Fakten oder Aktuellem, abschaltbar; bei Fragen zu Krisen nie) | DuckDuckGo (DuckDuckGo Inc., USA), ersatzweise Wikipedia; danach die gefundenen Webseiten (höchstens vier je Frage) | DuckDuckGo erfährt die **Suchbegriffe** (deine Frage, bei einer kurzen Rückfrage zusammen mit der vorigen Frage, ohne Konto und ohne deinen Namen), die Webseiten nur, dass sie abgerufen werden. Nur Seiten, die der Lumen-Filter durchlässt, liest die KI; was sie liest, wird nicht gespeichert |
| Wechselkurse im Rechner (nur wenn du «Währung» öffnest, höchstens alle sechs Stunden) | Europäische Zentralbank (Deutschland) | nur, dass jemand die Tageskurse abruft; deine Beträge und Rechnungen erfährt sie **nicht** |
| Wetter | Open-Meteo (Schweiz); Ortsname: OpenStreetMap Nominatim | dein Ort, **auf etwa 1 km gerundet** |
| Karte und Navigation | OpenStreetMap (Kartenbilder, Suche), Esri (Luftbilder), FOSSGIS (Routen), transport.opendata.ch (Fahrplan) | der Kartenausschnitt, Suchbegriffe, Start und Ziel einer Route; wenn du bei einem Kontakt «Karte» wählst, dessen Adresse als Suchbegriff (ohne Namen) |
| Mail | die Mail-Anbieter der Adressen, die du eingerichtet hast (z. B. iCloud, Gmail; mehrere möglich) | was dein Anbieter ohnehin weiss. Die Mailliste (Absender, Betreff, erste Zeile) merkt sich Lumen nur auf deinem Gerät, damit sie sofort erscheint. Bilder einer Mail holt Lumen erst beim Öffnen aus dem Internet, um sie zu prüfen; **Zählpixel**, mit denen Absender das Öffnen verfolgen, lädt Lumen **nicht**. Entwürfe, die du mit «Als Entwurf sichern» ablegst, liegen im Ordner «Entwürfe» bei deinem Anbieter (wie bei jedem Mail-Programm). Farbe und Symbol eines Kontos bleiben nur auf deinem Gerät |
| WhatsApp, Telegram, Threema | die Web-Versionen dieser Dienste | was diese Dienste bei jeder Web-Anmeldung erfahren |
| Eigene Web-Apps (z. B. Instagram, Notion, Microsoft 365) | die Web-App, die du oder deine Vertrauensperson hinzufügt | was diese Dienste bei jeder Web-Anmeldung erfahren. Beim Hinzufügen holt Lumen einmal das Symbol direkt von dieser Seite (bei Microsoft 365 vom Microsoft-Server res.cdn.office.net). Welche Web-Apps du hast, merkt sich Lumen nur auf deinem Gerät |
| Schutz fürs ganze Zuhause (nur wenn eingeschaltet) | der Familienfilter, den ihr im Router eintragt (CleanBrowsing oder Cloudflare für Familien), und euer Router | Der Filterdienst erfährt von den Geräten in eurem WLAN, welche Adressen sie aufrufen; das richtet ihr im Router selbst ein, nicht Lumen. Lumen stellt für die Prüfung (alle drei Stunden) nur gewöhnliche Adressanfragen an die Namensserver eures Netzes, fragt die Anmeldeseite des Routers im eigenen Netz ab, um sein Modell zu erkennen, und merkt sich das Ergebnis (ob der Filter wirkt, Router-Adresse) nur auf deinem Gerät |
| Termine in einem Apple-Kalender (nur wenn du ihn verbindest) | der Anbieter dieses Kalenders (z. B. Apple iCloud, Google), über die Kalender-App von macOS | dasselbe wie bei Terminen, die du direkt in der Kalender-App einträgst |
| Apple-Kontakte (nur wenn du sie verknüpfst) | der Anbieter deiner Kontakte (z. B. Apple iCloud), über die Kontakte-App von macOS | dasselbe wie bei Kontakten, die du direkt in der Kontakte-App einträgst |
| Abgleich zwischen Geräten (nur wenn du ihn einschaltest) | Apple iCloud Drive, in deinem eigenen iCloud-Konto (unter Windows über «iCloud für Windows») | nur **Ende-zu-Ende-verschlüsselte** Dateien (siehe Abschnitt 5); Apple sieht, dass es Lumen-Dateien gibt, wie gross sie sind und wann sie sich ändern, aber nicht den Inhalt |
| Älterer Tagebuch-Abgleich mit dem iPhone | Apple iCloud Drive | nur eine **verschlüsselte** Datei; Apple kann sie nicht lesen |
| Sofort-Meldungen an die Vertrauensperson (nur wenn sie ihr Handy verbindet) | der Mitteilungsdienst ihres Handys: Apple Push (iPhone, Safari), Google Firebase Cloud Messaging (Android, Chrome) oder Mozilla (Firefox) | nur eine **Ende-zu-Ende-verschlüsselte** Nachricht (Web-Push, RFC 8291), ihre Grösse und Uhrzeit sowie die IP-Adresse deines Macs; den Inhalt kann nur der Begleiter auf ihrem Handy lesen (siehe Abschnitt 6) |

Den Standort deines Geräts fragt Lumen nur, wenn du beim Wetter oder auf der Karte «Mein Standort» wählst, und nur nach deiner Erlaubnis durch macOS bzw. Windows.

Einige dieser Dienste sitzen in den USA oder anderen Ländern ohne gleichwertigen Datenschutz. Du entscheidest selbst, ob du diese Werkzeuge nutzt; der Filter funktioniert ohne sie.

## 5. Abgleich zwischen Geräten

Den Abgleich schaltest du selbst ein (Einstellungen → Abgleich zwischen Geräten). Er ist ausgeschaltet, solange du ihn nicht einrichtest.

- **Wie er funktioniert:** Lumen legt in deinem iCloud Drive einen Ordner «Lumen/Abgleich» an. Darin liegt pro Bereich eine Datei, die auf deinem Gerät mit **AES-256-GCM** verschlüsselt wird, bevor sie iCloud erreicht. Der Schlüssel ist zufällig und liegt in der Cloud nur mit deinem **Abgleich-Satz** verpackt (scrypt). Den Satz kennt nur du; er wird nie gespeichert oder verschickt.
- **Was abgeglichen werden kann:** Tagebuch und Mein Plan, Notizen (mit Bildern), Passwörter, Aufgaben, deine eigenen Termine im Kalender, Kontakte (ohne die Verknüpfung mit Apple-Kontakten, die jedes Gerät selbst herstellt), Lesezeichen, eigene Web-Apps sowie, nur wenn du es einzeln einschaltest, das Haushaltsbuch (Buchungen, Budgets, Sparziele, Daueraufträge), Mein Profil, die Darstellung und der Dateitresor. Termine aus dem Apple-Kalender gleicht Lumen nicht ab; das macht Apple selbst. Beim Dateitresor liegt jede Datei als eigene, ebenso verschlüsselte Datei im Unterordner «dateitresor»; einzelne Dokumente kannst du beim Dokument vom Abgleich ausnehmen. Jeden Bereich kannst du einzeln ausschalten.
- **Was nie abgeglichen wird:** die Schutz-Einstellungen der Vertrauensperson (Filter, Passwort, App-Sperren, Zeitlimits, Freigabe-Codes), Mail-Konten, der Verlauf, der Wochenbericht und Notfall-Zeiten.
- **Wer mitlesen kann:** niemand ausser deinen eigenen Geräten. Der Herausgeber von Lumen und deine Vertrauensperson haben keinen Zugang. Apple speichert die verschlüsselten Dateien in deinem iCloud-Konto nach den Bedingungen von Apple, kann sie aber nicht öffnen.
- **Löschen:** Beim Ausschalten kannst du die Dateien in iCloud löschen lassen. Die Daten auf deinen Geräten bleiben erhalten. Wenn du den Satz vergisst, kann niemand die Dateien in iCloud wiederherstellen.

## 6. Die Vertrauensperson

Die Vertrauensperson sieht **nie** dein Tagebuch, deinen Verlauf oder deine Texte.

- Der **Wochenbericht** enthält nur Zahlen (z. B. wie viele Seiten gesperrt wurden, ob der Schutz gelockert wurde, ob der Filter im Heim-WLAN einmal nicht wirkte). Lumen öffnet ihn als fertige Mail in **deinem** Mail-Programm; du schickst ihn selbst ab.
- Bei einer **Bitte um Freigabe** schickst du selbst einen Link mit der Adresse der gesperrten Seite und, wenn du willst, einem Grund.
- **Freigabe-Codes** werden auf beiden Geräten ohne Internet berechnet.
- **Sofort-Meldungen** (nur wenn die Vertrauensperson ihr Handy im Begleiter verbindet): Der Lumen-Wächter meldet ihr sofort, wenn jemand Lumen umgehen will (z. B. Lumen löschen, VPN, fremder Browser, Proxy, mehrmals falsches Passwort, Antrag zum Entfernen, Filter aus, Wächter gestoppt), wenn in kurzer Zeit mehrere Seiten gesperrt werden, wenn du im Notfall selbst auf «Vertrauensperson um Hilfe bitten» tippst, und einmal am Tag mit einem leisen «Lumen läuft». Eine Meldung enthält **nur** die Art, die Zahl (z. B. «3 Seiten»), die Uhrzeit, den Namen des Macs und eine Kennung der Person; **nie** eine Adresse, einen Seitentitel, ein Bild oder Tagebuchtext. Sie wird auf dem Mac verschlüsselt und direkt an den Mitteilungsdienst ihres Handys geschickt, ohne Server von Lumen. Das Abo ihres Handys liegt nur für den Wächter lesbar im Systembereich; entfernen kann man es nur mit ihrem Passwort. Schaltet sie die Mitteilungen auf dem Handy ab, entfernt Lumen das Abo und zeigt es in den Einstellungen.
- Beim **Kurs «Gemeinsam unterwegs»** erfährt die Vertrauensperson nur die Gesprächsfragen, die du ihr selbst schickst. Ob und wann du eine Lektion abschliesst, sieht sie nicht.

## 7. Lumen Begleiter (Web-App der Vertrauensperson)

Anfragen und Berichte stehen im Teil der Adresse nach dem Zeichen «#». Dieser Teil wird vom Browser **nicht an den Server geschickt**. Alles, was der Begleiter speichert, bleibt im Browser des Handys der Vertrauensperson. Es gibt keine Cookies, keine Statistik und keine eingebundenen fremden Dienste. Wer mehrere Personen begleitet, hat für jede einen eigenen Schlüssel; auch das bleibt nur auf dem Handy. Der Leitfaden zum Kurs «Gemeinsam unterwegs» ist fest im Begleiter eingebaut; gespeichert wird nur, welche Lektion zuletzt angesehen wurde, im Browser des Handys.

Schaltet die Vertrauensperson **Sofort-Meldungen** ein, erstellt der Begleiter auf ihrem Handy ein eigenes Schlüsselpaar und meldet sich beim Mitteilungsdienst ihres Handys an (Apple, Google oder Mozilla, je nach Handy und Browser). Diese Angaben schickt sie dir als Link, der mit dem gemeinsamen Freigabe-Schlüssel **verschlüsselt** ist; nur Lumen auf deinem Mac kann ihn öffnen. Ankommende Meldungen speichert der Begleiter nur auf ihrem Handy (die letzten 200).

## 8. Chrome-Erweiterung

Die Erweiterung prüft Seiten und Bilder direkt im Browser. Sie braucht Zugriff auf alle Webseiten, damit sie filtern kann, speichert ihre Einstellungen nur im Browser und schickt keine Daten an den Herausgeber oder an andere.

## 9. Website und GitHub

Die Website von Lumen (lumenapp-ch.github.io/Lumen), Download, Updates und der Lumen Begleiter liegen bei GitHub (GitHub Inc., USA; Website über GitHub Pages), im Konto der Organisation «Lumen App» (lumenapp-ch). GitHub sieht beim Aufruf die IP-Adresse, speichert sie in seinen Server-Protokollen und wendet seine eigenen Datenschutzbestimmungen an.

Die Website selbst setzt **keine Cookies**, misst **keine Besuche** und bindet **keine fremden Dienste** ein (auch keine Schriften oder Videos von anderen Servern). Die Knöpfe zum Herunterladen führen direkt zu den Dateien bei GitHub.

## 10. Deine Rechte

Du hast nach DSG (und, falls anwendbar, DSGVO) das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung, Datenherausgabe und Widerspruch. Da der Herausgeber keine Daten über dich hat, kann er dir in der Regel nur genau das bestätigen. Daten auf deinem Gerät verwaltest du selbst. Für Daten bei den oben genannten Diensten wendest du dich an diese.

Du kannst dich beim Eidgenössischen Datenschutz- und Öffentlichkeitsbeauftragten (EDÖB, www.edoeb.admin.ch) beschweren, in der EU bei der Aufsichtsbehörde deines Landes.

## 11. Änderungen

Wenn Lumen neue Funktionen bekommt, die mit dem Internet sprechen, wird diese Erklärung angepasst. Die aktuelle Fassung steht in der App unter **Hilfe → Datenschutz und Impressum**.
