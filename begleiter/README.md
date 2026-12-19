# Lumen Begleiter

Kleine Web-App für das Handy der Vertrauensperson (iPhone und Android). Wird über GitHub Pages veröffentlicht:
https://lumenapp-ch.github.io/Lumen/begleiter/ (die Website liegt darüber; alte Links ohne /begleiter/ leitet die Website weiter)

- Kein Server, kein Konto. Daten reisen nur im `#`-Teil von Links (Anfrage `#a=`, Bericht `#b=`, Ermutigung `#e=`,
  Antrag zum Entfernen `#x=`, Einrichtung `#k=`) und bleiben im Browser-Speicher des Handys.
- Der Schlüssel ist derselbe wie für die Freigabe-Codes (TOTP). Antwort-Codes für Anfragen: HMAC-SHA1 über
  `lumen-anfrage|<id>|<ziel>|<stunde|immer>`, geprüft nur vom Lumen-Wächter. Siegel des Wochenberichts:
  HMAC-SHA256 über `lumen-bericht|<daten>`, gerechnet vom Wächter. Gegenstück: `mac-app/lib/begleiter.js`.
