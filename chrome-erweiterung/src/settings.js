// Gemeinsame Einstellungen und Hilfsfunktionen
export const DEFAULTS = {
  enabled: true,
  blockDomains: true,
  blockExtended: false,
  blockKeywords: true,
  safeSearch: true,
  imageFilter: true,
  videoFilter: true,
  textFilter: true,
  strictness: 'strict', // 'normal' | 'strict'
  allowlist: [],
  blocklist: [],
  pinHash: null,
  pinSalt: null,
  stats: { pages: 0, images: 0 }
};

export async function getSettings() {
  const s = await chrome.storage.local.get(null);
  return { ...DEFAULTS, ...s };
}

export async function hashPin(pin, salt) {
  const data = new TextEncoder().encode(salt + ':' + pin);
  let buf = await crypto.subtle.digest('SHA-256', data);
  for (let i = 0; i < 20000; i++) buf = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function normalizeDomain(input) {
  let d = String(input || '').trim().toLowerCase();
  if (!d) return '';
  try { if (d.includes('://')) d = new URL(d).hostname; } catch { return ''; }
  d = d.replace(/^\*\./, '').replace(/^www\./, '').replace(/\/.*$/, '').replace(/:\d+$/, '');
  return /^[a-z0-9.-]+\.[a-z0-9-]+$/.test(d) ? d : '';
}

export function hostMatches(host, list) {
  host = (host || '').toLowerCase();
  return list.some(d => host === d || host.endsWith('.' + d));
}
