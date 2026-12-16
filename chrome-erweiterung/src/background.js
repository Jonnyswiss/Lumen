import { DEFAULTS, getSettings, hashPin, normalizeDomain, hostMatches } from './settings.js';

const UNLOCK_MINUTES = 5;
const SUB_TYPES = ['sub_frame', 'image', 'media', 'script', 'stylesheet', 'xmlhttprequest', 'object', 'font', 'websocket', 'other'];

async function initDefaults() {
  const s = await chrome.storage.local.get(null);
  const missing = {};
  for (const [k, v] of Object.entries(DEFAULTS)) if (!(k in s)) missing[k] = v;
  if (Object.keys(missing).length) await chrome.storage.local.set(missing);
}

async function applyRules() {
  const s = await getSettings();
  const on = s.enabled;
  const want = {
    domains: on && s.blockDomains,
    domains_extended: on && s.blockExtended,
    keywords: on && s.blockKeywords,
    safesearch: on && s.safeSearch
  };
  await chrome.declarativeNetRequest.updateEnabledRulesets({
    enableRulesetIds: Object.keys(want).filter(k => want[k]),
    disableRulesetIds: Object.keys(want).filter(k => !want[k])
  });

  const old = await chrome.declarativeNetRequest.getDynamicRules();
  const add = [];
  if (on && s.blocklist.length) {
    add.push({ id: 1, priority: 2,
      action: { type: 'redirect', redirect: { extensionPath: '/blocked.html' } },
      condition: { requestDomains: s.blocklist, resourceTypes: ['main_frame', ...SUB_TYPES] } });
  }
  if (on && s.allowlist.length) {
    add.push({ id: 2, priority: 3, action: { type: 'allowAllRequests' },
      condition: { requestDomains: s.allowlist, resourceTypes: ['main_frame', 'sub_frame'] } });
    add.push({ id: 3, priority: 3, action: { type: 'allow' },
      condition: { requestDomains: s.allowlist, resourceTypes: SUB_TYPES } });
  }
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: old.map(r => r.id), addRules: add });
}

chrome.runtime.onInstalled.addListener(async () => { await initDefaults(); await applyRules(); });
chrome.runtime.onStartup.addListener(async () => { await initDefaults(); await applyRules(); });

// ---------- Offscreen-Dokument für die Bilderkennung ----------
let creating = null;
async function ensureOffscreen() {
  const url = chrome.runtime.getURL('offscreen.html');
  const ctx = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'], documentUrls: [url] });
  if (ctx.length) return;
  if (!creating) {
    creating = chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['DOM_PARSER'],
      justification: 'Bilder lokal auf dem Gerät mit einem KI-Modell prüfen'
    }).catch(e => { if (!String(e).includes('single offscreen')) throw e; })
      .finally(() => { creating = null; });
  }
  await creating;
}

async function classify(msg) {
  await ensureOffscreen();
  return chrome.runtime.sendMessage({ target: 'offscreen', type: 'classify', src: msg.src, dataUrl: msg.dataUrl });
}

// ---------- Passwortschutz ----------
async function isUnlocked() {
  const s = await getSettings();
  if (!s.pinHash) return true;
  const { unlockedUntil = 0 } = await chrome.storage.session.get('unlockedUntil');
  return Date.now() < unlockedUntil;
}

async function bumpStat(key) {
  const s = await getSettings();
  const stats = { ...DEFAULTS.stats, ...s.stats };
  stats[key] = (stats[key] || 0) + 1;
  await chrome.storage.local.set({ stats });
}

const ALLOWED_KEYS = ['enabled', 'blockDomains', 'blockExtended', 'blockKeywords', 'safeSearch',
  'imageFilter', 'videoFilter', 'textFilter', 'strictness', 'allowlist', 'blocklist'];

async function handle(msg, sender) {
  switch (msg.type) {
    case 'getPageConfig': {
      const s = await getSettings();
      const active = s.enabled && s.imageFilter && !hostMatches(msg.host, s.allowlist);
      const allowed = hostMatches(msg.host, s.allowlist);
      return { active, video: s.enabled && s.videoFilter && !allowed, text: s.enabled && s.textFilter && !allowed, strictness: s.strictness };
    }
    case 'classify': {
      return classify(msg);
    }
    case 'imageHidden': {
      await bumpStat('images');
      return true;
    }
    case 'pageBlocked':
      await bumpStat('pages');
      return true;
    case 'lockState': {
      const s = await getSettings();
      return { hasPin: !!s.pinHash, unlocked: await isUnlocked() };
    }
    case 'unlock': {
      const s = await getSettings();
      if (!s.pinHash) return { ok: true };
      const ok = (await hashPin(String(msg.pin || ''), s.pinSalt)) === s.pinHash;
      if (ok) await chrome.storage.session.set({ unlockedUntil: Date.now() + UNLOCK_MINUTES * 60000 });
      else await new Promise(r => setTimeout(r, 1500)); // bremst Ausprobieren
      return { ok };
    }
    case 'lock':
      await chrome.storage.session.set({ unlockedUntil: 0 });
      return { ok: true };
    case 'saveSettings': {
      if (!(await isUnlocked())) return { ok: false, error: 'locked' };
      const patch = {};
      for (const k of ALLOWED_KEYS) if (k in msg.patch) patch[k] = msg.patch[k];
      if (patch.allowlist) patch.allowlist = [...new Set(patch.allowlist.map(normalizeDomain).filter(Boolean))];
      if (patch.blocklist) patch.blocklist = [...new Set(patch.blocklist.map(normalizeDomain).filter(Boolean))];
      await chrome.storage.local.set(patch);
      await applyRules();
      return { ok: true };
    }
    case 'setPin': {
      if (!(await isUnlocked())) return { ok: false, error: 'locked' };
      if (!msg.pin) {
        await chrome.storage.local.set({ pinHash: null, pinSalt: null });
        return { ok: true };
      }
      if (String(msg.pin).length < 4) return { ok: false, error: 'short' };
      const salt = crypto.randomUUID();
      await chrome.storage.local.set({ pinSalt: salt, pinHash: await hashPin(String(msg.pin), salt) });
      await chrome.storage.session.set({ unlockedUntil: 0 });
      return { ok: true };
    }
  }
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.target === 'offscreen') return false;
  handle(msg, sender).then(sendResponse, e => sendResponse({ error: String(e) }));
  return true;
});

// Suchen mit unpassenden Begriffen sofort sperren (Adresszeile, Suchmaschinen, Suchseiten)
import { badUrl as suchBad } from './suchfilter.js';
chrome.tabs.onUpdated.addListener(async (tabId, info) => {
  if (!info.url || !/^https?:/.test(info.url)) return;
  const s = await getSettings();
  if (s.enabled === false || !suchBad(info.url)) return;
  chrome.tabs.update(tabId, { url: chrome.runtime.getURL('blocked.html') + '#suche' });
});
