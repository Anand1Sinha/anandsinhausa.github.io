'use strict';
// Shared by every trip page. A trip with its own backend sets data-api on its <main id="app">.
const API_URL = document.getElementById('app').dataset.api ||
  'https://script.google.com/macros/s/AKfycbxFOfgxu2US00BT3ielBEmE8vdsWrFppm6IzjAZAgIiLfw7SiuMEp9NCGgSx7Oy8a7KMQ/exec';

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
    el('h1', {}, 'Our trip'),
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
    conf = r.settings || {};
    trip = inUsd(r);
    if (typeof r.total === 'number') trip.total = Math.round(r.total);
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
let conf = {}; // trip settings, sent by the server after sign-in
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
  if (/\btour\b|excursion|museum|sightsee/i.test(i.title)) return 'Tours';
  return '';
}

// First day of the trip, read from text such as "JUNE 10–12, 2027".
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

function eventTimes(d, item) {
  const date = dateOf(d);
  return times(item.time).map(mins => {
    const x = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 0, mins + conf.utcOffset));
    return x.toISOString().replace(/[-:]|\.\d{3}/g, '');
  });
}

// Only title, time and place go into the Google link; notes stay out of the web address.
function googleCalendar(d, item) {
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
    action: 'TEMPLATE', text: item.title, dates: eventTimes(d, item).join('/'), location: item.to || '' });
}

// A calendar file, which Outlook and Apple Calendar open.
function addToCalendar(d, item) {
  const [start, end] = eventTimes(d, item);
  const esc = s => String(s || '').replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//My Trips//EN', 'BEGIN:VEVENT',
    'UID:' + start + '-' + item.title.replace(/\W/g, '') + '@mytrips',
    'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d{3}/g, ''),
    'DTSTART:' + start, 'DTEND:' + end,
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
  nav: 'M20 4 4 11l7 2 2 7Z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3 2'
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

// Every amount on the site is shown in whole US dollars, whatever the Sheet holds.
const dollars = x => '$' + Math.round(x).toLocaleString('en-US');
const num = s => +String(s).replace(/,/g, '');
const usd = text => {
  let s = String(text || '');
  const cur = /^[A-Z]{3}$/.test(conf.currency) && conf.currency !== 'USD' && conf.perUsd > 0 ? conf.currency : '';
  if (cur) {
    const re = x => new RegExp(x.replace(/CUR/g, cur), 'g');
    s = s
      // "CUR 1,000 (~$50)" already carries its dollar figure.
      .replace(re('CUR\\s?[\\d,]+(?:\\.\\d+)?([^();]{0,30}?)\\s*\\(~(\\$[\\d,.]+)\\)'), '$2$1')
      .replace(re('CUR\\s?[\\d,]+(?:\\.\\d+)?([^();]{0,30}?)\\s*\\(~(\\$[\\d,.]+);\\s*'), '$2$1 (')
      // Any other local amount is converted.
      .replace(re('(?:CUR\\s?(\\d[\\d,]*(?:\\.\\d+)?)|(\\d[\\d,]*(?:\\.\\d+)?)\\s?CUR\\b)'), (m, a, b) => dollars(num(a || b) / conf.perUsd));
  }
  // No cents.
  return s.replace(/\$(\d[\d,]*\.\d+)/g, (m, a) => dollars(num(a)));
};

// Cleans all text from the server once, so no screen or calendar file can miss it.
function inUsd(v) {
  if (typeof v === 'string') return /^https?:\/\//i.test(v) ? v : usd(v);
  if (Array.isArray(v)) return v.map(inUsd);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, inUsd(x)]));
  return v;
}

// Hotels come from the "Hotel compare" tab: labels in column A, one hotel per column.
function hotelData() {
  let nights = 0;
  const rows = (trip.compare || []).map(r => [r[0].replace(/^(Total|Refundable), (\d+) nights? \(USD\)/i, (m, what, n) => { nights = +n; return what + ', stay (USD)'; }), ...r.slice(1)]);
  if (rows.length < 2) return null;
  const notes = rows.filter(r => r[0].trim() === 'Note').map(r => r[1]).filter(Boolean);
  const data = rows.slice(1).filter(r => r[0].trim() !== 'Note');
  const hotels = rows[0].slice(1).map((name, n) => {
    const facts = new Map(data.map(r => [r[0].trim(), r[n + 1] || '']));
    return { name, get: label => facts.get(label) || '' };
  }).filter(h => h.name);
  // Cheapest available first; sold out or unpriced last.
  const price = h => {
    const x = parseFloat(h.get('Avg per night (USD)').replace(/[^\d.]/g, ''));
    return /sold out/i.test(h.get('Status')) || !x ? Infinity : x;
  };
  hotels.sort((a, b) => (price(a) > price(b)) - (price(a) < price(b)));
  return { hotels, nights, labels: data.map(r => r[0].trim()), checked: rows[0][0].replace(/^Feature\s*/i, ''), notes };
}

const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\bhotel\b/g, '').trim();
const SHORT = { 'Avg per night (USD)': 'Per night', 'Total, stay (USD)': 'Total stay', 'Google rating': 'Google',
  'Room quoted': 'Room', 'Opened / renovated': 'Opened', 'Number of rooms': 'Rooms', 'Air conditioning': 'AC', '24-hour front desk': '24-hr desk',
  Cancellation: 'Cancel', 'Refundable, stay (USD)': 'Refundable', 'Biggest concern': 'Concern', 'Room size': 'Size (sq ft)', 'Taxes included': 'taxes included' };

