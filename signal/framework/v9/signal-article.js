/* The Signal Article Framework v9.1.3 — https://anandsinhausa.com/signal/framework/ */
(function () {
"use strict";
/* ══ CORE — namespace, config, safe-call wrapper, tiny event bus ══ */
var SG = window.Signal = window.Signal || {};
var CFG = window.SIGNAL_ARTICLE || {};
var VERSION = '9.1.3';
SG.version = VERSION;
SG.config = CFG;
var FLAGS = Object.assign({
  tabs: true, modals: true, forms: true, share: true, edition: true, series: true,
  citations: false, accordion: true, requireEmail: false, honeypot: false
}, CFG.components || {});
SG.flags = FLAGS;
var API = CFG.API_URL || 'https://script.google.com/macros/s/AKfycbwtVwCmtQI2QmYW47rzQUrm1kgghpcqGgaYHdfUWXFv9EglpJ8UgS_XJPj2i1xLxzLa5w/exec';
var BASE = CFG.BASE_URL || 'https://anandsinhausa.com/signal/';
/* CURRENT_FILENAME stays a hard-coded string literal in the article's own config. Never derived from the URL. */
var FILE = CFG.CURRENT_FILENAME || '';
var TITLE = CFG.ARTICLE_TITLE || document.title.replace(/\s+—\s+The Signal$/, '');
var EDITION = CFG.EDITION_FALLBACK || 0;
var ARTICLE_URL = BASE + FILE;
function articleName() { return TITLE + ' \u2014 Edition ' + EDITION; }
SG.articleName = articleName;
SG.articleUrl = function () { return ARTICLE_URL; };

var listeners = {};
SG.on = function (ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); };
function emit(ev, detail) {
  (listeners[ev] || []).forEach(function (fn) { try { fn(detail); } catch (e) { warn('listener ' + ev, e); } });
  try { document.dispatchEvent(new CustomEvent('signal:' + ev, { detail: detail })); } catch (e) {}
}
SG.emit = emit;
function warn(where, e) { try { if (window.console) console.warn('[Signal ' + VERSION + '] ' + where + ':', e); } catch (x) {} }
/* every module runs inside safe(): one failing component can never stop the others or hide content */
function safe(name, fn) { try { return fn(); } catch (e) { warn(name, e); SG.errors = (SG.errors || []).concat(name); } }
function $(id) { return document.getElementById(id); }
function qsa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

/* ══ TABS — switching, hash routing, keyboard access ══ */
function switchToTab(tabId) {
  var content = $(tabId);
  if (!content || !content.classList.contains('tab-content')) return;
  qsa('.tab').forEach(function (t) {
    var on = t.getAttribute('data-tab') === tabId;
    t.classList.toggle('active', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1;
  });
  qsa('.tab-content').forEach(function (c) { c.classList.remove('active'); });
  content.classList.add('active');
  document.body.classList.toggle('overview-active', tabId === 'overview');
  try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { window.scrollTo(0, 0); }
  emit('tab', { id: tabId });
}
function initTabs() {
  document.documentElement.classList.add('sg-js');   // re-assert (covers a late-loading script after the fail-safe fired)
  var tabs = qsa('.tab');
  var nav = document.querySelector('.tabs'); if (nav) nav.setAttribute('role', 'tablist');
  tabs.forEach(function (t, i) {
    var id = t.getAttribute('data-tab');
    t.setAttribute('role', 'tab'); t.setAttribute('aria-controls', id);
    t.setAttribute('aria-selected', t.classList.contains('active') ? 'true' : 'false');
    t.tabIndex = t.classList.contains('active') ? 0 : -1;
    var c = $(id); if (c) c.setAttribute('role', 'tabpanel');
    t.addEventListener('click', function () { switchToTab(id); });
    t.addEventListener('keydown', function (e) {
      var k = e.key, n = tabs.length, j = -1;
      if (k === 'Enter' || k === ' ') { e.preventDefault(); switchToTab(id); return; }
      if (k === 'ArrowRight') j = (i + 1) % n; else if (k === 'ArrowLeft') j = (i - 1 + n) % n;
      else if (k === 'Home') j = 0; else if (k === 'End') j = n - 1;
      if (j >= 0) { e.preventDefault(); tabs[j].focus(); switchToTab(tabs[j].getAttribute('data-tab')); }
    });
  });
  /* choice cards and other inline onclick="switchToTab(..)" elements become keyboard-reachable */
  qsa('.read-choice').forEach(function (el) {
    el.setAttribute('role', 'button'); el.tabIndex = 0;
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } });
  });
  document.body.classList.add('overview-active');
  /* hash routing: valid ids come from the page itself (every .tab-content), not a hand-kept list */
  var hash = window.location.hash.replace('#', '');
  if (hash && hash !== 'overview') switchToTab(hash);
  window.addEventListener('hashchange', function () {
    var h = window.location.hash.replace('#', ''); if (h) switchToTab(h);
  });
  return true;
}

