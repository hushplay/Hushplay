// Sponsor segments and link cleaning. Only the first 4 characters of the video ID's
// SHA-256 hash are sent; thousands of videos share them, and the match is made locally.
export async function sponsorSegments(id) {
  if (!/^[\w-]{6,20}$/.test(id)) return [];
  const { seg = {} } = await chrome.storage.session.get('seg');
  if (seg[id]) return seg[id];
  const hash = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id)))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const r = await fetch(`https://sponsor.ajay.app/api/skipSegments/${hash.slice(0, 4)}?categories=${encodeURIComponent('["sponsor","selfpromo"]')}`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(10000) });
  const rows = r.ok ? await r.json() : [];
  const out = (Array.isArray(rows) ? rows : []).filter((x) => x?.videoID === id).flatMap((x) => x.segments || [])
    .filter((s) => s.actionType === 'skip' && s.votes >= 0 && Array.isArray(s.segment) && s.segment.every(Number.isFinite) && s.segment[0] >= 0 && s.segment[1] - s.segment[0] >= 1)
    .map((s) => s.segment.slice(0, 2)).sort((a, b) => a[0] - b[0]).slice(0, 50);
  const keep = Object.fromEntries(Object.entries({ ...seg, [id]: out }).slice(-50));
  await chrome.storage.session.set({ seg: keep });
  return out;
}
const PARAMS = ['si', 'pp', 'feature', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid', 'fbclid', 'igshid'];
const PAGES = ['watch?', 'shorts/', 'playlist?', 'live/'];
export async function linkRule(on) {
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: PAGES.map((_, i) => 20 + i),
    // Chrome skips the redirect when there is nothing to remove, so this can't loop.
    addRules: on ? PAGES.map((page, i) => ({ id: 20 + i, priority: 5, action: { type: 'redirect', redirect: { transform: { queryTransform: { removeParams: PARAMS } } } },
      condition: { urlFilter: `||youtube.com/${page}`, resourceTypes: ['main_frame'] } })) : [],
  });
}
