import { CONFIG, loginConfigured } from './config.js';
import { normalize, forCloud, getSettings } from './lib/settings.js';
import * as auth from './lib/auth.js';
import { sponsorSegments, linkRule } from './lib/media.js';
import { updateFilters, removeDomains } from './lib/filters.js';

const SITE_RULE_ID = 10;
const FALLBACK_HOURS = 24;
const FOCUS = ['Home', 'Shorts', 'Comments', 'Related', 'EndCards'];
const today = () => new Date().toLocaleDateString('en-CA');

// ---- one queue, so overlapping events never write stale state ----
let queue = Promise.resolve();
const serial = (fn) => (queue = queue.then(fn, fn));

// Works out what the content scripts should do and stores it as `effective`.
async function apply() {
  const [settings, store, session] = await Promise.all([
    getSettings(), chrome.storage.local.get(['guest', 'fallbackUntil', 'filters']), auth.getSession(),
  ]);
  const locked = loginConfigured ? CONFIG.requireLogin && !session : !store.guest && CONFIG.requireLogin;
  const on = settings.enabled && !locked;
  const fallback = (store.fallbackUntil || 0) > Date.now();
  const effective = {
    on, mode: !on ? 'off' : fallback ? 'skip' : 'strong',
    acceptableAds: settings.acceptableAds,
    backgroundPlay: on && settings.backgroundPlay,
    hide: on ? ['Home', 'Shorts', 'Comments', 'Related', 'Thumbs', 'EndCards', 'LiveChat'].filter((k) => settings['hide' + k] || (settings.focusMode && FOCUS.includes(k))).map((k) => k.toLowerCase()) : [],
    sponsorSkip: on && settings.sponsorSkip, dataSaver: on && settings.dataSaver, dailyLimit: settings.dailyLimit, lang: settings.lang,
    allowChannels: settings.allowChannels.map((c) => c.id),
    allowSites: settings.allowSites,
    filters: store.filters || null,
  };
  await chrome.storage.local.set({ effective });

  const want = [];
  if (on && !fallback) want.push('youtube'); // fallback lets ads load, then skips them
  if (on && settings.trackers) want.push('trackers');
  const have = await chrome.declarativeNetRequest.getEnabledRulesets();
  await chrome.declarativeNetRequest.updateEnabledRulesets({
    enableRulesetIds: want.filter((x) => !have.includes(x)),
    disableRulesetIds: have.filter((x) => !want.includes(x)),
  });
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [SITE_RULE_ID, SITE_RULE_ID + 1],
    addRules: [
      ...(settings.allowSites.length ? [{ id: SITE_RULE_ID, priority: 1000, action: { type: 'allowAllRequests' }, condition: { requestDomains: settings.allowSites, resourceTypes: ['main_frame'] } }] : []),
      // Off: lets everything through. Skip mode: lets YouTube's own requests through.
      ...(!on || fallback ? [{ id: SITE_RULE_ID + 1, priority: 500, action: { type: 'allow' }, condition: { ...(on ? { initiatorDomains: ['youtube.com', 'youtube-nocookie.com'] } : {}), resourceTypes: ['sub_frame', 'script', 'image', 'stylesheet', 'font', 'object', 'xmlhttprequest', 'ping', 'media', 'websocket', 'other'] } }] : []),
    ],
  });
  await linkRule(settings.cleanLinks && !locked);
  await chrome.action.setBadgeText({ text: locked ? '!' : on ? '' : 'off' });
  await chrome.action.setBadgeBackgroundColor({ color: '#5B6470' });
  return { settings, session, locked, effective, fallback };
}

