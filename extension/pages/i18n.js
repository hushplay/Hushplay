// Loads the chosen language. Falls back to English.
const load = async (l) => (await fetch(chrome.runtime.getURL(`_locales/${l}/messages.json`))).json();
const { settings } = await chrome.storage.local.get('settings');
const want = ['en', 'bn'].includes(settings?.lang) ? settings.lang : chrome.i18n.getUILanguage().startsWith('bn') ? 'bn' : 'en';
const en = await load('en');
const dict = want === 'en' ? en : await load(want);
export const lang = want;
export const t = (key, value = '') => ((dict[key] || en[key])?.message ?? key).replace('$A$', () => value);
document.documentElement.lang = want;
for (const el of document.querySelectorAll('[data-t]')) el.prepend(t(el.dataset.t));