// Splits a cell into a main value and a smaller second line.
function parts(label, v) {
  let m;
  if (label === 'Room size') v = v.replace(/ sq ft/i, '');
  if (/^not available$/i.test(v)) return ['–', ''];
  if (/^not confirmed/i.test(v)) return ['Unknown', v.split('; ')[1] || ''];
  if ((m = /^([^;]+) pending$/i.exec(v))) return ['Pending', m[1]];
  if ((m = /^Free ((?:through|before) .+)$/i.exec(v))) return ['Free', m[1]];
  if (/USD/.test(label) && (m = /\$([\d,.]+)/.exec(v))) return ['$' + Math.round(+m[1].replace(/,/g, '')).toLocaleString('en-US') + (/\*/.test(v) ? '*' : ''), ''];
  if ((m = /^([\d.]+\/\d+) \(([\d,]+), ([^)]+)\)$/.exec(v))) return [m[1], m[3] + ' · ' + m[2]];
  if ((m = /^(.*?)\s*\bAbout (.+)$/i.exec(v))) return ['~' + m[2].split(' (')[0], [m[1], (/\((.+)\)/.exec(m[2]) || [])[1]].filter(Boolean).join(' · ')];
  if ((m = /^(.*) (non-refundable)$/i.exec(v))) return ['Non-refundable', m[1]];
  if ((m = /^Terms (.+)$/i.exec(v))) return [m[1][0].toUpperCase() + m[1].slice(1), ''];
  if ((m = /^(.+?)(?: · | \(|; |, | (?=for ))(.+?)\)?$/.exec(v))) return [m[1], m[2].replace(/\) \(/g, ' · ').replace(' (', ' · ')];
  return [v, ''];
}

// How good a value is: higher wins. null means the row has no "best".
function rank(label, v) {
  const nums = (v.match(/\d[\d,]*(?:\.\d+)?/g) || []).map(x => +x.replace(/,/g, ''));
  if (/USD/.test(label)) return nums.length ? -nums[0] : null;
  if (/^To /.test(label)) return /on site/i.test(v) ? 0 : nums.length ? -nums[0] : null;
  if (/^(Guest score|Cleanliness|Comfort|Location)$/.test(label)) return /\/10/.test(v) ? nums[0] : null; // 5-point scores are not comparable
  if (label === 'Google rating' || label === 'Tripadvisor') return nums.length ? nums[0] : null;
  if (label === 'Room size') return nums.length ? Math.max(...nums) : null;
  if (label === 'Opened / renovated') return nums.length ? Math.max(...nums.filter(n => n > 1900)) : null;
  if (label === 'Elevator') return /^yes/i.test(v) ? 1 : 0;
  if (label === 'Breakfast') return /^included/i.test(v) ? 1 : 0;
  if (label === 'Cancellation') return /^free/i.test(v) ? 1 : 0;
  return null;
}

// Only what helps choose, most important first.
const DECIDE = ['Avg per night (USD)', 'Total, stay (USD)', 'Price from', 'Cancellation', 'Breakfast',
  'Biggest concern', 'Guest score', 'Google rating', 'Tripadvisor',
  'Elevator', 'Air conditioning', 'Room size', 'Opened / renovated'];

// A hotel with a "Refundable terms" cell gets a one-button rate toggle in the table.
// Flexible shows first; tapping the button switches that hotel to its no-refund rate.
const firmFor = new Set();
function atRate(h) {
  if (firmFor.has(h.name) || !h.get('Refundable terms')) return h;
  const total = h.get('Refundable, stay (USD)');
  const night = dollars(parseFloat(total.replace(/[^\d.]/g, '')) / (hotelData().nights || 1)) + (/\*/.test(total) ? '*' : '');
  const swap = { 'Avg per night (USD)': night, 'Total, stay (USD)': total, Cancellation: h.get('Refundable cancel'),
    'Price from': h.get('Refundable price from'), 'Booking link': h.get('Refundable booking link') };
  if (h.get('Refundable breakfast')) swap.Breakfast = h.get('Refundable breakfast');
  return { name: h.name, get: label => swap[label] || h.get(label) };
}

function rateToggle(h) {
  const flex = !firmFor.has(h.name);
  return el('button', { class: 'rate', type: 'button', 'aria-label': h.name + ' rate: ' + (flex ? 'Flexible' : 'No refund') + '. Tap to switch.', onclick: () => {
    if (flex) firmFor.add(h.name); else firmFor.delete(h.name);
    const y = window.scrollY;
    draw();
    window.scrollTo(0, y);
  } }, (flex ? 'Flexible' : 'No refund') + ' ⇄');
}

// On Hotels the heading is slimmer, and the hotel names and rate buttons stay frozen under the menu.
const compact = () => tab === 'Hotels' && !!hotelData();

function hotelCorner() {
  return el('td', { class: 'corner' },
    el('button', { type: 'button', 'aria-label': 'Back to overview', onclick: () => history.back() }, '‹ Back'));
}

