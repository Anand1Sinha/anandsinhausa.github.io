'use strict';
const API_URL = 'https://script.google.com/macros/s/AKfycbxFOfgxu2US00BT3ielBEmE8vdsWrFppm6IzjAZAgIiLfw7SiuMEp9NCGgSx7Oy8a7KMQ/exec';
// Same key as the San Miguel page, so one sign-in opens both.
const KEY = 'mytrips-token:' + location.pathname.replace(/index\.html$/, '') + 'san-miguel/';
const app = document.getElementById('app');

const store = {
  get() { try { return sessionStorage.getItem(KEY) || localStorage.getItem(KEY); } catch (e) { return this.mem; } },
  set(t, remember) { this.mem = t; try { (remember ? localStorage : sessionStorage).setItem(KEY, t); } catch (e) {} },
  clear() { this.mem = null; try { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); } catch (e) {} }
};

async function api(body) {
  const res = await fetch(API_URL, { method: 'POST', body: JSON.stringify(body) });
  return res.json();
}

// Sheet text is only ever inserted as text, never as HTML.
function el(tag, props, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat(Infinity).filter(Boolean));
  return n;
}
const show = (...kids) => app.replaceChildren(...kids.flat(Infinity).filter(Boolean));
const art = name => el('img', { src: 'art/' + (/^[a-z0-9-]+(\.(svg|jpg|png))$/.test(name) ? name : 'welcome.svg'), alt: '' });

function login(email, message) {
  const step2 = !!email;
  const note = el('p', { class: 'note', role: 'status' }, message || '');
  const input = step2
    ? el('input', { id: 'f', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, required: true })
    : el('input', { id: 'f', type: 'email', autocomplete: 'email', required: true });
  const remember = el('input', { type: 'checkbox' });
  const button = el('button', { type: 'submit' }, step2 ? 'Sign in' : 'Email me a code');
  show(el('form', { onsubmit: async e => {
    e.preventDefault();
    button.disabled = true;
    note.className = 'note';
    note.textContent = 'Please wait…';
    try {
      const r = step2
        ? await api({ action: 'verifyCode', email, code: input.value, remember: remember.checked })
        : await api({ action: 'requestCode', email: input.value });
      if (r.ok && !step2) return login(input.value, r.message);
      if (r.ok) { store.set(r.token, remember.checked); return load(); }
      note.textContent = r.error;
    } catch (err) {
      note.textContent = 'Could not reach the server.';
    }
    note.className = 'note error';
    button.disabled = false;
  } },
    !step2 && el('div', { class: 'hero' }, art('welcome.svg')),
    el('p', { class: 'lead' }, step2 ? 'Check your email.' : 'Your trips, day by day.'),
    el('label', { for: 'f' }, step2 ? '6-digit code' : 'Email'),
    input,
    step2 && el('label', { class: 'check' }, remember, 'Remember this device for 30 days'),
    button,
    note,
    step2 && el('button', { class: 'quiet', type: 'button', onclick: () => login() }, 'Use a different email or resend')
  ));
}

const day = s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const fmt = d => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });

function card(t) {
  const start = day(t.start), end = day(t.end) || start;
  const color = /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : '#65564d';
  let when = 'Dates to come', count = '';
  if (start) {
    when = fmt(start) + ' – ' + fmt(end) + ', ' + end.getFullYear();
    const left = Math.round((start - today()) / 86400000);
    if (left > 1) count = left + ' days to go';
    else if (left === 1) count = 'Tomorrow';
    else if (today() <= end) count = 'Happening now';
  }
  const days = count && el('p', { class: 'days' }, count);
  if (days) days.style.color = color;
  let open = el('p', { class: 'plan' }, 'Planning');
  if (/^[a-z0-9-]+$/.test(t.page)) {
    open = el('a', { class: 'btn', href: './' + t.page + '/' }, 'Open trip');
    open.style.background = color;
  } else if (end && end < today()) open = null;
  return el('article', { class: 'trip' }, art(t.picture), el('h2', {}, t.name), el('p', {}, when), days, open);
}

// "Save to your Home Screen" card. Shown after sign-in, on phones only, until dismissed.
const HIDE = 'vihara-home-card';
const ua = navigator.userAgent;
const isAndroid = /Android/.test(ua);
const isPhone = isAndroid || /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const onHomeScreen = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const canSave = () => isPhone && !onHomeScreen();
const dismissed = () => { try { return localStorage.getItem(HIDE) === '1'; } catch (e) { return false; } };

