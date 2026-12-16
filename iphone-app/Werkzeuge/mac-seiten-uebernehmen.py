#!/usr/bin/env python3
"""Übernimmt Tagebuch, Bibel und Tagesverse aus der Mac-App in die iPhone-App.

Aufruf:  python3 Werkzeuge/mac-seiten-uebernehmen.py <Ordner mac-app/ui>
So bleiben beide Apps gleich: Änderungen am Mac-Tagebuch einfach erneut übernehmen.
"""
import re, shutil, sys
from pathlib import Path

src = Path(sys.argv[1])
dst = Path(__file__).resolve().parent.parent / 'Web'
OPTIONAL = ['sos.js']
FILES = ['style.css', 'browser.css', '128.png', 'verses.js', 'sos.js', 'start.html', 'start.js', 'blocked.html', 'blocked.js', 'verlauf.html', 'verlauf.js', 'tagebuch.html', 'tagebuch.css', 'tagebuch.js', 'bibel.html', 'bibel.js', 'hilfe.html', 'hilfe.js', 'status.html', 'status.js', 'impulse.js', 'kirchenjahr.js', 'weg.js', 'kalender.html', 'kalender.js', 'bewegung.js', 'look.js', 'darstellung.html', 'darstellung.js', 'motivation.js', 'warum.html', 'heilige.js', 'lesungen.js', 'heute.html', 'heute.js', 'fokuszeiten.html', 'fokuszeiten.js', 'bilder.js', 'wetter.html', 'wetter.js', 'statistik.html', 'statistik.js', 'programm.html', 'programm.js', 'programme.json', 'karte.html', 'karte.js', 'aufgaben.html', 'aufgaben.js', 'timer.html', 'timer.js']
for f in FILES:
    if f in OPTIONAL and not (src / f).exists():
        continue
    shutil.copy2(src / f, dst / f)
if (dst / 'bibel').exists():
    shutil.rmtree(dst / 'bibel')
shutil.copytree(src / 'bibel', dst / 'bibel')
# Hintergrundbilder der Startseite
if (src / 'bilder').exists():
    if (dst / 'bilder').exists():
        shutil.rmtree(dst / 'bilder')
    shutil.copytree(src / 'bilder', dst / 'bilder')
# Karte (Leaflet)
if (src / 'karte').exists():
    if (dst / 'karte').exists():
        shutil.rmtree(dst / 'karte')
    shutil.copytree(src / 'karte', dst / 'karte')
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
        "const ipcRenderer = { invoke: (ch, m) => window.webkit.messageHandlers.lumen.postMessage(m) };\n"
        "const webFrame = { insertCSS: css => { const st = document.createElement('style'); st.textContent = css + IOS_CSS; (document.head || document.documentElement).appendChild(st); } };\n"
        "// zusätzlich für die Handy-Seite m.youtube.com\n"
        "const IOS_CSS = 'ytm-reel-shelf-renderer, ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, ytm-comment-section-renderer, ytm-comments-entry-point-header-renderer,'"
        " + 'ytm-browse[page-subtype=\"home\"] ytm-rich-grid-renderer, ytm-item-section-renderer[section-identifier=\"related-items\"], ytm-autonav-toggle-button-container,'"
        " + 'ytm-pivot-bar-item-renderer:has(.pivot-shorts) { display: none !important; }';")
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
for page in ['tagebuch.html', 'bibel.html', 'start.html', 'blocked.html', 'verlauf.html', 'hilfe.html', 'status.html', 'kalender.html', 'darstellung.html', 'warum.html', 'heute.html', 'fokuszeiten.html', 'wetter.html', 'statistik.html', 'programm.html', 'karte.html', 'aufgaben.html', 'timer.html']:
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
        ('Deine Tage erscheinen erst nach einem Klick.', 'Deine Tage erscheinen erst nach einem Tippen.'),
        ('Favoriten in der Leiste kannst du per Ziehen ordnen.', 'Lesezeichen (Buch-Symbol unten) ordnest du mit «Bearbeiten».'),
        ('Den Verlauf öffnest du mit <kbd>⌘</kbd> <kbd>Y</kbd>.', 'Den Verlauf öffnest du mit dem Uhr-Symbol unten.'),
        ('Sicherung und Abgleich mit dem iPhone', 'Sicherung und Abgleich mit dem Mac'),
        (', auch ob Schutz gelockert wurde oder der Wächter aus war.', ', auch ob Schutz gelockert wurde.'),
        ('Unter Lumen → Status', 'Unter Einstellungen → Status'),
        ('Entfernen geht nur mit ihrem Einverständnis: Antrag in den Einstellungen, 24 Stunden Bedenkzeit, nochmals bestätigen, dann nennt sie dir ihren Code.',
         'Damit Lumen nicht einfach gelöscht wird, kann sie in der Bildschirmzeit das Löschen von Apps sperren (Einstellungen → Mehr Schutz).'),
    ],
    'wetter.js': [
        ('in den Systemeinstellungen unter Datenschutz → Ortungsdienste', 'in den iPhone-Einstellungen unter Datenschutz → Ortungsdienste'),
    ],
    'hilfe.html': [
        (r'<details><summary>Wie kommen Updates\?</summary>.*?</details>',
         '<details><summary>Wie kommen Updates?</summary><p>Neue Versionen spielst du am Mac mit Xcode auf, später kommen sie über den App Store. Unter Einstellungen → Status siehst du, welche Version läuft.</p></details>'),
        (r'<details><summary>Warum öffnen Links aus anderen Apps nicht in Lumen\?</summary>.*?</details>',
         '<details><summary>Warum öffnen Links aus anderen Apps nicht in Lumen?</summary><p>Auf dem iPhone öffnen sie in Safari. Für Safari gibt es die Lumen-Sperrliste (Einstellungen → Mehr Schutz) und die Bildschirmzeit von Apple.</p></details>'),
        (r'<details><summary>Was bedeutet «Wächter antwortet nicht»\?</summary>.*?</details>\n?', ''),
        ('(Einstellungen → Apps)', '(Einstellungen → Mehr Schutz → Apps sperren)'),
    ],
}
for name, pairs in IPHONE_TEXTE.items():
    p = dst / name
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
print('Übernommen nach', dst)
