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
    el('h1', {}, 'San Miguel Wedding Week'),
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
const UTC_OFFSET = 360; // minutes to add to San Miguel time, used by the calendar buttons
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

function eventTimes(d, item) {
  const date = dateOf(d);
  return times(item.time).map(mins => {
    const x = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 0, mins + UTC_OFFSET));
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

// Every amount on the site is shown in whole US dollars, whatever the Sheet holds.
const PESOS_PER_USD = 19.8465; // Wise, Dec 25, 2026
const dollars = x => '$' + Math.round(x).toLocaleString('en-US');
const num = s => +String(s).replace(/,/g, '');
const usd = text => String(text || '')
  // "MXN 1,000 (~$50)" already carries its dollar figure.
  .replace(/MXN\s?[\d,]+(?:\.\d+)?([^();]{0,30}?)\s*\(~(\$[\d,.]+)\)/g, '$2$1')
  .replace(/MXN\s?[\d,]+(?:\.\d+)?([^();]{0,30}?)\s*\(~(\$[\d,.]+);\s*/g, '$2$1 (')
  // Any other peso amount is converted: "MXN 300" or "300 MXN".
  .replace(/(?:MXN\s?(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s?MXN\b)/g, (m, a, b) => dollars(num(a || b) / PESOS_PER_USD))
  // No cents.
  .replace(/\$(\d[\d,]*\.\d+)/g, (m, a) => dollars(num(a)));

// Cleans all text from the server once, so no screen or calendar file can miss it.
function inUsd(v) {
  if (typeof v === 'string') return /^https?:\/\//i.test(v) ? v : usd(v);
  if (Array.isArray(v)) return v.map(inUsd);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, inUsd(x)]));
  return v;
}

// Hotels come from the "Hotel compare" tab: labels in column A, one hotel per column.
function hotelData() {
  const rows = trip.compare || [];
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
  return { hotels, labels: data.map(r => r[0].trim()), checked: rows[0][0].replace(/^Feature\s*/i, ''), notes };
}

const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\bhotel\b/g, '').trim();
const tone = status => /sold out/i.test(status) ? ' out' : /expensive|backup/i.test(status) ? ' alt' : ' due';

function hotelCard(h, n) {
  // Phone and address come from the matching "Hotel option" row.
  const match = trip.hotelOptions.find(i => plain(i.title).includes(plain(h.name)));
  const phone = match && match.phone ? match.phone.replace(/[^+\d]/g, '') : '';
  const priced = /\d/.test(h.get('Avg per night (USD)'));
  const score = h.get('Guest score').split(' (')[0];
  const wedding = h.get('To wedding, May 1');
  const block = label => h.get(label) && el('div', { class: 'fact' }, el('h4', {}, label), el('p', {}, h.get(label)));
  const out = (label, href) => el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, label);
  return acc('hotel' + n, 'hotel', el('span', { class: 'what' },
    el('span', { class: 'top' }, el('strong', {}, h.name), el('span', { class: 'pill' + tone(h.get('Status')) }, h.get('Status'))),
    el('span', { class: 'price' }, priced
      ? [el('b', {}, h.get('Avg per night (USD)')), ' / night', el('span', { class: 'total' }, [h.get('Total, 5 nights (USD)') + ' for 5 nights',
        /^(free|non-refundable|refundable)/i.test(h.get('Cancellation')) && (/^free/i.test(h.get('Cancellation')) ? 'free cancellation' : h.get('Cancellation').split(' (')[0].toLowerCase())].filter(Boolean).join(' · '))]
      : 'No rate quoted'),
    el('span', { class: 'meta' }, [score && '★ ' + score, /\d/.test(wedding) && wedding.split('· ').pop() + ' to wedding'].filter(Boolean).join(' · '))
  ), [
    el('div', { class: 'actions' },
      phone && out('WhatsApp', 'https://wa.me/' + phone.replace('+', '')),
      phone && el('a', { href: 'tel:' + phone }, 'Call'),
      match && match.to && out('Directions', maps(match.to)),
      ['Website', 'Booking.com'].map(label => /^https:\/\//i.test(h.get(label)) &&
        out(label === 'Website' ? 'Hotel website' : label, h.get(label)))),
    ['Good', 'Watch-outs', 'Included', 'Terms'].map(block)
  ]);
}

