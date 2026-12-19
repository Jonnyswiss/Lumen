// Mein Profil: Name, Adresse, Kontakt und Zahlungsangaben für schnelles Ausfüllen.
// Alles ist verschlüsselt (am Mac lib/tresor.js, unter Windows safeStorage) und verlässt das Gerät nie.
// Die Kartenprüfnummer (CVC) wird absichtlich nie gespeichert.
const fs = require('fs');
const path = require('path');

const ADRESSE = ['given-name', 'family-name', 'street-address', 'address-line2', 'postal-code', 'address-level2', 'country', 'email', 'tel'];
const ZAHLUNG = ['kontoinhaber', 'iban', 'cc-name', 'cc-number', 'cc-exp-month', 'cc-exp-year'];
const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n || 120);

function pick(o, keys) {
  const r = {};
  for (const k of keys) {
    let v = clean(o && o[k]);
    if (k === 'iban') v = v.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/(.{4})/g, '$1 ').trim();
    if (k === 'cc-number') v = v.replace(/\D/g, '').slice(0, 19);
    if (k === 'cc-exp-month') v = v.replace(/\D/g, '').slice(0, 2).padStart(v ? 2 : 0, '0');
    if (k === 'cc-exp-year') { v = v.replace(/\D/g, ''); if (v.length === 2) v = '20' + v; v = v.slice(0, 4); }
    if (v) r[k] = v;
  }
  return r;
}
const maskIban = s => s ? s.replace(/\s/g, '').replace(/^(.{4}).*(.{4})$/, '$1 •••• •••• $2') : '';
const maskCard = s => s ? '•••• ' + s.slice(-4) : '';

function create(dir, safeStorage) {
  const file = path.join(dir, 'profil.json');
  const ok = () => { try { return safeStorage.isEncryptionAvailable(); } catch { return false; } };
  const enc = o => safeStorage.encryptString(JSON.stringify(o)).toString('base64');
  const dec = b => { try { return b ? JSON.parse(safeStorage.decryptString(Buffer.from(b, 'base64'))) : {}; } catch { return {}; } };
  const raw = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return {}; } };
  const write = d => { try { fs.writeFileSync(file, JSON.stringify(d), { mode: 0o600 }); return true; } catch { return false; } };
  const api = {
    available: ok,
    adresse: () => dec(raw().a),
    zahlung: () => dec(raw().z),
    hat() { const d = raw(); return { adresse: !!d.a && Object.keys(dec(d.a)).length > 0, zahlung: !!d.z && Object.keys(dec(d.z)).length > 0 }; },
    vorname: () => (dec(raw().a)['given-name'] || '').split(/\s+/)[0] || '',
    // Übersicht ohne volle Nummern, für die Profil-Seite vor der Bestätigung
    maskiert() { const z = api.zahlung(); return { kontoinhaber: z.kontoinhaber || '', iban: maskIban(z.iban), 'cc-name': z['cc-name'] || '', 'cc-number': maskCard(z['cc-number']), ablauf: z['cc-exp-month'] ? z['cc-exp-month'] + '/' + String(z['cc-exp-year'] || '').slice(-2) : '' }; },
    setAdresse(o) { if (!ok()) return false; const d = raw(); d.a = enc(pick(o, ADRESSE)); d.u = Date.now(); return write(d); },
    setZahlung(o) { if (!ok()) return false; const d = raw(); d.z = enc(pick(o, ZAHLUNG)); d.u = Date.now(); return write(d); },
    // Profilbild (512 px JPEG als data-URL), verschlüsselt wie die übrigen Angaben
    foto: () => { const d = raw(); return d.f ? (dec(d.f).url || '') : ''; },
    setFoto(url) { if (!ok()) return false; const d = raw(); if (url) d.f = enc({ url }); else delete d.f; d.u = Date.now(); return write(d); },
    loeschen(teil) { const d = raw(); if (teil === 'zahlung') delete d.z; else if (teil === 'adresse') delete d.a; else { delete d.a; delete d.z; delete d.f; } return write(d); }
  };
  return api;
}
module.exports = { create, ADRESSE, ZAHLUNG, pick };
