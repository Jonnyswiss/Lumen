#!/usr/bin/env python3
"""Bereitet den Android-Bau vor: übernimmt die Seiten und die Logik der Mac-App (mac-app/)
und legt nodejs-mobile (libnode.so) an die richtige Stelle.

Aufruf: python3 werkzeuge/vorbereiten.py <ordner-mit-nodejs-mobile-paket> [node_modules-ordner]
        python3 werkzeuge/vorbereiten.py --liste   (nur die Dateiliste neu schreiben)
Das Paket kommt aus «npm pack nodejs-mobile-react-native» (Ordner package/android/libnode).
"""
import json, os, re, shutil, sys

HIER = os.path.dirname(os.path.abspath(__file__))
ANDROID = os.path.dirname(HIER)
REPO = os.path.dirname(ANDROID)
MAC = os.path.join(REPO, 'mac-app')
MAIN = os.path.join(ANDROID, 'app', 'src', 'main')
ASSETS = os.path.join(MAIN, 'assets')
HOST = 'app.lumen.internal'

def text_anpassen(name, s):
    """Lumen-Adressen (lumen://app/…) auf die Android-Adresse umstellen."""
    s = s.replace('lumen://app/', 'https://%s/' % HOST)
    s = s.replace(r'lumen:\/\/app\/', r'https:\/\/app\.lumen\.internal\/')
    if name.endswith('.html'):
        s = re.sub(r'(?<![\w/])lumen:(?!//)', 'https://%s' % HOST, s)
    if name == 'ui-preload.js':
        s = s.replace("location.protocol === 'lumen:' && location.host === 'app'", "location.host === '%s'" % HOST)
        s = s.replace("location.protocol !== 'lumen:'", "location.host !== '%s'" % HOST)
    if name == 'content-preload.js':
        # Lumen-Seiten sind auf Android https-Seiten: die Webseiten-Teile dort nicht ausführen
        s = s.replace('/^https?:$/.test(location.protocol)', "(/^https?:$/.test(location.protocol) && location.host !== '%s')" % HOST)
        s = s.replace('/^https:$/.test(location.protocol)', "(/^https:$/.test(location.protocol) && location.host !== '%s')" % HOST)
    return s

def ui_kopieren():
    ziel = os.path.join(ASSETS, 'ui')
    for wurzel, ordner, dateien in os.walk(os.path.join(MAC, 'ui')):
        rel = os.path.relpath(wurzel, os.path.join(MAC, 'ui'))
        os.makedirs(os.path.join(ziel, rel), exist_ok=True)
        for d in dateien:
            q, z = os.path.join(wurzel, d), os.path.join(ziel, rel, d)
            if d.endswith(('.html', '.js', '.css')) and os.path.getsize(q) < 8_000_000:
                with open(q, encoding='utf-8') as f: s = f.read()
                with open(z, 'w', encoding='utf-8') as f: f.write(text_anpassen(d, s))
            else:
                shutil.copyfile(q, z)

def kanaele():
    """Welche Kanäle Webseiten benutzen dürfen: nur die, die das Webseiten-Preload selbst braucht."""
    with open(os.path.join(MAC, 'ui', 'content-preload.js'), encoding='utf-8') as f: s = f.read()
    web = set(re.findall(r'ipcRenderer\d*\.(?:invoke|send|sendSync)\(\s*["\']([^"\']+)["\']', s))
    sync = set(re.findall(r'ipcRenderer\d*\.sendSync\(\s*["\']([^"\']+)["\']', s))
    # Weitere Kanäle des Webseiten-Preloads, die über Variablen laufen (Passwörter, Gesten, Video-Prüfung)
    web |= {'pw', 'pf', 'geste', 'geste-zoom', 'videopruefung', 'videosperre', 'ytfrei-ist', 'ytfrei', 'kf', 'classified'}
    sync |= {'geste', 'videopruefung', 'ytfrei-ist', 'suchpruefung'}
    with open(os.path.join(ASSETS, 'android', 'kanaele.json'), 'w') as f:
        json.dump({'web': sorted(web), 'sync': sorted(sync)}, f, indent=1)
    return web, sync

