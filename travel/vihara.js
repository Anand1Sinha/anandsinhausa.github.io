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
const art = name => el('img', { src: 'art/' + (/^[a-z0-9-]+\.(svg|jpg|png)$/.test(name) ? name : 'welcome.svg'), alt: '' });

// Fixed drawings only; Sheet text never goes through innerHTML.
const ICONS = {"Flight": "<svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#65564d\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M21 3 3 10.5l7 3 3 7z\"/><path d=\"m10 13.5 4-4\"/></svg>", "Cab": "<svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#65564d\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 17v-5l2.5-5h13l2.5 5v5zM3 12h18M9 7l1-3h4l1 3\"/><circle cx=\"7\" cy=\"17\" r=\"2\" fill=\"#65564d\"/><circle cx=\"17\" cy=\"17\" r=\"2\" fill=\"#65564d\"/></svg>", "Hotel": "<svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#65564d\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 19V5M3 15h18v4M3 11h18v4M7 11V8h5v3\"/></svg>", "Dining": "<svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#65564d\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 2-4 6-3 11h3\"/></svg>", "Tour": "<svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#65564d\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14\"/></svg>", "Show": "<svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#65564d\" stroke-width=\"1.6\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM15 7v10\"/></svg>"};
const OUT = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 4h6v6M20 4l-9 9M19 14v6H4V5h6"/></svg>';
const PHONE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#65564d" stroke-width="1.7" stroke-linejoin="round"><path d="M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>';
const PARTNER = { Cab: 'Uber', Hotel: 'Marriott Bonvoy', Dining: 'OpenTable' };
function svg(markup, cls) { const s = el('span', cls ? { class: cls } : {}); s.innerHTML = markup || ''; return s; }

// Help button and bottom sheet.
const dim = el('div', { id: 'dim', hidden: true, onclick: () => closeSheet() });
const panel = el('div', { id: 'sheet', role: 'dialog', 'aria-modal': 'true', hidden: true });
const help = el('button', { class: 'help', type: 'button', 'aria-label': 'Help', hidden: true, onclick: () => helpSheet() });
help.innerHTML = PHONE;
document.body.append(help, dim, panel);
function closeSheet() { panel.hidden = dim.hidden = true; }
function openSheet(...kids) {
  panel.replaceChildren(el('button', { class: 'x', type: 'button', 'aria-label': 'Close', onclick: closeSheet }, '×'), ...kids.filter(Boolean));
  panel.hidden = dim.hidden = false;
}
let phone = '';
function helpSheet() {
  openSheet(el('h3', {}, 'Need a hand?'), el('p', {}, 'Call us about sign-in or your trip.'),
    el('a', { class: 'main call', href: 'tel:' + phone.replace(/[^+0-9]/g, '') }, 'Call'), el('p', {}, phone));
}

// Every screen change goes through here.
let screen = 0;
function view(...kids) { screen++; closeSheet(); show(...kids); scrollTo(0, 0); }
const backButton = () => el('button', { class: 'back', type: 'button', 'aria-label': 'Back', onclick: () => history.back() }, '‹');
const masthead = () => [el('h2', {}, 'Vihāra'), el('div', { class: 'tag' }, 'JOURNEYS AT LEISURE')];

function home() {
  view(el('section', { id: 'home' },
    el('img', { src: 'art/bridge.jpg', alt: 'A rope bridge leading to a small wooded island' }),
    el('h1', {}, 'Vihāra'), el('div', { class: 'tag' }, 'JOURNEYS AT LEISURE'),
    el('div', { class: 'act' },
      el('button', { class: 'main', type: 'button', onclick: () => { history.pushState(null, ''); login(); } }, 'Sign in'),
      el('button', { class: 'link', type: 'button', onclick: () => { history.pushState(null, ''); sample(); } }, 'See what’s inside'))));
}