// The first button opens the site that the price on screen came from.
function linkRow(hotels) {
  const seller = url => /expedia\./i.test(url) ? 'Expedia' : /marriott\./i.test(url) ? 'Marriott' : /booking\.com/i.test(url) ? 'Booking' : 'Hotel';
  return el('tr', {}, el('th', { scope: 'row' }, 'Links'), hotels.map(h => {
    const match = trip.hotelOptions.find(i => plain(i.title).includes(plain(h.name)));
    const phone = match && match.phone ? match.phone.replace(/[^+\d]/g, '') : '';
    const book = h.get('Booking link'), site = h.get('Website');
    const booking = /^https:\/\//i.test(book) && ext('Book: ' + seller(book), book);
    if (booking) booking.className = 'book';
    return el('td', { class: 'links' },
      booking,
      phone && ext('WhatsApp', 'https://wa.me/' + phone.replace('+', '')),
      phone && el('a', { href: 'tel:' + phone }, 'Call'),
      match && match.to && ext('Directions', maps(match.to)),
      /^https:\/\//i.test(site) && ext('Website', site));
  }));
}

// Bookable hotels side by side, best value in each row in green.
// The "Distance from events" row stays open or closed through redraws.
let distOpen = false;

// Which hotels are side by side: two to four, remembered on this device.
const MOST = 4, FEWEST = 2;
let picks = null;

function chosen(all) {
  let saved = picks;
  try { saved = saved || JSON.parse(localStorage.getItem(KEY + ':compare')); } catch (e) {}
  const names = all.map(h => h.name);
  const kept = Array.isArray(saved) ? names.filter(n => saved.includes(n)).slice(0, MOST) : [];
  return kept.length >= Math.min(FEWEST, names.length) ? kept : names.slice(0, MOST);
}

function picker(all, on) {
  if (all.length <= FEWEST) return null;
  const note = el('p', { class: 'picknote', role: 'status' });
  const chip = h => {
    const has = on.includes(h.name);
    return el('button', { type: 'button', 'aria-pressed': String(has), onclick: () => {
      if (has && on.length <= FEWEST) { note.textContent = 'Keep at least two hotels.'; return; }
      if (!has && on.length >= MOST) { note.textContent = 'Four at most. Remove one first.'; return; }
      picks = has ? on.filter(n => n !== h.name) : [...on, h.name];
      try { localStorage.setItem(KEY + ':compare', JSON.stringify(picks)); } catch (e) {}
      const y = window.scrollY;
      draw();
      window.scrollTo(0, y);
    } }, (has ? '✓ ' : '+ ') + h.name);
  };
  return el('div', { class: 'picker' }, el('div', {}, all.map(chip)), note);
}

function compareBox(data) {
  const bookable = data.hotels.filter(h => !/sold out/i.test(h.get('Status')));
  const on = chosen(bookable);
  const hotels = bookable.filter(h => on.includes(h.name)).map(atRate);
  const labels = DECIDE.filter(l => !/^To /.test(l) && data.labels.includes(l));
  const all = events(data);
  const name = l => SHORT[l] || (/^To /.test(l) ? 'To ' + l.slice(3).split(',')[0] : l);
  const row = l => {
    const ranks = hotels.map(h => rank(l, h.get(l)));
    const real = ranks.filter(x => x !== null);
    const best = real.length > 1 && real.some(x => x !== real[0]) ? Math.max(...real) : null;
    return el('tr', {}, el('th', { scope: 'row' }, name(l), /USD/.test(l) && el('small', {}, 'per room')), hotels.map((h, n) => {
      const [main, small] = parts(l, h.get(l));
      return el('td', { class: best !== null && ranks[n] === best ? 'best' : null }, el('b', {}, main), small && el('small', {}, small));
    }));
  };
  // Four compact rows, one per event, shown under the +/- row.
  const far = all.map(e => {
    const tr = row(e.label);
    tr.className = 'far';
    tr.firstChild.textContent = e.name;
    tr.hidden = !distOpen;
    return tr;
  });
  const sign = () => (distOpen ? '−' : '+') + ' Distance from events';
  const head = far.length ? el('tr', { class: 'dist' }, el('th', { colspan: String(hotels.length + 1) },
    el('button', { type: 'button', 'aria-expanded': String(distOpen), onclick: e => {
      distOpen = !distOpen;
      far.forEach(tr => { tr.hidden = !distOpen; });
      e.currentTarget.textContent = sign();
      e.currentTarget.setAttribute('aria-expanded', String(distOpen));
    } }, sign()))) : null;
  // The distance block sits above Breakfast.
  const shown = labels;
  let cut = shown.indexOf('Breakfast');
  if (cut < 0) cut = shown.indexOf('Cancellation') + 1 || shown.length;
  return el('div', { class: 'compare' },
    picker(bookable, on),
    el('table', {},
      el('thead', {}, el('tr', {}, hotelCorner(), hotels.map(h => el('th', { scope: 'col' }, el('span', { class: 'hname' }, h.name),
        el('small', {}, h.get('Status').split(' · ')[0]),
        h.get('Refundable terms') && rateToggle(h))))),
      el('tbody', {}, shown.slice(0, cut).map(row), head, far, shown.slice(cut).map(row), linkRow(hotels))),
    el('p', { class: 'key' }, el('span', {}, ''), 'Best in row'));
}

// "Long name | Short name" shows as the short name.
function shortTitle(title) {
  const s = title.split('|').pop().trim();
  return (conf.shortNames || []).find(w => s.toLowerCase().endsWith(w.toLowerCase())) || s;
}
const booked = i => /^(confirmed|reserved)$/i.test(i.status);
const clock = m => ((Math.floor(m / 60) + 11) % 12 + 1) + ':' + String(m % 60).padStart(2, '0') + (m % 1440 < 720 ? ' AM' : ' PM');
// Everyday filler and repeats, left off the home page.
// A leading ^ means "title starts with"; otherwise the words may appear anywhere.
const routine = i => (conf.hideOnHome || []).some(w =>
  new RegExp((w[0] === '^' ? '^' : '\\b') + w.replace(/^\^/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(i.title));

function dayName(d, n) {
  const flight = d.items.find(i => i.category.toLowerCase() === 'flight');
  if (flight) return n === 0 ? 'Travel to ' + flight.to.split(', ').pop() : 'Travel home';
  const events = d.items.filter(i => i.title.includes('|') || (conf.shortNames || []).some(w => i.title.toLowerCase().includes(w.toLowerCase()))).map(i => shortTitle(i.title));
  if (events.length) return events.length > 1 ? events.slice(0, -1).join(', ') + ' & ' + events[events.length - 1] : events[0];
  const has = c => d.items.some(i => i.category.toLowerCase() === c);
  return has('tour') && has('dining') ? 'Tours & dinner' : d.title;
}

// Gaps of two hours or more, keyed by the row they come before.
function freeTime(items) {
  const out = new Map();
  let prev = null;
  for (const i of items) {
    const t = times(i.time);
    if (!t) continue;
    const flight = i.category.toLowerCase() === 'flight';
    if (!prev && !flight && t[0] >= 660) out.set(i, 'Free until ' + clock(t[0]));
    else if (prev && prev.ends && t[0] - prev.end >= 120) out.set(i, 'Free ' + clock(prev.end) + ' – ' + clock(t[0]));
    prev = { end: t[1], ends: !flight && /\d\s*(?:[AP]M)?\s*[–-]\s*\d/i.test(i.time) };
  }
  return out;
}

// Wedding events can be folded away on Home. The choice is kept on this phone only,
// by day and time, so no names are stored.
const hideKey = (d, i) => d.label + '|' + i.time;
function hiddenList() {
  try { return JSON.parse(localStorage.getItem(KEY + ':hidden')) || []; } catch (e) { return []; }
}
function setHidden(key, hide) {
  const list = hiddenList().filter(k => k !== key);
  if (hide) list.push(key);
  try { localStorage.setItem(KEY + ':hidden', JSON.stringify(list)); } catch (e) {}
  const y = window.scrollY;
  draw();
  window.scrollTo(0, y);
}

function dayBlock(d, n) {
  const date = dateOf(d);
  const main = d.items.filter(i => !routine(i));
  const gone = new Set(hiddenList());
  const hidden = i => isEvent(i) && gone.has(hideKey(d, i));
  const free = freeTime(main.filter(i => !hidden(i)));
  const one = (i, id) => {
    const t = times(i.time);
    return card(d, i, id, t ? clock(t[0]) : i.time || '·');
  };
  return el('section', { class: 'dayblock' },
    el('p', { class: 'daydate' }, date ? date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) : d.label),
    el('h3', {}, dayName(d, n)),
    main.map((i, k) => hidden(i)
      ? el('p', { class: 'hid' }, el('span', {}, shortTitle(i.title) + ' · hidden'),
        el('button', { type: 'button', onclick: () => setHidden(hideKey(d, i), false) }, 'Show'))
      : [free.has(i) && el('p', { class: 'free' }, free.get(i)), one(i, 'day' + n + '-' + k)]));
}

// One line per open booking. Tapping it goes to the hotel page or opens the item in its day.
function toBook() {
  const open = entries().filter(x => x.i.pending);
  if (!open.length) return null;
  const jump = x => {
    const n = trip.days.indexOf(x.d);
    const k = x.d.items.filter(i => !routine(i)).indexOf(x.i);
    const box = document.getElementById('day' + n + '-' + k);
    if (box) { box.open = true; box.scrollIntoView({ block: 'center' }); }
  };
  return el('div', { class: 'alert todo' },
    el('h2', {}, 'To book (' + open.length + ')'),
    open.map(x => {
      const hotel = /check.?in/i.test(x.i.title);
      const date = dateOf(x.d);
      const nights = /(\d+) nights/i.exec(trip.dates);
      return el('button', { type: 'button', onclick: () => hotel ? go('Hotels') : jump(x) },
        el('span', {}, hotel ? 'Hotel' + (nights ? ', ' + nights[1] + ' nights' : '') : shortTitle(x.i.title)),
        el('small', {}, hotel ? 'Compare ›'
          : date ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : x.d.label));
    }));
}

// For checking or changing a reply. Sits at the bottom of Home.
function rsvp() {
  const site = entries().find(x => x.i.link && isEventLink(x.i.link.label));
  return site && ext('RSVP', site.i.link.url);
}

/* ---------- events ---------- */

const isEventLink = label => !!conf.eventLink && label.toLowerCase().includes(conf.eventLink.toLowerCase());
const isEvent = i => !!(i.to && i.link && isEventLink(i.link.label));
const place = address => String(address).split(',')[0];
let routes = null; // distances from the server, fetched when Events is first opened
let routesState = '';
let fromChoice = '';

async function loadRoutes() {
  routesState = 'loading';
  try {
    const r = await api({ action: 'routes', token: store.get() });
    if (!r.ok) throw new Error(r.error);
    routes = r.routes;
    routesState = 'ready';
  } catch (e) {
    routesState = 'failed';
  }
  if (trip && tab === 'Events') { const y = window.scrollY; draw(); window.scrollTo(0, y); }
}

const hotelChoices = () => trip.hotelOptions.filter(h => h.to && !/sold out/i.test(h.status));

// The hotel picked in the drop-down; until then the preferred one.
function chosenHotel() {
  const list = hotelChoices();
  let saved = fromChoice;
  try { saved = saved || localStorage.getItem(KEY + ':from'); } catch (e) {}
  return list.find(h => h.title === saved) || list.find(h => /preferred/i.test(h.status)) || list[0];
}

// The venue you are coming straight from, or null if you go back to the hotel in between.
function previousVenue(d, item) {
  for (let k = d.items.indexOf(item) - 1; k >= 0; k--) {
    const p = d.items[k];
    if (/^travel to/i.test(p.title)) continue;
    return isEvent(p) ? p : null;
  }
  return null;
}

function eventCard(d, item, id) {
  const hotel = chosenHotel();
  const before = previousVenue(d, item);
  const origin = before ? before.to : hotel && hotel.to;
  const originName = before ? shortTitle(before.title) : hotel && hotel.title.replace(/^Hotel /, '');
  const same = origin && place(origin) === place(item.to);
  const found = same ? 'Same venue' : routes && routes[origin + '|' + item.to];
  const dress = /Dress(?: code)?:\s*([^.]+\.?)/i.exec(item.notes);
  const about = dress ? item.notes.replace(dress[0], '').trim() : item.notes;
  const t = times(item.time);
  return acc(id, 'item', [
    el('span', { class: 'lead' }, t ? clock(t[0]) : item.time),
    el('strong', {}, shortTitle(item.title)),
    found && el('span', { class: 'far' }, found.split(' · ')[0])
  ], [
    el('p', { class: 'when' }, item.time),
    row('pin', item.to),
    origin && row('nav', same ? 'Same venue as ' + originName
      : 'From ' + originName + (found ? ': ' + found : routesState === 'loading' ? ': checking distance…' : '')),
    dress && row('hanger', 'Dress code: ' + dress[1]),
    about && sections(about),
    el('div', { class: 'actions' },
      !same && ext('Directions', maps(item.to, origin)),
      dateOf(d) && t && conf.utcOffset !== null && [
        ext('Google Calendar', googleCalendar(d, item)),
        el('button', { type: 'button', onclick: () => addToCalendar(d, item) }, 'Outlook / Apple')],
      ext(item.link.label, item.link.url))
  ]);
}

function eventsView() {
  if (!routesState) loadRoutes();
  const current = chosenHotel();
  const days = trip.days.map((d, n) => {
    const list = d.items.filter(isEvent);
    if (!list.length) return null;
    const date = dateOf(d);
    return el('section', { class: 'dayblock' },
      el('p', { class: 'daydate' }, date ? date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) : d.label),
      list.map((i, k) => eventCard(d, i, 'event' + n + '-' + k)));
  }).filter(Boolean);
  if (!days.length) return el('p', { class: 'muted center' }, 'Nothing here yet.');
  return [
    current && el('div', { class: 'from' },
      el('label', { for: 'from' }, 'Staying at'),
      el('select', { id: 'from', onchange: e => {
        fromChoice = e.target.value;
        try { localStorage.setItem(KEY + ':from', fromChoice); } catch (err) {}
        const y = window.scrollY;
        draw();
        window.scrollTo(0, y);
      } }, hotelChoices().map(h => el('option', { value: h.title, selected: h === current }, h.title.replace(/^Hotel /, ''))))),
    routesState === 'failed' && el('p', { class: 'muted' }, 'Distances are not available right now. Directions still work.'),
    days
  ];
}

// A "Travel to ..." row lists how far the event after it is from each hotel, using the Hotels tab's figures.
function rideTo(d, item) {
  if (!/^travel to/i.test(item.title)) return null;
  const event = d.items.slice(d.items.indexOf(item) + 1).find(isEvent), data = hotelData();
  if (!event || !data) return null;
  const e = events(data).find(x => x.name.toLowerCase() === shortTitle(event.title).toLowerCase());
  return [
    row('clock', shortTitle(event.title) + ' starts ' + clock(times(event.time)[0])),
    e && data.hotels.filter(h => !/sold out/i.test(h.get('Status')) && h.get(e.label))
      .map(h => row('nav', 'From ' + h.name + ': ' + h.get(e.label)))
  ];
}

// Notes from the Sheet. A short line ending in ":" is a subheading. A line such as
// "Call desk: +1 555 0100", "WhatsApp guide: +52 ..." or "Manage booking: https://..." is a button.
function sections(text) {
  const out = [];
  let lines = [], buttons = [];
  const flush = () => {
    if (lines.length) out.push(el('p', { class: 'about' }, lines.join('\n')));
    if (buttons.length) out.push(el('div', { class: 'actions' }, buttons));
    lines = []; buttons = [];
  };
  text.split('\n').forEach(raw => {
    const line = raw.trim();
    const b = /^([^:]{2,40}):\s*(\+\d[\d ()-]{6,}|https:\/\/\S+)$/.exec(line);
    if (b) {
      if (lines.length) flush();
      const digits = b[2].replace(/\D/g, '');
      buttons.push(/^https:/.test(b[2]) ? ext(b[1], b[2])
        : /^whatsapp/i.test(b[1]) ? ext(b[1], 'https://wa.me/' + digits)
          : el('a', { href: 'tel:+' + digits }, b[1]));
    } else if (/^[^.:]{3,40}:$/.test(line)) {
      flush();
      out.push(el('p', {}, el('strong', {}, line.slice(0, -1))));
    } else if (line) {
      if (buttons.length) flush();
      lines.push(line);
    }
  });
  flush();
  return out;
}

// A tour's button: "Book" opens its page, "Booked" opens the booking itself,
// taken from a "Manage ...: https://..." line in the row's notes.
function tourButton(item) {
  if (kind(item) !== 'Tours') return null;
  const manage = /^\s*Manage[^:\n]*:\s*(https:\/\/\S+)\s*$/mi.exec(item.notes);
  const url = item.pending ? item.link && /^https:/.test(item.link.url) && item.link.url : booked(item) && manage && manage[1];
  if (!url) return null;
  const via = /^https:\/\/(www\.)?viator\.com\//i.test(url);
  const a = ext((item.pending ? 'Book' : 'Booked') + (via ? (item.pending ? ' on' : ' with') + ' Viator' : '') + ' ↗', url);
  if (a) a.className = 'pill go ' + (item.pending ? 'due' : 'ok');
  return a;
}

// One activity, closed until tapped.
function card(d, item, id, lead) {
  const dress = /Dress(?: code)?:\s*([^.]+\.?)/i.exec(item.notes);
  const long = /Duration:\s*([^\n]+?)\.?(?:\n|$)/i.exec(item.notes);
  const about = [dress, long].reduce((t, m) => m ? t.replace(m[0], '') : t, item.notes).trim();
  const ride = rideTo(d, item);
  const title = el('strong', {}, shortTitle(item.title)), button = tourButton(item);
  return acc(id, 'item', [
    el('span', { class: 'lead' }, lead || item.time),
    button ? el('span', { class: 'stack' }, title, button) : title,
    !button && (item.pending ? el('span', { class: 'pill due' }, 'To book')
      : booked(item) && el('span', { class: 'pill ok' }, 'Booked'))
  ], [
    el('div', {}, lead && item.time && el('span', { class: 'pill' }, item.time),
      !item.pending && !booked(item) && item.status && el('span', { class: 'pill' }, item.status)),
    long && row('clock', 'Duration: ' + long[1]),
    item.to && row('pin', item.to),
    dress && row('hanger', 'Dress code: ' + dress[1]),
    ride,
    about && sections(about),
    item.cost && el('p', { class: 'muted' }, item.cost),
    el('div', { class: 'actions' },
      item.category.toLowerCase() !== 'flight' && dateOf(d) && times(item.time) && conf.utcOffset !== null && [
        el('a', { href: googleCalendar(d, item), target: '_blank', rel: 'noopener noreferrer' }, icon('cal'), 'Google Calendar'),
        el('button', { type: 'button', onclick: () => addToCalendar(d, item) }, icon('cal'), 'Outlook / Apple')],
      item.to && el('a', { href: maps(item.to, item.from), target: '_blank', rel: 'noopener noreferrer' }, icon('nav'), 'Directions'),
      item.link && ext(item.link.label, item.link.url),
      item.phone && el('a', { href: 'tel:' + item.phone.replace(/[^+\d]/g, '') }, 'Call ' + item.phone),
      tab === 'Home' && isEvent(item) && el('button', { type: 'button', onclick: () => setHidden(hideKey(d, item), true) }, 'Hide from Home'))
  ]);
}

const cards = name => {
  const list = entries().filter(x => kind(x.i) === name && !/return to hotel/i.test(x.i.title)).map((x, n) => card(x.d, x.i, name + n, x.d.label));
  return list.length ? list : el('p', { class: 'muted center' }, 'Nothing here yet.');
};

function closeAll() {
  opened.clear();
  app.querySelectorAll('details').forEach(x => { x.open = false; });
  window.scrollTo(0, 0);
}

// Opens the phone's share sheet, or copies the link where there is none. Shares only the address, never trip data.
async function share(e) {
  const button = e.currentTarget;
  const url = location.origin + location.pathname.replace(/index\.html$/, '');
  if (navigator.share) {
    try { return await navigator.share({ title: trip.name, url }); }
    catch (err) { if (err.name === 'AbortError') return; } // closed without sharing
  }
  try {
    await navigator.clipboard.writeText(url);
    button.textContent = 'Link copied';
    setTimeout(() => { button.textContent = 'Share'; }, 2500);
  } catch (err) {
    window.prompt('Copy this link:', url);
  }
}

// How to put the site on a phone's home screen. Its own page, with only the steps for the phone in hand.
const installed = () => navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;

// One step's picture, popped up over the page. A tap anywhere closes it.
function stepPop(text, n) {
  const box = el('dialog', { class: 'steppop', 'aria-label': text },
    el('p', {}, text), el('img', { src: '../art/add-' + n + '.png', alt: '' }),
    el('button', { type: 'button' }, 'Close'));
  box.addEventListener('click', () => box.close());
  box.addEventListener('close', () => box.remove());
  document.body.append(box);
  box.showModal();
}
const stepRow = (text, n) => el('li', { class: 'pic' }, el('span', {}, n + '. ' + text),
  el('button', { class: 'plus', type: 'button', 'aria-label': 'Show picture for step ' + n, onclick: () => stepPop(text, n) }, '+'));

function phoneView() {
  const android = /android/i.test(navigator.userAgent), iphone = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return el('div', { class: 'tip' },
    el('h2', {}, 'Add to your phone'),
    !android && [el('h4', {}, 'iPhone (Safari)'),
      el('ul', { class: 'steps' }, ['Tap ≡ (or •••) at the left of the address bar at the bottom.', 'Tap Share.', 'Tap View More.', 'Tap Add to Home Screen.', 'Tap Add.']
        .map((text, i) => stepRow(text, i + 1)))],
    !iphone && [el('h4', {}, 'Android (Chrome)'), el('p', {}, 'Tap ⋮, then Add to Home screen.')]);
}

// Notes from the "Notes" tab, one box per topic. A topic written "Hotel / Amatte" is a box
// named Amatte inside a box named Hotel. Finished notes go to the bottom.
function notesView() {
  const list = trip.notes || [];
  if (!list.length) return el('p', { class: 'muted center' }, 'Nothing here yet.');
  const path = n => n.topic.split('/').map(x => x.trim()).filter(Boolean);
  const box = (id, title, mine, depth) => {
    const open = mine.filter(n => !n.done).length;
    const here = mine.filter(n => path(n).length <= depth + 1).sort((a, b) => a.done - b.done);
    const under = mine.filter(n => path(n).length > depth + 1);
    const names = [...new Set(under.map(n => path(n)[depth + 1]))];
    return acc(id, 'day', [
      el('span', { class: 'what' }, el('strong', {}, title)),
      open ? el('span', { class: 'pill due' }, open + ' open') : el('span', { class: 'pill ok' }, 'Done')
    ], [
      names.map((name, k) => box(id + '-' + k, name, under.filter(n => path(n)[depth + 1] === name), depth + 1)),
      here.map(n => el('div', { class: n.done ? 'note done' : 'note' },
        el('p', {}, n.text),
        el('p', { class: 'muted' }, [n.done && 'Done', n.added].filter(Boolean).join(' · ')),
        n.link && el('div', { class: 'actions' }, ext(n.link.label, n.link.url))))
    ]);
  };
  const top = n => path(n)[0] || 'General';
  return [...new Set(list.map(top))].map((name, k) => box('note' + k, name, list.filter(n => top(n) === name), 0));
}

// Every "To <event>, <date>" row in the Sheet is one event, listed in date order.
function events(data) {
  const when = l => {
    const m = /,\s*([A-Za-z]{3})[a-z]*\s+(\d+)/.exec(l);
    return m ? MONTHS.findIndex(x => x.startsWith(m[1].toLowerCase())) * 100 + +m[2] : 9999;
  };
  return data.labels.filter(l => /^To /.test(l)).sort((a, b) => when(a) - when(b)).map(label => {
    const name = label.slice(3).split(',')[0];
    return { label, name: name.charAt(0).toUpperCase() + name.slice(1) };
  });
}

// Map points come from the "Hotel compare" tab: a "Map position" row (one "lat,lon" per hotel)
// and "Map event" rows (column B the name, column C "lat,lon"). No places are stored in this file.
function mapPoints() {
  const at = text => {
    const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text || '');
    return m ? { lat: +m[1], lon: +m[2] } : null;
  };
  const rows = trip.compare || [];
  const events = rows.filter(r => r[0].trim() === 'Map event').map(r => ({ name: r[1], event: true, ...at(r[2]) }));
  const position = rows.find(r => r[0].trim() === 'Map position');
  const hotels = position ? rows[0].slice(1).map((name, n) => ({ name, ...at(position[n + 1]) })) : [];
  return [...events, ...hotels].filter(p => p.name && p.lat != null);
}

