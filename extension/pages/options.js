import { api } from './api.js';
import { t, lang } from './i18n.js';
import { renderLogin } from './login.js';

const $ = (id) => document.getElementById(id);
let state, loginShown = '';

function list(host, items, empty, action) {
  host.replaceChildren(...(items.length ? items.map(({ label, sub, remove }) => {
    const row = document.createElement('div'); row.className = 'row';
    const span = document.createElement('span'); span.textContent = label;
    if (sub) { const small = document.createElement('small'); small.textContent = sub; span.append(small); }
    const b = document.createElement('button'); b.className = 'btn link'; b.textContent = action; b.setAttribute('aria-label', `${action}: ${label}`);
    b.onclick = () => run(remove);
    row.append(span, b); return row;
  }) : [Object.assign(document.createElement('p'), { className: 'muted', textContent: empty })]));
}
function render(next) {
  state = next;
  const { settings, filterInfo } = state;
  $('signedIn').hidden = !state.email;
  $('signedOut').hidden = !!state.email;
  if (state.email) {
    $('who').textContent = t('signedInAs', state.email);
    $('sync').textContent = state.syncError ? t('syncBad', t(state.syncError)) : t('syncOk');
    loginShown = '';
  } else {
    $('why').textContent = state.locked ? t('signInStart') : t('noAccount');
    const key = `${state.locked}${state.guest}`;
    if (loginShown !== key) { loginShown = key; renderLogin($('loginForm'), state, render); }
  }
  $('controls').disabled = state.locked;
  document.querySelectorAll('[data-set]').forEach((i) => { i.checked = settings[i.dataset.set]; });
  $('dailyLimit').value = settings.dailyLimit; $('lang').value = settings.lang;
  list($('allowed'), [
    ...settings.allowChannels.map((c) => ({ label: c.name, sub: t('channel'), remove: () => api('setSettings', { patch: { allowChannels: state.settings.allowChannels.filter((x) => x.id !== c.id) } }) })),
    ...settings.allowSites.map((h) => ({ label: h, sub: t('siteW'), remove: () => api('setSettings', { patch: { allowSites: state.settings.allowSites.filter((x) => x !== h) } }) })),
  ], t('allowedE'), t('remove'));
  list($('zaps'), Object.entries(state.zaps).flatMap(([host, sels]) => sels.map((selector) => ({ label: selector, sub: host, remove: () => api('removeZap', { host, selector }) }))),
    t('zapsE'), t('showAgain'));
  const when = filterInfo.updated ? t('updated', new Date(filterInfo.updated).toLocaleString(lang)) : t('notUpdated');
  const size = filterInfo.domains ? t('domains', filterInfo.domains.toLocaleString(lang)) : '';
  $('filters').textContent = `${when}${size}${t('daily')}${filterInfo.error ? ` ${t('lastFail', filterInfo.error)}` : ''}`;
}
async function run(fn) {
  try { $('error').textContent = ''; render(await fn()); } catch (e) { $('error').textContent = e.message; if (state) render(state); }
}
document.querySelectorAll('[data-set]').forEach((i) => { i.onchange = () => run(() => api('setSettings', { patch: { [i.dataset.set]: i.checked } })); });
$('signOut').onclick = () => run(() => api('signOut'));
$('del').onclick = () => { $('delAsk').hidden = false; $('delNo').focus(); };
$('delNo').onclick = () => { $('delAsk').hidden = true; };
$('delYes').onclick = () => run(async () => { const s = await api('deleteAccount'); $('delAsk').hidden = true; return s; });
$('update').onclick = async (e) => { e.target.disabled = true; e.target.textContent = t('checking'); await run(() => api('updateFilters')); e.target.disabled = false; e.target.textContent = t('check'); };
for (const n of [0, 15, 30, 60, 90, 120, 180]) $('dailyLimit').add(new Option(n ? t('mins', n.toLocaleString(lang)) : t('noLimit'), n));
for (const [v, label] of [['auto', t('langAuto')], ['en', 'English'], ['bn', 'বাংলা']]) $('lang').add(new Option(label, v));
$('dailyLimit').onchange = (e) => run(() => api('setSettings', { patch: { dailyLimit: Number(e.target.value) } }));
$('lang').onchange = async (e) => { await run(() => api('setSettings', { patch: { lang: e.target.value } })); location.reload(); };

$('export').onclick = async () => {
  try {
    const url = URL.createObjectURL(new Blob([JSON.stringify(await api('exportData'), null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: 'hushplay-backup.json' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (e) { $('error').textContent = e.message; }
};
$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  const f = $('file').files[0]; $('file').value = '';
  if (!f) return;
  let data = null;
  try { if (f.size < 2e6) data = JSON.parse(await f.text()); } catch { /* reported below */ }
  run(async () => { const s = await api('importData', { data }); $('dataMsg').textContent = t('restored'); return s; });
};
$('erase').onclick = () => { $('eraseAsk').hidden = false; $('eraseNo').focus(); };
$('eraseNo').onclick = () => { $('eraseAsk').hidden = true; };
$('eraseYes').onclick = () => run(async () => { const s = await api('eraseData'); $('eraseAsk').hidden = true; $('dataMsg').textContent = t('erased'); return s; });
run(() => api('state'));
// A sign-in or change made in the popup shows up here too.
chrome.storage.onChanged.addListener((c, a) => { if (a === 'local' && (c.settings || c.zaps || c.guest || c.filterInfo)) run(() => api('state')); });