/* ══ MODALS — injected markup, dialog semantics, focus trap, Esc ══ */
var MODAL_HTML =
 '<div class="modal-overlay" id="subscribeModal"><div class="modal-box">' +
 '<button class="modal-close" aria-label="Close" onclick="closeModal(\'subscribeModal\')">&times;</button>' +
 '<div class="modal-title">Subscribe to The Signal</div>' +
 '<div class="modal-field"><label for="sub-name">Name (optional)</label><input type="text" id="sub-name" placeholder="Your name" autocomplete="name"></div>' +
 '<div class="modal-field"><label for="sub-email">Email *</label><input type="email" id="sub-email" placeholder="your@email.com" autocomplete="email"></div>' +
 '<button class="modal-submit" onclick="submitSubscribe()">Subscribe</button>' +
 '<div class="modal-status" id="sub-status" role="status" aria-live="polite"></div></div></div>' +
 '<div class="modal-overlay" id="feedbackModal"><div class="modal-box">' +
 '<button class="modal-close" aria-label="Close" onclick="closeModal(\'feedbackModal\')">&times;</button>' +
 '<div class="modal-title">Send Feedback</div>' +
 '<div class="modal-field"><label for="feedback-name">Name (optional)</label><input type="text" id="feedback-name" placeholder="Your name" autocomplete="name"></div>' +
 '<div class="modal-field"><label for="feedback-email" id="feedback-email-label">Email (optional)</label><input type="email" id="feedback-email" placeholder="your@email.com" autocomplete="email"></div>' +
 '<div class="modal-field"><label for="feedback-message">Your feedback *</label><textarea id="feedback-message" placeholder="What did you think?"></textarea></div>' +
 '<button class="modal-submit" onclick="submitFeedback()">Send Feedback</button>' +
 '<div class="modal-status" id="feedback-status" role="status" aria-live="polite"></div></div></div>' +
 '<div class="modal-overlay" id="rateModal"><div class="modal-box">' +
 '<button class="modal-close" aria-label="Close" onclick="closeModal(\'rateModal\')">&times;</button>' +
 '<div class="modal-title">Rate This Article</div>' +
 '<div class="star-row" role="group" aria-label="Rating">' +
 [1,2,3,4,5].map(function (n) { return '<button class="star-btn" aria-label="' + n + ' star' + (n > 1 ? 's' : '') + '" onclick="setStars(' + n + ')">&#9733;</button>'; }).join('') +
 '</div>' +
 '<div class="modal-field"><label for="rate-name">Name (optional)</label><input type="text" id="rate-name" placeholder="Your name" autocomplete="name"></div>' +
 '<div class="modal-field"><label for="rate-email" id="rate-email-label">Email (required)</label><input type="email" id="rate-email" placeholder="your@email.com" autocomplete="email" required><p class="modal-hint">Your email will not be displayed. It is used only to count one rating per reader. You may rate again with a different rating.</p></div>' +
 '<div class="modal-field"><label for="rate-comment">Comment (optional)</label><textarea id="rate-comment" placeholder="Any thoughts?"></textarea></div>' +
 '<label class="modal-check" for="rate-subscribe"><input type="checkbox" id="rate-subscribe" checked> Notify me when the next article is published</label>' +
 '<button class="modal-submit" id="rate-submit" onclick="submitRating()" disabled>Submit Rating</button>' +
 '<div class="modal-status" id="rate-status" role="status" aria-live="polite"></div></div></div>';
var CITE_MODAL_HTML =
 '<div class="modal-overlay" id="citationModal"><div class="modal-box">' +
 '<button class="modal-close" aria-label="Close" onclick="closeModal(\'citationModal\')">&times;</button>' +
 '<h3 id="citation-modal-title">Source</h3>' +
 '<p id="citation-modal-text" style="font-family:Georgia,serif;font-size:15px;line-height:1.7;color:#333"></p></div></div>';

