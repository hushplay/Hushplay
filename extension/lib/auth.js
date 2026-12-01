// Email one-time-code login against Supabase Auth's REST API. Runs only in the background.
// The session lives in IndexedDB because content scripts cannot read it there.
import { CONFIG, loginConfigured } from '../config.js';

const base = CONFIG.supabaseUrl.replace(/\/+$/, '');
const headers = (token) => ({ 'Content-Type': 'application/json', apikey: CONFIG.supabaseAnonKey, ...(token ? { Authorization: `Bearer ${token}` } : {}) });

function idb(mode, fn) {
  return new Promise((res, rej) => {
    const open = indexedDB.open('hushplay', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('kv');
    open.onerror = () => rej(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('kv', mode);
      const req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => { open.result.close(); res(req.result); };
      tx.onerror = () => { open.result.close(); rej(tx.error); };
    };
  });
}
// Encrypted with a key the browser won't export, so a copied database file doesn't show the tokens.
async function key() {
  const old = await idb('readonly', (s) => s.get('key'));
  if (old) return old;
  const k = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  await idb('readwrite', (s) => s.put(k, 'key'));
  return k;
}
async function load() {
  const box = await idb('readonly', (s) => s.get('session'));
  if (!box) return null;
  try {
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv }, await key(), box.data)));
  } catch { await clear(); return null; }
}
async function save(v) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), new TextEncoder().encode(JSON.stringify(v)));
  await idb('readwrite', (s) => s.put({ iv, data }, 'session'));
}
const clear = () => idb('readwrite', (s) => s.delete('session'));

class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
async function call(path, { method = 'POST', body, token, extra } = {}) {
  let r;
  try {
    r = await fetch(base + path, { method, headers: { ...headers(token), ...extra }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  } catch { throw new HttpError(0, 'errNet'); }
  const text = await r.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON error page */ }
  if (!r.ok) {
    const message = r.status === 429 ? 'errMany'
      : path.startsWith('/auth/v1/verify') && r.status < 500 ? 'errCode'
      : r.status >= 500 ? 'errServer'
      : 'errAny';
    throw new HttpError(r.status, message);
  }
  return json;
}
const toSession = (j) => ({ access: j.access_token, refresh: j.refresh_token, expires: Date.now() + (j.expires_in || 3600) * 1000, id: j.user.id, email: j.user.email });

export async function sendCode(email) {
  if (!loginConfigured) throw new Error('noLogin');
  await call('/auth/v1/otp', { body: { email, create_user: true } });
}
export async function verifyCode(email, token) {
  const s = toSession(await call('/auth/v1/verify', { body: { type: 'email', email, token } }));
  await save(s);
  return s;
}
let refreshing = null;
export async function getSession() {
  if (!loginConfigured) return null;
  const s = await load();
  if (!s || s.expires - Date.now() > 60000) return s || null;
  // Refresh tokens are single-use, so concurrent callers share one refresh.
  refreshing ||= (async () => {
    try {
      const next = toSession(await call('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: s.refresh } }));
      await save(next);
      return next;
    } catch (e) {
      if ([400, 401, 403].includes(e.status)) { await clear(); return null; }
      return s; // offline or server trouble: stay signed in
    } finally { refreshing = null; }
  })();
  return refreshing;
}
export async function signOut() {
  const s = await load();
  await clear();
  if (s) await call('/auth/v1/logout?scope=local', { token: s.access }).catch(() => {});
}
export async function deleteAccount() {
  const s = await getSession();
  if (!s) throw new Error('errSignIn');
  await call('/rest/v1/rpc/delete_account', { token: s.access, body: {} });
  await clear();
}
export async function pullSettings() {
  const s = await getSession();
  if (!s) return null;
  const rows = await call('/rest/v1/user_settings?select=data', { method: 'GET', token: s.access });
  return rows?.[0]?.data ?? null;
}
export async function pushSettings(data) {
  const s = await getSession();
  if (!s) return;
  await call('/rest/v1/user_settings', { token: s.access, body: { user_id: s.id, data, updated_at: new Date().toISOString() }, extra: { Prefer: 'resolution=merge-duplicates' } });
}
