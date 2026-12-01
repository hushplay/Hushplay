export const DEFAULTS = {
  enabled: true,
  acceptableAds: false,
  trackers: true,
  backgroundPlay: false,
  hideShorts: false,
  hideComments: false,
  hideRelated: false,
  hideThumbs: false,
  hideEndCards: false,
  hideLiveChat: false,
  focusMode: false,
  sponsorSkip: false, // off by default: it contacts an outside service
  dataSaver: false,
  cleanLinks: true,
  dailyLimit: 0,      // minutes, 0 = none
  lang: 'auto',
  allowChannels: [], // [{ id, name }]
  allowSites: [],    // hostnames, kept on this device only
};
export const LIMITS = [0, 15, 30, 60, 90, 120, 180];
const LOCAL_ONLY = ['allowSites'];

// Accepts anything (cloud data, old versions) and returns a well-formed settings object.
export function normalize(raw) {
  const out = structuredClone(DEFAULTS);
  for (const [k, def] of Object.entries(DEFAULTS)) {
    if (typeof def === 'boolean' && typeof raw?.[k] === 'boolean') out[k] = raw[k];
  }
  if (LIMITS.includes(raw?.dailyLimit)) out.dailyLimit = raw.dailyLimit;
  if (['auto', 'en', 'bn'].includes(raw?.lang)) out.lang = raw.lang;
  if (Array.isArray(raw?.allowChannels)) {
    out.allowChannels = raw.allowChannels
      .filter((c) => c && /^[\w-]{10,40}$/.test(c.id))
      .map((c) => ({ id: c.id, name: String(c.name || c.id).slice(0, 120) })).slice(0, 500);
  }
  if (Array.isArray(raw?.allowSites)) {
    out.allowSites = [...new Set(raw.allowSites.filter((h) => typeof h === 'string' && /^[a-z0-9.-]{1,253}$/.test(h)))].slice(0, 500);
  }
  return out;
}
export function forCloud(settings) {
  const copy = { ...settings };
  for (const k of LOCAL_ONLY) delete copy[k];
  return copy;
}
export async function getSettings() {
  return normalize((await chrome.storage.local.get('settings')).settings);
}