function login(email, message) {
  const step2 = !!email;
  const note = el('p', { class: 'msg', role: 'status' }, message || '');
  const input = step2
    ? el('input', { id: 'f', class: 'field', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, required: true })
    : el('input', { id: 'f', class: 'field', type: 'email', autocomplete: 'email', required: true });
  const remember = el('input', { type: 'checkbox' });
  const button = el('button', { class: 'main', type: 'submit' }, step2 ? 'Sign in' : 'Email me a code');
  view(el('section', { class: 'screen' },
    el('button', { class: 'back', type: 'button', 'aria-label': 'Back', onclick: home }, '‹'),
    masthead(),
    el('form', { onsubmit: async e => {
      e.preventDefault();
      button.disabled = true;
      note.className = 'msg';
      note.textContent = 'Please wait…';
      try {
        const r = step2
          ? await api({ action: 'verifyCode', email, code: input.value, remember: remember.checked })
          : await api({ action: 'requestCode', email: input.value });
        if (r.ok && !step2) return login(input.value, r.message);
        if (r.ok) { store.set(r.token, remember.checked); try { localStorage.removeItem(HIDE); } catch (e) {} return load(); }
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
      step2 && el('button', { class: 'link', type: 'button', onclick: () => login() }, 'Use a different email or resend'))));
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
  const days = count && el('p', {}, el('b', {}, count));
  if (days) days.style.color = color;
  let open = el('span', { class: 'plan' }, 'Planning');
  if (/^[a-z0-9-]+$/.test(t.page)) {
    open = el('a', { class: 'main', href: './' + t.page + '/' }, 'Open trip');
    open.style.background = color;
  } else if (end && end < today()) open = null;
  return el('article', { class: 'card' }, art(t.picture), el('h3', {}, t.name), el('p', {}, when), days, open);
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

// One step's picture, popped up over the page. A tap anywhere closes it.
function stepPop(text, n) {
  const box = el('dialog', { class: 'steppop', 'aria-label': text },
    el('p', {}, text), el('img', { src: 'art/add-' + n + '.png', alt: '' }),
    el('button', { type: 'button' }, 'Close'));
  box.addEventListener('click', () => box.close());
  box.addEventListener('close', () => box.remove());
  document.body.append(box);
  box.showModal();
}
const stepRow = (text, n) => el('li', { class: 'pic' }, el('span', {}, n + '. ' + text),
  el('button', { class: 'plus', type: 'button', 'aria-label': 'Show picture for step ' + n, onclick: () => stepPop(text, n) }, '+'));

function homeCard(close) {
  const step = (d, text) => el('li', {}, el('span', { class: 'ring' }, icon(d)), el('b', {}, text));
  const steps = isAndroid
    ? [step(DOTS, 'Press Menu at the top right'), step(PLUS, 'Press "Add to Home screen"'), step(CHECK, 'Press "Add" or "Install"')]
    : ['Tap ≡ at the bottom. If you see the Share icon there, tap it and go to step 3.', 'Tap Share.', 'Tap View More.', 'Tap Add to Home Screen.', 'Tap Add.']
      .map((text, i) => stepRow(text, i + 1));
  const box = el('dialog', { class: 'save', tabindex: '-1', autofocus: true, 'aria-label': 'Save to your Home Screen', oncancel: close },
    el('button', { class: 'x', type: 'button', 'aria-label': 'Close', onclick: close }, icon(CLOSE)),
    el('div', { class: 'who' },
      el('img', { src: 'art/icon-192.png', alt: '' }),
      el('div', {}, el('h3', {}, 'Vihāra'), el('p', {}, 'Journeys at leisure'))),
    el('p', { class: 'why' }, 'This site works like an app. Add it to your Home Screen for easy access.'),
    el('ul', {}, steps),
    el('p', { class: 'small' }, 'It may ask for your code once more.'));
  return box;
}


function render(trips, past, saveOpen = !dismissed()) {
  const isPast = t => { const end = day(t.end) || day(t.start); return !!end && end < today(); };
  const list = trips.filter(t => isPast(t) === past)
    .sort((a, b) => (past ? -1 : 1) * (a.start || '9999').localeCompare(b.start || '9999'));
  const tab = (label, value) => el('button', { type: 'button', 'aria-pressed': String(past === value), onclick: () => render(trips, value, saveOpen) }, label);
  const closeCard = () => { try { localStorage.setItem(HIDE, '1'); } catch (e) {} render(trips, past, false); };
  view(
    canSave() && saveOpen && homeCard(closeCard),
    el('section', { class: 'screen' },
      masthead(),
      el('div', { class: 'tabs' }, tab('Upcoming', false), tab('Past travels', true)),
      list.length ? list.map(card) : el('p', { class: 'msg' }, past ? 'No past travels yet.' : 'No upcoming trips yet.'),
      canSave() && !saveOpen && el('button', { class: 'link', type: 'button', onclick: () => render(trips, past, true) }, 'Save to Home Screen'),
      el('button', { class: 'link', type: 'button', onclick: signOut }, 'Sign out'))
  );
  const box = app.querySelector('dialog');
  if (box) { box.showModal(); box.scrollTop = 0; }
}

async function load() {
  view(el('p', { class: 'screen msg' }, 'Loading…'));
  const mine = screen;
  try {
    const r = await api({ action: 'trips', token: store.get() });
    if (mine !== screen) return;
    if (r.signedOut) { store.clear(); return login(); }
    if (!r.ok) throw new Error(r.error);
    render(r.trips, false);
  } catch (e) {
    if (mine !== screen) return;
    view(el('section', { class: 'screen' },
      el('p', { class: 'msg error' }, 'Could not load your trips.'),
      el('button', { class: 'main', type: 'button', onclick: load }, 'Try again'),
      el('button', { class: 'link', type: 'button', onclick: signOut }, 'Sign out')));
  }
}

async function signOut() {
  const token = store.get();
  store.clear();
  home();
  try { await api({ action: 'logout', token }); } catch (e) {}
}

// ---- Sample trip. All its details and the help number come from the Sheet. ----
let sampleData, pending;
function getSample() {
  if (!pending) pending = api({ action: 'sample' }).then(r => {
    if (!r.ok || !r.days.length) throw new Error('no sample');
    sampleData = r;
    phone = /^\+?[0-9 ().-]{7,20}$/.test(r.phone) ? r.phone : '';
    help.hidden = !phone;
    return r;
  }).catch(e => { pending = null; throw e; });
  return pending;
}

let dayNo = 0, during = false, tipOn = true;
// The preview clock is Day 1 at 3:30 pm.
const mins = s => { const m = /(\d+):(\d\d)\s*([ap])/i.exec(s || ''); return m ? (m[1] % 12 + (m[3].toLowerCase() === 'p' ? 12 : 0)) * 60 + +m[2] : null; };
const isPast = s => during && dayNo === 0 && mins(s.time) !== null && mins(s.time) < 930;
function pill(s) {
  if (!s.status) return null;
  if (isPast(s)) return el('span', { class: 'st' }, s.type === 'Flight' ? 'Landed' : 'Done');
  return el('span', { class: s.status === 'To book' ? 'st open' : 'st' }, s.status);
}

async function sample() {
  view(backButton(), el('p', { class: 'screen msg' }, 'Loading…'));
  const mine = screen;
  try { await getSample(); }
  catch (e) {
    if (mine === screen) view(backButton(), el('p', { class: 'screen msg' }, 'The sample is not available right now.'));
    return;
  }
  if (mine !== screen) return;   // the person has already gone back
  dayNo = 0; during = false; tipOn = true;
  drawTrip();
}

function drawTrip() {
  const days = sampleData.days, d = days[dayNo];
  const go = n => () => { dayNo += n; tipOn = false; drawTrip(); };
  view(el('section', { id: 'trip' },
    el('img', { src: 'art/band.jpg', alt: '' }),
    backButton(),
    el('h2', {}, sampleData.name),
    el('div', { class: 'sub' }, 'Sample trip · Day ' + (dayNo + 1) + ' · ' + d.title),
    el('button', { id: 'when', type: 'button', onclick: () => { during = !during; dayNo = 0; tipOn = false; drawTrip(); } }, during ? 'Back to before the trip' : 'Preview: during the trip'),
    tipOn && el('div', { id: 'tip' }, el('span', {}, 'Tap any step to see its time and details.'),
      el('button', { type: 'button', onclick: () => { tipOn = false; drawTrip(); } }, 'Got it')),
    el('div', { id: 'line' }, d.steps.map(s => el('button', { class: isPast(s) ? 'step past' : 'step', type: 'button', onclick: () => stepSheet(s) },
      svg(ICONS[s.type], 'ic'),
      el('span', { class: 'tx' }, el('b', {}, s.title), el('small', {}, isPast(s) ? s.line.replace('Lands', 'Landed') : s.line)),
      pill(s)))),
    el('div', { class: 'dock' },
      el('button', { type: 'button', onclick: go(-1), hidden: !dayNo }, '‹ Day ' + dayNo),
      el('span'),
      el('button', { type: 'button', onclick: go(1), hidden: dayNo === days.length - 1 }, 'Day ' + (dayNo + 2) + ' ›'))));
}

function stepSheet(s) {
  if (tipOn) { tipOn = false; drawTrip(); }
  const rows = (s.details.length ? s.details : [[s.line, s.time]]).concat(s.price ? [['Price', s.price]] : []);
  const names = s.links.length ? s.links : PARTNER[s.type] && !(s.type === 'Dining' && !s.status) ? [PARTNER[s.type]] : [];
  openSheet(
    el('div', { class: 'hd' }, el('h3', {}, s.title), pill(s)),
    el('dl', {}, rows.map(r => [el('dt', {}, r[0]), el('dd', {}, r[1])])),
    s.note && el('p', { class: 'note' }, s.note),
    names.length > 0 && el('div', { class: 'links' }, names.map(n => el('span', { 'aria-disabled': 'true' }, svg(ICONS[s.type]), ' ' + n + ' ', svg(OUT)))),
    s.status === 'To book' && !isPast(s) && el('button', { class: 'main', type: 'button', onclick: () => { s.status = 'Booked'; closeSheet(); drawTrip(); } }, 'Mark as booked'));
}

addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
addEventListener('popstate', () => { if (!store.get()) home(); });
getSample().catch(() => {});
if (store.get()) load(); else home();
// Coming back with the phone's Back button: check the sign-in again.
addEventListener('pageshow', e => { if (e.persisted) { if (store.get()) load(); else home(); } });