function svgEl(tag, attrs, ...kids) {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}

// A drawing to scale, without streets. Tap a dot for its name and directions.
function mapPanel(points, small, pick) {
  const W = 360, H = 320, pad = 34, all = [...points, ...small];
  const k = Math.cos(all[0].lat * Math.PI / 180);
  const xs = all.map(p => p.lon * k), ys = all.map(p => p.lat);
  const mid = a => (Math.max(...a) + Math.min(...a)) / 2, span = a => Math.max(...a) - Math.min(...a);
  const zoom = Math.min((W - 2 * pad) / (span(xs) || .01), (H - 2 * pad) / (span(ys) || .01));
  const x = p => W / 2 + (p.lon * k - mid(xs)) * zoom, y = p => H / 2 - (p.lat - mid(ys)) * zoom;
  const svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'pinmap' });
  small.forEach(p => svg.append(svgEl('circle', { cx: x(p), cy: y(p), r: 4, class: p.event ? 'pin-event' : 'pin-hotel' })));
  const label = svgEl('text', { class: 'tag' });
  points.forEach(p => {
    const choose = () => {
      const cx = x(p), side = cx < 110 ? 'start' : cx > W - 110 ? 'end' : 'middle';
      label.textContent = p.name.split('·')[0].trim();
      label.setAttribute('x', cx);
      label.setAttribute('y', y(p) - 16);
      label.setAttribute('text-anchor', side);
      pick(p, label);
    };
    svg.append(svgEl('g', { tabindex: 0, role: 'button', 'aria-label': p.name },
      svgEl('circle', { cx: x(p), cy: y(p), r: 22, class: 'hit' }),
      svgEl('circle', { cx: x(p), cy: y(p), r: 10, class: p.event ? 'pin-event' : 'pin-hotel' })));
    svg.lastChild.addEventListener('click', choose);
    svg.lastChild.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } });
  });
  // Scale bar: 500 m up close, 2 km when zoomed out.
  const length = zoom / 111320 * 500 > 60 ? zoom / 111320 * 500 : zoom / 111320 * 2000;
  const text = zoom / 111320 * 500 > 60 ? '500 m' : '2 km';
  svg.append(svgEl('line', { x1: 12, x2: 12 + length, y1: H - 14, y2: H - 14, class: 'rule' }));
  const caption = svgEl('text', { x: 12, y: H - 20, class: 'small' });
  caption.textContent = text;
  svg.append(caption, label);
  return svg;
}

