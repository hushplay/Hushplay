// Pick an element with mouse or touch and hide it.
(() => {
  if (globalThis.__hpPicker) return globalThis.__hpPicker();
  const m = (k) => chrome.i18n.getMessage(k);
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none';
  const shadow = host.attachShadow({ mode: 'closed' });
  shadow.innerHTML = `<style>
    .box{position:fixed;border:2px solid #0b6b57;background:rgba(11,107,87,.22);border-radius:4px;display:none}
    .bar{pointer-events:auto;position:fixed;left:50%;bottom:max(16px,env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;flex-wrap:wrap;gap:8px;justify-content:center;width:max-content;max-width:calc(100vw - 24px);box-sizing:border-box;padding:12px;border-radius:12px;background:#1e2226;color:#eceae4;font:15px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35)}
    .bar p{margin:0;width:100%;text-align:center}
    button{font:inherit;min-height:44px;padding:0 14px;border-radius:10px;border:1px solid #4b525a;background:#2a2f35;color:inherit;cursor:pointer}
    button.go{background:#5ecfae;border-color:#5ecfae;color:#08231b;font-weight:600}
    button:disabled{opacity:.45;cursor:default}
    button:focus-visible{outline:2px solid #5ecfae;outline-offset:2px}
  </style><div class="box"></div><div class="bar" role="dialog" aria-label="Hide an element"><p></p><button class="go">${m('zHide')}</button><button class="up">${m('zMore')}</button><button class="down">${m('zLess')}</button><button class="x">${m('zClose')}</button></div>`;
  const $ = (s) => shadow.querySelector(s);
  let target = null, trail = [], locked = false;

  const q = (s) => { try { return document.querySelectorAll(s).length; } catch { return 99; } };
  function selectorFor(el) {
    const id = el.id && !/\d{3,}|[:.]/.test(el.id) ? '#' + CSS.escape(el.id) : '';
    if (id && q(id) === 1) return id;
    const own = (n) => n.localName + [...n.classList].filter((c) => !/\d{4,}|hover|active|focus/i.test(c)).slice(0, 3).map((c) => '.' + CSS.escape(c)).join('');
    let sel = own(el);
    for (let n = el; q(sel) > 1 && n.parentElement && n !== document.body; n = n.parentElement) {
      if (n === el) sel = `${own(el)}:nth-of-type(${[...el.parentElement.children].filter((c) => c.localName === el.localName).indexOf(el) + 1})`;
      const p = n.parentElement;
      const pid = p.id && q('#' + CSS.escape(p.id)) === 1;
      const nth = p.parentElement ? `:nth-of-type(${[...p.parentElement.children].filter((c) => c.localName === p.localName).indexOf(p) + 1})` : '';
      sel = `${pid ? '#' + CSS.escape(p.id) : p.localName + nth} > ${sel}`;
      if (pid) break;
    }
    return sel;
  }
  const usable = (el) => el && el !== document.body && el !== document.documentElement && el !== host;
  function show() {
    const r = target?.getBoundingClientRect();
    Object.assign($('.box').style, r ? { display: 'block', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' } : { display: 'none' });
    $('.go').disabled = !locked; $('.up').disabled = !locked || !usable(target?.parentElement); $('.down').disabled = !locked || !trail.length;
    $('.bar p').textContent = locked ? m('zAsk') : m('zTap');
  }
  const at = (e) => { const el = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n !== host); return usable(el) ? el : null; };
  const ours = (e) => e.composedPath().includes(host);
  const move = (e) => { if (!locked && !ours(e)) { target = at(e); show(); } };
  const swallow = (e) => { if (!ours(e)) { e.preventDefault(); e.stopImmediatePropagation(); } };
  const click = (e) => { if (ours(e)) return; swallow(e); const el = at(e); if (el) { target = el; trail = []; locked = true; show(); } };
  const key = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); stop(); } };
  const events = [['pointermove', move], ['pointerdown', swallow], ['pointerup', swallow], ['mousedown', swallow], ['mouseup', swallow], ['click', click], ['keydown', key], ['scroll', show]];
  function start() { document.documentElement.appendChild(host); events.forEach(([t, f]) => window.addEventListener(t, f, true)); target = null; locked = false; trail = []; show(); }
  function stop() { events.forEach(([t, f]) => window.removeEventListener(t, f, true)); host.remove(); }
  $('.up').onclick = () => { trail.push(target); target = target.parentElement; show(); };
  $('.down').onclick = () => { target = trail.pop(); show(); };
  $('.x').onclick = stop;
  $('.go').onclick = () => { chrome.runtime.sendMessage({ type: 'addZap', selector: selectorFor(target) }); target = null; locked = false; trail = []; show(); };
  globalThis.__hpPicker = start;
  start();
})();
