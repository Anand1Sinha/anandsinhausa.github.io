'use strict';
// The only setting: your Apps Script web app URL (ends in /exec).
const API_URL = 'https://script.google.com/macros/s/AKfycbxdvN7KHuFMpv_RncyyaNgmqpv1baFzETKZfeX5IW7Q59ZIzhesFxBoJUfFsSDrCkCuKw/exec';

const app = document.getElementById('app');
const KEY = 'mytrips-token:' + location.pathname.replace(/index\.html$/, '');
let trip = null;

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
  n.append(...kids.flat(Infinity).filter(x => x || x === 0));
  return n;
}
const show = (...kids) => app.replaceChildren(...kids.flat(Infinity).filter(Boolean));

function login(email, message) {
  const step2 = !!email;
  const note = el('p', { class: 'muted', role: 'status' }, message || '');
  const input = step2
    ? el('input', { id: 'f', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, required: true })
    : el('input', { id: 'f', type: 'email', autocomplete: 'email', required: true });
  const remember = el('input', { type: 'checkbox' });
  const button = el('button', { class: 'primary', type: 'submit' }, step2 ? 'Sign in' : 'Email me a code');
  const form = el('form', { class: 'card login', onsubmit: async e => {
    e.preventDefault();
    button.disabled = true;
    note.className = 'muted';
    note.textContent = 'Please wait…';
    try {
      if (!step2) {
        const r = await api({ action: 'requestCode', email: input.value });
        if (r.ok) return login(input.value, r.message);
        note.textContent = r.error;
      } else {
        const r = await api({ action: 'verifyCode', email, code: input.value, remember: remember.checked });
        if (r.ok) { store.set(r.token, remember.checked); return load(); }
        note.textContent = r.error;
      }
      note.className = 'error';
    } catch (err) {
      note.className = 'error';
      note.textContent = 'Could not reach the server.';
    }
    button.disabled = false;
  } },
    el('h1', {}, 'My Trips'),
    el('p', { class: 'muted' }, step2 ? 'Enter the 6-digit code.' : 'Sign in with your registered email.'),
    el('label', { for: 'f' }, step2 ? 'Code' : 'Email'),
    input,
    step2 && el('label', { class: 'check' }, remember, 'Remember this device for 30 days'),
    button,
    note,
    step2 && el('button', { class: 'link', type: 'button', onclick: () => login() }, 'Use a different email or resend')
  );
  show(form);
  input.focus();
}

async function load() {
  show(el('p', { class: 'muted' }, 'Loading…'));
  try {
    const r = await api({ action: 'trip', token: store.get() });
    if (r.signedOut) { store.clear(); return login(); }
    if (!r.ok) throw new Error(r.error);
    trip = r;
    document.title = r.name;
    render();
  } catch (e) {
    show(el('p', { class: 'error' }, 'Could not load your trip.'), el('button', { onclick: load }, 'Try again'));
  }
}

async function signOut() {
  const token = store.get();
  store.clear();
  trip = null;
  login();
  try { await api({ action: 'logout', token }); } catch (e) {}
}

const ext = (label, href) => el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, label);
const maps = (to, from) => 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(to) +
  (from ? '&origin=' + encodeURIComponent(from) : '');

const all = () => trip.days.flatMap(d => d.items.map(i => ({ d, i })));
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

// One accordion row. Rows sharing a group close each other.
function fold(group, level, head, body) {
  return el('details', { class: 'fold ' + level, name: group },
    el('summary', {}, head),
    el('div', { class: 'body' }, body));
}

const line = (lead, title, extra) => [
  el('span', { class: 'lead' }, lead),
  el('span', { class: 'title' }, title),
  extra
];

const flag = item => item.pending
  ? el('span', { class: 'badge warn' }, 'To book')
  : item.category ? el('span', { class: 'badge' }, 'Booked') : null;

