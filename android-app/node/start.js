// Start von Lumen auf Android: Node läuft im App-Prozess (nodejs-mobile) und führt die Mac-App aus.
// Aufruf: node start.js <port> <geheimwort> <daten-ordner> <version> <schlüssel>
'use strict';
const path = require('path');
const Module = require('module');
const [port, token, userData, version, safeKey] = process.argv.slice(2);
process.env.LUMEN_USERDATA = userData;
process.env.LUMEN_VERSION = version;
process.env.LUMEN_SAFE_KEY = safeKey || '';
process.env.LUMEN_MAC = path.join(__dirname, 'mac');
process.env.LUMEN_ANDROID = '1';
process.argv.length = 2; // Geheimnisse nicht im Prozess herumliegen lassen
Object.defineProperty(process, 'platform', { value: 'android' });

const bridge = require('./bridge');
const electron = require('./electron-android');
const orig = Module._load;
Module._load = function (req, parent, isMain) {
  if (req === 'electron') return electron;
  return orig.call(this, req, parent, isMain);
};
process.on('uncaughtException', e => console.log('[lumen] Fehler:', e && e.stack || e));
process.on('unhandledRejection', e => console.log('[lumen] Fehler (Promise):', e && e.stack || e));
bridge.verbinden(port, token);
require('./mac/main.js');
