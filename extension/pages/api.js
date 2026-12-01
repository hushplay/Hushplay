import { t } from './i18n.js';

export async function api(type, data = {}) {
  const r = await chrome.runtime.sendMessage({ type, ...data });
  if (!r?.ok) throw new Error(t(r?.error || 'errAny'));
  return r.data;
}
