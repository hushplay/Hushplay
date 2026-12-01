// Runs inside the page, before YouTube's own code. Removes ad data from the
// responses YouTube reads, so the player never learns there was an ad to play.
(() => {
  'use strict';
  const FLAG = Symbol.for('hp.installed');
  if (window[FLAG]) return;
  Object.defineProperty(window, FLAG, { value: true });

  const DEFAULT_KEYS = ['adPlacements', 'playerAds', 'adSlots', 'adBreakHeartbeatParams'];
  const DEFAULT_RENDERERS = ['adSlotRenderer', 'promotedVideoRenderer', 'promotedSparklesWebRenderer', 'promotedSparklesTextSearchRenderer', 'searchPyvRenderer', 'compactPromotedVideoRenderer', 'displayAdRenderer', 'bannerPromoRenderer', 'statementBannerRenderer', 'mastheadAdRenderer', 'primetimePromoRenderer', 'brandVideoShelfRenderer', 'brandVideoSingletonRenderer', 'inFeedAdLayoutRenderer'];
  let cfg = { mode: 'strong', acceptableAds: false, backgroundPlay: false, allow: [] };
  try { Object.assign(cfg, JSON.parse(localStorage.getItem('hp:cfg') || '{}')); } catch { /* storage blocked */ }

  const nativeParse = JSON.parse;
  const send = (data) => document.dispatchEvent(new CustomEvent('hp:out', { detail: JSON.stringify(data) }));
  document.addEventListener('hp:cfg', (e) => {
    try { Object.assign(cfg, nativeParse(e.detail)); } catch { /* ignore */ }
    saveData();
    if (cfg.mode !== 'off') rebuild();
  });
  let KEYS, RENDERERS, HINT;
  function rebuild() {
    KEYS = new Set([...DEFAULT_KEYS, ...(cfg.adKeys || [])]);
    RENDERERS = new Set([...DEFAULT_RENDERERS, ...(cfg.adRenderers || [])]);
    HINT = new RegExp(`"(?:${[...KEYS, ...RENDERERS, 'videoDetails', 'adClientParams'].join('|')})"`);
  }
  rebuild();

  function isAdItem(item) {
    if (!item || typeof item !== 'object') return false;
    if (item.command?.reelWatchEndpoint?.adClientParams?.isAd) return true; // Shorts ad
    if (cfg.acceptableAds) return false;
    for (const k in item) {
      if (RENDERERS.has(k)) return true;
      const inner = item[k]?.content; // e.g. richItemRenderer.content.adSlotRenderer
      if (inner && typeof inner === 'object') for (const j in inner) if (RENDERERS.has(j)) return true;
    }
    return false;
  }
  function clean(root) {
    if (!root || typeof root !== 'object') return root;
    let removed = 0, budget = 400000;
    const seen = new Set(), stack = [root];
    while (stack.length && budget-- > 0) {
      const node = stack.pop();
      if (!node || typeof node !== 'object' || seen.has(node)) continue;
      seen.add(node);
      if (Array.isArray(node)) {
        for (let i = node.length - 1; i >= 0; i--) {
          if (cfg.mode === 'strong' && isAdItem(node[i])) { node.splice(i, 1); removed++; } else stack.push(node[i]);
        }
        continue;
      }
      const vd = node.videoDetails;
      if (vd?.videoId) send({ video: { id: vd.videoId, channel: vd.channelId, name: vd.author } });
      if (cfg.mode === 'strong' && !(vd?.channelId && cfg.allow?.includes(vd.channelId))) {
        for (const k of KEYS) {
          if (!(k in node)) continue;
          if (k === 'adPlacements' && Array.isArray(node[k])) removed += node[k].length;
          try { delete node[k]; } catch { /* frozen */ }
        }
      }
      for (const k in node) { const v = node[k]; if (v && typeof v === 'object') stack.push(v); }
    }
    if (removed) send({ removed });
    return root;
  }
  const safeClean = (v) => { if (cfg.mode === 'off') return v; try { return clean(v); } catch { return v; } };

  // Proxies keep the originals' name, length and [native code] text.
  const wrap = (obj, key, apply) => {
    const fn = obj?.[key];
    if (typeof fn !== 'function') return;
    obj[key] = new Proxy(fn, { apply });
  };
  function install(win) {
    wrap(win.JSON, 'parse', (t, self, args) => {
      const out = Reflect.apply(t, self, args);
      return out && typeof out === 'object' && typeof args[0] === 'string' && HINT.test(args[0]) ? safeClean(out) : out;
    });
    wrap(win.Response?.prototype, 'json', (t, self, args) =>
      Reflect.apply(t, self, args).then((v) => (/youtubei\/v1\/|\/playlist\?|\/watch\?/.test(self.url) || !self.url ? safeClean(v) : v)));
    const d = win.XMLHttpRequest && Object.getOwnPropertyDescriptor(win.XMLHttpRequest.prototype, 'response');
    if (d?.get) {
      const done = new WeakSet();
      Object.defineProperty(win.XMLHttpRequest.prototype, 'response', { ...d, get: new Proxy(d.get, {
        apply(t, self, args) {
          const v = Reflect.apply(t, self, args);
          if (self.responseType === 'json' && v && typeof v === 'object' && !done.has(v)) { done.add(v); safeClean(v); }
          return v;
        },
      }) });
    }
  }
  install(window);

  // Data embedded in the first HTML response is assigned to these globals.
  for (const name of ['ytInitialPlayerResponse', 'ytInitialData', 'ytInitialReelWatchSequenceResponse']) {
    let value = window[name];
    try { Object.defineProperty(window, name, { configurable: true, enumerable: true, get: () => value, set: (v) => { value = safeClean(v); } }); } catch { /* already fixed */ }
  }
  // YouTube sometimes borrows untouched functions from a blank iframe, so cover those too.
  const frames = new WeakSet();
  for (const prop of ['contentWindow', 'contentDocument']) {
    const d = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, prop);
    Object.defineProperty(HTMLIFrameElement.prototype, prop, { ...d, get: new Proxy(d.get, {
      apply(t, self, args) {
        const v = Reflect.apply(t, self, args);
        try {
          const w = prop === 'contentWindow' ? v : v?.defaultView;
          if (w && !frames.has(w) && w.location.href === 'about:blank' && !w[FLAG]) {
            frames.add(w);
            Object.defineProperty(w, FLAG, { value: true });
            install(w);
          }
        } catch { /* cross-origin */ }
        return v;
      },
    }) });
  }
  // YouTube delays playback by about 17 s when ads don't load. Run that timer right away.
  wrap(window, 'setTimeout', (t, self, args) => {
    const [fn, ms] = args;
    if (cfg.mode === 'strong' && ms >= 16500 && ms <= 17500 && typeof fn === 'function' && Function.prototype.toString.call(fn).includes('[native code]')) args[1] = 1;
    return Reflect.apply(t, self, args);
  });
  // Data saver: ask the player for 360p or lower whenever a video starts.
  let capped = false;
  function saveData() {
    const p = document.getElementById('movie_player');
    if (!p?.setPlaybackQualityRange) return;
    if (cfg.dataSaver) { p.setPlaybackQualityRange('tiny', 'medium'); capped = true; }
    else if (capped) { p.setPlaybackQualityRange('auto', 'auto'); capped = false; }
  }
  document.addEventListener('loadedmetadata', (e) => { if (e.target.localName === 'video') saveData(); }, true);

  // Background play: the page always believes it is visible.
  for (const [prop, forced] of [['hidden', false], ['visibilityState', 'visible'], ['webkitHidden', false], ['webkitVisibilityState', 'visible']]) {
    const d = Object.getOwnPropertyDescriptor(Document.prototype, prop);
    if (d?.get) Object.defineProperty(Document.prototype, prop, { ...d, get: new Proxy(d.get, { apply: (t, s, a) => (cfg.backgroundPlay ? forced : Reflect.apply(t, s, a)) }) });
  }
  for (const type of ['visibilitychange', 'webkitvisibilitychange']) {
    window.addEventListener(type, (e) => { if (cfg.backgroundPlay) e.stopImmediatePropagation(); }, true);
  }
})();