var lastFocus = null, openId = null;
function openModal(id) {
  if (READING && id === 'rateModal') { SG.openRate(); return; }   // v9.1 reading layout has its own Rate popup
  var m = $(id); if (!m) return;
  lastFocus = document.activeElement; openId = id;
  m.style.display = 'flex'; document.body.style.overflow = 'hidden';
  var f = m.querySelector('input,textarea,button.star-btn,.modal-submit,.modal-close');
  if (f && f.focus) try { f.focus(); } catch (e) {}
  emit('modal-open', { id: id });
}
function closeModal(id) {
  var m = $(id); if (!m) return;
  m.style.display = 'none'; document.body.style.overflow = '';
  if (openId === id) openId = null;
  if (lastFocus && lastFocus.focus) try { lastFocus.focus(); } catch (e) {}
  emit('modal-close', { id: id });
}
function initModals() {
  if (!$('subscribeModal')) {
    var holder = document.createElement('div'); holder.id = 'sg-modals'; holder.innerHTML = MODAL_HTML;
    while (holder.firstChild) document.body.appendChild(holder.firstChild);
  }
  if (!$('shareToast')) {
    var t = document.createElement('div'); t.id = 'shareToast'; t.setAttribute('role', 'status');
    t.textContent = 'Link copied to clipboard'; document.body.appendChild(t);
  }
  if (FLAGS.citations && !$('citationModal')) {
    var h = document.createElement('div'); h.innerHTML = CITE_MODAL_HTML; document.body.appendChild(h.firstChild);
  }
  qsa('.modal-overlay').forEach(function (m) {
    m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
    var ttl = m.querySelector('.modal-title,h3');
    if (ttl) { if (!ttl.id) ttl.id = m.id + '-title'; m.setAttribute('aria-labelledby', ttl.id); }
    m.addEventListener('click', function (e) { if (e.target === m) closeModal(m.id); });
  });
  if (FLAGS.requireEmail) { var l = $('feedback-email-label'); if (l) l.textContent = 'Email *'; }
  document.addEventListener('keydown', function (e) {
    if (!openId) return;
    var m = $(openId); if (!m) return;
    if (e.key === 'Escape') { e.preventDefault(); closeModal(openId); return; }
    if (e.key === 'Tab') {
      var f = qsa('button,input,textarea,a[href]', m).filter(function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
}

/* ══ API — one backend URL, timeouts, circuit breaker, one cached editions fetch ══
   Backend failure never throws into rendering or navigation: callers get a rejected promise they already handle. */
function withTimeout(ms, init) {
  var ctl = typeof AbortController === 'function' ? new AbortController() : null;
  var timer = setTimeout(function () { if (ctl) ctl.abort(); }, ms);
  var o = Object.assign({}, init || {}); if (ctl) o.signal = ctl.signal;
  return { opts: o, done: function () { clearTimeout(timer); } };
}
var breaker = { fails: 0, openUntil: 0 };
function breakerOpen() { return Date.now() < breaker.openUntil; }
function breakerRecord(ok) {
  if (ok) { breaker.fails = 0; return; }
  breaker.fails += 1;
  if (breaker.fails >= 2) breaker.openUntil = Date.now() + 5 * 60 * 1000;   // stop hammering for 5 min
}
var editionsPromise = null;
function fetchEditions() {
  if (editionsPromise) return editionsPromise;
  if (breakerOpen()) return Promise.reject(new Error('backend paused'));
  var t = withTimeout(6000);
  editionsPromise = fetch(API + '?action=editions', t.opts).then(function (r) {
    t.done(); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json();
  }).then(function (d) { breakerRecord(true); return d.editions || d; })
    .catch(function (e) { t.done(); breakerRecord(false); editionsPromise = null; throw e; });
  return editionsPromise;
}
SG.fetchEditions = fetchEditions;
function postAction(payload) {
  var t = withTimeout(25000, { method: 'POST', body: JSON.stringify(payload) });
  return fetch(API, t.opts).then(function (r) { t.done(); return r.json(); })
    .catch(function (e) { t.done(); throw e; });
}
SG.post = postAction;

/* ══ FORMS — subscribe, feedback, rating. Popup closes itself after success; button locked while sending ══ */
var selectedStars = 0;
function busy(id, on) { var b = document.querySelector('#' + id + ' .modal-submit'); if (b) b.disabled = on; }
function say(status, msg, colour) { status.textContent = msg; status.style.color = colour; }
function finishModal(id, status, msg, fieldIds, after) {
  say(status, msg, '#2a7a2a');
  setTimeout(function () {
    closeModal(id); status.textContent = '';
    (fieldIds || []).forEach(function (f) { var el = $(f); if (el) el.value = ''; });
    busy(id, false); if (after) after();
  }, 1600);
}
function sendForm(modalId, statusId, payload, okMsg, fields, after) {
  var status = $(statusId);
  say(status, 'Submitting\u2026', '#666'); busy(modalId, true);
  return postAction(payload).then(function (data) {
    if (data && data.ok) { finishModal(modalId, status, okMsg, fields, after); emit('submitted', { action: payload.action }); }
    else throw new Error(data && data.error);
  }).catch(function () { say(status, 'Something went wrong. Please try again.', '#c00'); busy(modalId, false); });
}
function submitSubscribe() {
  var email = $('sub-email').value.trim(), name = $('sub-name').value.trim(), status = $('sub-status');
  if (!email) { say(status, 'Please enter your email.', '#c00'); return; }
  return sendForm('subscribeModal', 'sub-status', { action: 'subscribe', article: articleName(), name: name, email: email },
    'Subscribed. Thank you.', ['sub-email', 'sub-name']);
}
function submitFeedback() {
  var message = $('feedback-message').value.trim(), name = $('feedback-name').value.trim(), email = $('feedback-email').value.trim(), status = $('feedback-status');
  if (!message) { say(status, 'Please enter your feedback.', '#c00'); return; }
  if (FLAGS.requireEmail && !email) { say(status, 'Please enter your email so we can reply.', '#c00'); return; }
  return sendForm('feedbackModal', 'feedback-status', { action: 'feedback', article: articleName(), name: name, email: email, message: message },
    'Feedback received. Thank you.', ['feedback-message', 'feedback-name', 'feedback-email']);
}
function setStars(n) {
  selectedStars = n;
  qsa('.star-btn').forEach(function (s, i) { s.classList.toggle('active', i < n); s.setAttribute('aria-pressed', i < n ? 'true' : 'false'); });
  $('rate-submit').disabled = false;
}
function submitRating() {
  var comment = $('rate-comment').value.trim(), name = $('rate-name').value.trim(), email = $('rate-email').value.trim(), notify = $('rate-subscribe').checked, status = $('rate-status');
  if (!selectedStars) { say(status, 'Please select a rating.', '#c00'); return; }
  if (!email) { say(status, 'Please enter your email.', '#c00'); return; }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { say(status, 'Please enter a valid email address.', '#c00'); return; }
  var wantsNotify = notify && email;
  return sendForm('rateModal', 'rate-status', { action: 'rate', article: articleName(), stars: selectedStars, comment: comment, name: name, email: email },
    wantsNotify ? 'Rating submitted. We will notify you of the next article.' : 'Rating submitted. Thank you.', ['rate-comment', 'rate-name', 'rate-email'], function () {
      selectedStars = 0; qsa('.star-btn').forEach(function (s) { s.classList.remove('active'); s.setAttribute('aria-pressed', 'false'); });
      $('rate-submit').disabled = true; $('rate-subscribe').checked = true;
      /* Separate, non-blocking subscribe request: a failure here never affects the rating. */
      if (wantsNotify) { try { postAction({ action: 'subscribe', article: articleName(), name: name, email: email }).catch(function () {}); } catch (e) {} }
    });
}

/* ══ SHARE, WHATSAPP, CITE THIS PAGE ══ */
function refreshWhatsAppLink() {
  var a = $('whatsapp-share');
  if (a) a.href = 'https://wa.me/?text=' + encodeURIComponent(articleName() + ' ' + ARTICLE_URL);
}
function toast() { var t = $('shareToast'); if (!t) return; t.style.opacity = '1'; setTimeout(function () { t.style.opacity = '0'; }, 2200); }
function handleShare() {
  var data = { title: articleName(), url: ARTICLE_URL };
  var tryNative = (navigator.share && navigator.canShare && navigator.canShare(data))
    ? navigator.share(data).then(function () { return true; }, function () { return false; }) : Promise.resolve(false);
  return tryNative.then(function (done) {
    if (done) return;
    if (navigator.clipboard && navigator.clipboard.writeText)
      return navigator.clipboard.writeText(ARTICLE_URL).then(toast, function () {});
  });
}
function copyCitation() {
  var src = $('citation-text'); if (!src || !navigator.clipboard) return;
  return navigator.clipboard.writeText(src.innerText).then(function () {
    var c = $('cite-confirm'); if (!c) return;
    c.style.display = 'inline'; setTimeout(function () { c.style.display = 'none'; }, 2000);
  }).catch(function () {});
}

/* ══ EDITION NUMBER SYNC + SERIES BOX — both read the one cached editions fetch ══ */
function syncEditionNumber() {
  var el = $('edition-number'); if (!el) return Promise.resolve();
  return fetchEditions().then(function (eds) {
    var cur = eds.find(function (e) { return e.Filename === FILE; });
    if (cur) { el.textContent = cur.Edition; EDITION = cur.Edition; refreshWhatsAppLink(); emit('edition', { edition: cur.Edition }); }
  }).catch(function () {});
}
function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : String(s); return d.innerHTML; }
function loadSeriesBox() {
  var box = $('series-box-container'); if (!box) return Promise.resolve();
  return fetchEditions().then(function (eds) {
    var cur = eds.find(function (e) { return e.Filename === FILE; });
    if (!cur || !cur.Series) { box.remove(); return; }
    var parts = eds.filter(function (e) { return e.Series === cur.Series; })
      .sort(function (a, b) { return (Number(a.SeriesOrder) || 0) - (Number(b.SeriesOrder) || 0); });
    if (parts.length < 2) { box.remove(); return; }
    var idx = parts.findIndex(function (e) { return e.Filename === FILE; });
    var h = '<p><strong>\ud83d\udcda ' + esc(cur.Series) + ' \u2014 Part ' + (idx + 1) + ' of ' + parts.length + '</strong></p>';
    parts.forEach(function (p, i) {
      if (p.Filename === FILE) h += '<p><strong>Part ' + (i + 1) + ' (this article):</strong> ' + esc(p.Title) + '</p>';
      else h += '<p><strong>Part ' + (i + 1) + ':</strong> <a href="' + BASE + encodeURIComponent(p.Filename) + '">' + esc(p.Title) + '</a>' +
                (p.Subtitle ? ' \u2014 ' + esc(p.Subtitle) : '') + '</p>';
    });
    box.innerHTML = h;
  }).catch(function () { box.remove(); });   // never leave a broken or empty box
}

/* ══ READING LAYOUT (v9.1, opt-in) — pill, Rate / Comment / Like popups, accordions ══
   Runs only when SIGNAL_ARTICLE.layout === 'reading'. Likes and comments appear only when the backend says they are switched on
   (counts call: likesEnabled / commentsEnabled), so no per-article switch exists. */
var READING = CFG.layout === 'reading';
SG.reading = READING;
var WHO_KEY = 'sigWho', DEV_KEY = 'sigKey', memKey = null;
function getWho() { try { var w = JSON.parse(localStorage.getItem(WHO_KEY) || 'null'); return w && w.n && w.e ? w : null; } catch (e) { return null; } }
function setWho(w) { try { localStorage.setItem(WHO_KEY, JSON.stringify(w)); } catch (e) {} }
function clearWho() { try { localStorage.removeItem(WHO_KEY); } catch (e) {} }
function deviceKey() {
  var k = null; try { k = localStorage.getItem(DEV_KEY); } catch (e) {}
  if (k && /^[0-9a-f]{32}$/.test(k)) return k;
  if (memKey) return memKey;
  var a = new Uint8Array(16);
  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(a); else for (var i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256);
  k = Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  memKey = k; try { localStorage.setItem(DEV_KEY, k); } catch (e) {}
  return k;
}
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function maskEmail(e) { var i = e.indexOf('@'); return e.charAt(0) + '***' + e.slice(i); }
var validEmail = function (e) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e); };
var STAR = '<svg viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>';
var ICON = {
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-9-9a5 5 0 0 1 9-3 5 5 0 0 1 9 3c-2 4.6-9 9-9 9z"/></svg>',
  chat: '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  send: '<svg viewBox="0 0 24 24"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>',
  mail: '<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="3 7 12 13 21 7"/></svg>'
};
var rd = { likes: 0, comments: 0, likesOn: false, commentsOn: false, liked: false, editMin: 60 };

/* ── pill ── */
function buildPill() {
  var p = document.createElement('div'); p.className = 'sg-pill'; p.id = 'sgPill'; p.setAttribute('aria-label', 'Reader actions');
  p.innerHTML =
    '<button type="button" id="sgLike" aria-label="Like" hidden>' + ICON.heart + '<span id="sgLikeN">0</span></button>' +
    '<button type="button" id="sgCom" aria-label="Comment" hidden>' + ICON.chat + '<span id="sgComN">0</span></button>' +
    '<button type="button" id="sgRate" aria-label="Rate this article">' + STAR + '<span>Rate</span></button>' +
    '<button type="button" id="sgSubscribe" aria-label="Subscribe to The Signal">' + ICON.mail + '</button>' +
    '<button type="button" id="sgShare" aria-label="Share">' + ICON.send + '</button>';
  document.body.appendChild(p);
  $('sgLike').addEventListener('click', onLike);
  $('sgCom').addEventListener('click', function () { openPop('comment'); });
  $('sgRate').addEventListener('click', function () { openPop('rate'); });
  $('sgSubscribe').addEventListener('click', function () { openModal('subscribeModal'); });
  $('sgShare').addEventListener('click', handleShare);
}
function paintCounts() {
  var l = $('sgLike'), c = $('sgCom');
  if (l) { l.hidden = !rd.likesOn; $('sgLikeN').textContent = rd.likes; l.classList.toggle('liked', rd.liked); l.setAttribute('aria-pressed', rd.liked ? 'true' : 'false'); }
  if (c) { c.hidden = !rd.commentsOn; $('sgComN').textContent = rd.comments; }
}
function loadCounts() {
  if (!FILE || breakerOpen()) return;
  var t = withTimeout(6000);
  fetch(API + '?action=counts&articles=' + encodeURIComponent(FILE), t.opts).then(function (r) { t.done(); return r.json(); }).then(function (d) {
    if (!d || d.ok === false || typeof d.likesEnabled === 'undefined') return;   // backend without comments: pill keeps only Rate, Share, More
    var c = (d.counts && d.counts[FILE]) || {};
    rd.likesOn = !!d.likesEnabled; rd.commentsOn = !!d.commentsEnabled;
    rd.likes = +c.likes || 0; rd.comments = +c.comments || 0; rd.editMin = +d.editWindowMinutes || 60;
    paintCounts(); loadLikeState();
  }).catch(function () { t.done(); });
}
function loadLikeState() {
  var w = getWho(); if (!w || !rd.likesOn) return;
  postAction({ action: 'like-state', article: FILE, email: w.e, key: deviceKey() }).then(function (d) {
    if (d && d.ok !== false) { rd.liked = !!d.liked; if (typeof d.count === 'number') rd.likes = d.count; paintCounts(); }
  }).catch(function () {});
}

/* ── popup ── */
var pop = null, popMode = '', stars = 0;
function ensurePop() {
  if (pop) return pop;
  pop = document.createElement('div'); pop.className = 'sg-rm'; pop.id = 'sgPop';
  pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-modal', 'true');
  pop.addEventListener('click', function (e) { if (e.target === pop) closePop(); });
  pop.addEventListener('touchmove', function (e) { if (!/^(TEXTAREA|INPUT)$/.test(e.target.tagName)) e.preventDefault(); }, { passive: false });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pop.classList.contains('on')) closePop(); });
  document.body.appendChild(pop); return pop;
}
var popY = 0, popKeep = 0, lastY = window.pageYOffset || 0;
/* Remember where the reader is while no popup is open (a live value is safer than sampling at tap time). */
window.addEventListener('scroll', function () { if (!popMode) lastY = window.pageYOffset || 0; }, { passive: true });
function holdScroll(ms) {
  clearInterval(popKeep); var end = Date.now() + (ms || 900);
  popKeep = setInterval(function () { if (Math.abs((window.pageYOffset || 0) - popY) > 2) window.scrollTo(0, popY); if (Date.now() > end && !popMode) clearInterval(popKeep); if (Date.now() > end + 60000) clearInterval(popKeep); }, 50);
}
function closePop() { if (pop) pop.classList.remove('on'); popMode = ''; window.scrollTo(0, popY); holdScroll(900); }
function idBlock() {
  var w = getWho();
  if (w) return '<p class="as" id="sgAs">As ' + esc(w.n) + ' (' + esc(maskEmail(w.e)) + ') &middot; <a id="sgNot">Not you?</a></p>';
  return '<div id="sgId"><div class="row"><input id="sgNm" placeholder="Name" aria-label="Name" autocomplete="name"><input id="sgEm" type="email" placeholder="Email" aria-label="Email" autocomplete="email"></div>' +
    '<p class="why">Why we ask: one reader, one voice. Your email keeps ratings and comments genuine and stops fake ones. It is never shown to anyone.</p></div>';
}
function readWho(msg) {
  var w = getWho(); if (w) return w;
  var n = $('sgNm').value.trim(), e = $('sgEm').value.trim();
  if (!n || !validEmail(e)) { say(msg, 'Please add your name and a valid email.', '#ff8a80'); return null; }
  return { n: n, e: e };
}
function openPop(mode, extra) {
  var p = ensurePop(); if (!popMode) popY = lastY; popMode = mode; stars = 0; extra = extra || {};
  var title = { rate: 'Rate this article', comment: 'Add a comment', like: 'Like this article', unlike: 'Your like', note: extra.title || 'Note' }[mode];
  var h = '<div class="box"><i class="grab"></i><div class="hd"><h3 id="sgPopT">' + esc(title) + '</h3><button class="x" type="button" id="sgX" aria-label="Close">&#10005;</button></div>';
  if (mode === 'rate') {
    h += '<div class="stars" id="sgStars">' + [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" data-n="' + n + '" aria-label="' + n + ' star' + (n > 1 ? 's' : '') + '">' + STAR + '</button>'; }).join('') + '</div>';
    h += idBlock() + '<div id="sgFbW" hidden><textarea id="sgTx" placeholder="Your comment" aria-label="Your comment"></textarea></div>';
    h += '<div class="btns"><button type="button" class="addfb" id="sgAdd">+ Add a comment</button><button class="send" id="sgGo" type="button">Send</button></div>';
  } else if (mode === 'comment') {
    h += '<textarea id="sgTx" class="tall" placeholder="Your comment" aria-label="Your comment" maxlength="1000"></textarea>' + idBlock();
    h += '<input class="hp" id="sgHp" tabindex="-1" autocomplete="off" aria-hidden="true">';
    h += '<div class="btns"><span class="why" style="margin:0">Appears on the Signal home page.</span><button class="send" id="sgGo" type="button">Post</button></div>';
  } else if (mode === 'like') {
    h += '<p class="say">Add your name and email to like this article. You can change your mind later.</p>' + idBlock();
    h += '<div class="btns"><span></span><button class="send" id="sgGo" type="button">Like</button></div>';
  } else if (mode === 'unlike') {
    h += '<p class="say">You liked this. Remove your like?</p><div class="btns"><button class="quiet" id="sgKeep" type="button">Keep it</button><button class="send" id="sgGo" type="button">Remove like</button></div>';
  } else {
    h += '<p class="say">' + esc(extra.text || '') + '</p><div class="btns"><span></span><button class="send" id="sgGo" type="button">OK</button></div>';
  }
  h += '<div class="msg" id="sgMsg" role="status" aria-live="polite"></div></div>';
  p.setAttribute('aria-labelledby', 'sgPopT'); p.innerHTML = h; p.classList.add('on');
  $('sgX').addEventListener('click', closePop);
  var not = $('sgNot'); if (not) not.addEventListener('click', function () { clearWho(); rd.liked = false; paintCounts(); openPop(mode, extra); });
  if (mode === 'rate') {
    qsa('#sgStars button').forEach(function (b) { b.addEventListener('click', function () {
      stars = +b.getAttribute('data-n'); qsa('#sgStars button').forEach(function (x) { x.classList.toggle('f', +x.getAttribute('data-n') <= stars); }); $('sgMsg').textContent = ''; }); });
    $('sgAdd').addEventListener('click', function () { var w = $('sgFbW'), open = w.hidden; w.hidden = !open; this.textContent = open ? '\u2212 Hide comment' : '+ Add a comment'; $('sgMsg').textContent = ''; });
    $('sgGo').addEventListener('click', submitRate);
  } else if (mode === 'comment') $('sgGo').addEventListener('click', submitComment);
  else if (mode === 'like') $('sgGo').addEventListener('click', function () { var m = $('sgMsg'), w = readWho(m); if (!w) return; setWho(w); setLike(true, w, true); });
  else if (mode === 'unlike') { $('sgKeep').addEventListener('click', closePop); $('sgGo').addEventListener('click', function () { setLike(false, getWho(), true); }); }
  else $('sgGo').addEventListener('click', closePop);
  var first = p.querySelector('textarea,input:not(.hp),.send');
  var touch = window.matchMedia && matchMedia('(pointer:coarse)').matches;
  if (first && first.focus && (!touch || mode === 'comment')) { try { first.focus({ preventScroll: true }); } catch (e) {} }
  holdScroll(1500);
  emit('modal-open', { id: 'sgPop', mode: mode });
}
function popBusy(on) { var b = $('sgGo'); if (b) b.disabled = on; }
function submitRate() {
  var m = $('sgMsg'), tx = $('sgTx').value.trim();
  if (!stars && !tx) { say(m, 'Please tap a star.', '#ff8a80'); return; }
  var w = readWho(m); if (!w) return;
  say(m, 'Sending\u2026', '#ccc'); popBusy(true);
  postAction({ action: 'rate', article: articleName(), stars: stars, comment: tx, name: w.n, email: w.e }).then(function (d) {
    if (!d || !d.ok) throw new Error(d && d.error);
    setWho(w); say(m, 'Thank you.', '#8fd48f'); if (stars) $('sgRate').classList.add('rated');
    emit('submitted', { action: 'rate' }); setTimeout(closePop, 1300);
  }).catch(function (e) { say(m, 'Something went wrong. Please try again.', '#ff8a80'); popBusy(false); });
}
function submitComment() {
  var m = $('sgMsg'), tx = $('sgTx').value.trim();
  if (!tx) { say(m, 'Please write your comment.', '#ff8a80'); return; }
  var w = readWho(m); if (!w) return;
  say(m, 'Sending\u2026', '#ccc'); popBusy(true);
  postAction({ action: 'comment-post', article: FILE, email: w.e, name: w.n, key: deviceKey(), text: tx, hp: $('sgHp').value }).then(function (d) {
    if (!d || !d.ok) { say(m, (d && d.error) || 'Something went wrong. Please try again.', '#ff8a80'); popBusy(false); return; }
    setWho(w); if (d.status === 'Live') { rd.comments += 1; paintCounts(); }
    var box = pop.querySelector('.box'); var go = $('sgGo');
    box.querySelector('textarea').hidden = true; var ib = $('sgId'); if (ib) ib.hidden = true; var as = $('sgAs'); if (as) as.hidden = true;
    var why = box.querySelector('.btns .why'); if (why) why.hidden = true;
    var p2 = document.createElement('p'); p2.className = 'say'; p2.textContent = d.message || 'Thank you.'; box.querySelector('.hd').after(p2);
    m.textContent = ''; var done = go.cloneNode(false); done.textContent = 'Done'; done.disabled = false; done.addEventListener('click', closePop); go.parentNode.replaceChild(done, go);
    emit('submitted', { action: 'comment-post' });
  }).catch(function () { say(m, 'Something went wrong. Please try again.', '#ff8a80'); popBusy(false); });
}
function onLike() {
  var w = getWho();
  if (!w) { openPop('like'); return; }
  if (rd.liked) openPop('unlike'); else setLike(true, w, false);
}
function setLike(on, w, fromPop) {
  if (!w) return;
  var m = fromPop ? $('sgMsg') : null; if (m) { say(m, 'Saving\u2026', '#ccc'); popBusy(true); }
  postAction({ action: 'like-set', article: FILE, email: w.e, name: w.n, key: deviceKey(), liked: !!on }).then(function (d) {
    if (!d || !d.ok) {
      var t = (d && d.error) || 'Something went wrong. Please try again.';
      if (fromPop) { say(m, t, '#ff8a80'); popBusy(false); } else openPop('note', { title: 'Like', text: t });
      return;
    }
    rd.liked = !!d.liked; if (typeof d.count === 'number') rd.likes = d.count; paintCounts();
    if (fromPop) closePop();
  }).catch(function () { if (fromPop) { say(m, 'Something went wrong. Please try again.', '#ff8a80'); popBusy(false); } });
}

/* ── accordions: one open at a time, Close button, scroll to the opened row ── */
var ACC = '.accordion details.item';
function initAccordions() {
  document.addEventListener('toggle', function (e) {
    var d = e.target;
    if (d && d.matches && d.matches(ACC) && d.open) {
      qsa(ACC + '[open]').forEach(function (o) { if (o !== d) o.open = false; });
      setTimeout(function () { d.scrollIntoView({ block: 'start', behavior: 'auto' }); }, 40);
    }
  }, true);
  qsa(ACC + ' .detail-body').forEach(function (body) {
    if (body.querySelector('.close-btn')) return;
    var det = body.closest('details'), b = document.createElement('button');
    b.type = 'button'; b.className = 'close-btn'; b.innerHTML = 'Close &times;';
    b.addEventListener('click', function () { det.open = false; setTimeout(function () { det.scrollIntoView({ block: 'start', behavior: 'auto' }); }, 40); });
    body.appendChild(b);
  });
  SG.on('tab', function () { qsa(ACC + '[open]').forEach(function (o) { o.open = false; }); });
}
function syncHeader() {
  var h = document.querySelector('header'); if (h) document.documentElement.style.setProperty('--hdr', h.offsetHeight + 'px');
}
function initReading() {
  document.documentElement.classList.add('sg-reading');
  buildPill(); initAccordions(); syncHeader(); window.addEventListener('resize', syncHeader);
  var bar = document.querySelector('.eng-bar'); if (bar && bar.parentNode) bar.parentNode.removeChild(bar);
  loadCounts();
}
SG.openRate = function () { openPop('rate'); };
SG.rd = rd;

/* ══ TIER 2 POPUP CITATIONS (config: SIGNAL_ARTICLE.CITATIONS) and ACCORDION ══ */
function openCitation(n) {
  var c = (CFG.CITATIONS || {})[n]; if (!c) return;
  $('citation-modal-title').textContent = c.title; $('citation-modal-text').textContent = c.text;
  openModal('citationModal');
}
function initCitations() {
  qsa('.cite-marker').forEach(function (m) {
    m.setAttribute('role', 'button'); m.tabIndex = 0;
    m.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); m.click(); } });
  });
}
function toggleAcc(trigger) {
  var body = trigger.nextElementSibling; if (!body) return;
  var open = body.classList.toggle('open'); trigger.classList.toggle('open', open);
  trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
}

