// Re-applies elements the user hid on this site.
(() => {
  if (globalThis.__hpZap) return; globalThis.__hpZap = true;
  const style = document.createElement('style');
  const paint = (all) => {
    const list = (all?.[location.hostname] || []).filter((s) => { try { document.createDocumentFragment().querySelector(s); return !/[{}]/.test(s); } catch { return false; } });
    style.textContent = list.map((s) => `${s}{display:none!important}`).join('\n');
    if (!style.isConnected) document.documentElement.appendChild(style);
  };
  chrome.storage.local.get('zaps').then((s) => paint(s.zaps));
  chrome.storage.onChanged.addListener((c, a) => { if (a === 'local' && c.zaps) paint(c.zaps.newValue); });
})();
