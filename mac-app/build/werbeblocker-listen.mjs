// Baut den Werbeblocker neu: lädt die offenen Filterlisten (EasyList, EasyPrivacy, EasyList Germany,
// uBlock-Origin-Listen inkl. Cookie-Hinweise) und speichert eine fertige Engine in data/werbeblocker/.
// Aufruf (mit Internet): node build/werbeblocker-listen.mjs  — Lumen selbst lädt nie Listen nach.
import path from 'node:path'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(APP + '/package.json');
const { FiltersEngine, fullLists } = require('@ghostery/adblocker');
// Cookie-Listen getrennt: zuerst lehnt Autoconsent ab (echtes «Ablehnen»), nur wenn das nicht geht, blendet Lumen den Hinweis aus
const istCookie = u => /cookie/i.test(u);
const ac = require('@duckduckgo/autoconsent/rules/compact-rules.json');
const OUT = path.join(APP, 'data', 'werbeblocker');
fs.mkdirSync(OUT, { recursive: true });
const listen = [...fullLists.filter(u => !istCookie(u)), 'https://raw.githubusercontent.com/easylist/easylistgermany/gh-pages/easylistgermany.txt'];
const cookieListen = fullLists.filter(istCookie);
const cfg = { loadCosmeticFilters: true, loadNetworkFilters: true, enableMutationObserver: true, enableHtmlFiltering: false, loadCSPFilters: false, guessRequestTypeFromUrl: true };
const engine = await FiltersEngine.fromLists(fetch, listen, cfg);
const bin = engine.serialize();
fs.writeFileSync(path.join(OUT, 'engine.bin'), bin);
const ck = await FiltersEngine.fromLists(fetch, cookieListen, { ...cfg, loadNetworkFilters: false });
fs.writeFileSync(path.join(OUT, 'cookies.bin'), ck.serialize());
fs.writeFileSync(path.join(OUT, 'cookie-regeln.json'), JSON.stringify(ac));
fs.writeFileSync(path.join(OUT, 'stand.json'), JSON.stringify({ stand: new Date().toISOString().slice(0, 10), listen, cookieListen }, null, 1));
console.log('Engine', (bin.length / 1e6).toFixed(1), 'MB,', listen.length, 'Listen');
