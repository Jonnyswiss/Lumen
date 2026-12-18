# Lumen fürs iPhone – Version 1.79

Gleiche App wie am Mac: gleiches Symbol, Design «Warmes Creme», geschützter Browser mit Bild-, Video- und Textfilter, Startseite mit dem Heiligen des Tages, den Tageslesungen und dem Wort des Tages, Tagebuch mit Morgenroutine, Ave Maria, eigenen Punkten, Abendreflexion und «Schwierige Momente», Bibel (Allioli, ohne Internet), Notfall-Knopf (sperrt den Browser 12 Minuten), Fokus-Wächter (drei Fragen nach 15 Minuten Ablenkung), feste Fokuszeiten, Wetter, Karte mit Routen und ÖV-Fahrplan, YouTube in Ruhe, Schlafenszeit, Wochenziel, Statistik, «Mein Plan» mit dem 90-Tage-Programm «Reinheit», Aufgaben mit Erinnerungen, Timer und Wecker (Lernzeit mit Sperre gegen Ablenkungen), unten die Leiste Start, Browser, Mein Tag, Mein Plan und Mehr (mit Suche über alle Werkzeuge), eine ruhige Startseite, mehrere Pläne gleichzeitig und Wege durchs Kirchenjahr (Advent, Fastenzeit), Mein Patron, Dokumente (PDF lesen und markieren), Nachschlagen, Übersetzer, eigene Web-Apps, Hell oder dunkel (Creme, Weiss, Dunkel, wie das iPhone), Glaubensausrichtung, das neue App-Symbol, Frühwarnung für schwierige Zeiten, Meilensteine, eigene Ersatz-Tätigkeiten, Abendruhe, Wochenbericht nur mit Zahlen für die Vertrauensperson, Einstellungen mit dem Passwort der Vertrauensperson, eine Hilfe-Seite statt leerer Seite bei Sperren, Dankbarkeit und Browserzeit im Tagebuch, eine verschlüsselte Tagebuch-Sicherung und einen Tagebuch-Abgleich mit dem Mac über iCloud Drive, Freigaben gesperrter Seiten durch die Vertrauensperson (mit Passwort oder Code aus ihrer Code-App), Tagesimpuls, Lesemodus, Kirchenjahr und Kalender (auf Wunsch mit deinen Terminen), 30-Tage-Weg, Wochenrückblick am Sonntag, Einkaufsmodus für Kleidergeschäfte, Bewegung statt Bildschirm, Darstellung mit Abendlicht und grösserer Schrift, eine Status-Seite, eine Einführung, einen Verlauf (90 Tage, Löschen nur mit dem Passwort der Vertrauensperson) und eine Sperrliste für Safari.

## Was du brauchst
- deinen Mac und dein iPhone mit Kabel
- eine Apple-ID (die normale reicht zum Ausprobieren)
- das Programm **Xcode** (gratis im Mac App Store, gross: rund 10 GB)

## Installieren (einmal, ca. 30 Minuten)
1. **Xcode** aus dem Mac App Store laden und einmal öffnen (es installiert noch Zusatzteile).
2. Diese ZIP-Datei entpacken und **Lumen.xcodeproj** doppelklicken.
3. In Xcode: Menü **Xcode › Settings › Accounts** › **+** › Apple-ID anmelden.
4. Links oben auf das blaue **Lumen** klicken. Unter **Targets** zuerst **Lumen**, dann **LumenSperrliste** wählen, jeweils **Signing & Capabilities** › **Team**: deinen Namen («Personal Team») wählen.
   - Erscheint ein Fehler zur «Bundle Identifier»: bei beiden Targets `ch.jonnyswiss.lumen` durch z. B. `ch.jonnyswiss.lumen2` ersetzen (beim zweiten bleibt `.Sperrliste` hinten dran).
5. iPhone mit dem Kabel anschliessen, auf dem iPhone **Vertrauen** tippen.
6. Auf dem iPhone: **Einstellungen › Datenschutz & Sicherheit › Entwicklermodus** einschalten, neu starten.
7. In Xcode oben in der Mitte dein iPhone auswählen und auf **▶** klicken.
8. Auf dem iPhone: **Einstellungen › Allgemein › VPN & Geräteverwaltung** › deine Apple-ID › **Vertrauen**.
9. Lumen öffnen. Der Assistent führt durch die Einrichtung; das Passwort legt deine Vertrauensperson fest.

