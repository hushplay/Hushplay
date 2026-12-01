import { api } from './api.js';
import { t, lang } from './i18n.js';
import { renderLogin } from './login.js';

const $ = (id) => document.getElementById(id);
let state, tab, host = '', video = null;

const isYouTube = () => /(^|\.)youtube(-nocookie)?\.com$/.test(host);
const fail = (e) => { $('error').textContent = e.message; };
const reloadTab = () => { if (isYouTube()) chrome.tabs.reload(tab.id); };

function render(next) {
  state = next;
  $('login').hidden = !state.locked;
  $('app').hidden = state.locked;
  if (state.locked) return renderLogin($('loginForm'), state, (s) => { render(s); reloadTab(); });
  const { settings } = state;
  document.body.classList.toggle('off', !settings.enabled);
  $('status').textContent = t(settings.enabled ? 'on' : 'off');
  $('count').textContent = t('adsRemoved', state.stats.ads.toLocaleString(lang));
  $('watched').textContent = t('today', Math.floor(state.watchedToday / 60).toLocaleString(lang)) + (state.stats.sponsors ? ` · ${t('sponsorsSkipped', state.stats.sponsors.toLocaleString(lang))}` : '');
  document.querySelectorAll('[data-set]').forEach((i) => { i.checked = settings[i.dataset.set]; });
  $('note').hidden = !settings.enabled || !(state.blocked || state.fallback);
  $('noteText').textContent = state.blocked
    ? t('blockedNote')
    : t('fallbackNote');
  $('noteBtn').textContent = state.blocked ? t('check') : t('tryFull');
  $('channelRow').hidden = !video?.channel;
  if (video) { $('channelName').textContent = video.name; $('channel').checked = settings.allowChannels.some((c) => c.id === video.channel); }
  $('siteRow').hidden = !host;
  $('siteName').textContent = host;
  $('site').checked = settings.allowSites.includes(host);
  $('zap').hidden = !host;
}
const set = (patch, reload) => api('setSettings', { patch }).then((s) => { $('error').textContent = ''; render(s); if (reload) reloadTab(); }, fail);

document.querySelectorAll('[data-set]').forEach((i) => { i.onchange = () => set({ [i.dataset.set]: i.checked }, i.dataset.set === 'enabled'); });
$('channel').onchange = (e) => set({ allowChannels: [...state.settings.allowChannels.filter((c) => c.id !== video.channel), ...(e.target.checked ? [{ id: video.channel, name: video.name }] : [])] }, true);
$('site').onchange = async (e) => {
  await set({ allowSites: [...state.settings.allowSites.filter((h) => h !== host), ...(e.target.checked ? [host] : [])] });
  chrome.tabs.reload(tab.id);
};
$('noteBtn').onclick = async () => { try { if (state.blocked) await api('updateFilters'); render(await api('resetMode')); reloadTab(); } catch (e) { fail(e); } };
$('settings').onclick = () => { chrome.runtime.openOptionsPage(); window.close(); };
$('zap').onclick = async () => {
  try {
    // Must be the first call after the tap, or the browser drops the permission prompt.
    if (!isYouTube() && !(await chrome.permissions.request({ origins: [`*://${host}/*`] }))) return;
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content/zap-apply.js', 'content/zapper.js'] });
    window.close();
  } catch { fail(new Error(t('zapFail'))); }
};

[tab] = await chrome.tabs.query({ active: true, currentWindow: true });
try { const u = new URL(tab.url); if (/^https?:$/.test(u.protocol)) host = u.hostname; } catch { /* no access */ }
if (isYouTube()) video = await chrome.tabs.sendMessage(tab.id, { type: 'current' }, { frameId: 0 }).catch(() => null);
api('state').then(render, (e) => { $('app').hidden = false; fail(e); });
