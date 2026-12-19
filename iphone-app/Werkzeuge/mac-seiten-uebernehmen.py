#!/usr/bin/env python3
"""Übernimmt Tagebuch, Bibel und Tagesverse aus der Mac-App in die iPhone-App.

Aufruf:  python3 Werkzeuge/mac-seiten-uebernehmen.py <Ordner mac-app/ui>
So bleiben beide Apps gleich: Änderungen am Mac-Tagebuch einfach erneut übernehmen.
"""
import re, shutil, sys
from pathlib import Path

src = Path(sys.argv[1])
dst = Path(__file__).resolve().parent.parent / 'Web'
# Alle Lumen-Seiten und ihre Dateien übernehmen (nur die Electron-Vorladeskripte nicht)
SKIP = {'ui-preload.js', 'content-preload.js', 'classifier-preload.js', 'classifier.html', 'classifier.js'}  # Bilderkennung hat eine eigene iPhone-Fassung
for f in src.iterdir():
    if f.name in SKIP or f.name.startswith('.'):
        continue
    if f.is_dir():
        if (dst / f.name).exists():
            shutil.rmtree(dst / f.name)
        shutil.copytree(f, dst / f.name)
    else:
        shutil.copy2(f, dst / f.name)
# Wörterbücher für fr/it/en (mac-app/i18n), ausgeliefert über sprache.js
if (dst / 'i18n').exists():
    shutil.rmtree(dst / 'i18n')
shutil.copytree(src.parent / 'i18n', dst / 'i18n')
# Textfilter (für Dokumente, Nachschlagen, Übersetzer)
shutil.copy2(src.parent / 'lib' / 'textfilter.js', dst / 'textfilter.js')
# Lumen-Termine des Kalenders (lib/termine.js, läuft in JavaScriptCore)
shutil.copy2(src.parent / 'lib' / 'termine.js', dst / 'termine.js')
# Schutzregeln für Dienste (Instagram, TikTok …)
shutil.copy2(src.parent / 'lib' / 'dienste.js', dst / 'dienste.js')
# Wettertexte und Symbole aus main.js (WX_CODES) als JSON
import json as _json, re as _re, subprocess as _sp
_m = _re.search(r'const WX_CODES = (\{[\s\S]*?\});', (src.parent / 'main.js').read_text(encoding='utf-8'))
if _m:
    _codes = _sp.run(['node', '-e', 'process.stdout.write(JSON.stringify(eval("(" + process.argv[1] + ")")))', _m.group(1)],
                     capture_output=True, text=True, check=True).stdout
    (dst / 'wetter-codes.json').write_text(_codes, encoding='utf-8')
# «YouTube in Ruhe» (mac-app/build/yt-src.js) mit kleiner Brücke statt Electron
yt = src.parent / 'build' / 'yt-src.js'
if yt.exists():
    t = yt.read_text(encoding='utf-8')
    t = t.replace("const { ipcRenderer, webFrame } = require('electron');",
        "const ipcRenderer = { invoke: (ch, m) => ch === 'kf' ? window.webkit.messageHandlers.lumen.postMessage(m) : Promise.resolve(false), send: () => {} };\n"
        "const webFrame = { insertCSS: css => { const st = document.createElement('style'); st.textContent = css + IOS_CSS; (document.head || document.documentElement).appendChild(st); } };\n"
        "// zusätzlich für die Handy-Seite m.youtube.com\n"
        "const IOS_CSS = 'ytm-reel-shelf-renderer, ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, ytm-comment-section-renderer, ytm-comments-entry-point-header-renderer,'"
        " + 'ytm-browse[page-subtype=\"home\"] ytm-rich-grid-renderer, ytm-item-section-renderer[section-identifier=\"related-items\"], ytm-autonav-toggle-button-container,'"
        " + 'ytm-pivot-bar-item-renderer:has(.pivot-shorts) { display: none !important; }';")
    # Texte in der Lumen-Sprache (am Mac build/lt.js über IPC); am iPhone setzt die App window.__lumenLT
    t = t.replace("const lt = require('./lt.js');",
        "const lt = (s, ...w) => { const v = (window.__lumenLT || {})[s] ?? s; return w.length ? v.replace(/\\{(\\d)\\}/g, (_, i) => w[+i] ?? '') : v; };")
    assert 'require(' not in t, 'yt-src.js: unbekannter Aufbau'
    t = t.replace("document.querySelector('ytd-page-manager')", "document.querySelector('ytd-page-manager') || document.querySelector('ytm-browse')")
    (dst / 'youtube.js').write_text('(() => {\n' + t + '\n})();\n', encoding='utf-8')