function mapsView() {
  const points = mapPoints();
  const info = el('div', { class: 'mapinfo', role: 'status' }, el('span', { class: 'muted' }, 'Tap a dot to see its name.'));
  let shown = null;
  const pick = (p, label) => {
    if (shown && shown !== label) shown.textContent = '';
    shown = label;
    info.replaceChildren(el('strong', { class: p.event ? 'pin-event' : 'pin-hotel' }, p.name),
      ext('Open in Google Maps', maps(p.lat + ',' + p.lon)));
  };
  // "In town" is everything within about 4 km of the middle hotel or event.
  const middle = key => points.map(p => p[key]).sort((a, b) => a - b)[Math.floor(points.length / 2)];
  const lat = middle('lat'), lon = middle('lon');
  const near = points.filter(p => Math.hypot(p.lat - lat, (p.lon - lon) * .93) < .036);
  const far = points.filter(p => !near.includes(p));
  return el('div', {},
    el('p', { class: 'legend' }, el('span', { class: 'pin-event' }, '● Events'), el('span', { class: 'pin-hotel' }, '● Hotels')),
    info,
    near.length ? [el('h4', {}, 'In town'), mapPanel(near, [], pick)] : null,
    far.length ? [el('h4', {}, 'Farther out'), mapPanel(far, near, pick)] : null,
    el('p', { class: 'muted center' }, 'North is up. Streets are not drawn.'));
}