async function state() {
  const { settings, session, locked, effective, fallback } = await apply();
  const s = await chrome.storage.local.get(['stats', 'filterInfo', 'guest', 'blocked', 'zaps', 'syncError', 'watch']);
  return {
    settings, locked, fallback, mode: effective.mode,
    email: session?.email || null, loginConfigured, requireLogin: CONFIG.requireLogin, guest: !!s.guest,
    stats: { ads: 0, sponsors: 0, ...s.stats }, watchedToday: s.watch?.day === today() ? s.watch.s : 0, filterInfo: s.filterInfo || {}, blocked: !!s.blocked, zaps: s.zaps || {}, syncError: s.syncError || '',
  };
}
async function push(settings) {
  if (!loginConfigured) return;
  try { await auth.pushSettings(forCloud(settings)); await chrome.storage.local.set({ syncError: '' }); }
  catch (e) { await chrome.storage.local.set({ syncError: e.message }); }
}
async function pull() {
  if (!loginConfigured) return;
  try {
    const cloud = await auth.pullSettings();
    const local = await getSettings();
    if (cloud) await chrome.storage.local.set({ settings: normalize({ ...local, ...cloud, allowSites: local.allowSites }) });
    else await push(local);
    await chrome.storage.local.set({ syncError: '' });
  } catch (e) { await chrome.storage.local.set({ syncError: e.message }); }
}