# Schriften (Fraunces, Nunito)
if (src / 'fonts').exists():
    if (dst / 'fonts').exists():
        shutil.rmtree(dst / 'fonts')
    shutil.copytree(src / 'fonts', dst / 'fonts')
# Lesemodus: Skript aus mac-app/lib/reader.js (dort als Text in module.exports)
rd = src.parent / 'lib' / 'reader.js'
if rd.exists():
    import subprocess
    body = subprocess.run(['node', '-e', 'process.stdout.write(require(process.argv[1]))', str(rd)],
                          capture_output=True, text=True, check=True).stdout
    (dst / 'reader.js').write_text(body, encoding='utf-8')

# Inhaltsfilter der Chrome-Erweiterung (gleicher Code wie am Mac)
ext = src.parent.parent / 'chrome-erweiterung' / 'src'
for f in ['content.js', 'content.css']:
    if (ext / f).exists():
        shutil.copy2(ext / f, dst / f)

HEAD = ('<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
        '<script src="ios-bruecke.js"></script>')
for page in sorted(x.name for x in src.glob('*.html') if x.name not in ('browser.html', 'splash.html', 'classifier.html', 'seitenleiste.html')):
    p = dst / page
    s = p.read_text(encoding='utf-8')
    s = re.sub(r'(<meta charset="utf-8">)', r'\1' + HEAD, s, count=1)
    s = s.replace('</head>', '<link rel="stylesheet" href="ios.css"></head>', 1)
    s = s.replace('auf diesem Mac', 'auf diesem iPhone')
    s = s.replace('z. B. auf einem USB-Stick', 'z. B. in der Dateien-App oder in iCloud Drive')
    p.write_text(s, encoding='utf-8')