const VIEWS = {
  Home() {
    return [
      el('p', { class: 'route' }, trip.route),
      el('div', { class: 'bar days' },
        el('h2', {}, 'Your days'),
        el('button', { type: 'button', onclick: closeAll }, 'Close all')),
      trip.days.map(dayBlock),
      toBook(),
      trip.notice ? acc('notice', 'day',
        el('span', { class: 'what' }, el('strong', {}, 'Trip notice')), el('p', {}, trip.notice)) : null,
      trip.total != null && /[1-9]/.test(trip.total) ? el('p', { class: 'muted center' }, 'Trip cost so far (USD): ' + trip.total) : null
    ];
  },
  Events: eventsView,
  Flights: () => cards('Flights'),
  Hotels: () => {
    const data = hotelData();
    if (!data) return trip.hotelOptions.map((i, n) => card({ label: '' }, { ...i, time: '' }, 'option' + n));
    return el('div', { id: 'full' }, compareBox(data));
  },
  Tours: () => cards('Tours'),
  Transport: () => cards('Transport'),
  Maps: mapsView,
  Notes: notesView,
  Phone: phoneView // opened from the button at the bottom, not the menu
};

// The frozen hotel row sits right under the heading and menu, whatever their height.
const freezeBelow = new ResizeObserver(([x]) => {
  document.documentElement.style.setProperty('--top', x.target.offsetHeight + 'px');
});

