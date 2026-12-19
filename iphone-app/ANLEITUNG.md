# Lumen fürs iPhone – Version 1.95

Gleicher Stand wie Lumen 1.95 am Mac, angepasst ans iPhone.

**Neu in dieser Version**
- **Face ID oder eigener Code** für deine privaten Bereiche: Tagebuch, Notizen, Haushaltsbuch, Aufgaben, Mein Profil, Kalender, Statistik und Verlauf. Einstellbar unter Mehr › Face ID und Code. Das Passwort deiner Vertrauensperson bleibt davon unberührt.
- **«Mehr» aufgeräumt** wie am Mac: oben deine Favoriten (über «Anpassen» selbst wählen), darunter alle Werkzeuge nach Themen, oben rechts dein Profilbild.
- **Timer** oben in «Mehr» sichtbar, mit Ton und Mitteilung, auch wenn Lumen offen ist.
- **Neue Werkzeuge:** Mein Profil (mit eigenem Foto), Haushaltsbuch, Rechner mit Währungen und Einheiten, QR-Codes lesen (mit der Kamera) und erstellen, neuer Kalender mit eigenen Terminen, Erinnerungen und auf Wunsch dem Apple-Kalender, PDF bearbeiten (markieren, Text, Unterschrift, Seiten zusammenfügen).
- **Sprache:** Die Lumen-Seiten erscheinen auf Deutsch, Französisch, Italienisch oder Englisch (Darstellung › Sprache). Einige iPhone-eigene Knöpfe sind noch deutsch.
- **Diktieren:** Am iPhone mit dem Mikrofon der Tastatur.

## Was du brauchst
- deinen Mac und dein iPhone mit Kabel
- eine Apple-ID (die normale reicht zum Ausprobieren)
- das Programm **Xcode** (gratis im Mac App Store, gross: rund 10 GB)

## Installieren (einmal, ca. 30 Minuten)
1. **Xcode** aus dem Mac App Store laden und einmal öffnen. Wenn es fragt, «iOS» zum Installieren ankreuzen.
2. Die ZIP-Datei entpacken und im Ordner **iphone-app** die Datei **Lumen.xcodeproj** doppelklicken.
3. In Xcode: Menü **Xcode › Settings › Accounts** › **+** › Apple-ID anmelden.
4. Links oben auf das blaue **Lumen** klicken. Unter **Targets** zuerst **Lumen**, dann **LumenSperrliste** wählen, jeweils **Signing & Capabilities** › **Team**: deinen Namen («Personal Team») wählen.
   - Erscheint ein Fehler zur «Bundle Identifier»: bei beiden Targets `ch.lumenapp.lumen` durch z. B. `ch.lumenapp.lumen2` ersetzen (beim zweiten bleibt `.Sperrliste` hinten dran).
5. iPhone mit dem Kabel anschliessen, auf dem iPhone **Vertrauen** tippen.
6. Auf dem iPhone: **Einstellungen › Datenschutz & Sicherheit › Entwicklermodus** einschalten, neu starten.
7. In Xcode oben in der Mitte dein iPhone auswählen und auf **▶** klicken.
8. Auf dem iPhone: **Einstellungen › Allgemein › VPN & Geräteverwaltung** › deine Apple-ID › **Vertrauen**.
9. Lumen öffnen. Der Assistent führt durch die Einrichtung; das Passwort legt deine Vertrauensperson fest.

**Wichtig:** Mit der normalen Apple-ID läuft die App nur **7 Tage**, danach Schritt 7 wiederholen (deine Einträge bleiben). Mit dem bezahlten Apple-Entwicklerkonto (rund 100 Franken pro Jahr) läuft sie ein Jahr.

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
Diese Version wurde auf GitHub für den iPhone-Simulator gebaut und dort gestartet, aber noch nicht auf einem echten iPhone ausprobiert. Zeigt Xcode einen Fehler, schick einfach ein Bildschirmfoto in den Chat.
Noch nicht am iPhone: Mail (vorerst nur am Mac), Passwörter (dafür gibt es Apples Passwörter-App), Werbe- und Cookie-Blocker, Abgleich aller Bereiche mit dem Mac (bisher nur das Tagebuch), Dateitresor mit Scannen. Diese Teile kommen in den nächsten Versionen.
Was Apple nicht erlaubt: Eine App kann nicht im Hintergrund mithören («Hey Lumen») und andere Apps nur mit dem bezahlten Entwicklerkonto sperren.

## Tagebuch mit dem Mac abgleichen

1. Am Mac: Tagebuch → Zahnrad → Abgleich: ein eigenes Passwort eingeben und «Abgleich einschalten».
2. Am iPhone: Mein Tag → Tagebuch → Zahnrad → Abgleich: **dasselbe** Passwort eingeben und «Abgleich einschalten».
3. Beim ersten Mal öffnet sich die Dateien-Auswahl. Dort den Ordner **iCloud Drive** wählen (oder darin den Ordner «Lumen») und auf «Öffnen» tippen.

Danach gleichen beide Geräte das Tagebuch alle paar Minuten ab. Die Datei in iCloud ist mit deinem Passwort verschlüsselt. Apple und die Vertrauensperson können sie nicht lesen.