# Einführung und Hilfe: Texte, die nur am Mac stimmen, fürs iPhone anpassen
IPHONE_TEXTE = {
    'hilfe.js': [
        ('Alles wird nur auf diesem Mac geprüft. Nichts verlässt ihn.', 'Alles wird nur auf diesem iPhone geprüft. Nichts verlässt es.'),
        ('Lumen ist schnell zu bedienen, mit Tastatur, Maus oder Trackpad.', 'Lumen ist mit wenigen Fingertipps bedient.'),
        ("['suche', 'Mit <kbd>⌘</kbd> <kbd>K</kbd> findest du jede Funktion, jede Seite und jede Einstellung.']", "['suche', 'Unter «Mehr» findest du jede Funktion. Oben kannst du suchen.']"),
        ("['leiste', 'Die Seitenleiste links zeigt, was du selbst wählst. Alles andere findest du unter «Alle Werkzeuge».']", "['leiste', 'Die Leiste unten bringt dich zu Start, Browser, Mein Tag, Mein Plan und Mehr.']"),
        ("['maus', 'Rechtsklick für Kopieren, Einsetzen, Nachschlagen und Übersetzen.']", "['maus', 'Text markieren: Lumen bietet Nachschlagen und Übersetzen an.']"),
        ("['hand', 'Mit zwei Fingern wischen: zurück und vor, auf den Tabs zum nächsten Tab.']", "['hand', 'Vom linken Rand wischen: eine Seite zurück.']"),
        ("  { k: 'mail', i: 'mail', b: 'Mail einrichten', s: 'Deine Adressen in Lumen lesen' },\n", ''),
        ("b: 'Startseite und Seitenleiste ordnen'", "b: 'Alle Werkzeuge ansehen'"),
        ("s: 'Drück ⌘ K und tipp «Wetter»'", "s: 'Unter «Mehr» oben «Wetter» tippen'"),
        ('Diese Seite findest du jederzeit unter Hilfe oder mit ⌘ K.', 'Diese Seite findest du jederzeit unter Mehr → Einführung.'),
    ],
    'hilfe.html': [
        ('Drück <kbd>⌘</kbd> <kbd>K</kbd> und tipp ein paar Buchstaben, zum Beispiel «Mail» oder «Patron». Mit der Eingabetaste öffnet sich die Seite.',
         'Tippe unten auf «Mehr» und oben ins Suchfeld, zum Beispiel «Patron». Ein Tipp auf den Eintrag öffnet die Seite.'),
    ],
    'darstellung.html': [
        ('<button data-v="system">Wie der Mac</button>', '<button data-v="system">Wie das iPhone</button>'),
        ('«Wie der Mac» wechselt von selbst zwischen Creme und Dunkel, so wie dein Mac eingestellt ist.', '«Wie das iPhone» wechselt von selbst zwischen Creme und Dunkel, so wie dein iPhone eingestellt ist.'),
    ],
    'wetter.js': [
        ('in den Systemeinstellungen unter Datenschutz → Ortungsdienste', 'in den iPhone-Einstellungen unter Datenschutz → Ortungsdienste'),
    ],
    'qrseite.js': [
        # Kamera: am iPhone liest die App den Code selbst (AVFoundation)
        ("async function kameraAn() {\n", "async function kameraAn() {\n  if (window.lumenIOS) { const r = await Q('scannen'); if (r && r.text) zeigeErgebnis(r.text, 'Mit der Kamera gelesen.'); else if (r && r.fehler) keinCode(r.fehler); return; }\n"),
    ],
    'notizen.js': [
        ('sicher auf deinem Mac.', 'sicher auf deinem iPhone.'),
    ],
    'hilfe.html#2': [
        (r'<details><summary>Wie kommen Updates\?</summary>.*?</details>',
         '<details><summary>Wie kommen Updates?</summary><p>Neue Versionen spielst du am Mac mit Xcode auf, später kommen sie über den App Store. Unter Einstellungen → Status siehst du, welche Version läuft.</p></details>'),
        (r'<details><summary>Warum öffnen Links aus anderen Apps nicht in Lumen\?</summary>.*?</details>',
         '<details><summary>Warum öffnen Links aus anderen Apps nicht in Lumen?</summary><p>Auf dem iPhone öffnen sie in Safari. Für Safari gibt es die Lumen-Sperrliste (Einstellungen → Mehr Schutz) und die Bildschirmzeit von Apple.</p></details>'),
        (r'<details><summary>Was bedeutet «Wächter antwortet nicht»\?</summary>.*?</details>\n?', ''),
        ('(Einstellungen → Apps)', '(Einstellungen → Mehr Schutz → Apps sperren)'),
    ],
}
for name, pairs in IPHONE_TEXTE.items():
    p = dst / name.split('#')[0]
    s = p.read_text(encoding='utf-8')
    for a, b in pairs:
        n = re.subn(a, lambda m: b, s, flags=re.S)[1] if a.startswith('<details>') else s.count(a)
        if not n:
            print('Hinweis: Text nicht gefunden in', name, ':', a[:50])
        s = re.sub(a, lambda m: b, s, flags=re.S) if a.startswith('<details>') else s.replace(a, b)
    p.write_text(s, encoding='utf-8')

# Notfall- und Fokus-Fenster aus dem Mac-Browser (browser.html / browser.js)
bh = (src / 'browser.html').read_text(encoding='utf-8')
ov = re.search(r'<div id="ov"[\s\S]*?</div>\n(?=<script)', bh).group(0)
bj = (src / 'browser.js').read_text(encoding='utf-8')
part = bj[bj.index('// ---------- Notfall und Fokus'):]
(dst / 'ueberlagerung.js').write_text(
    'const k = window.lumen;\nconst $ = id => document.getElementById(id);\n' + part, encoding='utf-8')
# Elemente, die es nur im Mac-Browser gibt (z. B. Notfall-Knopf in der Leiste), als leere Platzhalter
ids = set(re.findall(r"\$\('([A-Za-z0-9_-]+)'\)", part))
stubs = ''.join(f'<span id="{i}"></span>' for i in sorted(ids) if f'id="{i}"' not in ov)
ov = ov + '<div hidden>' + stubs + '</div>\n'
(dst / 'ueberlagerung.html').write_text(
    '<!doctype html><html lang="de"><head><meta charset="utf-8">' + HEAD +
    '<title>Lumen</title><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="browser.css">'
    '<link rel="stylesheet" href="ios.css"></head><body class="ov-page">\n' + ov +
    '<script src="verses.js"></script><script src="sos.js"></script><script src="bewegung.js"></script><script src="motivation.js"></script>'
    '<script src="ueberlagerung.js"></script><script src="look.js"></script>\n</body></html>\n', encoding='utf-8')