const SHORT = { 'Avg per night (USD)': 'Per night', 'Total, 5 nights (USD)': '5 nights', 'Google rating': 'Google',
  'Room quoted': 'Room', 'Opened / renovated': 'Opened', 'Number of rooms': 'Rooms', 'Air conditioning': 'AC', '24-hour front desk': '24-hr desk',
  Cancellation: 'Cancel', 'Refundable, 5 nights (USD)': 'Refundable', 'Biggest concern': 'Concern', 'Room size': 'Size (sq ft)', 'Taxes included': 'taxes included' };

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
const DECIDE = ['Avg per night (USD)', 'Total, 5 nights (USD)', 'Refundable, 5 nights (USD)', 'Cancellation', 'Breakfast',
  'Biggest concern', 'Guest score', 'Google rating', 'Tripadvisor', 'To wedding, May 1', 'To Sangeet, Apr 30', 'To Welcome party, Apr 29', 'To Haldi, Apr 29',
  'Elevator', 'Air conditioning', 'Room size', 'Opened / renovated'];

// A hotel with a "Refundable terms" cell gets a one-button rate toggle in the table.
const refundableFor = new Set();
function atRate(h) {
  if (!refundableFor.has(h.name) || !h.get('Refundable terms')) return h;
  const total = h.get('Refundable, 5 nights (USD)');
  const night = dollars(parseFloat(total.replace(/[^\d.]/g, '')) / 5) + (/\*/.test(total) ? '*' : '');
  const swap = { 'Avg per night (USD)': night, 'Total, 5 nights (USD)': total, Cancellation: h.get('Refundable cancel') };
  if (h.get('Refundable breakfast')) swap.Breakfast = h.get('Refundable breakfast');
  return { name: h.name, get: label => swap[label] || h.get(label) };
}

function rateToggle(h) {
  const flex = refundableFor.has(h.name);
  return el('button', { class: 'rate', type: 'button', 'aria-label': h.name + ' rate: ' + (flex ? 'Flexible' : 'No refund') + '. Tap to switch.', onclick: () => {
    if (flex) refundableFor.delete(h.name); else refundableFor.add(h.name);
    const y = window.scrollY;
    draw();
    window.scrollTo(0, y);
  } }, (flex ? 'Flexible' : 'No refund') + ' ⇄');
}

// Web addresses become short buttons, never long text.
function linkRow(hotels) {
  return el('tr', {}, el('th', { scope: 'row' }, 'Links'), hotels.map(h => el('td', { class: 'links' },
    [['Website', 'Website'], ['Booking.com', 'Booking']].map(([label, short]) => /^https:\/\//i.test(h.get(label)) &&
      el('a', { href: h.get(label), target: '_blank', rel: 'noopener noreferrer' }, short)))));
}

// Bookable hotels side by side, best value in each row in green.
// The "Distance from events" row stays open or closed through redraws.
let distOpen = false;