**Wichtig:** Mit der normalen Apple-ID läuft die App nur **7 Tage**, danach Schritt 7 wiederholen. Mit dem bezahlten Apple-Entwicklerkonto (rund 100 Franken pro Jahr) läuft sie ein Jahr.

## Apps und Inhalte ab 18 direkt in Lumen sperren
Unter **Einstellungen › Apps sperren und Inhalte ab 18** zeigt Lumen Apples Liste deiner Apps: ankreuzen = gesperrt, «Freigeben» = wieder erlaubt. Zusätzlich sperrt Lumen in Apple-Apps (Bücher, Apple TV, Musik, Podcasts, App Store) Inhalte ab 18: Filme und Serien nach Altersfreigabe, explizite Musik und Bücher, erotische Bücher, und Safari-Webseiten für Erwachsene. Solange das aktiv ist, lässt sich Lumen nicht löschen.
Das geht **nur mit dem bezahlten Entwicklerkonto**. Dann in Xcode bei **Lumen › Signing & Capabilities › + Capability › Family Controls** hinzufügen. Für den App Store muss man die Erlaubnis zusätzlich bei Apple beantragen (kostenlos).
Grenze: In Apps von anderen Anbietern (z. B. Netflix, Instagram) kann keine App den Inhalt prüfen; diese Apps kann man nur ganz sperren.

## Damit Lumen nicht umgangen werden kann
Apple erlaubt keiner App, sich selbst gegen Löschen zu schützen oder andere Apps zu sperren. Das geht nur mit der Bildschirmzeit des iPhones, mit einem Code, den nur die Vertrauensperson kennt:
- **Einstellungen › Bildschirmzeit** › Bildschirmzeit-Code verwenden
- **Beschränkungen › Käufe im App Store**: Apps löschen und installieren: Nicht erlauben
- **Beschränkungen › Erlaubte Apps**: Safari aus (so ist Lumen der einzige Browser)
- **Inhaltsbeschränkungen › Webinhalt**: Websites für Erwachsene beschränken
- **App-Limits**: Zeitlimits für Apps

## Für später: Tagebuch und Bibel vom Mac übernehmen
Die Seiten kommen unverändert aus der Mac-App. Wenn sich das Mac-Tagebuch ändert:
`python3 Werkzeuge/mac-seiten-uebernehmen.py <Ordner der Mac-App>/ui`

## Stand
Gleicher Stand wie Lumen 1.79 am Mac: Notizen (Ordner, Checklisten, geprüfte Bilder, Sichern als PDF/Text), ruhige Startseite, Leiste unten (Start, Browser, Mein Tag, Mein Plan, Mehr), alle Werkzeuge unter «Mehr», Hell/Dunkel, Schutzregeln für Instagram, TikTok & Co., Telegram in Lumen, Wahl «Glauben» oder «Kampf» in der Einrichtung und in den Einstellungen.
Noch nicht am iPhone: Mail (vorerst nur am Mac), Werbe- und Cookie-Blocker, Anfragen an den Begleiter.
Diese Version wurde noch nicht auf einem echten iPhone gebaut. Zeigt Xcode einen Fehler, schick einfach ein Bildschirmfoto in den Chat.

## Tagebuch mit dem Mac abgleichen

1. Am Mac: Tagebuch → Zahnrad → Abgleich: ein eigenes Passwort eingeben und «Abgleich einschalten».
2. Am iPhone: Mein Tag → Tagebuch → Zahnrad → Abgleich: **dasselbe** Passwort eingeben und «Abgleich einschalten».
3. Beim ersten Mal öffnet sich die Dateien-Auswahl. Dort den Ordner **iCloud Drive** wählen (oder darin den Ordner «Lumen») und auf «Öffnen» tippen.

Danach gleichen beide Geräte das Tagebuch alle paar Minuten ab. Die Datei in iCloud ist mit deinem Passwort verschlüsselt. Apple und die Vertrauensperson können sie nicht lesen.