# Haushaltsbuch: Logik (lib/haushalt.js) und Befehle (aus main.js) für JavaScriptCore in der iPhone-App
def haushalt_werk():
    m = (src.parent / 'main.js').read_text(encoding='utf-8')
    t = m[m.index("const hbLib = require('./lib/haushalt');"):m.index("// ---------- Nachschlagen und Übersetzen")]
    t = t.replace("const hbLib = require('./lib/haushalt');", "const hbLib = module.exports;")
    la, lb = t.index("const hbLoad = () => {"), t.index("const hbKatIds")
    t = t[:la] + """const hbLoad = () => {
  if (hb) return hb;
  const r = __lesen(); // { daten, fehler } von der iPhone-App (entschlüsselt)
  hbFehler = !!(r && r.fehler);
  hb = hbLib.bereinigen(r && r.daten);
  return hb;
};
const hbSave = () => { if (!hbFehler) __schreiben(JSON.stringify(hb)); };
""" + t[lb:]
    t = t.replace("ipcMain.handle('haushalt', async (e, cmd, arg) => {\n  if (!(e.sender.getURL() || '').startsWith('lumen://app/haushalt')) return null;\n", "var HB = {};\nHB.handle = (cmd, arg) => {\n")
    ia, ib = t.index("  if (cmd === 'importWaehlen') {"), t.index("  if (cmd === 'importSpalten'")
    t = t[:ia] + """  if (cmd === 'importText' && arg && typeof arg.text === 'string') { // Datei hat die iPhone-App gewählt
    if (arg.text.length > 5e6) return { fehler: 'Die Datei ist zu gross.' };
    const zeilen = hbLib.csvZerlegen(arg.text), map = hbLib.csvErkennen(zeilen);
    hbImport = { zeilen, name: String(arg.name || '') };
    return { name: hbImport.name, kopf: map.kopf >= 0 ? zeilen[map.kopf] : (zeilen[0] || []).map((_, i) => 'Spalte ' + (i + 1)), beispiel: zeilen.slice(map.kopf + 1, map.kopf + 4), map, vorschau: hbLib.csvVorschau(a, zeilen, map) };
  }
""" + t[ib:]
    ea = t.index("  if (cmd === 'export' && arg) {"); eb = t.index("  return null;\n});", ea)
    t = t[:ea] + """  if (cmd === 'exportText' && arg) { // die iPhone-App sichert den Text als Datei
    const von = /^\\d{4}(-\\d{2})?$/.test(arg.von || '') ? arg.von : '0000', bis = /^\\d{4}(-\\d{2})?$/.test(arg.bis || '') ? arg.bis + '-99' : '9999';
    return { name: 'Haushaltsbuch ' + String(arg.name || von).replace(/[\\/\\\\:*?"<>|]+/g, ' ') + '.csv', text: hbLib.csvExport(a, von, bis) };
  }
  return null;
};
"""
    for x in ['ipcMain', 'dialog', 'BrowserWindow', 'require(', 'safeStorage']:
        assert x not in t, 'Haushaltsbuch: unbekannter Aufbau in main.js (' + x + ')'
    lib = (src.parent / 'lib' / 'haushalt.js').read_text(encoding='utf-8')
    lib = lib.replace("const crypto = require('crypto');",
        "const crypto = { randomBytes: n => ({ toString: () => __zufall(n) }), createHash: () => { let s = ''; const h = { update: x => { s += x; return h; }, digest: () => __sha256(s) }; return h; } };")
    assert 'require(' not in lib, 'lib/haushalt.js: unbekannter Aufbau'
    (dst / 'haushalt-werk.js').write_text(
        '// Haushaltsbuch am iPhone: gleiche Logik wie am Mac (lib/haushalt.js + Befehle aus main.js).\n'
        '// Erzeugt von Werkzeuge/mac-seiten-uebernehmen.py, nicht von Hand ändern.\n'
        'var module = { exports: {} };\n' + lib + '\n' + t, encoding='utf-8')
haushalt_werk()
# Diktieren: am iPhone übernimmt das Mikrofon der Tastatur (Apple-Diktat, läuft auf dem iPhone); Lumens eigener Knopf entfällt
(dst / 'diktat.js').write_text('// Am iPhone diktierst du mit dem Mikrofon der Tastatur (Apple-Diktat). Lumens eigener Diktier-Knopf ist nur am Mac.\n', encoding='utf-8')
print('Übernommen nach', dst)
