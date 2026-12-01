// Isolated side: passes settings to main.js, skips any ad that slips through,
// clears anti-ad-blocker messages and recovers playback.
(() => {
  'use strict';
  const root = document.documentElement;
  let eff = null, dead = false;
  const videos = new Map(); // videoId -> { channel, name }
  let filters = {};
  const SKIP = ['.ytp-skip-ad-button', '.ytp-ad-skip-button', '.ytp-ad-skip-button-modern', '.ytp-ad-overlay-close-button'];
  const WALL = ['ytd-enforcement-message-view-model', 'yt-enforcement-message-view-model', 'ytm-enforcement-message-view-model', '.ytd-enforcement-message-view-model'];
  const safeQuery = (node, list, all) => { try { return all ? [...node.querySelectorAll(list.join(','))] : node.querySelector(list.join(',')); } catch { return all ? [] : null; } };

  // After the extension updates, old copies of this script lose their connection.
  const ask = (msg) => { try { return chrome.runtime.sendMessage(msg).catch(() => null); } catch { dead = true; return Promise.resolve(null); } };

  const siteAllowed = () => (eff?.allowSites || []).some((h) => location.hostname === h || location.hostname.endsWith('.' + h));
  const currentId = () => {
    const m = /^\/(?:shorts|embed|live)\/([\w-]{6,})/.exec(location.pathname);
    return m ? m[1] : new URLSearchParams(location.search).get('v');
  };
  const current = () => { const id = currentId(); return id && videos.has(id) ? { id, ...videos.get(id) } : null; };
  const channelAllowed = () => { const v = current(); return !!v && (eff?.allowChannels || []).includes(v.channel); };
  const mode = () => (!eff || siteAllowed() ? 'off' : eff.mode);

  let style;
  function update(next) {
    eff = next;
    filters = eff.filters || {};
    const m = mode();
    const cfg = { mode: m, acceptableAds: eff.acceptableAds, backgroundPlay: eff.backgroundPlay && m !== 'off', dataSaver: eff.dataSaver && m !== 'off', allow: eff.allowChannels, adKeys: filters.adKeys, adRenderers: filters.adRenderers };
    const text = JSON.stringify(cfg);
    try { localStorage.setItem('hp:cfg', text); } catch { /* storage blocked */ }
    document.dispatchEvent(new CustomEvent('hp:cfg', { detail: text }));
    root.toggleAttribute('data-hp-off', m === 'off');
    root.toggleAttribute('data-hp-okads', !!eff.acceptableAds);
    root.setAttribute('data-hp-hide', m === 'off' ? '' : eff.hide.join(' '));
    style ||= root.appendChild(document.createElement('style'));
    style.textContent = m === 'off' ? '' : (filters.hide || []).map((s) => `${s}{display:none!important}`).join('\n');
  }
  chrome.storage.local.get('effective').then((s) => s.effective && update(s.effective));
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.effective?.newValue && JSON.stringify(c.effective.newValue) !== JSON.stringify(eff)) update(c.effective.newValue); });

  let pending = 0, timer;
  const count = (n) => { pending += n; clearTimeout(timer); timer = setTimeout(() => { ask({ type: 'count', n: pending }); pending = 0; }, 1500); };
  document.addEventListener('hp:out', (e) => {
    let d; try { d = JSON.parse(e.detail); } catch { return; }
    if (d.video && /^[\w-]{6,20}$/.test(d.video.id)) {
      videos.set(d.video.id, { channel: String(d.video.channel || ''), name: String(d.video.name || '').slice(0, 120) });
      if (videos.size > 60) videos.delete(videos.keys().next().value);
    }
    if (Number.isInteger(d.removed)) count(d.removed);
  });
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (sender.id !== chrome.runtime.id || window !== window.top) return;
    if (msg?.type === 'current') reply(current());
  });

  // ---- ad skipper ----
  let ad = null; // { video, muted, rate } while an ad is on screen
  function endAd() {
    if (!ad) return;
    ad.video.muted = ad.muted;
    ad.video.playbackRate = ad.rate;
    ad = null;
  }
  function skipAds() {
    const player = document.querySelector('.html5-video-player.ad-showing, .html5-video-player.ad-interrupting');
    const video = player?.querySelector('video');
    if (!video || mode() === 'off' || channelAllowed()) return endAd();
    if (!ad) { ad = { video, muted: video.muted, rate: video.playbackRate }; count(1); }
    video.muted = true;
    if (Number.isFinite(video.duration) && video.duration > 0.3 && video.currentTime < video.duration - 0.2) {
      try { video.playbackRate = 16; video.currentTime = video.duration - 0.1; } catch { /* not seekable yet */ }
    }
    if (video.paused) video.play().catch(() => {});
    safeQuery(player, [...SKIP, ...(filters.skipButtons || [])], true).forEach((b) => b.click());
  }

  // ---- anti-ad-blocker messages ----
  const visible = (el) => el.getClientRects().length > 0;
  let asked = false;
  function clearWalls() {
    if (mode() === 'off') return;
    const wall = safeQuery(document, [...WALL, ...(filters.enforcement || [])], true).find(visible);
    if (!wall) return;
    const dialog = wall.closest('tp-yt-paper-dialog, ytd-popup-container, ytm-popup-container, dialog');
    const inPlayer = wall.closest('#error-screen, #player-error-message-container, yt-playability-error-supported-renderers, .ytp-error, player-microformat-renderer');
    if (dialog && !inPlayer) {
      // A warning laid over the page: the video underneath still works.
      const box = wall.closest('tp-yt-paper-dialog, dialog') || wall;
      box.querySelector?.('#dismiss-button button, #dismiss-button')?.click();
      box.remove();
      document.querySelectorAll('tp-yt-iron-overlay-backdrop').forEach((b) => b.remove());
      if (document.body) document.body.style.removeProperty('overflow');
      document.querySelector('#movie_player video, .html5-video-player video')?.play().catch(() => {});
      return;
    }
    if (asked || window !== window.top) return;
    asked = true; // the player itself was refused: hiding the message would not bring the video back
    ask({ type: 'enforced' }).then((r) => {
      let already = false;
      try { already = sessionStorage.getItem('hp:retry') === currentId(); sessionStorage.setItem('hp:retry', currentId()); } catch { already = true; }
      if (r?.ok && r.data.reload && !already) location.reload();
    });
  }
  function confirmWatching() {
    if (eff?.backgroundPlay && mode() !== 'off') document.querySelectorAll('yt-confirm-dialog-renderer #confirm-button button').forEach((b) => visible(b) && b.closest('ytd-popup-container') && document.querySelector('video')?.paused && b.click());
  }
  // ---- small on-page messages, kept in a closed shadow root so pages can't read or restyle them ----
  const T = {
    en: { skipped: 'Sponsor part skipped', back: 'Go back', limit: (n) => `You reached today’s limit of ${n} minutes.`, more: '15 more minutes', stop: 'Stop for today' },
    bn: { skipped: 'স্পনসর অংশ বাদ দেওয়া হয়েছে', back: 'ফিরে যান', limit: (n) => `আজকের ${n.toLocaleString("bn")} মিনিটের সীমা শেষ।`, more: 'আরও ১৫ মিনিট', stop: 'আজকের মতো শেষ' },
  };
  const tr = () => T[eff?.lang === 'en' || eff?.lang === 'bn' ? eff.lang : chrome.i18n.getUILanguage().startsWith('bn') ? 'bn' : 'en'];
  let card, cardTimer;
  function say(text, buttons, ms) {
    card?.remove(); clearTimeout(cardTimer);
    card = document.createElement('hush-note');
    card.style.cssText = 'all:initial;position:fixed;z-index:2147483646;left:50%;bottom:max(84px,env(safe-area-inset-bottom));transform:translateX(-50%);max-width:calc(100vw - 24px)';
    const sh = card.attachShadow({ mode: 'closed' });
    const st = document.createElement('style');
    st.textContent = 'div{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 12px;padding:12px 16px;border-radius:12px;background:#1e2226;color:#eceae4;font:15px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35)}button{font:inherit;min-height:44px;padding:0 14px;border-radius:10px;border:1px solid #4b525a;background:#2a2f35;color:inherit;cursor:pointer}button:focus-visible{outline:2px solid #5ecfae;outline-offset:2px}';
    const box = document.createElement('div'); box.setAttribute('role', 'status'); box.append(text);
    for (const [label, fn] of buttons) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { card.remove(); fn(); }; box.append(b); }
    sh.append(st, box); (document.fullscreenElement || document.body)?.append(card);
    if (ms) cardTimer = setTimeout(() => card.remove(), ms);
  }
  const mainVideo = () => document.querySelector('.html5-video-player:not(.ad-showing) video.html5-main-video, .html5-video-player:not(.ad-showing) video');

  // ---- sponsor parts inside the video ----
  let segFor = '', segs = [], allowed = new Set();
  function skipSponsors() {
    const id = currentId(), v = mainVideo();
    if (!eff?.sponsorSkip || mode() === 'off' || !id || !v || ad) return;
    if (segFor !== id) { segFor = id; segs = []; allowed = new Set(); ask({ type: 'segments', id }).then((r) => { if (segFor === id && r?.ok) segs = r.data; }); return; }
    const i = segs.findIndex(([a, b], n) => !allowed.has(n) && v.currentTime >= a && v.currentTime < b - 0.5);
    if (i < 0 || v.paused || channelAllowed()) return;
    const from = v.currentTime;
    v.currentTime = Math.min(segs[i][1], (v.duration || Infinity) - 0.1);
    ask({ type: 'sponsorSkipped' });
    say(tr().skipped, [[tr().back, () => { allowed.add(i); v.currentTime = from; }]], 5000);
  }
  // ---- watch time ----
  let unsent = 0, watch = null, stopped = false;
  function trackTime() {
    const v = mainVideo();
    if (!eff || window !== window.top || !v || v.paused || ad || mode() === 'off') return;
    if (stopped) { v.pause(); return limitReached(v); }
    if (++unsent < 15) return;
    ask({ type: 'watched', s: unsent }).then((r) => { if (r?.ok) { watch = r.data; checkLimit(v); } });
    unsent = 0;
  }
  function checkLimit(v) {
    if (eff.dailyLimit && watch.s >= (eff.dailyLimit + (watch.extra || 0)) * 60) { v.pause(); limitReached(v); }
  }
  function limitReached(v) {
    const go = () => { stopped = false; ask({ type: 'watched', s: 0, extra: true }); v.play().catch(() => {}); };
    say(tr().limit(eff.dailyLimit), [[tr().more, go], [tr().stop, () => { stopped = true; }]]);
  }
  let queued = false;
  const tick = () => {
    queued = false;
    if (dead) return observer.disconnect();
    skipAds(); clearWalls();
  };
  const observer = new MutationObserver(() => { if (!queued) { queued = true; setTimeout(tick, 150); } });
  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  setInterval(() => { if (!dead) { tick(); confirmWatching(); skipSponsors(); trackTime(); } }, 1000);
  document.addEventListener('yt-navigate-finish', () => { asked = false; });
})();
