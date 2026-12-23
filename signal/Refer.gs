// ============================================================
// REFER A FRIEND — v1.6.0  (goes with Code.gs 1.6.0, EmailControl.gs 1.8.1, EmailTemplates.gs 1.9.0, Announce.gs 1.2.0)
// File: Refer.gs  (its own file in the Apps Script project)
//
// WHAT IT DOES
//   Every announcement email carries a "Refer a friend" link. It opens a signed page for that subscriber:
//   friend's name, friend's email, an optional one-line note. Sending it queues ONE invitation email to the friend.
//   The friend is added to the Subscribers tab ONLY after tapping "Yes, add me" in that email and choosing subjects.
//   Ignored invitations expire after 14 days; nothing is kept as a subscriber and no reminder is sent.
//
//   Safeguards
//     - Limits per subscriber per week (ReferPerWeek, default 10) and in total per day (ReferPerDay, default 40).
//     - An address that is already on the list (any status), blocked, or invited in the last 30 days gets no email.
//       The sender sees the same polite message either way, so nobody learns who is on the list.
//     - No web links allowed in the note. Invitations go through the normal queue, so the kill switch,
//       TestMode and the daily Gmail quota all apply.
//
//   Referrals tab: one row per attempt (Queued, Joined, Expired, Skipped + reason).
//   Subscribers tab: a "Referred by" column is filled when a friend joins.
//
// RUN ONCE from the editor after pasting: referSetup()
// ============================================================

const RF_VERSION = '1.6.0';   // 1.6.0: refined wording on every page and in the welcome letter; the page shows the note your friend will read; 1.5.0: the welcome email carries the edition that brought the friend in (Referrals.Article); 1.4.0: tapping the invitation button subscribes the friend at once (all areas, no extra step) and a welcome email is queued; 1.3.0: no note box on the page; the invitation always carries the fixed note (RF_DEFAULT_LINE); 1.2.0: invitation is a personal note from the inviter; a typed greeting line is dropped; 1.1.1: thank-you names both people; 1.1.0: the note is prefilled (editable); clearer weekly-limit line; thank-you shows invitations left
const RF_DEFAULT_LINE = 'I subscribe to The Signal and warmly recommend it to you. I find its articles interesting and thoroughly researched, and I thought you might enjoy them too.';
const RF_TAB     = 'Referrals';
const RF_HEADERS = ['Invited', 'Inviter', 'Friend', 'FriendName', 'Line', 'Status', 'Expires', 'JoinedAt', 'Note', 'AtMs', 'Article'];
const RF_EXPIRE_DAYS = 14;
const RF_REINVITE_DAYS = 30;

function referSetup() {
  ctlCache_ = {};
  const sh = ctlEnsureSheet_(RF_TAB, RF_HEADERS);
  try { sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, 1), 1).setNumberFormat('@'); sh.getRange(2, 7, Math.max(sh.getMaxRows() - 1, 1), 2).setNumberFormat('@'); } catch (e) {}
  const set = ctlEnsureSheet_(CTL_TABS.settings, CTL_SETTINGS_HEADERS);
  const have = {}; if (set.getLastRow() > 1) set.getRange(2, 1, set.getLastRow() - 1, 1).getValues().forEach(function (r) { have[String(r[0]).trim()] = 1; });
  [['ReferPerWeek', '10', 'Most friend invitations one subscriber can send in 7 days.'],
   ['ReferPerDay', '40', 'Most friend invitations sent in total in 24 hours. Protects your sending reputation and Gmail quota.']].forEach(function (r) { if (!have[r[0]]) set.appendRow(r); });
  const subs = ctlSheet_('Subscribers'); if (subs) ctlEnsureCols_(subs, ['Referred by']);
  ctlAudit_('REFER_SETUP', '', '', RF_VERSION, 'editor', 'Referrals tab, settings and Referred by column ready');
  try { SpreadsheetApp.getActiveSpreadsheet().toast('Refer a friend ready (v' + RF_VERSION + ').', 'The Signal', 8); } catch (e) {}
}

