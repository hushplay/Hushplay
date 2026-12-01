// Sign-in form, shared by the popup and the settings page.
import { api } from './api.js';
import { t } from './i18n.js';

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

export function renderLogin(host, state, onDone) {
  let email = '';
  const draw = (step) => {
    const error = el('p', { className: 'error' });
    error.setAttribute('role', 'alert');
    const form = el('form', { className: 'stack', noValidate: true });
    const busy = async (btn, fn) => {
      btn.disabled = true; error.textContent = '';
      try { await fn(); } catch (e) { error.textContent = e.message; } finally { btn.disabled = false; }
    };
    if (step === 'email') {
      const input = el('input', { type: 'email', name: 'email', autocomplete: 'email', inputMode: 'email', value: email, disabled: !state.loginConfigured });
      const go = el('button', { className: 'btn primary wide', textContent: t('sendCode'), disabled: !state.loginConfigured });
      form.append(el('label', { className: 'field' }, el('span', { textContent: t('email') }), input), error, go);
      form.onsubmit = (e) => {
        e.preventDefault();
        email = input.value.trim().toLowerCase();
        if (!/^\S+@\S+\.\S+$/.test(email)) { error.textContent = t('badEmail'); input.focus(); return; }
        busy(go, async () => {
          await api('sendCode', { email });
          // A mobile popup closes when you switch to your mail app, so remember the step.
          chrome.storage.session.set({ pendingEmail: email });
          draw('code');
        });
      };
      if (!state.loginConfigured) form.prepend(el('p', { className: 'note', textContent: t('noLogin') }));
      if (state.locked && !state.loginConfigured) {
        const guest = el('button', { type: 'button', className: 'btn wide', textContent: t('guestBtn') });
        guest.onclick = () => busy(guest, async () => onDone(await api('guest')));
        form.append(guest);
      }
      if (!state.loginConfigured && !state.locked) form.replaceChildren(form.firstChild);
      host.replaceChildren(form);
    } else {
      const input = el('input', { name: 'code', autocomplete: 'one-time-code', inputMode: 'numeric', maxLength: 10 });
      const go = el('button', { className: 'btn primary wide', textContent: t('signIn') });
      const back = el('button', { type: 'button', className: 'btn link', textContent: t('otherEmail') });
      const again = el('button', { type: 'button', className: 'btn link', textContent: t('again') });
      back.onclick = () => { chrome.storage.session.remove('pendingEmail'); draw('email'); };
      again.onclick = () => busy(again, async () => { await api('sendCode', { email }); sent.textContent = t('sentAgain', email); });
      const sent = el('p', { className: 'muted', textContent: t('sentTo', email) });
      form.append(sent, el('label', { className: 'field' }, el('span', { textContent: t('code') }), input), error, go, el('div', {}, again, back));
      form.onsubmit = (e) => {
        e.preventDefault();
        const code = input.value.replace(/\s/g, '');
        if (!/^\d{6,10}$/.test(code)) { error.textContent = t('badCode'); input.focus(); return; }
        busy(go, async () => { const s = await api('verifyCode', { email, code }); chrome.storage.session.remove('pendingEmail'); onDone(s); });
      };
      host.replaceChildren(form);
      input.focus();
    }
  };
  chrome.storage.session.get('pendingEmail').then(({ pendingEmail }) => { email = pendingEmail || ''; draw(email && state.loginConfigured ? 'code' : 'email'); });
}