/* ══ COMPAT GLOBALS — existing inline onclick="..." markup keeps working ══ */
var G = { switchToTab: switchToTab, openModal: openModal, closeModal: closeModal, handleShare: handleShare,
  copyCitation: copyCitation, submitSubscribe: submitSubscribe, submitFeedback: submitFeedback, submitRating: submitRating,
  setStars: setStars, toggleAcc: toggleAcc, openCitation: openCitation, loadSeriesBox: loadSeriesBox,
  syncEditionNumber: syncEditionNumber, refreshWhatsAppLink: refreshWhatsAppLink };
Object.keys(G).forEach(function (k) { if (typeof window[k] === 'undefined') window[k] = G[k]; });   // never overwrite an article's own override
Object.assign(SG, { switchToTab: switchToTab, openModal: openModal, closeModal: closeModal });

/* ══ BOOT ══ */
function boot() {
  if (!FILE) warn('config', 'SIGNAL_ARTICLE.CURRENT_FILENAME is missing');
  var tabsOk = FLAGS.tabs ? safe('tabs', initTabs) : true;
  /* tabs are up: cancel the head fail-safe so inactive tabs may stay collapsed. If tabs failed, the fail-safe fires and everything shows. */
  if (tabsOk) { SG.ready = true; if (window.__sgFailsafe) { clearTimeout(window.__sgFailsafe); window.__sgFailsafe = null; } }
  if (READING) safe('reading', initReading);
  if (FLAGS.modals) safe('modals', initModals);
  if (FLAGS.share) safe('share', refreshWhatsAppLink);
  if (FLAGS.citations) safe('citations', initCitations);
  if (FLAGS.edition) safe('edition', syncEditionNumber);
  if (FLAGS.series) safe('series', loadSeriesBox);
  /* 'ready' fires after DOMContentLoaded so article scripts loaded with defer (which run after this file) can listen for it.
     Late listeners: use Signal.whenReady(fn), which calls fn at once if ready has already fired. */
  var fire = function () { SG.isReady = true; emit('ready', { version: VERSION }); };
  if (document.readyState === 'complete') fire(); else document.addEventListener('DOMContentLoaded', fire);
}
SG.whenReady = function (fn) { if (SG.isReady) { try { fn({ version: VERSION }); } catch (e) { warn('whenReady', e); } } else SG.on('ready', fn); };
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
