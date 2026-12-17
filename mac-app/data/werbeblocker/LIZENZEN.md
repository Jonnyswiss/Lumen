# Werbeblocker in Lumen: Herkunft und Lizenzen

Lumen lädt im Betrieb keine Listen aus dem Netz. Die Listen werden beim Bauen mit
`node build/werbeblocker-listen.mjs` geladen und als fertige Engine mitgeliefert (Stand: siehe stand.json).

- Ghostery Adblocker (@ghostery/adblocker), MPL-2.0, https://github.com/ghostery/adblocker
- DuckDuckGo Autoconsent (@duckduckgo/autoconsent, Regeln in cookie-regeln.json), MPL-2.0, https://github.com/duckduckgo/autoconsent
- EasyList, EasyPrivacy, EasyList Germany, EasyList Cookie List: The EasyList authors, GPLv3 / CC BY-SA 3.0, https://easylist.to
- uBlock Origin Filterlisten (uAssets): Raymond Hill und Mitwirkende, GPLv3, https://github.com/uBlockOrigin/uAssets
- Peter Lowe's Ad and tracking server list, https://pgl.yoyo.org/adservers/