// ---- zap rules on sites other than YouTube (only where the user granted access) ----
async function syncZapScripts() {
  const { origins = [] } = await chrome.permissions.getAll();
  const matches = origins.filter((o) => /^(\*|https?):\/\//.test(o) && !/youtube(-nocookie)?\.com/.test(o));
  const old = await chrome.scripting.getRegisteredContentScripts({ ids: ['zap'] });
  if (old.length) await chrome.scripting.unregisterContentScripts({ ids: ['zap'] });
  if (matches.length) await chrome.scripting.registerContentScripts([{ id: 'zap', matches, js: ['content/zap-apply.js'], runAt: 'document_start', allFrames: false, persistAcrossSessions: true }]);
}

// Backup files can come from anywhere, so nothing in them is trusted.
function cleanZaps(raw) {
  const out = {};
  for (const [host, list] of Object.entries(raw && typeof raw === 'object' ? raw : {}).slice(0, 500)) {
    if (!/^[a-z0-9.-]{1,253}$/.test(host) || !Array.isArray(list)) continue;
    const ok = list.filter((s) => typeof s === 'string' && s.length <= 500 && !/[{}<@;]/.test(s)).slice(0, 200);
    if (ok.length) out[host] = ok;
  }
  return out;
}

// ---- messages from our own pages ----
const pageApi = {
  state,
  async setSettings({ patch }) {
    const settings = normalize({ ...(await getSettings()), ...patch });
    await chrome.storage.local.set({ settings });
    if ('trackers' in patch && patch.trackers) updateFilters(true).catch(() => {});
    if ('trackers' in patch && !patch.trackers) await removeDomains();
    const out = await state();
    push(settings);
    return out;
  },
  async sendCode({ email }) { await auth.sendCode(email); return {}; },
  async verifyCode({ email, code }) { await auth.verifyCode(email, code); await pull(); return state(); },
  async signOut() { await auth.signOut(); return state(); },
  async deleteAccount() { await auth.deleteAccount(); return state(); },
  async guest() { await chrome.storage.local.set({ guest: true }); return state(); },
  async resetMode() { await chrome.storage.local.set({ fallbackUntil: 0, blocked: false }); return state(); },
  async updateFilters() { await updateFilters((await getSettings()).trackers); return state(); },
  async exportData() {
    const s = await chrome.storage.local.get(['settings', 'zaps', 'stats']);
    return { app: 'hushplay', version: 1, saved: new Date().toISOString(), settings: normalize(s.settings), zaps: cleanZaps(s.zaps), stats: s.stats || {} };
  },
  async importData({ data }) {
    if (data?.app !== 'hushplay' || typeof data.settings !== 'object') throw new Error('badBackup');
    const settings = normalize(data.settings);
    await chrome.storage.local.set({ settings, zaps: cleanZaps(data.zaps) });
    if (!settings.trackers) await removeDomains();
    push(settings);
    return state();
  },
  async eraseData() {
    await chrome.storage.session.clear();
    await chrome.storage.local.remove(['settings', 'zaps', 'stats', 'watch', 'guest', 'fallbackUntil', 'blocked', 'syncError']);
    return state();
  },
  async removeZap({ host, selector }) {
    const { zaps = {} } = await chrome.storage.local.get('zaps');
    zaps[host] = (zaps[host] || []).filter((s) => s !== selector);
    if (!zaps[host].length) delete zaps[host];
    await chrome.storage.local.set({ zaps });
    return state();
  },
};
// ---- messages from content scripts: harmless actions only ----
const contentApi = {
  async segments({ id }) {
    const s = await getSettings();
    return s.enabled && s.sponsorSkip ? sponsorSegments(id).catch(() => []) : [];
  },
  async sponsorSkipped() {
    const { stats = {} } = await chrome.storage.local.get('stats');
    await chrome.storage.local.set({ stats: { ads: 0, ...stats, sponsors: (stats.sponsors || 0) + 1 } });
    return {};
  },
  // Seconds watched today. One number, no video names.
  async watched({ s, extra }) {
    const { watch } = await chrome.storage.local.get('watch');
    const w = watch?.day === today() ? watch : { day: today(), s: 0, extra: 0 };
    w.s += Math.max(0, Math.min(60, s | 0));
    if (extra === true) w.extra = Math.ceil(w.s / 60) + 15 - (await getSettings()).dailyLimit;
    await chrome.storage.local.set({ watch: w });
    return w;
  },
  async count({ n }) {
    const { stats = {} } = await chrome.storage.local.get('stats');
    stats.ads = (stats.ads || 0) + Math.max(0, Math.min(20, n | 0));
    await chrome.storage.local.set({ stats });
    return {};
  },
  // YouTube refused to play. First time: switch to skip mode. If skip mode is refused too: tell the user.
  async enforced() {
    const { fallbackUntil = 0 } = await chrome.storage.local.get('fallbackUntil');
    if (fallbackUntil > Date.now()) { await chrome.storage.local.set({ blocked: true }); return { reload: false }; }
    await chrome.storage.local.set({ fallbackUntil: Date.now() + FALLBACK_HOURS * 3600e3 });
    await apply();
    return { reload: true };
  },
  async playing() { await chrome.storage.local.set({ blocked: false }); return {}; },
  async addZap({ selector }, sender) {
    const host = new URL(sender.url).hostname;
    if (typeof selector !== 'string' || selector.length > 500 || /[{}<@;]/.test(selector)) return {};
    const { zaps = {} } = await chrome.storage.local.get('zaps');
    zaps[host] = [...new Set([...(zaps[host] || []), selector])].slice(-200);
    await chrome.storage.local.set({ zaps });
    return {};
  },
};
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || typeof msg?.type !== 'string') return;
  const fromPage = sender.url?.startsWith(chrome.runtime.getURL(''));
  // Only this extension's pages may change settings; web pages get the harmless list.
  if (!fromPage && !sender.tab) return;
  const table = fromPage ? pageApi : contentApi;
  if (!Object.hasOwn(table, msg.type)) return;
  serial(() => table[msg.type](msg, sender)).then((data) => reply({ ok: true, data }), (e) => reply({ ok: false, error: e.message || 'errAny' }));
  return true;
});

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  serial(apply);
  if (reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('pages/options.html') });
  getSettings().then((s) => updateFilters(s.trackers)).catch(() => {});
  syncZapScripts().catch(() => {});
});
chrome.runtime.onStartup.addListener(() => serial(async () => { await pull(); await apply(); }));
chrome.permissions.onAdded.addListener(() => serial(syncZapScripts));
chrome.permissions.onRemoved.addListener(() => serial(syncZapScripts));
chrome.alarms.get('tick').then((a) => a || chrome.alarms.create('tick', { periodInMinutes: 60 }));
chrome.alarms.onAlarm.addListener(() => serial(async () => {
  const { filterInfo = {} } = await chrome.storage.local.get('filterInfo');
  if (Date.now() - (filterInfo.updated || 0) > 24 * 3600e3) await updateFilters((await getSettings()).trackers);
  await apply(); // also refreshes the session and ends an expired fallback
}));