// Deepest level: one activity.
function activity(group, item, lead) {
  return fold(group, 'leaf' + (item.category ? '' : ' event'), line(lead || item.time, item.title, flag(item)), [
    lead && item.time && el('p', { class: 'muted' }, item.time),
    item.status && el('p', { class: 'muted' }, item.status, item.cost && ' · ' + item.cost),
    item.notes && el('p', {}, item.notes),
    el('div', { class: 'actions' },
      item.to && ext('Directions', maps(item.to, item.from)),
      item.link && ext(item.link.label, item.link.url),
      item.phone && el('a', { href: 'tel:' + item.phone.replace(/[^+\d]/g, '') }, 'Call'))
  ]);
}

function dayRow(d, n) {
  const open = d.items.filter(i => i.pending).length;
  return fold('days', 'day',
    line(d.label, d.title || d.label, open ? el('span', { class: 'badge warn' }, open + ' to book') : null),
    [
      d.subtitle && el('p', { class: 'muted' }, d.subtitle),
      [0, 1].map(h => {
        const items = d.items.filter(i => i.half === h);
        return items.length ? [el('div', { class: 'half' }, trip.halves[h]), items.map(i => activity('day' + n, i))] : [];
      })
    ]);
}

function daysAway() {
  const m = /([A-Za-z]+)\s+(\d{1,2}).*?(\d{4})/.exec(trip.dates);
  const start = m && new Date(m[1] + ' ' + m[2] + ', ' + m[3]);
  const n = start ? Math.ceil((start - new Date()) / 86400000) : 0;
  return n > 0 ? plural(n, 'day') + ' to go' : '';
}

function section(title, summary, body) {
  return fold('more', 'section', line('', title, el('span', { class: 'muted' }, summary)), body);
}

function render() {
  const list = all();
  const pending = list.filter(x => x.i.pending);
  const flights = list.filter(x => /^flight$/i.test(x.i.category));
  const paid = list.filter(x => x.i.cost && !/^\$?0(\.00)?$/.test(x.i.cost));
  const rows = (group, xs) => xs.map(x => activity(group, x.i, x.d.label));

  show(
    el('header', {},
      el('div', {}, el('h1', {}, trip.name), el('p', { class: 'muted' }, trip.route)),
      el('button', { onclick: signOut }, 'Sign out')),

    el('div', { class: 'card hero' },
      el('div', { class: 'title' }, trip.dates),
      el('div', { class: 'muted' }, daysAway()),
      el('div', { class: 'stats' },
        el('div', {}, el('strong', {}, trip.days.length), 'days'),
        el('div', {}, el('strong', {}, flights.filter(x => !x.i.pending).length + '/' + flights.length), 'flights booked'),
        el('div', { class: pending.length ? 'due' : '' }, el('strong', {}, pending.length), 'to book'))),

    el('h2', {}, 'Your days'),
    trip.days.map(dayRow),

    el('h2', {}, 'More'),
    pending.length ? section('To book', plural(pending.length, 'item'), rows('pending', pending)) : null,
    flights.length ? section('Flights', plural(flights.length, 'flight'), rows('flights', flights)) : null,
    section('Stays', trip.hotelOptions.length ? plural(trip.hotelOptions.length, 'option') : '', [
      trip.stays.map(s => el('div', { class: 'stay' },
        el('div', { class: 'title' }, s.hotel),
        el('div', { class: 'muted' }, s.dates, s.address && ' · ' + s.address),
        el('div', { class: 'actions' }, s.address && ext('Directions', maps(s.address)), s.link && ext('Reservation', s.link.url)))),
      trip.hotelOptions.map(i => activity('hotels', { ...i, time: '' }, ' '))
    ]),
    trip.total != null ? section('Costs', trip.total,
      paid.length ? rows('costs', paid) : el('p', { class: 'muted' }, 'No costs entered yet.')) : null,
    trip.notice ? section('Trip notice', '', el('p', {}, trip.notice)) : null
  );
}

store.get() ? load() : login();
