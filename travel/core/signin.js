'use strict';
// The one sign-in screen, used by the front page and every trip page.
// Uses the page's el(). host: { api, show, back, done(token, remember) }.
function signInScreen(host, email, message) {
  const step2 = !!email;
  const note = el('p', { class: 'msg', role: 'status' }, message || '');
  const input = step2
    ? el('input', { id: 'f', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, required: true })
    : el('input', { id: 'f', type: 'email', autocomplete: 'email', required: true });
  const remember = el('input', { type: 'checkbox' });
  const button = el('button', { class: 'main', type: 'submit' }, step2 ? 'Sign in' : 'Email me a code');
  host.show(el('section', { class: 'vlogin' },
    el('button', { class: 'back', type: 'button', 'aria-label': 'Back', onclick: host.back }, '‹'),
    el('h2', {}, 'Vihāra'),
    el('div', { class: 'tag' }, 'JOURNEYS AT LEISURE'),
    el('form', { onsubmit: async e => {
      e.preventDefault();
      button.disabled = true;
      note.className = 'msg';
      note.textContent = 'Please wait…';
      try {
        const r = step2
          ? await host.api({ action: 'verifyCode', email, code: input.value, remember: remember.checked })
          : await host.api({ action: 'requestCode', email: input.value });
        if (r.ok && !step2) return signInScreen(host, input.value, r.message);
        if (r.ok) return host.done(r.token, remember.checked);
        note.textContent = r.error;
      } catch (err) {
        note.textContent = 'Could not reach the server.';
      }
      note.className = 'msg error';
      button.disabled = false;
    } },
      el('p', { class: 'lead' }, step2 ? 'Check your email.' : 'Your trips, day by day.'),
      el('label', { for: 'f' }, step2 ? '6-digit code' : 'Email'),
      input,
      step2 && el('label', { class: 'check' }, remember, 'Remember this device for 30 days'),
      button,
      note,
      step2 && el('button', { class: 'link', type: 'button', onclick: () => signInScreen(host) }, 'Use a different email or resend'))));
  scrollTo(0, 0);
}
