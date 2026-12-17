// Für den Hauptprozess gebündelt (lib/werbeblocker-bundle.js): Ghostery-Adblocker (MPL-2.0) und DuckDuckGo-Autoconsent (MPL-2.0)
const { FiltersEngine, Request } = require('@ghostery/adblocker');
const { parse } = require('tldts-experimental');
const { filterCompactRules, evalSnippets } = require('@duckduckgo/autoconsent');
module.exports = { FiltersEngine, Request, parse, filterCompactRules, evalSnippets };
