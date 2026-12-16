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
FILES = ['style.css', 'browser.css', '128.png', 'verses.js', 'sos.js', 'start.html', 'start.js', 'blocked.html', 'blocked.js', 'verlauf.html', 'verlauf.js', 'tagebuch.html', 'tagebuch.css', 'tagebuch.js', 'bibel.html', 'bibel.js']
for f in FILES:
    if f in OPTIONAL and not (src / f).exists():
        continue
    shutil.copy2(src / f, dst / f)
if (dst / 'bibel').exists():
    shutil.rmtree(dst / 'bibel')
shutil.copytree(src / 'bibel', dst / 'bibel')

# Inhaltsfilter der Chrome-Erweiterung (gleicher Code wie am Mac)
ext = src.parent.parent / 'chrome-erweiterung' / 'src'
for f in ['content.js', 'content.css']:
    if (ext / f).exists():
        shutil.copy2(ext / f, dst / f)

HEAD = ('<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
        '<script src="ios-bruecke.js"></script>')
for page in ['tagebuch.html', 'bibel.html', 'start.html', 'blocked.html', 'verlauf.html']:
    p = dst / page
    s = p.read_text(encoding='utf-8')
    s = re.sub(r'(<meta charset="utf-8">)', r'\1' + HEAD, s, count=1)
    s = s.replace('</head>', '<link rel="stylesheet" href="ios.css"></head>', 1)
    s = s.replace('auf diesem Mac', 'auf diesem iPhone')
    s = s.replace('z. B. auf einem USB-Stick', 'z. B. in der Dateien-App oder in iCloud Drive')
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
    '<script src="verses.js"></script><script src="sos.js"></script><script src="ueberlagerung.js"></script>\n</body></html>\n', encoding='utf-8')
print('Übernommen nach', dst)
