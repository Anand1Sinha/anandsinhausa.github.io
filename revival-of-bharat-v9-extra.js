/* revival-of-bharat-v9-extra.js — Revival of Bharat only. Runs after framework v9 (Signal.whenReady).
   Carries the three things this article has that the shared framework does not:
   1. Accordions: one open at a time, Close button, scroll to the opened row
   2. Source jumps: citation links go to the Sources list at the end of Chapter 5
   3. Subscribe: "What would you like to receive?" areas (framework 9.0.0 subscribe has no areas) */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function qsa(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  /* sticky-header height, used by the CSS scroll-padding */
  function syncOffsets() {
    var h = document.querySelector('header');
    if (h) document.documentElement.style.setProperty('--hdr', h.offsetHeight + 'px');
  }

  /* ══ 1. ACCORDIONS ══ */
  var SEL = '.accordion details.item';
  function closeAllItems(except) { qsa(SEL + '[open]').forEach(function (d) { if (d !== except) d.open = false; }); }
  function addClose(container, details) {
    var row = document.createElement('div'); row.className = 'close-row';
    var btn = document.createElement('button'); btn.type = 'button'; btn.className = 'close-btn';
    btn.innerHTML = 'Close &times;';
    btn.addEventListener('click', function () {
      details.open = false;
      setTimeout(function () { details.scrollIntoView({ block: 'start', behavior: 'auto' }); }, 40);
    });
    row.appendChild(btn); container.appendChild(row);
  }
  function initAccordions() {
    document.addEventListener('toggle', function (e) {
      var d = e.target;
      if (d && d.matches && d.matches(SEL) && d.open) {
        closeAllItems(d);
        setTimeout(function () { d.scrollIntoView({ block: 'start', behavior: 'auto' }); }, 40);
      }
    }, true);
    qsa(SEL + ' .detail-body').forEach(function (body) { addClose(body, body.closest('details')); });
    var src = $('source-details'); if (src) addClose(src, src);
  }

  /* ══ 2. SOURCES ══ */
  function goSource(hash) {
    window.Signal.switchToTab('ch5');
    var det = $('source-details'); if (det) det.open = true;
    var el = document.querySelector(hash);
    /* the framework scrolls smoothly to the top on a tab switch; wait for that before jumping to the entry */
    if (el) setTimeout(function () { el.scrollIntoView({ block: 'start' }); }, 450);
  }
  function initSources() {
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[data-source]');
      if (a) {
        e.preventDefault(); var h = a.getAttribute('href'); goSource(h);
        try { history.replaceState(null, '', h); } catch (x) {}
      }
    });
    function route() { var h = window.location.hash.replace('#', ''); if (h.indexOf('source-') === 0) goSource('#' + h); }
    window.addEventListener('hashchange', route); route();
  }

  /* ══ 3. SUBSCRIBE AREAS ══ */
  var AREAS = ['Geopolitics', 'Finance and Technology', 'Politics and Elections', 'Bharat Civilizational History', 'Sanatana Dharma and Indic Thought'];
  function initSubscribeAreas() {
    var email = $('sub-email'); if (!email || $('sub-all')) return;
    var host = email.closest('.modal-field'); if (!host) return;
    var box = document.createElement('div'); box.className = 'modal-field sub-areas';
    var html = '<label>What would you like to receive?</label>' +
      '<label class="modal-check"><input type="checkbox" id="sub-all" checked> <b>All areas</b></label>';
    AREAS.forEach(function (a) { html += '<label class="modal-check"><input type="checkbox" class="sub-area" value="' + a + '"> ' + a + '</label>'; });
    box.innerHTML = html; host.parentNode.insertBefore(box, host.nextSibling);
    var all = $('sub-all'), boxes = qsa('.sub-area');
    all.addEventListener('change', function () { if (all.checked) boxes.forEach(function (b) { b.checked = false; }); else if (!boxes.some(function (b) { return b.checked; })) all.checked = true; });
    boxes.forEach(function (b) { b.addEventListener('change', function () { if (b.checked) all.checked = false; else if (!boxes.some(function (x) { return x.checked; })) all.checked = true; }); });
  }
  function chosenAreas() {
    var all = $('sub-all'); if (!all || all.checked) return 'ALL';
    var v = qsa('.sub-area:checked').map(function (b) { return b.value; });
    return v.length ? v : 'ALL';
  }
  function submitSubscribe() {
    var S = window.Signal, email = $('sub-email').value.trim(), name = $('sub-name').value.trim(), status = $('sub-status'), btn = document.querySelector('#subscribeModal .modal-submit');
    function say(m, c) { status.textContent = m; status.style.color = c; }
    if (!email) { say('Please enter your email.', '#c00'); return; }
    say('Submitting\u2026', '#666'); if (btn) btn.disabled = true;
    return S.post({ action: 'subscribe', article: S.articleName(), name: name, email: email, areas: chosenAreas() }).then(function (data) {
      if (!(data && data.ok)) throw new Error(data && data.error);
      say('Subscribed. Thank you.', '#2a7a2a');
      setTimeout(function () {
        S.closeModal('subscribeModal'); status.textContent = '';
        $('sub-email').value = ''; $('sub-name').value = '';
        var al = $('sub-all'); if (al) { al.checked = true; qsa('.sub-area').forEach(function (b) { b.checked = false; }); }
        if (btn) btn.disabled = false;
      }, 1600);
    }).catch(function () { say('Something went wrong. Please try again.', '#c00'); if (btn) btn.disabled = false; });
  }

  if (!window.Signal) return;   /* framework did not load: the article stays readable through the head fail-safe */
  window.Signal.whenReady(function () {
    initAccordions(); initSources(); initSubscribeAreas();
    window.submitSubscribe = submitSubscribe;     /* the Subscribe button calls this global at click time */
    document.addEventListener('signal:tab', function () { closeAllItems(); syncOffsets(); });
    window.addEventListener('load', syncOffsets); window.addEventListener('resize', syncOffsets); syncOffsets();
  });
})();