function icon(d) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', d);
  svg.append(p);
  return svg;
}
const SHARE = 'M12 15V3M8 7l4-4 4 4M7 10H5v11h14V10h-2';
const PLUS = 'M4 4h16v16H4zM12 8v8M8 12h8';
const DOTS = 'M12 5v.01M12 12v.01M12 19v.01';
const MENU = 'M4 7h16M4 12h16M4 17h10';
const DOWN = 'M5 9l7 7 7-7';
const CHECK = 'M5 12l5 5 9-10';
const CLOSE = 'M6 6l12 12M18 6L6 18';
const BACK = 'M15 5l-7 7 7 7';

function homeCard(close) {
  const step = (d, text) => el('li', {}, el('span', { class: 'ring' }, icon(d)), el('b', {}, text));
  const steps = isAndroid
    ? [step(DOTS, 'Press Menu at the top right'), step(PLUS, 'Press "Add to Home screen"'), step(CHECK, 'Press "Add" or "Install"')]
    : [step(MENU, 'Press Menu if no Share icon'), step(SHARE, 'Press Share in Navigation bar'), step(DOWN, 'Press "View More" in Share menu'), step(PLUS, 'Press "Add to Home Screen"')];
  const box = el('dialog', { class: 'save', tabindex: '-1', autofocus: true, 'aria-label': 'Save to your Home Screen', oncancel: close },
    el('button', { class: 'x', type: 'button', 'aria-label': 'Close', onclick: close }, icon(CLOSE)),
    el('div', { class: 'who' },
      el('img', { src: 'art/icon-192.png', alt: '' }),
      el('div', {}, el('h3', {}, 'Vihāra'), el('p', {}, 'Journeys at leisure'))),
    el('p', { class: 'why' }, 'This site works like an app. Add it to your Home Screen for easy access.'),
    el('ul', {}, steps),
    el('p', { class: 'small' }, 'It may ask for your code once more.'),
    el('button', { class: 'back', type: 'button', onclick: close }, icon(BACK), 'Back'));
  return box;
}

function render(trips, past, saveOpen = !dismissed()) {
  const isPast = t => { const end = day(t.end) || day(t.start); return !!end && end < today(); };
  const list = trips.filter(t => isPast(t) === past)
    .sort((a, b) => (past ? -1 : 1) * (a.start || '9999').localeCompare(b.start || '9999'));
  const tab = (label, value) => el('button', { type: 'button', 'aria-pressed': String(past === value), onclick: () => render(trips, value, saveOpen) }, label);
  const closeCard = () => { try { localStorage.setItem(HIDE, '1'); } catch (e) {} render(trips, past, false); };
  show(
    canSave() && saveOpen && homeCard(closeCard),
    el('nav', { class: 'tabs' }, tab('Upcoming', false), tab('Past travels', true)),
    list.length ? list.map(card) : el('p', { class: 'note' }, past ? 'No past travels yet.' : 'No upcoming trips yet.'),
    canSave() && !saveOpen && el('button', { class: 'quiet', type: 'button', onclick: () => { render(trips, past, true); } }, 'Save to Home Screen'),
    el('button', { class: 'quiet', type: 'button', onclick: signOut }, 'Sign out')
  );
  const box = app.querySelector('dialog');
  if (box) { box.showModal(); box.scrollTop = 0; }
}

async function load() {
  show(el('p', { class: 'note' }, 'Loading…'));
  try {
    const r = await api({ action: 'trips', token: store.get() });
    if (r.signedOut) { store.clear(); return login(); }
    if (!r.ok) throw new Error(r.error);
    render(r.trips, false);
  } catch (e) {
    show(el('p', { class: 'note error' }, 'Could not load your trips.'),
      el('button', { type: 'button', onclick: load }, 'Try again'),
      el('button', { class: 'quiet', type: 'button', onclick: signOut }, 'Sign out'));
  }
}

async function signOut() {
  const token = store.get();
  store.clear();
  login();
  try { await api({ action: 'logout', token }); } catch (e) {}
}

if (store.get()) load(); else login();
// Coming back with the phone's Back button: check the sign-in again.
addEventListener('pageshow', e => { if (e.persisted) { if (store.get()) load(); else login(); } });
