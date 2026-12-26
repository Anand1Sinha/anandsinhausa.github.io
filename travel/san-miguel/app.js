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

const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
const TIME_ZONE = 'America/Mexico_City'; // used by "Add to calendar"
const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
let tab = 'Home';
let homeY = 0;
const opened = new Set(); // accordions left open, so Back returns to the same view

const entries = () => trip.days.flatMap(d => d.items.map(i => ({ d, i })));

// Which tab a row belongs to. Typing Flight, Hotel, Tour or Transport in the category column overrides the guess.
function kind(i) {
  const c = i.category.toLowerCase();
  if (c === 'flight') return 'Flights';
  if (c === 'hotel') return 'Hotels';
  if (c === 'tour') return 'Tours';
  if (c === 'transport') return 'Transport';
  if (/check.?(in|out)/i.test(i.title)) return 'Hotels';
  if (/transfer|travel to|return to|shuttle|taxi|driver/i.test(i.title)) return 'Transport';
  if (/proposed|optional/i.test(i.status) || /\btour\b|excursion|museum|sightsee/i.test(i.title)) return 'Tours';
  return '';
}

// First day of the trip, read from text such as "APRIL 27–MAY 2, 2027".
function tripStart() {
  const m = /([A-Za-z]+)\s+(\d{1,2})/.exec(trip.dates), y = /\d{4}/.exec(trip.dates);
  const month = m ? MONTHS.indexOf(m[1].toLowerCase()) : -1;
  return month >= 0 && y ? new Date(+y[0], month, +m[2]) : null;
}
function dateOf(d) {
  const start = tripStart(), m = /\d+/.exec(d.label);
  if (!start || !m) return null;
  return new Date(start.getFullYear(), start.getMonth() + (+m[0] < start.getDate() ? 1 : 0), +m[0]);
}
const longDate = d => {
  const date = dateOf(d);
  return date ? date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : d.label;
};
function daysAway() {
  const start = tripStart();
  const n = start ? Math.ceil((start - new Date()) / 86400000) : 0;
  return n > 0 ? plural(n, 'day') + ' to go' : '';
}

// "11:30 AM–1:30 PM" or "7:00–11:00 PM" to start and end minutes.
function times(text) {
  const found = [...String(text).matchAll(/(\d{1,2})(?::(\d{2}))?\s*([AP]M)?/gi)].slice(0, 2);
  if (!found.length || !found.some(x => x[3])) return null;
  const last = found[found.length - 1][3];
  const mins = x => (+x[1] % 12 + (/pm/i.test(x[3] || last) ? 12 : 0)) * 60 + +(x[2] || 0);
  const start = mins(found[0]);
  let end = found[1] ? mins(found[1]) : start + 60;
  if (end <= start) end += 1440;
  return [start, end];
}

function addToCalendar(d, item) {
  const date = dateOf(d), t = times(item.time);
  const stamp = mins => {
    const x = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 0, mins));
    return x.toISOString().replace(/[-:]/g, '').slice(0, 15);
  };
  const esc = s => String(s || '').replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//My Trips//EN', 'BEGIN:VEVENT',
    'UID:' + stamp(t[0]) + '-' + item.title.replace(/\W/g, '') + '@mytrips',
    'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d{3}/g, ''),
    'DTSTART;TZID=' + TIME_ZONE + ':' + stamp(t[0]),
    'DTEND;TZID=' + TIME_ZONE + ':' + stamp(t[1]),
    'SUMMARY:' + esc(item.title), 'LOCATION:' + esc(item.to), 'DESCRIPTION:' + esc(item.notes),
    'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const a = el('a', { href: url, download: 'event.ics' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

const ICONS = {
  pin: 'M12 21s7-6.2 7-11.5a7 7 0 1 0-14 0C5 14.8 12 21 12 21ZM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  hanger: 'M12 9V8a2 2 0 1 0-2-2M12 9l9 7.5c.8.7.3 1.5-.7 1.5H3.7c-1 0-1.5-.8-.7-1.5L12 9Z',
  cal: 'M5 6h14v14H5ZM5 10h14M9 3v5M15 3v5',
  nav: 'M20 4 4 11l7 2 2 7Z'
};
function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}
const row = (name, text) => el('p', { class: 'iconrow' }, icon(name), el('span', {}, text));

// Tap the heading to open or close. The Close button at the bottom does the same.
function acc(id, level, head, body) {
  const box = el('details', { class: 'acc ' + level, id, open: opened.has(id) },
    el('summary', {}, head),
    el('div', { class: 'body' }, body,
      el('button', { class: 'close', type: 'button', onclick: () => {
        box.open = false;
        box.querySelector('summary').scrollIntoView({ block: 'nearest' });
      } }, 'Close')));
  box.addEventListener('toggle', () => { if (box.open) opened.add(id); else opened.delete(id); });
  return box;
}