function draw() {
  const nav = el('nav', {},
    Object.keys(VIEWS).filter(name => name !== 'Phone' && (name !== 'Maps' || mapPoints().length)).map(name => el('button', { type: 'button', 'aria-current': name === tab ? 'page' : null, onclick: () => go(name) }, name)));
  const masthead = el('div', { class: 'masthead' },
    el('a', { class: 'wordmark', href: '../' }, 'Vihāra'),
    el('h1', {}, trip.name),
    el('p', {}, [trip.dates.split('/')[0].trim(), daysAway()].filter(Boolean).join(' · ')));
  const header = el('header', { class: compact() ? 'slim' : null }, masthead, nav);
  show(header,
    el('div', { class: 'view' },
      tab !== 'Home' && !compact() && el('button', { class: 'back', type: 'button', onclick: () => history.back() }, '‹ Back to overview'),
      VIEWS[tab](),
      tab !== 'Phone' && el('div', { class: 'foot' },
      tab === 'Home' && rsvp(),
      el('button', { type: 'button', onclick: share }, 'Share'),
      !installed() && el('button', { type: 'button', onclick: () => go('Phone') }, 'Add to phone'),
      el('button', { type: 'button', onclick: () => {
        tab = 'Home'; opened.clear(); routes = null; routesState = ''; signOut();
      } }, 'Sign out'))));
  freezeBelow.disconnect();
  freezeBelow.observe(header);
  document.documentElement.style.setProperty('--top', header.offsetHeight + 'px');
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
  // The arrival row is hidden on Home, so its airport map moves to the flight.
  trip.days.forEach(d => d.items.forEach((i, k) => {
    const before = d.items[k - 1];
    if (/^arrive /i.test(i.title) && i.link && before && !before.link && before.category.toLowerCase() === 'flight') before.link = i.link;
  }));
  history.scrollRestoration = 'manual';
  history.replaceState(null, '');
  tab = 'Home';
  draw();
}

store.get() ? load() : login();