def node_projekt():
    ziel = os.path.join(ASSETS, 'node')
    liste = []
    def kopiere(q, rel):
        z = os.path.join(ziel, rel)
        os.makedirs(os.path.dirname(z), exist_ok=True)
        shutil.copyfile(q, z)
        liste.append(rel)
    for d in os.listdir(os.path.join(ANDROID, 'node')):
        if d.endswith('.js') and d != 'main-android.js': kopiere(os.path.join(ANDROID, 'node', d), d)
    kopiere(os.path.join(MAC, 'main.js'), 'mac/main.js')
    # Android-Ergänzungen im selben Bereich wie main.js (ersetzt einzelne Funktionen)
    with open(os.path.join(ziel, 'mac', 'main.js'), 'a', encoding='utf-8') as f, open(os.path.join(ANDROID, 'node', 'main-android.js'), encoding='utf-8') as g:
        f.write(g.read())
    kopiere(os.path.join(MAC, 'package.json'), 'mac/package.json')
    for teil in ('lib', 'data'):
        for wurzel, _, dateien in os.walk(os.path.join(MAC, teil)):
            for d in dateien:
                q = os.path.join(wurzel, d)
                kopiere(q, os.path.join('mac', os.path.relpath(q, MAC)))
    # Die Logik liest einige Daten aus ui/ (Pläne, Wege, Bibel-Verzeichnis, Bilderliste)
    for wurzel, _, dateien in os.walk(os.path.join(MAC, 'ui')):
        for d in dateien:
            q = os.path.join(wurzel, d)
            rel = os.path.relpath(q, MAC)
            if (d.endswith('.json') and os.path.dirname(rel) == 'ui') or rel in ('ui/bibel/index.json', 'ui/bilder/liste.json'):
                kopiere(q, os.path.join('mac', rel))
    return liste_schreiben()

def liste_schreiben():
    """Liste aller Node-Dateien (Android packt sie beim ersten Start aus)."""
    ziel = os.path.join(ASSETS, 'node')
    liste = []
    for wurzel, _, dateien in os.walk(ziel):
        for d in dateien:
            rel = os.path.relpath(os.path.join(wurzel, d), ziel)
            if rel != 'dateien.txt': liste.append(rel)
    with open(os.path.join(ziel, 'dateien.txt'), 'w') as f: f.write('\n'.join(sorted(liste)) + '\n')
    return len(liste)

def libnode(paket):
    q = os.path.join(paket, 'android', 'libnode')
    if not os.path.isdir(q): q = os.path.join(paket, 'package', 'android', 'libnode')
    for abi in os.listdir(os.path.join(q, 'bin')):
        z = os.path.join(MAIN, 'jniLibs', abi)
        os.makedirs(z, exist_ok=True)
        shutil.copyfile(os.path.join(q, 'bin', abi, 'libnode.so'), os.path.join(z, 'libnode.so'))
    inc = os.path.join(MAIN, 'cpp', 'libnode', 'include')
    shutil.rmtree(inc, ignore_errors=True)
    shutil.copytree(os.path.join(q, 'include'), inc)

if __name__ == '__main__':
    if sys.argv[1:] == ['--liste']:
        print(liste_schreiben(), 'Node-Dateien'); sys.exit(0)
    shutil.rmtree(ASSETS, ignore_errors=True)
    os.makedirs(os.path.join(ASSETS, 'android'))
    ui_kopieren()
    for d in os.listdir(os.path.join(ANDROID, 'web')):
        shutil.copyfile(os.path.join(ANDROID, 'web', d), os.path.join(ASSETS, 'android', d))
    web, sync = kanaele()
    if len(sys.argv) > 2: shutil.copytree(sys.argv[2], os.path.join(ASSETS, 'node', 'node_modules'))
    n = node_projekt()
    if len(sys.argv) > 1: libnode(sys.argv[1])
    print('Seiten übernommen, %d Node-Dateien, %d Web-Kanäle (%d synchron)' % (n, len(web), len(sync)))