// One activity, closed until tapped.
function card(d, item, id, lead) {
  const dress = /Dress(?: code)?:\s*([^.]+\.?)/i.exec(item.notes);
  const about = dress ? item.notes.replace(dress[0], '').trim() : item.notes;
  return acc(id, 'item', [
    el('span', { class: 'lead' }, lead || item.time),
    el('strong', {}, item.title),
    item.pending && el('span', { class: 'pill due' }, 'To book')
  ], [
    el('div', {}, lead && item.time && el('span', { class: 'pill' }, item.time),
      !item.pending && item.status && el('span', { class: 'pill' }, item.status)),
    item.to && row('pin', item.to),
    dress && row('hanger', 'Dress code: ' + dress[1]),
    about && el('p', { class: 'about' }, about),
    item.cost && el('p', { class: 'muted' }, item.cost),
    el('div', { class: 'actions' },
      item.category.toLowerCase() !== 'flight' && dateOf(d) && times(item.time) &&
        el('button', { type: 'button', onclick: () => addToCalendar(d, item) }, icon('cal'), 'Add to calendar'),
      item.to && el('a', { href: maps(item.to, item.from), target: '_blank', rel: 'noopener noreferrer' }, icon('nav'), 'Directions'),
      item.link && ext(item.link.label, item.link.url),
      item.phone && el('a', { href: 'tel:' + item.phone.replace(/[^+\d]/g, '') }, 'Call'))
  ]);
}

const cards = name => {
  const list = entries().filter(x => kind(x.i) === name).map((x, n) => card(x.d, x.i, name + n, x.d.label));
  return list.length ? list : el('p', { class: 'muted center' }, 'Nothing here yet.');
};

function closeAll() {
  opened.clear();
  app.querySelectorAll('details').forEach(x => { x.open = false; });
  window.scrollTo(0, 0);
}

const VIEWS = {
  Home() {
    const pending = entries().filter(x => x.i.pending);
    return [
      el('div', { class: 'welcome' },
        el('h1', {}, trip.name),
        el('p', {}, [trip.dates.split('/')[0].trim(), daysAway()].filter(Boolean).join(' · ')),
        el('p', { class: 'muted' }, trip.route)),
      el('div', { class: 'bar' },
        el('h2', {}, 'At a glance'),
        el('button', { type: 'button', onclick: closeAll }, 'Close all')),
      trip.days.map((d, n) => acc('day' + n, 'day', [
        el('span', { class: 'lead' }, d.label),
        el('span', { class: 'what' }, el('strong', {}, d.title), el('span', { class: 'muted' }, d.subtitle))
      ], d.items.map((i, k) => card(d, i, 'day' + n + '-' + k)))),
      pending.length ? acc('pending', 'day',
        el('span', { class: 'what' }, el('strong', {}, 'Still to book (' + pending.length + ')')),
        pending.map((x, n) => card(x.d, x.i, 'pending' + n, x.d.label))) : null,
      trip.notice ? acc('notice', 'day',
        el('span', { class: 'what' }, el('strong', {}, 'Trip notice')), el('p', {}, trip.notice)) : null,
      trip.total != null ? el('p', { class: 'muted center' }, 'Trip cost so far: ' + trip.total) : null
    ];
  },
  Flights: () => cards('Flights'),
  Hotels: () => [
    trip.stays.map((s, n) => acc('stay' + n, 'item',
      [el('span', { class: 'lead' }, s.dates), el('strong', {}, s.hotel)],
      [s.address && row('pin', s.address),
        el('div', { class: 'actions' }, s.address && ext('Directions', maps(s.address)), s.link && ext('Reservation', s.link.url))])),
    entries().filter(x => kind(x.i) === 'Hotels').map((x, n) => card(x.d, x.i, 'Hotels' + n, x.d.label)),
    trip.hotelOptions.length ? [el('h2', {}, 'Options considered'),
      trip.hotelOptions.map((i, n) => card({ label: '' }, { ...i, time: '' }, 'option' + n))] : null
  ],
  Tours: () => cards('Tours'),
  Transport: () => cards('Transport')
};

function draw() {
  const nav = el('nav', {},
    Object.keys(VIEWS).map(name => el('button', { type: 'button', 'aria-current': name === tab ? 'page' : null, onclick: () => go(name) }, name)),
    el('button', { type: 'button', onclick: () => { tab = 'Home'; opened.clear(); signOut(); } }, 'Sign out'));
  show(nav,
    el('div', { class: 'view' },
      tab !== 'Home' && el('button', { class: 'back', type: 'button', onclick: () => history.back() }, '‹ Back to overview'),
      VIEWS[tab]()));
  const current = nav.querySelector('[aria-current]');
  if (current) nav.scrollLeft = current.offsetLeft - 40;
}

// Home is the anchor. Each other page is one step away, so the phone's back swipe also returns here.
function go(name) {
  if (name === 'Home') { if (tab !== 'Home') history.back(); return; }
  if (tab === 'Home') { homeY = window.scrollY; history.pushState({ tab: name }, ''); }
  else history.replaceState({ tab: name }, '');
  tab = name;
  draw();
  window.scrollTo(0, 0);
}

window.addEventListener('popstate', e => {
  if (!trip) return;
  tab = e.state && VIEWS[e.state.tab] ? e.state.tab : 'Home';
  draw();
  window.scrollTo(0, tab === 'Home' ? homeY : 0);
});

function render() {
  history.scrollRestoration = 'manual';
  history.replaceState(null, '');
  tab = 'Home';
  draw();
}

store.get() ? load() : login();