function compareBox(data) {
  const hotels = data.hotels.filter(h => !/sold out/i.test(h.get('Status'))).map(atRate);
  const gone = data.hotels.filter(h => /sold out/i.test(h.get('Status')));
  const labels = DECIDE.filter(l => !/^To /.test(l) && data.labels.includes(l));
  const all = events(data);
  const same = labels.filter(l => hotels.length > 1 && hotels.every(h => /^yes$/i.test(h.get(l))));
  const name = l => SHORT[l] || (/^To /.test(l) ? 'To ' + l.slice(3).split(',')[0] : l);
  const row = l => {
    const ranks = hotels.map(h => rank(l, h.get(l)));
    const real = ranks.filter(x => x !== null);
    const best = real.length > 1 && real.some(x => x !== real[0]) ? Math.max(...real) : null;
    return el('tr', {}, el('th', { scope: 'row' }, name(l)), hotels.map((h, n) => {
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
  const shown = labels.filter(l => !same.includes(l));
  let cut = shown.indexOf('Breakfast');
  if (cut < 0) cut = shown.indexOf('Cancellation') + 1 || shown.length;
  return el('div', { class: 'compare' },
    el('table', {},
      el('thead', {}, el('tr', {}, el('td', {}), hotels.map(h => el('th', { scope: 'col' }, el('span', { class: 'hname' }, h.name),
        el('small', {}, h.get('Status').split(' · ')[0]),
        h.get('Refundable terms') && rateToggle(h))))),
      el('tbody', {}, shown.slice(0, cut).map(row), head, far, shown.slice(cut).map(row), linkRow(hotels))),
    el('p', { class: 'key' }, el('span', {}, ''), 'Best in row'),
    hotels.map(h => h.get('Refundable terms') && el('p', { class: 'key' }, h.name + ' refundable: ' + h.get('Refundable terms'))),
    same.length ? el('p', { class: 'key' }, 'All ' + hotels.length + ' have: ' + same.map(name).join(', ') + '.') : null,
    gone.map(h => el('p', { class: 'key' }, h.name + ': ' + h.get('Status').toLowerCase() + '.')));
}

// "Sunshine and Spice | Haldi" shows as "Haldi".
function shortTitle(title) {
  const s = title.split('|').pop().trim();
  return /\bbaraat$/i.test(s) ? 'Baraat' : /\bwedding$/i.test(s) ? 'Wedding' : s;
}
const booked = i => /^(confirmed|reserved)$/i.test(i.status);
const clock = m => ((Math.floor(m / 60) + 11) % 12 + 1) + ':' + String(m % 60).padStart(2, '0') + (m % 1440 < 720 ? ' AM' : ' PM');
// Everyday filler and repeats, left off the home page.
const ROUTINE = /breakfast|get ready|^rest\b|prepare for|return to hotel|^arrive |^historic center/i;

function dayName(d, n) {
  const flight = d.items.find(i => i.category.toLowerCase() === 'flight');
  if (flight) return n === 0 ? 'Travel to ' + flight.to.split(', ').pop() : 'Travel home';
  const events = d.items.filter(i => i.title.includes('|') || /baraat/i.test(i.title)).map(i => shortTitle(i.title));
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

function dayBlock(d, n) {
  const date = dateOf(d);
  const main = d.items.filter(i => !ROUTINE.test(i.title));
  const free = freeTime(main);
  const one = (i, id) => {
    const t = times(i.time);
    return card(d, i, id, t ? clock(t[0]) : i.time || '·');
  };
  return el('section', { class: 'dayblock' },
    el('p', { class: 'daydate' }, date ? date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }) : d.label),
    el('h3', {}, dayName(d, n)),
    main.map((i, k) => [free.has(i) && el('p', { class: 'free' }, free.get(i)), one(i, 'day' + n + '-' + k)]));
}

// One line per open booking. Tapping it goes to the hotel page or opens the item in its day.
function toBook() {
  const open = entries().filter(x => x.i.pending);
  if (!open.length) return null;
  const jump = x => {
    const n = trip.days.indexOf(x.d);
    const k = x.d.items.filter(i => !ROUTINE.test(i.title)).indexOf(x.i);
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
  const site = entries().find(x => x.i.link && /wedding website/i.test(x.i.link.label));
  return site && ext('RSVP', site.i.link.url);
}

/* ---------- wedding events ---------- */

const isEvent = i => !!(i.to && i.link && /wedding website/i.test(i.link.label));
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
    about && el('p', { class: 'about' }, about),
    el('div', { class: 'actions' },
      !same && ext('Directions', maps(item.to, origin)),
      dateOf(d) && t && [
        ext('Google Calendar', googleCalendar(d, item)),
        el('button', { type: 'button', onclick: () => addToCalendar(d, item) }, 'Outlook / Apple')],
      ext('Wedding website', item.link.url))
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

// One activity, closed until tapped.
function card(d, item, id, lead) {
  const dress = /Dress(?: code)?:\s*([^.]+\.?)/i.exec(item.notes);
  const about = dress ? item.notes.replace(dress[0], '').trim() : item.notes;
  return acc(id, 'item', [
    el('span', { class: 'lead' }, lead || item.time),
    el('strong', {}, shortTitle(item.title)),
    item.pending ? el('span', { class: 'pill due' }, 'To book')
      : booked(item) && el('span', { class: 'pill ok' }, 'Booked')
  ], [
    el('div', {}, lead && item.time && el('span', { class: 'pill' }, item.time),
      !item.pending && !booked(item) && item.status && el('span', { class: 'pill' }, item.status)),
    item.to && row('pin', item.to),
    dress && row('hanger', 'Dress code: ' + dress[1]),
    about && el('p', { class: 'about' }, about),
    item.cost && el('p', { class: 'muted' }, item.cost),
    el('div', { class: 'actions' },
      item.category.toLowerCase() !== 'flight' && dateOf(d) && times(item.time) && [
        el('a', { href: googleCalendar(d, item), target: '_blank', rel: 'noopener noreferrer' }, icon('cal'), 'Google Calendar'),
        el('button', { type: 'button', onclick: () => addToCalendar(d, item) }, icon('cal'), 'Outlook / Apple')],
      item.to && el('a', { href: maps(item.to, item.from), target: '_blank', rel: 'noopener noreferrer' }, icon('nav'), 'Directions'),
      item.link && ext(item.link.label, item.link.url),
      item.phone && el('a', { href: 'tel:' + item.phone.replace(/[^+\d]/g, '') }, 'Call'))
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

// How to put the site on a phone's home screen. Closed once, it stays closed on that device.
let tipAsked = false;
const installed = () => navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
function tipClosed() { try { return !!localStorage.getItem(KEY + ':tip'); } catch (e) { return false; } }

function installTip() {
  if (!tipAsked && (installed() || tipClosed())) return null;
  const box = el('div', { class: 'tip' },
    el('div', { class: 'bar' }, el('h2', {}, 'Add to your phone'),
      el('button', { type: 'button', onclick: () => {
        tipAsked = false;
        try { localStorage.setItem(KEY + ':tip', '1'); } catch (e) {}
        box.remove();
      } }, 'Close')),
    el('h4', {}, 'iPhone (Safari)'),
    el('ol', {},
      el('li', {}, 'Tap ≡ (or •••) at the left of the address bar at the bottom.',
        el('img', { class: 'how', src: 'step1.png?v=27', alt: '' })),
      el('li', {}, 'Tap Share.',
        el('img', { class: 'how', src: 'step2.png?v=27', alt: '' })),
      el('li', {}, 'Tap View More.',
        el('img', { class: 'how', src: 'step3.png?v=27', alt: '' })),
      el('li', {}, 'Tap Add to Home Screen.',
        el('img', { class: 'how', src: 'step4.png?v=27', alt: '' })),
      el('li', {}, 'Tap Add.')),
    el('h4', {}, 'Android (Chrome)'),
    el('p', {}, 'Tap ⋮, then Add to Home screen.'),
    el('p', { class: 'muted' }, 'Opening it from the icon may ask you to sign in once more. Tick “Remember this device”.'));
  return box;
}

// Notes from the "Notes" tab, one box per topic. Finished ones go to the bottom.
function notesView() {
  const list = trip.notes || [];
  if (!list.length) return el('p', { class: 'muted center' }, 'Nothing here yet.');
  const topics = [...new Set(list.map(n => n.topic))];
  return topics.map((topic, k) => {
    const mine = list.filter(n => n.topic === topic).sort((a, b) => a.done - b.done);
    const open = mine.filter(n => !n.done).length;
    return acc('note' + k, 'day', [
      el('span', { class: 'what' }, el('strong', {}, topic)),
      open ? el('span', { class: 'pill due' }, open + ' open') : el('span', { class: 'pill ok' }, 'Done')
    ], mine.map(n => el('div', { class: n.done ? 'note done' : 'note' },
      el('p', {}, n.text),
      el('p', { class: 'muted' }, [n.done && 'Done', n.added].filter(Boolean).join(' · ')),
      n.link && el('div', { class: 'actions' }, ext(n.link.label, n.link.url)))));
  });
}

/* ---------- choose a hotel, then where to book ---------- */

let pickedHotel = '';
function redraw() { const y = window.scrollY; draw(); window.scrollTo(0, y); }
// Every "To <event>, <date>" row in the Sheet is one event, listed in date order.
function events(data) {
  const when = l => {
    const m = /,\s*([A-Za-z]{3})[a-z]*\s+(\d+)/.exec(l);
    return m ? MONTHS.findIndex(x => x.startsWith(m[1].toLowerCase())) * 100 + +m[2] : 9999;
  };
  return data.labels.filter(l => /^To /.test(l)).sort((a, b) => when(a) - when(b)).map(label => {
    const name = label.slice(3).split(',')[0];
    return { label, name: name === 'wedding' ? 'Wedding day' : name };
  });
}

// "Booking option" rows: where to book | 5-night price | terms.
function bookingOptions(name) {
  const rows = trip.compare || [];
  const col = rows[0].indexOf(name);
  return rows.filter(r => r[0].trim() === 'Booking option' && (r[col] || '').trim())
    .map(r => r[col].split('|').map(x => x.trim()));
}

function hotelActions(h) {
  const match = trip.hotelOptions.find(i => plain(i.title).includes(plain(h.name)));
  const phone = match && match.phone ? match.phone.replace(/[^+\d]/g, '') : '';
  return el('div', { class: 'actions' },
    phone && ext('WhatsApp', 'https://wa.me/' + phone.replace('+', '')),
    phone && el('a', { href: 'tel:' + phone }, 'Call'),
    match && match.to && ext('Directions', maps(match.to)),
    ['Website', 'Booking.com'].map(label => /^https:\/\//i.test(h.get(label)) &&
      ext(label === 'Website' ? 'Hotel website' : label, h.get(label))));
}

function decideView(data) {
  const open = data.hotels.filter(h => !/sold out/i.test(h.get('Status')));
  const top = h => /preferred/i.test(h.get('Status')) ? 0 : 1;
  open.sort((a, b) => top(a) - top(b));
  const chosen = open.find(h => h.name === pickedHotel) || open[0];
  const going = events(data);
  const hotel = h => {
    const walks = going.filter(e => /walk|on site/i.test(h.get(e.label))).length;
    return el('button', { class: 'pick', type: 'button', 'aria-pressed': String(h === chosen), onclick: () => { pickedHotel = h.name; redraw(); } },
      el('strong', {}, h.name),
      h.get('Choose if') && el('span', {}, 'Choose if: ' + h.get('Choose if')),
      h.get('Quick facts') && el('span', { class: 'sub' }, h.get('Quick facts')),
      going.length ? el('span', { class: 'walks' }, 'Walk to ' + walks + ' of ' + going.length) : null,
      h.get('Biggest concern') && el('span', { class: 'watch' }, 'Watch: ' + h.get('Biggest concern')));
  };
  const options = chosen ? bookingOptions(chosen.name) : [];
  const gone = data.hotels.filter(h => /sold out/i.test(h.get('Status')));
  return [
    el('div', { id: 'full' }, compareBox(data)),
    el('h2', { class: 'step' }, 'Step 1: choose your hotel'),
    open.map(hotel),
    gone.map(h => el('p', { class: 'muted' }, h.name + ': ' + h.get('Status').toLowerCase() + '.')),
    chosen && [
      el('h2', { class: 'step' }, 'Step 2: book ' + chosen.name),
      el('p', { class: 'muted' }, 'Per room, 5 nights'),
      options.map(([source, price, terms]) => el('div', { class: 'option' },
        el('span', { class: 'line' }, el('strong', {}, source), el('strong', {}, price || '')),
        terms && el('span', { class: 'sub' }, terms))),
      hotelActions(chosen),
      acc('more-' + chosen.name, 'day', el('span', { class: 'what' }, el('strong', {}, 'More about ' + chosen.name)),
        ['Good', 'Watch-outs', 'Included', 'Terms'].map(label => chosen.get(label) &&
          el('div', { class: 'fact' }, el('h4', {}, label), el('p', {}, chosen.get(label)))))
    ],
    data.notes.length ? acc('about', 'day', el('span', { class: 'what' }, el('strong', {}, 'About these prices')),
      [data.notes.map(t => el('p', {}, t)), el('p', { class: 'muted' }, data.checked)]) : null
  ];
}

const VIEWS = {
  Home() {
    return [
      installTip(),
      el('p', { class: 'route' }, trip.route),
      toBook(),
      el('div', { class: 'bar days' },
        el('h2', {}, 'Your days'),
        el('button', { type: 'button', onclick: closeAll }, 'Close all')),
      trip.days.map(dayBlock),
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
    return decideView(data);
  },
  Tours: () => cards('Tours'),
  Transport: () => cards('Transport'),
  Notes: notesView
};

function draw() {
  const nav = el('nav', {},
    Object.keys(VIEWS).map(name => el('button', { type: 'button', 'aria-current': name === tab ? 'page' : null, onclick: () => go(name) }, name)));
  const masthead = el('div', { class: 'masthead' },
    el('h1', {}, trip.name),
    el('p', {}, [trip.dates.split('/')[0].trim(), daysAway()].filter(Boolean).join(' · ')));
  show(el('header', {}, masthead, nav),
    el('div', { class: 'view' },
      tab !== 'Home' && el('button', { class: 'back', type: 'button', onclick: () => history.back() }, '‹ Back to overview'),
      VIEWS[tab](),
      el('div', { class: 'foot' },
      tab === 'Home' && rsvp(),
      !installed() && el('button', { type: 'button', onclick: () => {
        tipAsked = true;
        homeY = 0;
        if (tab === 'Home') draw(); else go('Home');
        window.scrollTo(0, 0);
      } }, 'Add to phone'),
      el('button', { type: 'button', onclick: () => {
        tab = 'Home'; opened.clear(); routes = null; routesState = ''; signOut();
      } }, 'Sign out'))));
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
