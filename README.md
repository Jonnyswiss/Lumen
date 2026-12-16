# Lumen

Lumen ist ein lokaler Inhaltsfilter für den Mac: ein eigener Browser mit Filter, Tagebuch, Bibel (Allioli 1914, gemeinfrei), Notfall-Hilfe, Fokus-Wächter sowie App-Sperren und Zeitlimits über einen Wächterdienst. Alles läuft auf dem Gerät, es werden keine Inhalte an Server geschickt.

- `mac-app/` – die Mac-App (Electron)
- `chrome-erweiterung/` – die ältere Chrome-Erweiterung

## Updates

Der Wächterdienst lädt `latest.json` aus dem neuesten Release, prüft die Ed25519-Signatur und die SHA-256-Prüfsummen und installiert erst dann. Der private Signaturschlüssel liegt nie in diesem Repository.

## Bauen

```
cd mac-app
npm install
node build/build.mjs
node build/pack.mjs
```
