// Filter updates are plain data (names, selectors, domains). No code is ever downloaded.
import { CONFIG } from '../config.js';

const LIST_RULE_ID = 1;
const MAX_DOMAINS = 100000;
// Blocking these would break YouTube itself or large parts of the web.
const NEVER_BLOCK = ['youtube.com', 'youtube-nocookie.com', 'googlevideo.com', 'ytimg.com', 'ggpht.com', 'google.com', 'gstatic.com', 'googleapis.com', 'googleusercontent.com', 'googletagmanager.com', 'github.com', 'githubusercontent.com', 'githubapp.com', 'supabase.co',
  // Bot and sign-in checks: blocking these locks people out of websites.
  'datadome.co', 'captcha-delivery.com', 'perimeterx.net', 'px-cloud.net', 'px-cdn.net', 'arkoselabs.com', 'funcaptcha.com', 'octocaptcha.com', 'hcaptcha.com', 'recaptcha.net', 'challenges.cloudflare.com'];
const isProtected = (d) => NEVER_BLOCK.some((p) => d === p || d.endsWith('.' + p));
const DOMAIN = /^(?=.{4,253}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

export function parseHosts(text) {
  const out = new Set();
  for (const line of text.split('\n')) {
    const m = /^0\.0\.0\.0\s+(\S+)/.exec(line);
    if (!m) continue;
    const d = m[1].toLowerCase();
    if (DOMAIN.test(d) && !/^[\d.]+$/.test(d) && !isProtected(d)) out.add(d);
    if (out.size >= MAX_DOMAINS) break;
  }
  return [...out];
}
export const TYPES = ['sub_frame', 'script', 'image', 'stylesheet', 'font', 'object', 'xmlhttprequest', 'ping', 'media', 'websocket', 'other'];

async function updateDomains(before) {
  if (!CONFIG.domainListUrl) return null;
  if (!CONFIG.domainListUrl.startsWith('https://')) throw new Error('Domain list must use https');
  const r = await fetch(CONFIG.domainListUrl, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw new Error(`Domain list: HTTP ${r.status}`);
  const text = await r.text();
  if (text.length > 20e6) throw new Error('Domain list is too large, kept the old one');
  const domains = parseHosts(text);
  // A list that suddenly shrinks or balloons may be broken or tampered with.
  if (domains.length < 100 || (before && (domains.length < before / 3 || domains.length > before * 3))) throw new Error('Domain list looked wrong, kept the old one');
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [LIST_RULE_ID],
    addRules: [{ id: LIST_RULE_ID, priority: 1, action: { type: 'block' }, condition: { requestDomains: domains, domainType: 'thirdParty', resourceTypes: TYPES } }],
  });
  return domains.length;
}
const words = (v, re) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.length <= 200 && re.test(x)).slice(0, 300) : []);
export function cleanFilters(j) {
  return {
    version: Number(j?.version) || 0,
    adKeys: words(j?.adKeys, /^ad\w+$|^playerAds$/), // only ad-like fields can ever be removed
    adRenderers: words(j?.adRenderers, /^\w+Renderer$|^\w+ViewModel$/),
    hide: words(j?.hide, /^[^{}<>@;]+$/),
    skipButtons: words(j?.skipButtons, /^[^{}<>@;]+$/),
    enforcement: words(j?.enforcement, /^[^{}<>@;]+$/),
  };
}
async function updateYouTube() {
  if (!CONFIG.filterUrl) return;
  if (!CONFIG.filterUrl.startsWith('https://')) throw new Error('YouTube filters must use https');
  const r = await fetch(CONFIG.filterUrl, { cache: 'no-cache', signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`YouTube filters: HTTP ${r.status}`);
  await chrome.storage.local.set({ filters: cleanFilters(await r.json()) });
}
export async function removeDomains() {
  await chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds: [LIST_RULE_ID] });
}
export async function updateFilters(withDomains) {
  const prev = (await chrome.storage.local.get('filterInfo')).filterInfo || {};
  const info = { ...prev, tried: Date.now(), error: '' };
  const [yt, dom] = await Promise.allSettled([updateYouTube(), withDomains ? updateDomains(prev.domains) : null]);
  if (dom.status === 'fulfilled' && dom.value) info.domains = dom.value;
  if (!withDomains) info.domains = 0;
  const bad = [yt, dom].find((x) => x.status === 'rejected');
  if (bad) info.error = String(bad.reason?.message || bad.reason); else info.updated = info.tried;
  await chrome.storage.local.set({ filterInfo: info });
  return info;
}