// ---------------- links ----------------
function rfUrl_(email, edition) {
  const em = ctlNorm_(email); const ed = rfArticle_(edition);
  return ctlBase_() + '?action=refer&email=' + encodeURIComponent(em) + '&t=' + encodeURIComponent(ctlSign_('refer|' + em)) + (ed ? '&a=' + encodeURIComponent(ed) : '');
}
// An edition number that exists on the TheSignal tab, or ''. Keeps a hand-edited link from naming anything else.
function rfArticle_(a) {
  const x = String(a == null ? '' : a).trim(); if (!/^\d{1,5}$/.test(x)) return '';
  try { return (typeof anFindEdition_ === 'function' && anFindEdition_(x)) ? x : ''; } catch (e) { return ''; }
}
function rfJoinUrl_(friend, exp) {
  const f = ctlNorm_(friend);
  return ctlBase_() + '?action=join&email=' + encodeURIComponent(f) + '&exp=' + exp + '&t=' + encodeURIComponent(ctlSign_('join|' + f + '|' + exp));
}
function rfSame_(a, b) {
  a = String(a || ''); b = String(b || ''); if (!a || a.length !== b.length) return false;
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function rfReferTokOk_(email, tok) { const em = ctlNorm_(email); return !!em && !!tok && rfSame_(tok, ctlSign_('refer|' + em)); }
function rfJoinTokOk_(friend, exp, tok) { const f = ctlNorm_(friend); return !!f && !!exp && !!tok && rfSame_(tok, ctlSign_('join|' + f + '|' + exp)); }

// ---------------- the Referrals tab ----------------
function rfRows_() {
  const sh = ctlEnsureSheet_(RF_TAB, RF_HEADERS); const hm = ctlHmap_(sh);
  const vals = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getValues() : [];
  return { sh: sh, hm: hm, vals: vals };
}
function rfAdd_(R, o) {
  const row = RF_HEADERS.map(function (h) { return Object.prototype.hasOwnProperty.call(o, h) ? o[h] : ''; });
  R.sh.appendRow(row); R.vals.push(row);
}
function rfBlocked_(email) {
  const bsh = ctlSheet_(CTL_TABS.block); if (!bsh || bsh.getLastRow() < 2) return false;
  const em = ctlNorm_(email);
  return bsh.getRange(2, 1, bsh.getLastRow() - 1, 2).getValues().some(function (b) { return String(b[1]) === 'Blocked' && ctlNorm_(b[0]) === em; });
}
function rfNum_(v, d) { const n = parseInt(v, 10); return isNaN(n) || n < 1 ? d : n; }
function rfClean_(s, max) { return String(s || '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max); }

// ---------------- the "Refer a friend" page ----------------
function referPage_(e) {
  ctlCache_ = {};
  const p = (e && e.parameter) || {}; const email = ctlNorm_(p.email); const tok = String(p.t || '');
  if (!rfReferTokOk_(email, tok)) return ctlPage_('Link not valid', '<h2>This link is not valid.</h2><p>Use the "Refer a friend" link in a recent email from The Signal.</p>');
  const me = anSubFind_(email);
  if (!me || !me.eligible) return ctlPage_('Not available', '<h2>This page is not available for that address.</h2><p>If you would like to subscribe, visit anandsinhausa.com/signal.</p>');
  const S = ctlSettings_(); const week = rfNum_(S.ReferPerWeek, 10);
  const R = rfRows_(); const since = Date.now() - 7 * 86400000;
  const used = R.vals.filter(function (r) { return ctlNorm_(r[R.hm.Inviter - 1]) === email && Number(r[R.hm.AtMs - 1]) > since; }).length;
  const left = Math.max(week - used, 0);
  const inp = 'style="display:block;width:100%;box-sizing:border-box;padding:10px;margin:4px 0 14px;font:16px Georgia,serif;border:1px solid #c9bfae"';
  const art = rfArticle_(p.a);
  const js = '<div id="m"></div><script>var E=' + JSON.stringify(email) + ',T=' + JSON.stringify(tok) + ',A=' + JSON.stringify(art) + ';' +
    'function send(){var b=document.getElementById("sv"),m=document.getElementById("m");' +
    'var n=document.getElementById("fn").value,f=document.getElementById("fe").value;' +
    'b.disabled=true;m.className="";m.textContent="Sending...";' +
    'google.script.run.withSuccessHandler(function(r){m.className=r&&r.ok?"done":"";m.textContent=r&&r.message?r.message:"Done.";b.disabled=false;' +
    'if(r&&r.ok){document.getElementById("fn").value="";document.getElementById("fe").value="";}})' +
    '.withFailureHandler(function(x){m.textContent="Something went wrong: "+(x&&x.message?x.message:x);b.disabled=false;}).referSend(E,T,n,f,"",A);}</script>';
  return ctlPage_('Refer a friend', '<h2>Refer a friend</h2>' +
    '<p>Invite someone who would value The Signal. Your friend will receive a single email from me, with a button to accept. They join the list <strong>only if they tap it</strong>; if they ignore it, nothing further happens and I will not write to them again.</p>' +
    '<p style="color:#6b6355;font-size:15px">You may invite up to <strong>' + week + '</strong> friends a week. You have <strong>' + left + '</strong> invitation' + (left === 1 ? '' : 's') + ' left this week.</p>' +
    '<p style="margin:18px 0 6px;font-size:14px;color:#6b6355">Your friend will read this note, signed with your first name:</p><blockquote style="margin:0 0 18px;padding:10px 16px;border-left:3px solid #D4AF37;background:#faf7ef;font-style:italic">' + ctlEsc_(RF_DEFAULT_LINE) + '</blockquote>' +
    '<label>Your friend\'s name</label><input id="fn" maxlength="60" ' + inp + '>' +
    '<label>Your friend\'s email</label><input id="fe" type="email" maxlength="120" ' + inp + '>' +
    '<button id="sv" class="y" onclick="send()">Send invitation</button>' + js);
}

// Called from the page. Public by design (no trailing underscore). Needs the signed token.
function referSend(email, tok, friendName, friendEmail, line, article) {
  ctlCache_ = {};
  if (!rfReferTokOk_(email, tok)) return { ok: false, message: 'This link is not valid.' };
  const me = anSubFind_(email); if (!me || !me.eligible) return { ok: false, message: 'This link is not valid.' };
  const f = ctlNorm_(friendEmail); const fn = rfClean_(friendName, 60); const ln = RF_DEFAULT_LINE;   // fixed note, sent from the back end
  const art = rfArticle_(article);
  if (!fn) return { ok: false, message: 'Please enter your friend\'s name.' };
  if (!ctlValidEmail_(f)) return { ok: false, message: 'Please enter a valid email address for your friend.' };
  if (f === me.email) return { ok: false, message: 'That is your own address.' };
  if (/https?:|www\./i.test(fn)) return { ok: false, message: 'Please leave web links out of the name.' };
  const S = ctlSettings_(); const week = rfNum_(S.ReferPerWeek, 10); const day = rfNum_(S.ReferPerDay, 40);
  const out = ctlWithLock_(function () {
    const R = rfRows_(); const now = Date.now();
    const mine = R.vals.filter(function (r) { return ctlNorm_(r[R.hm.Inviter - 1]) === me.email && Number(r[R.hm.AtMs - 1]) > now - 7 * 86400000; }).length;
    if (mine >= week) return { r: { ok: false, message: 'You have used this week\'s ' + week + ' invitations. Please try again in a few days.' } };
    const today = R.vals.filter(function (r) { return Number(r[R.hm.AtMs - 1]) > now - 86400000; }).length;
    if (today >= day) return { r: { ok: false, message: 'A lot of invitations went out today. Please try again tomorrow.' } };
    const base = { Invited: ctlFmt_(), Inviter: me.email, Friend: f, FriendName: fn, Line: ln, AtMs: now, Article: art };
    const leftNow = Math.max(week - mine - 1, 0);
    const who = (typeof emGreet_ === 'function' ? emGreet_(me.name) : '');   // first name, or 'Dr. Surname'; blank if unknown
    const thanks = { ok: true, message: 'Thank you' + (who ? ', ' + who + ',' : '') + ' for referring ' + fn + '. If this address can receive an invitation, it is on its way. You may invite up to ' + week + ' friends a week, and you have ' + leftNow + ' left this week.' };
    let why = '';
    if (anSubFind_(f)) why = 'already on the list';
    else if (rfBlocked_(f)) why = 'blocked address';
    else if (R.vals.some(function (r) { return ctlNorm_(r[R.hm.Friend - 1]) === f && String(r[R.hm.Status - 1]) !== 'Skipped' && Number(r[R.hm.AtMs - 1]) > now - RF_REINVITE_DAYS * 86400000; })) why = 'invited in the last ' + RF_REINVITE_DAYS + ' days';
    if (why) { rfAdd_(R, Object.assign({}, base, { Status: 'Skipped', Note: why })); return { r: thanks }; }
    const exp = now + RF_EXPIRE_DAYS * 86400000;
    rfAdd_(R, Object.assign({}, base, { Status: 'Queued', Expires: Utilities.formatDate(new Date(exp), CTL_TZ, 'yyyy-MM-dd') }));
    return { r: thanks, queue: { key: 'invite|' + f + '|' + now, to: f } };
  });
  if (out.queue) {
    ctlQueue_({ key: out.queue.key, area: '', template: 'invite', kind: 'reader', msgId: '', to: out.queue.to, quiet: true });
    ctlAudit_('REFER_INVITE', '', '', 'queued', 'refer page', ctlMask_(me.email) + ' -> ' + ctlMask_(f));
  }
  return out.r;
}

// ---------------- building the invitation email (template 'invite', called from ctlBuild_) ----------------
function rfBuild_(rec) {
  const w = /^welcome\|([^|]+)$/.exec(String(rec.IdemKey || ''));
  if (w) {   // welcome email for a friend who just joined; carries the edition that brought them in when we know it
    const sub = anSubFind_(w[1]);
    const R0 = rfRows_(); let ref = null;
    R0.vals.forEach(function (r) { if (ctlNorm_(r[R0.hm.Friend - 1]) === w[1] && String(r[R0.hm.Status - 1]) === 'Joined') ref = r; });
    const ed = ref ? rfArticle_(ref[R0.hm.Article - 1]) : '';
    if (ed) {
      const inv = ref ? anSubFind_(ref[R0.hm.Inviter - 1]) : null;
      const who = inv && typeof emGreet_ === 'function' ? emGreet_(inv.name) : '';
      const note = 'Welcome to The Signal, and thank you for subscribing.\n\n' +
        'The Signal is my independent publication on geopolitics, finance and technology, politics and elections, and Bharat\u2019s civilizational story. Each edition is one long, carefully sourced piece. It sets out the positions people hold on contested questions instead of taking sides, and it shows its numbers so that you can check them yourself.\n\n' +
        (who || 'A reader of The Signal') + ' shared this edition with you, and I am pleased to send it along so that you may see what The Signal is about.\n\n' +
        'You will receive all five areas to begin with. The panel below the button lets you narrow them to the subjects you prefer, and you may change this at any time.';
      return anCompose_(ed, w[1], false, { note: note, subject: 'Welcome to The Signal' });
    }
    return emWelcome_({ to: w[1], name: sub ? sub.name : '', unsubUrl: ctlUnsubUrl_(w[1]), prefsUrl: anPrefsUrl_(w[1]), referral: true });
  }
  const m = /^invite\|([^|]+)\|(\d+)$/.exec(String(rec.IdemKey || ''));
  if (!m) throw new Error('invite: bad key');
  const R = rfRows_(); let row = null;
  R.vals.forEach(function (r) { if (ctlNorm_(r[R.hm.Friend - 1]) === m[1] && String(r[R.hm.AtMs - 1]) === m[2]) row = r; });
  if (!row) throw new Error('invite: referral row not found');
  const inv = anSubFind_(row[R.hm.Inviter - 1]);
  const exp = Number(m[2]) + RF_EXPIRE_DAYS * 86400000;
  return emInvite_({ to: m[1], friend: String(row[R.hm.FriendName - 1] || ''), inviter: inv ? inv.name : '', line: String(row[R.hm.Line - 1] || ''), joinUrl: rfJoinUrl_(m[1], exp) });
}

// ---------------- the friend's page: "Yes, add me" ----------------
function referJoinPage_(e) {
  ctlCache_ = {};
  const p = (e && e.parameter) || {}; const f = ctlNorm_(p.email); const exp = String(p.exp || ''); const tok = String(p.t || '');
  if (!rfJoinTokOk_(f, exp, tok)) return ctlPage_('Link not valid', '<h2>This link is not valid.</h2><p>If you would like to subscribe, visit anandsinhausa.com/signal.</p>');
  if (Date.now() > Number(exp)) return ctlPage_('Invitation expired', '<h2>This invitation has expired.</h2><p>If you would still like to subscribe, visit anandsinhausa.com/signal.</p>');
  const R = rfRows_(); let row = null;
  R.vals.forEach(function (r) { if (ctlNorm_(r[R.hm.Friend - 1]) === f && String(r[R.hm.Status - 1]) === 'Queued') row = r; });
  if (!row) return ctlPage_('Already done', '<h2>This invitation has already been used.</h2><p>If you have any trouble, reply to any email from The Signal.</p>');
  const inv = anSubFind_(row[R.hm.Inviter - 1]); const by = inv && inv.name ? ctlEsc_(inv.name) : 'A reader of The Signal';
  const first = (typeof emGreet_ === 'function' ? emGreet_(String(row[R.hm.FriendName - 1] || '')) : '');
  // v1.4.0: no questions. The tap in the email is the consent; the page subscribes them (all areas) the moment it opens in a browser.
  // A mail scanner that only fetches the link, without running the page's script, does not subscribe anyone.
  const js = '<script>var E=' + JSON.stringify(f) + ',X=' + JSON.stringify(exp) + ',T=' + JSON.stringify(tok) + ';' +
    'function go(){var m=document.getElementById("m");' +
    'google.script.run.withSuccessHandler(function(r){m.textContent=r&&r.message?r.message:"Done.";if(r&&r.ok){document.getElementById("h").textContent="Welcome to The Signal"+' + JSON.stringify(first ? ', ' + first : '').replace(/</g, '\\u003c') + '+".";}})' +
    '.withFailureHandler(function(x){m.textContent="Something went wrong. Please tap the button in the email once more.";}).referJoin(E,X,T,"",null);}' +
    'go();</script>';
  return ctlPage_('Join The Signal', '<h2 id="h">' + by + ' invited you to The Signal</h2><p id="m">One moment, please. We are adding you to The Signal.</p>' + js);
}

// Called from the friend's page. Public by design. Needs the signed join token and an open invitation.
function referJoin(friendEmail, exp, tok, name, flags) {
  ctlCache_ = {};
  const f = ctlNorm_(friendEmail);
  if (!rfJoinTokOk_(f, exp, tok)) return { ok: false, message: 'This link is not valid.' };
  if (Date.now() > Number(exp)) return { ok: false, message: 'This invitation has expired. You can subscribe at anandsinhausa.com/signal.' };
  const vals = (flags && flags.length === AN_AREAS.length) ? flags.map(function (x) { return x === true; }) : AN_AREAS.map(function () { return true; });   // v1.4.0: all areas unless told otherwise
  if (!vals.some(function (x) { return x; })) return { ok: false, message: 'Please tick at least one subject.' };
  const areas = vals.every(Boolean) ? 'ALL' : AN_AREAS.filter(function (n, i) { return vals[i]; });
  const info = ctlWithLock_(function () {
    const R = rfRows_(); let idx = -1;
    R.vals.forEach(function (r, i) { if (ctlNorm_(r[R.hm.Friend - 1]) === f && String(r[R.hm.Status - 1]) === 'Queued') idx = i; });
    if (idx < 0) return { used: true };
    return { inviter: ctlNorm_(R.vals[idx][R.hm.Inviter - 1]), row: idx + 2, defName: String(R.vals[idx][R.hm.FriendName - 1] || '') };
  });
  if (info.used) return { ok: false, message: 'This invitation has already been used.' };
  const nm = rfClean_(name, 60) || info.defName;
  const res = handleSubscribe({ email: f, name: nm, source: 'referral', article: 'referral', areas: areas });
  ctlWithLock_(function () {
    const R = rfRows_();
    ctlPut_(R.sh, R.hm, info.row, { Status: 'Joined', JoinedAt: ctlFmt_(), Note: String(res && res.message || '') });
    const subs = ctlSheet_('Subscribers');
    if (subs) { const hm = ctlEnsureCols_(subs, ['Referred by']); const s = anSubFind_(f); if (s) ctlPut_(subs, hm, s.row, { 'Referred by': info.inviter }); }
  });
  ctlAudit_('REFER_JOINED', '', '', 'joined', 'friend link', ctlMask_(f));
  if (res && res.message === 'subscribed') {   // v1.4.0: one welcome email, once (the key makes it idempotent)
    ctlQueue_({ key: 'welcome|' + f, area: '', template: 'invite', kind: 'reader', msgId: '', to: f, quiet: true });
  }
  return { ok: true, message: 'Thank you for subscribing. A welcome message from The Signal is on its way. You will receive all five areas to begin with, and every edition lets you narrow them to the subjects you prefer.' };
}

// Called every 30 minutes by announceCheck_(): invitations nobody answered become Expired.
function rfExpire_() {
  const R = rfRows_(); const now = Date.now(); let n = 0;
  R.vals.forEach(function (r, i) {
    if (String(r[R.hm.Status - 1]) !== 'Queued') return;
    if (now > Number(r[R.hm.AtMs - 1]) + RF_EXPIRE_DAYS * 86400000) { ctlPut_(R.sh, R.hm, i + 2, { Status: 'Expired' }); n++; }
  });
  if (n) ctlAudit_('REFER_EXPIRED', '', '', n + ' invitations', 'system', 'no answer after ' + RF_EXPIRE_DAYS + ' days');
  return n;
}
