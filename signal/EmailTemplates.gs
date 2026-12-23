// ============================================================
// EMAIL TEMPLATES — Phase 3                           v1.3.7 (Salutation from the master list in welcomes); v1.3.6 (anandsinhausa.com footer is a tappable link in your own letters); v1.3.5 (welcome sells The Signal with three start-here editions; links in notes; soft look; first-rating thank-you)
// File: EmailTemplates.gs  (its own file in the project, next to EmailControl.gs; replace the whole file when updating)
//
// Pure rendering. Nothing in this file sends to a reader. The only function
// that sends anything is sendAllTemplateSamples(), which sends to the
// TEST_INBOX Script Property and nowhere else.
//
// FOUR LAYOUTS
//   A  Compact reader acknowledgment   EM-01 03 05 07 08 09
//   B  Plain frame for your own words  EM-02 04 06 12
//   C  Editorial announcement/newsletter EM-10 11  (the "left-hand" design)
//   D  Internal alert                  EM-13 14   (built by EmailControl, framed here)
//
// DESIGN RULES: 600 px, tables + inline CSS, HTTPS absolute image URLs with alt
// text, plain-text alternative for every message, no JavaScript, no web fonts,
// light colour scheme declared, masthead on a baked cream plate so it stays
// readable when a mail app forces dark mode.
//
// BRANDING is in the EM_BRAND block below: change a file name or a colour in
// one place. Images live at https://anandsinhausa.com/assets/email/
// ============================================================

const EM_VERSION = '1.9.0';   // 1.9.0: invitation in the magazine style; refined wording; 1.8.0: welcome email for a referred friend (all areas on, link to choose); 1.7.0: REFER A FRIEND block with a Refer button in announcements; 1.6.0: friend invitation reads as a personal note from the inviter; 1.5.0: 'Refer a friend' line in announcements and the friend invitation email emInvite_; 1.4.1: greeting handles titles (Dr. Venkat), initials and brackets; 1.4.0: announcement can carry a personal letter (d.note, d.personal), the reader's subjects and a 'Change what you receive' link

const EM_BRAND = {
  base:        'https://anandsinhausa.com/assets/email/',
  plate:       'signal-masthead-plate-960.png',   // black masthead on cream (opaque)
  emblem:      'signal-emblem-192.png',
  emblemSmall: 'signal-emblem-96.png',
  siteUrl:     'https://anandsinhausa.com/signal/',
  homeUrl:     'https://anandsinhausa.com/',
  postalAddress: '',                               // optional; shown in the footer of newsletters when filled
  ink: '#1a1a1a', deep: '#111111', gold: '#D4AF37', goldText: '#8a6d12', cream: '#F4F1EB', ivory: '#FBF9F4',
  outer: '#E9E4D8', text: '#222222', muted: '#6b6b6b', rule: '#e0d8cc',
  serif: "Georgia,'Times New Roman',Times,serif",
  sans:  "'Helvetica Neue',Helvetica,Arial,sans-serif",
};

// ---------------- small helpers ----------------
function emE_(s) { return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;'); }
function emImg_(file) { return EM_BRAND.base + file; }
function emFirst_(name) { const f = String(name || '').trim().split(/\s+/)[0]; return (f && f.toLowerCase() !== 'anonymous' && f.toLowerCase() !== 'reader') ? f : ''; }
// v1.3.7: a Salutation you typed for the person wins over the default greeting
// v1.4.2: 'Dear' is always present. A Salutation (col D) follows it ('Dear Ravi ji,'); a Salutation already starting with Dear is not doubled.
function emSal_(sal) { let x = String(sal || '').replace(/[\r\n]+/g, ' ').trim().replace(/^dear\s+/i, ''); return x ? 'Dear ' + (/[,.!:;]$/.test(x) ? x : x + ',') : ''; }
// v1.4.1: greeting name from the Name column. Titles keep their surname (Dr. Venkat), a lone initial or empty name becomes 'Dear reader', brackets are dropped, case is tidied.
function emGreet_(name) {
  const cap = function (w) { return (w === w.toLowerCase() || w === w.toUpperCase()) ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : w; };
  const parts = String(name || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!parts.length) return '';
  const f0 = parts[0].replace(/\.$/, '');
  if (/^(dr|prof|professor|mr|mrs|ms|shri|smt|capt|captain|col|gen|maj|hon)$/i.test(f0)) return parts.length > 1 ? cap(f0) + '. ' + cap(parts[parts.length - 1]) : '';
  if (f0.length < 2 || /^(anonymous|reader)$/i.test(f0)) return '';
  return cap(parts[0]);
}
function emHi_(name, sal) { const s = emSal_(sal); if (s) return s; const f = emGreet_(name); return f ? 'Dear ' + f + ',' : 'Dear reader,'; }
// v1.3.5: turn bare https:// addresses in already-escaped text into links (trailing punctuation stays outside the link)
function emLink_(escaped) {
  // v1.3.6: also anandsinhausa.com written without https:// (not inside an email address)
  return String(escaped).replace(/https:\/\/[^\s<]+|(?<![@\w.\/-])anandsinhausa\.com(?:\/[^\s<]*)?/gi, function (u) {
    const m = u.match(/[.,;:)]+$/); const tail = m ? m[0] : ''; const shown = tail ? u.slice(0, -tail.length) : u;
    const href = /^https:/i.test(shown) ? shown : 'https://' + shown;
    return '<a href="' + href + '" style="color:#8a6d1f;text-decoration:underline">' + shown + '</a>' + tail;
  });
}
function emParas_(text, style, link) {
  return String(text || '').split(/\n\s*\n/).filter(function (p) { return p.trim() !== ''; }).map(function (p) {
    return '<p style="margin:0 0 16px;' + (style || '') + '">' + (link ? emLink_(emE_(p.trim())) : emE_(p.trim())).replace(/\n/g, '<br>') + '</p>';
  }).join('');
}
function emBtn_(href, label, bg, fg, align) {
  return '<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="' + (align || 'left') + '" style="margin:6px 0"><tr>' +
    '<td bgcolor="' + bg + '" style="background:' + bg + ';border-radius:3px"><a href="' + emE_(href) + '" style="display:inline-block;padding:14px 34px;font-family:' + EM_BRAND.sans + ';font-size:13px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:' + fg + ';text-decoration:none">' + emE_(label) + '</a></td></tr></table>';
}
function emRuleGold_() { return '<tr><td height="3" bgcolor="' + EM_BRAND.gold + '" style="height:3px;line-height:3px;font-size:0;background:' + EM_BRAND.gold + '">&nbsp;</td></tr>'; }

// The full HTML document around the 600 px card.
function emDoc_(title, preheader, rows) {
  const B = EM_BRAND;
  const pre = preheader ? '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px">' + emE_(preheader) + '&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>' : '';
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>' + emE_(title) + '</title>' +
    '<style>@media only screen and (max-width:520px){.em-wrap{width:100%!important}.em-pad{padding-left:22px!important;padding-right:22px!important}' +
    '.em-stack{display:block!important;width:100%!important;box-sizing:border-box!important}.em-hero-img{width:100%!important;height:auto!important}.em-title{font-size:28px!important}' +
    '.em-author{display:block!important;width:100%!important;box-sizing:border-box!important;border-left:0!important;padding-left:0!important;padding-right:0!important}.em-tag{letter-spacing:2px!important;font-size:9px!important}.em-kick{letter-spacing:2px!important}.em-btn td{width:100%!important}}</style></head>' +
    '<body style="margin:0;padding:0;background:' + B.outer + '" bgcolor="' + B.outer + '">' + pre +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + B.outer + '" style="background:' + B.outer + '"><tr><td align="center" style="padding:24px 10px">' +
    '<table role="presentation" class="em-wrap" width="600" cellpadding="0" cellspacing="0" border="0" bgcolor="' + B.ivory + '" style="width:600px;max-width:600px;background:' + B.ivory + ';border:1px solid ' + B.rule + '">' + rows +
    '</table></td></tr></table></body></html>';
}

// Small mark for layout B: your own words already carry your sign-off, so no second signature.
function emMark_(role, home) {
  const B = EM_BRAND;
  if (home) return '<div style="font-family:' + B.sans + ';font-size:12px;color:' + B.muted + '">Anand Sinha &middot; <a href="https://anandsinhausa.com" style="color:' + B.muted + '">anandsinhausa.com</a></div>';
  return '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td valign="middle" style="padding-right:10px"><img src="' + emImg_(B.emblemSmall) + '" width="32" height="32" alt="The Signal" style="display:block;border:0;width:32px;height:32px"></td>' +
    '<td valign="middle" style="font-family:' + B.sans + ';font-size:12px;color:' + B.muted + '">' + emE_(role || 'The Signal') + ' &middot; <a href="' + B.siteUrl + '" style="color:' + B.muted + '">anandsinhausa.com/signal</a></td></tr></table>';
}
// Signature block shared by A and C
function emSignature_(name, role, noEmblem) {
  const B = EM_BRAND;
  return '<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:8px"><tr>' +
    (noEmblem ? '' : '<td valign="middle" style="padding-right:12px"><img src="' + emImg_(B.emblemSmall) + '" width="40" height="40" alt="The Signal" style="display:block;border:0;width:40px;height:40px"></td>') +
    '<td valign="middle" style="font-family:' + B.serif + ';font-size:15px;line-height:1.4;color:' + B.text + '"><strong>' + emE_(name || 'Anand Sinha') + '</strong><br><span style="font-style:italic;color:' + B.muted + '">' + (noEmblem ? '<a href="https://anandsinhausa.com" style="color:' + B.muted + '">' + emE_(role || 'anandsinhausa.com') + '</a>' : emE_(role || 'The Signal') + ' &middot; <a href="' + B.siteUrl + '" style="color:' + B.muted + '">anandsinhausa.com/signal</a>') + '</span></td></tr></table>';
}

// ============================================================
// LAYOUT A — compact reader acknowledgment
// ============================================================
function emLayoutA_(o) {
  // o: {title, preheader, paras[], button:{label,href}, reason, extraHtml}
  const B = EM_BRAND;
  // o.brand (default THE SIGNAL) and o.noEmblem let a message from the home page carry Anand Sinha's name instead of The Signal's
  const head = '<tr><td bgcolor="' + B.ink + '" style="background:' + B.ink + ';padding:14px 28px" class="em-pad"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>' +
    (o.noEmblem ? '' : '<td valign="middle" style="padding-right:12px"><img src="' + emImg_(B.emblemSmall) + '" width="40" height="40" alt="" style="display:block;border:0;width:40px;height:40px"></td>') +
    '<td valign="middle" style="font-family:' + B.serif + ';font-size:15px;letter-spacing:4px;color:#ffffff;' + (o.noEmblem ? 'padding:10px 0' : '') + '">' + emE_(o.brand || 'THE SIGNAL') + '</td></tr></table></td></tr>' + emRuleGold_();
  const body = '<tr><td class="em-pad" style="padding:30px 32px 8px;font-family:' + B.serif + ';font-size:16px;line-height:1.7;color:' + B.text + '">' +
    '<h1 style="margin:0 0 18px;font-family:' + B.serif + ';font-size:22px;line-height:1.3;font-weight:700;color:#000000">' + emE_(o.title) + '</h1>' +
    emParas_(o.paras.join('\n\n')) +
    (o.button ? '<div style="margin:8px 0 22px">' + emBtn_(o.button.href, o.button.label, B.gold, '#000000') + '<div style="clear:both"></div></div>' : '') +
    (o.afterButton ? emParas_(o.afterButton, 'font-size:14px;color:' + B.muted) : '') +
    '</td></tr>' +
    '<tr><td class="em-pad" style="padding:6px 32px 26px">' + emSignature_('Anand Sinha', o.sigRole || 'The Signal', o.noEmblem) + '</td></tr>' +
    (o.subscribe ? '<tr><td class="em-pad" style="padding:20px 32px 22px;border-top:1px solid ' + B.rule + ';background:' + B.cream + '"><div style="font-family:' + B.serif + ';font-size:15px;line-height:1.6;color:' + B.text + ';margin:0 0 12px">' + emE_(o.subscribe.lead) + '</div>' + emBtn_(o.subscribe.href, o.subscribe.label, B.gold, '#000000') + '<div style="clear:both"></div></td></tr>' : '');
  const foot = '<tr><td class="em-pad" style="padding:16px 32px;border-top:1px solid ' + B.rule + ';font-family:' + B.sans + ';font-size:12px;line-height:1.6;color:' + B.muted + '">' + emE_(o.reason) + (o.unsubUrl ? ' <a href="' + emE_(o.unsubUrl) + '" style="color:' + B.muted + '">Unsubscribe</a>.' : '') + '</td></tr>';
  return emDoc_(o.title, o.preheader, head + body + foot);
}

// ============================================================
// LAYOUT B — plain frame for your own words
// ============================================================
function emDocSoft_(title, preheader, rows) {
  // v1.3.4: a quiet page for personal notes - very light background, no card border, no colour bar
  const B = EM_BRAND; const bg = '#FBFAF6';
  const pre = preheader ? '<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;font-size:1px;line-height:1px">' + emE_(preheader) + '&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>' : '';
  return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>' + emE_(title) + '</title>' +
    '<style>@media only screen and (max-width:520px){.em-wrap{width:100%!important}.em-pad{padding-left:20px!important;padding-right:20px!important}}</style></head>' +
    '<body style="margin:0;padding:0;background:' + bg + '" bgcolor="' + bg + '">' + pre +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + bg + '" style="background:' + bg + '"><tr><td align="center" style="padding:18px 10px">' +
    '<table role="presentation" class="em-wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px">' + rows +
    '</table></td></tr></table></body></html>';
}
function emLayoutB_(o) {
  // o: {title, body, sigName, sigRole, reason, home, unsubUrl}. v1.3.4: soft look. Your own words carry your sign-off, so a "home" note has no second signature.
  const B = EM_BRAND;
  const mark = o.home ? '' : '<tr><td class="em-pad" style="padding:0 34px 22px">' + emMark_(o.sigRole, false) + '</td></tr>';
  const body = '<tr><td class="em-pad" style="padding:26px 34px 14px;font-family:' + B.serif + ';font-size:17px;line-height:1.75;color:' + B.text + '">' + emParas_(o.body, '', true) + '</td></tr>' + mark +
    '<tr><td class="em-pad" style="padding:12px 34px;border-top:1px solid #ebe6da;font-family:' + B.sans + ';font-size:12px;line-height:1.6;color:' + B.muted + '">' + emE_(o.reason) +
    (o.unsubUrl ? ' <a href="' + emE_(o.unsubUrl) + '" style="color:' + B.muted + '">Unsubscribe</a>.' : '') + '</td></tr>';
  return emDocSoft_(o.title, o.preheader || '', body);
}

// ============================================================
// LAYOUT C — editorial announcement / newsletter (the left-hand design)
// ============================================================
function emMasthead_(dateLabel, issueLabel) {
  const B = EM_BRAND;
  const line = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="height:1px;line-height:1px;font-size:0;background:' + B.gold + '">&nbsp;</td></tr></table>';
  return '<tr><td bgcolor="' + B.cream + '" align="center" class="em-pad" style="background:' + B.cream + ';padding:24px 32px 0">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="24%" valign="middle">' + line + '</td>' +
    '<td align="center" valign="middle" style="padding:0 10px;font-family:' + B.sans + ';font-size:11px;letter-spacing:3px;text-transform:uppercase;color:' + B.goldText + ';white-space:nowrap">Anand Sinha presents</td>' +
    '<td width="24%" valign="middle">' + line + '</td></tr></table>' +
    '<img src="' + emImg_(B.plate) + '" width="300" alt="The Signal" style="display:block;margin:10px auto 0;border:0;width:300px;max-width:100%;height:auto">' +
    '<div class="em-tag" style="font-family:' + B.sans + ';font-size:10px;letter-spacing:4px;text-transform:uppercase;color:' + B.ink + ';padding:2px 0 16px">Perspectives &bull; Analysis &bull; Insight</div></td></tr>' +
    '<tr><td bgcolor="' + B.cream + '" class="em-pad" style="background:' + B.cream + ';padding:0 32px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ' + B.gold + '"><tr>' +
    '<td style="padding-top:10px;font-family:' + B.sans + ';font-size:11px;letter-spacing:2px;text-transform:uppercase;color:' + B.ink + '">' + emE_(dateLabel) + '</td>' +
    '<td align="right" style="padding-top:10px;font-family:' + B.sans + ';font-size:11px;letter-spacing:2px;text-transform:uppercase;color:' + B.ink + '">' + emE_(issueLabel) + '</td></tr></table></td></tr>';
}
function emHero_(o) {
  // o: {category, title, subtitle, heroUrl, heroAlt}
  const B = EM_BRAND;
  const text = '<div style="font-family:' + B.sans + ';font-size:11px;letter-spacing:2px;text-transform:uppercase;color:' + B.gold + '">' + emE_(o.category || '') + '</div>' +
    '<div class="em-title" style="font-family:' + B.serif + ';font-size:34px;line-height:1.14;font-weight:700;color:#ffffff;padding:12px 0 14px">' + emE_(o.title) + '</div>' +
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="48" height="3" bgcolor="' + B.gold + '" style="width:48px;height:3px;line-height:3px;font-size:0;background:' + B.gold + '">&nbsp;</td></tr></table>' +
    (o.subtitle ? '<div style="font-family:' + B.serif + ';font-size:16px;line-height:1.55;font-style:italic;color:#e8e2d4;padding-top:14px">' + emE_(o.subtitle) + '</div>' : '');
  let inner;
  if (o.heroUrl) {
    inner = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
      '<td class="em-stack em-pad" width="58%" valign="middle" style="padding:30px 8px 30px 32px">' + text + '</td>' +
      '<td class="em-stack" width="42%" valign="middle" align="right"><img class="em-hero-img" src="' + emE_(o.heroUrl) + '" width="252" alt="' + emE_(o.heroAlt || '') + '" style="display:block;border:0;width:252px;max-width:100%;height:auto"></td></tr></table>';
  } else {
    inner = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="em-pad" style="padding:30px 32px">' + text + '</td></tr></table>';
  }
  return '<tr><td bgcolor="' + B.deep + '" style="background:' + B.deep + '">' + inner + '</td></tr>';
}
function emFooterC_(d, reason) {
  const B = EM_BRAND;
  return '<tr><td class="em-pad" style="padding:22px 32px 6px;border-top:3px solid ' + B.gold + '">' + emSignature_('Anand Sinha', 'Author & Editor, The Signal') + '</td></tr>' +
    '<tr><td class="em-pad" style="padding:10px 32px 24px;font-family:' + B.sans + ';font-size:12px;line-height:1.7;color:' + B.muted + '">' + emE_(reason) +
    (d.unsubUrl ? ' <a href="' + emE_(d.unsubUrl) + '" style="color:' + B.muted + '">Unsubscribe</a>.' : '') +
    (B.postalAddress ? '<br>' + emE_(B.postalAddress) : '') + '</td></tr>';
}

// v1.4.0: the reader's subjects (ticked = gold) and the signed link to change them
function emPrefsRow_(d) {
  const B = EM_BRAND;
  const chip = function (p) {
    return '<span style="display:inline-block;margin:0 6px 8px 0;padding:5px 12px;border-radius:14px;font-family:' + B.sans + ';font-size:12px;' +
      (p.on ? 'background:' + B.gold + ';color:#000000;font-weight:700' : 'background:#ece8dc;color:#8a8a8a;text-decoration:line-through') + '">' + (p.on ? '&#10003; ' : '') + emE_(p.name) + '</span>';
  };
  return '<tr><td class="em-pad" style="padding:6px 32px 22px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' + B.cream + ';border:1px solid ' + B.rule + ';border-radius:3px"><tr><td style="padding:16px 20px">' +
    '<div style="font-family:' + B.sans + ';font-size:11px;letter-spacing:2px;text-transform:uppercase;color:' + B.goldText + ';margin-bottom:10px">Your Signal, your subjects</div>' +
    '<div style="line-height:1.2">' + d.prefs.map(chip).join('') + '</div>' +
    '<div style="font-family:' + B.serif + ';font-size:14px;line-height:1.6;color:' + B.text + ';padding-top:4px">You receive new editions on the subjects ticked above. <a href="' + emE_(d.prefsUrl) + '" style="color:#8a6d1f;font-weight:700">Change what you receive</a></div>' +
    '</td></tr></table></td></tr>';
}

// v1.4.3: a personal letter always closes 'Happy Reading! / Best Regards, / Anand' (not doubled if the intro already has it).
function emClose_(note) { const n = String(note || '').trim(); return n && !/best regards/i.test(n) ? n + '\n\nHappy Reading!\n\nBest Regards,\nAnand' : n; }

function emLayoutC_announce_(d) {
  const B = EM_BRAND;
  const letter = d.personal ? emClose_(d.note) : (d.note || '');
  const parts = [];
  parts.push(emMasthead_(d.dateLabel, d.issueLabel));
  parts.push(emHero_(d));
  parts.push('<tr><td class="em-pad" style="padding:26px 32px 4px;font-family:' + B.serif + ';font-size:16px;line-height:1.75;color:' + B.text + '">' +
    '<p style="margin:0 0 14px">' + emE_(emHi_(d.name, d.salutation)) + '</p>' +
    (letter ? emParas_(letter) : '<p style="margin:0 0 14px">A new edition of The Signal is now live. I hope you find it worth your time.</p>') + '</td></tr>');
  if (!d.personal) parts.push('<tr><td class="em-pad" style="padding:6px 32px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>' +
    '<td class="em-author" width="150" valign="top" style="padding-right:18px;font-family:' + B.serif + ';font-size:16px;line-height:1.4;color:#000000"><strong>Anand Sinha</strong><br><span style="font-style:italic;font-size:14px;color:' + B.muted + '">Author &amp; Editor</span></td>' +
    '<td class="em-author" valign="top" style="border-left:1px solid ' + B.rule + ';padding-left:18px;font-family:' + B.serif + ';font-size:15px;line-height:1.6;color:' + B.text + '">' + emE_(d.deck || '') + '</td></tr></table></td></tr>');
  parts.push('<tr><td class="em-pad" align="center" style="padding:4px 32px 28px"><div class="em-btn">' + emBtn_(d.articleUrl, 'Read the full article \u2192', B.ink, B.cream, 'center') + '</div></td></tr>');
  if (d.prefs && d.prefsUrl) parts.push(emPrefsRow_(d));
  if (d.referUrl) parts.push('<tr><td class="em-pad" style="padding:0 32px 22px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ' + B.rule + '"><tr><td style="padding:18px 0 0;font-family:' + B.serif + ';font-size:14px;line-height:1.6;color:' + B.text + '"><div style="font-family:' + B.sans + ';font-size:11px;letter-spacing:2px;text-transform:uppercase;color:' + B.goldText + ';margin-bottom:6px">Refer a friend</div>If you would like to refer a friend to The Signal, please use the Refer button below. Your friend must opt in to join, and their email address is stored only after they subscribe and give their consent. Thank you.<div style="padding-top:8px">' + emBtn_(d.referUrl, 'Refer', B.gold, '#000000') + '<div style="clear:both"></div></div></td></tr></table></td></tr>');
  parts.push(emFooterC_(d, 'You are receiving this because you subscribed to The Signal.'));
  const html = emDoc_('New from The Signal: ' + d.title, d.preheader || d.deck || d.subtitle || '', parts.join(''));
  const text = ['THE SIGNAL', 'New edition' + (d.dateLabel ? ' \u00b7 ' + d.dateLabel : '') + (d.issueLabel ? ' \u00b7 ' + d.issueLabel : ''), '',
    d.category ? String(d.category).toUpperCase() : '', d.title, d.subtitle || '', '', emHi_(d.name), '',
    letter || 'A new edition of The Signal is now live. I hope you find it worth your time.', '', d.deck || '', '',
    'Read it here: ' + d.articleUrl, '', '\u2014 Anand Sinha \u00b7 anandsinhausa.com/signal', '',
    (d.prefs && d.prefsUrl ? 'You receive: ' + d.prefs.filter(function (p) { return p.on; }).map(function (p) { return p.name; }).join(', ') + '\nChange what you receive: ' + d.prefsUrl + '\n' : ''),
    (d.referUrl ? 'REFER A FRIEND\nIf you would like to refer a friend to The Signal, please use the Refer link below. Your friend must opt in to join, and their email address is stored only after they subscribe and give their consent. Thank you.\nRefer: ' + d.referUrl + '\n' : ''),
    'You are receiving this because you subscribed to The Signal.', d.unsubUrl ? 'Unsubscribe: ' + d.unsubUrl : '', EM_BRAND.postalAddress].filter(function (x, i, a) { return !(x === '' && a[i - 1] === ''); }).join('\n');
  return { html: html, text: text };
}

function emLayoutC_news_(d) {
  const B = EM_BRAND;
  const items = (d.items || []).map(function (it, i) {
    return '<tr><td class="em-pad" style="padding:' + (i ? '20px' : '4px') + ' 32px 0;font-family:' + B.serif + '">' +
      (i ? '<div style="border-top:1px solid ' + B.rule + ';padding-top:20px"></div>' : '') +
      '<div style="font-family:' + B.sans + ';font-size:11px;letter-spacing:2px;text-transform:uppercase;color:' + B.goldText + '">' + emE_(it.category || '') + '</div>' +
      '<div style="font-size:21px;line-height:1.3;font-weight:700;padding:6px 0"><a href="' + emE_(it.url) + '" style="color:#000000;text-decoration:none">' + emE_(it.title) + '</a></div>' +
      '<div style="font-size:15px;line-height:1.65;color:' + B.text + '">' + emE_(it.deck || '') + '</div>' +
      '<div style="padding-top:8px;font-family:' + B.sans + ';font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase"><a href="' + emE_(it.url) + '" style="color:' + B.goldText + ';text-decoration:none">Read \u2192</a></div></td></tr>';
  }).join('');
  const parts = [emMasthead_(d.dateLabel, d.issueLabel),
    emHero_({ category: d.category || 'The Signal \u00b7 This month', title: d.title, subtitle: d.subtitle, heroUrl: d.heroUrl, heroAlt: d.heroAlt }),
    '<tr><td class="em-pad" style="padding:26px 32px 18px;font-family:' + B.serif + ';font-size:16px;line-height:1.75;color:' + B.text + '"><p style="margin:0 0 14px">' + emE_(emHi_(d.name)) + '</p>' + emParas_(d.intro || '') + '</td></tr>',
    items,
    '<tr><td class="em-pad" align="center" style="padding:26px 32px 12px"><div class="em-btn">' + emBtn_(d.allUrl || B.siteUrl, 'See all editions \u2192', B.ink, B.cream, 'center') + '</div></td></tr>',
    d.closing ? '<tr><td class="em-pad" style="padding:6px 32px 12px;font-family:' + B.serif + ';font-size:16px;line-height:1.75;color:' + B.text + '">' + emParas_(d.closing) + '</td></tr>' : '',
    emFooterC_(d, 'You are receiving this monthly roundup because you subscribed to The Signal.')].join('');
  const html = emDoc_(d.subject || ('The Signal \u2014 ' + d.dateLabel), d.preheader || d.subtitle || '', parts);
  const text = ['THE SIGNAL \u2014 ' + (d.dateLabel || ''), '', d.title, d.subtitle || '', '', emHi_(d.name), '', d.intro || ''].concat(
    (d.items || []).map(function (it) { return '\n' + (it.category ? it.category.toUpperCase() + '\n' : '') + it.title + '\n' + (it.deck || '') + '\n' + it.url; }),
    ['', d.closing || '', '', '\u2014 Anand Sinha \u00b7 anandsinhausa.com/signal', '', 'You are receiving this monthly roundup because you subscribed to The Signal.', d.unsubUrl ? 'Unsubscribe: ' + d.unsubUrl : '']).join('\n');
  return { html: html, text: text };
}

// ============================================================
// LAYOUT D frame — used by EmailControl for internal alerts (EM-13, EM-14)
// ============================================================
function emFrameAlert_(inner, footer) {
  const B = EM_BRAND;
  const head = '<tr><td bgcolor="' + B.ink + '" style="background:' + B.ink + ';padding:12px 22px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>' +
    '<td valign="middle" style="padding-right:10px"><img src="' + emImg_(B.emblemSmall) + '" width="32" height="32" alt="" style="display:block;border:0;width:32px;height:32px"></td>' +
    '<td valign="middle" style="font-family:' + B.sans + ';font-size:12px;letter-spacing:3px;color:#ffffff">THE SIGNAL &nbsp;<span style="color:' + B.gold + '">&middot;&nbsp; INTERNAL</span></td></tr></table></td></tr>' + emRuleGold_();
  const body = '<tr><td style="padding:22px;font-family:' + B.serif + ';font-size:16px;line-height:1.65;color:' + B.text + '">' + inner + '</td></tr>' +
    '<tr><td style="padding:12px 22px;border-top:1px solid ' + B.rule + ';font-family:' + B.sans + ';font-size:12px;color:' + B.muted + '">' + (footer || 'Sent by your Signal email system &middot; for you only') + '</td></tr>';
  return emDoc_('Signal internal', '', head + body);
}

// ============================================================
// THE 14 TEMPLATES (EM-07 to EM-12 here; EM-01..06 and EM-13/14 via EmailControl)
// ============================================================
const EM_FROM = {
  contact:       { from: 'contact@anandsinhausa.com',       name: 'Anand Sinha' },
  askanand:      { from: 'askanand@anandsinhausa.com',      name: 'Anand Sinha \u2013 AskAnand' },
  feedback:      { from: 'feedback@anandsinhausa.com',      name: 'The Signal \u2013 Reader Feedback' },
  subscribe:     { from: 'subscribe@anandsinhausa.com',     name: 'The Signal \u2013 Subscriptions' },
  thesignal:     { from: 'thesignal@anandsinhausa.com',     name: 'The Signal' },
  editor:        { from: 'editor@anandsinhausa.com',        name: 'Anand Sinha \u2013 Editor, The Signal' },
  notifications: { from: 'notifications@anandsinhausa.com', name: 'AnandSinhaUSA \u2013 Notifications' },
};
function emMsg_(sender, replyTo, to, subject, html, text) {
  return { to: to, from: sender.from, name: sender.name, replyTo: replyTo || sender.from, subject: subject, html: html, text: text };
}
const EM_SIGTXT = '\n\n\u2014 Anand Sinha\nThe Signal \u00b7 anandsinhausa.com/signal';

// Reader acknowledgments (EM-01 contact, EM-03 AskAnand, EM-05 feedback, EM-05R rating note)
function emAck_(kind, d) {
  const hi = emHi_(d.name); const art = d.article ? ' on \u201c' + d.article + '\u201d' : '';
  const defs = {
    contact:  { sender: EM_FROM.contact,  subject: 'We received your message', title: 'Your message has arrived', home: true,
                p: ['Thank you for writing to me. Your message reached me safely.', 'I read every message myself. If it calls for a reply, I will write to you personally.'] },
    question: { sender: EM_FROM.askanand, subject: 'We received your question \u2014 The Signal', title: 'Your question has arrived',
                p: ['Thank you for sending your question' + art + '.', 'I read every question myself.'] },
    feedback: { sender: EM_FROM.feedback, subject: 'We received your feedback \u2014 The Signal', title: 'Thank you for your feedback',
                p: ['Thank you for sending your feedback' + art + '.', 'I read every note myself, and your comments shape what I write next. If it calls for a reply, I will write to you personally.'] },
    ratechange: { sender: EM_FROM.feedback, subject: 'Thank you \u2014 your new rating is in', title: 'Thank you for rating again',
                p: ['Thank you for rating \u201c' + (d.article || 'this article') + '\u201d again.', 'If your view changed, I would be grateful to know what made you change it \u2014 just reply to this email. It is entirely optional.'] },
    ratefirst: { sender: EM_FROM.feedback, subject: 'Thank you for your rating', title: 'Thank you for rating',
                p: ['Thank you for rating \u201c' + (d.article || 'this article') + '\u201d.', 'Your rating is in, and it helps me decide what to write next. If you would like to say more, just reply to this email. I read every message myself.'] },
    ratecap:  { sender: EM_FROM.feedback, subject: 'Thank you \u2014 we have your ratings', title: 'We have your ratings',
                p: ['We have already received your ratings for \u201c' + (d.article || 'this article') + '\u201d \u2014 thank you for taking the time.', 'Your most recent counted rating stands, and further changes will not be added.'] },
  };
  const x = defs[kind];
  const reason = 'You are receiving this one-time message because you used a form on anandsinhausa.com. It is not a subscription.';
  const sub = d.subscribeUrl ? { lead: 'Would you like new editions of The Signal in your inbox? One tap \u2014 we already have your name and email.', label: 'Subscribe', href: d.subscribeUrl } : null;
  const lay = { title: x.title, preheader: x.p[0], paras: [hi].concat(x.p), reason: reason, subscribe: sub };
  if (x.home) { lay.brand = 'ANAND SINHA'; lay.noEmblem = true; lay.sigRole = 'anandsinhausa.com'; }
  const html = emLayoutA_(lay);
  const sigtxt = x.home ? '\n\n\u2014 Anand Sinha\nanandsinhausa.com' : EM_SIGTXT;
  const text = [hi, ''].concat(x.p.join('\n\n')).join('\n') + sigtxt + (sub ? '\n\nSubscribe to The Signal (one tap): ' + sub.href : '') + '\n\n' + reason;
  return emMsg_(x.sender, x.sender.from, d.to, x.subject, html, text);
}

// Your own replies (EM-02 contact, EM-04 AskAnand, EM-06 feedback)
function emReply_(kind, d) {
  const defs = {
    contact:  { sender: EM_FROM.contact,  subject: d.subject || 'Re: your message', home: true },
    question: { sender: EM_FROM.askanand, subject: d.subject || 'Your question to AskAnand' },
    feedback: { sender: EM_FROM.feedback, subject: d.subject || ('Re: your feedback' + (d.article ? ' on \u201c' + d.article + '\u201d' : '')) },
  };
  const x = defs[kind]; const body = String(d.body || '').trim();
  const reason = x.home ? 'You are receiving this reply because you wrote to Anand Sinha through anandsinhausa.com. You can answer this email directly.' : 'You are receiving this reply because you wrote to The Signal. You can answer this email directly.';
  const html = emLayoutB_({ title: x.subject, body: body, reason: reason, home: !!x.home });
  return emMsg_(x.sender, x.sender.from, d.to, x.subject, html, body + '\n\n' + reason);
}

// EM-07 confirmation request
function emConfirm_(d) {
  const hi = emHi_(d.name);
  const reason = 'You are receiving this because this address was entered on anandsinhausa.com. If it was not you, ignore this email and you will not be subscribed.';
  const paras = [hi, 'Please confirm that you would like to receive new editions of The Signal by email.', 'One click is all it takes.'];
  const html = emLayoutA_({ title: 'Please confirm your subscription', preheader: 'One click to confirm your subscription to The Signal.', paras: paras,
    button: { label: 'Confirm my subscription', href: d.confirmUrl }, afterButton: 'If the button does not work, copy this link into your browser:\n' + d.confirmUrl, reason: reason });
  const text = paras.join('\n\n') + '\n\nConfirm here: ' + d.confirmUrl + EM_SIGTXT + '\n\n' + reason;
  return emMsg_(EM_FROM.subscribe, EM_FROM.subscribe.from, d.to, 'Please confirm your subscription to The Signal', html, text);
}
// EM-08 welcome
// v1.3.5: the welcome says what The Signal is, why it is worth reading and where to start. One wording, also used for the PastReaders welcome notes.
const EM_START_HERE = [
  { lead: 'On faith and civilization', title: 'The Architecture of Amnesia', why: 'If we do not understand our own religion, what exactly are we passing on to our children?', file: 'the-architecture-of-amnesia.html' },
  { lead: 'On politics', title: 'How Stevens Lost Michigan', why: 'Every explanation tells part of the story. None explains how a Senate primary was decided by 15,697 votes.', file: 'michigan-primary-2026.html' },
  { lead: 'On technology', title: 'Who Will Take Care of You When You\u2019re 85?', why: 'Continuous care costs over $300,000 a year, and the machines now entering homes raise a harder question.', file: 'who-will-care-for-you.html' }
];
function emWelcomeText_(name, late, sal, prefsUrl) {
  const picks = EM_START_HERE.map(function (p) { return p.lead + ': ' + p.title + (/[?.!]$/.test(p.title) ? ' ' : '. ') + p.why + '\n' + EM_BRAND.siteUrl + p.file; }).join('\n\n');
  return emHi_(name, sal) + '\n\nWelcome to The Signal, and thank you for subscribing.' + (late ? ' I am sorry this welcome comes late. You should have heard from me sooner.' : '') +
    '\n\nThe Signal is my independent publication on geopolitics, finance, technology, elections and civilizational history. Each edition is one long, carefully sourced piece. It sets out the positions people hold on contested questions instead of taking sides, and it shows its numbers so that you can check them yourself.' +
    '\n\nIf you are not sure where to begin, these three show the range:\n\n' + picks +
    (prefsUrl ? '\n\nYou will receive all five areas to begin with. To choose only the ones you want, use this link at any time:\n' + prefsUrl : '') +
    '\n\nYou will hear from me when a new edition is published. If you have a question, a correction or a subject you would like covered, just reply to this email. I read every message myself.\n\nWith thanks,\nAnand Sinha\nanandsinhausa.com';
}
function emWelcome_(d) {
  const text0 = emWelcomeText_(d.name, false, d.salutation, d.prefsUrl);
  const paras = text0.split('\n\n');
  const html = emLayoutB_({ title: 'Welcome to The Signal', preheader: 'What The Signal is, and three editions to start with.', body: text0, home: true,
    reason: 'You are receiving this because you subscribed to The Signal.', unsubUrl: d.unsubUrl });
  const text = text0 + '\n\nYou are receiving this because you subscribed to The Signal.' + (d.unsubUrl ? '\nUnsubscribe: ' + d.unsubUrl : '');
  return emMsg_(EM_FROM.subscribe, EM_FROM.subscribe.from, d.to, 'Welcome to The Signal', html, text);
}
// EM-09 unsubscribe confirmation
function emUnsub_(d) {
  const hi = emHi_(d.name);
  const paras = [hi, 'You have been unsubscribed from The Signal, and you will not receive further editions by email.', 'If this was a mistake, you can subscribe again at any time from the website. Thank you for reading.'];
  const reason = 'This is a one-time confirmation. No further emails will be sent to this address.';
  const html = emLayoutA_({ title: 'You have been unsubscribed', preheader: 'You will not receive further editions.', paras: paras, button: { label: 'Visit The Signal', href: EM_BRAND.siteUrl }, reason: reason });
  const text = paras.join('\n\n') + '\n\nThe Signal: ' + EM_BRAND.siteUrl + EM_SIGTXT + '\n\n' + reason;
  return emMsg_(EM_FROM.subscribe, EM_FROM.subscribe.from, d.to, 'You have been unsubscribed from The Signal', html, text);
}
// EM-10 new article announcement
function emAnnounce_(d) {
  const r = emLayoutC_announce_(d);
  return emMsg_(EM_FROM.thesignal, EM_FROM.editor.from, d.to, 'New from The Signal: ' + d.title, r.html, r.text);
}
// Friend invitation (Refer.gs). One-time; the friend is added only after tapping the button.
// 1.9.0: magazine look (masthead, personal note, editorial introduction); reads as a note FROM the inviter (display name = inviter; the address stays The Signal's).
function emInvite_(d) {
  const B = EM_BRAND;
  const who = String(d.inviter || '').trim();
  const sig = who ? ((typeof emGreet_ === 'function' ? emGreet_(who) : '') || who.split(' ')[0]) : 'A reader of The Signal';
  const friendFirst = String(d.friend || '').trim().split(' ')[0] || 'there';
  const subject = 'Invitation to subscribe to The Signal';
  const note = String(d.line || '').trim() || 'I subscribe to The Signal and warmly recommend it to you.';
  let when = ''; try { when = Utilities.formatDate(new Date(), CTL_TZ, 'MMMM yyyy'); } catch (e) { when = ''; }
  const about = 'The Signal is an independent publication of long-form analysis on geopolitics, finance and technology, politics and elections, and Bharat\u2019s civilizational story. Each edition is a single, carefully sourced essay. It sets out the competing positions on contested questions without taking sides, and it shows its figures so that readers may judge for themselves.';
  const browse = 'You are welcome to look through the editions before you decide.';
  const browseLink = 'Visit The Signal';
  const micro = 'One tap is all it takes. You will receive all five areas to begin with, and you may narrow them at any time.';
  const out = 'Should you prefer not to subscribe, please disregard this message. You will not be added to any list, and you will not hear from us again.';
  const reason = 'You received this one-time invitation. You are not yet subscribed, and your address is on no list unless you tap the button above. You may unsubscribe at any time.';
  const small = 'font-family:' + B.sans + ';font-size:13px;line-height:1.7;color:' + B.muted;
  const label = function (t) { return '<div style="font-family:' + B.sans + ';font-size:11px;letter-spacing:2px;text-transform:uppercase;color:' + B.goldText + ';padding-bottom:8px">' + emE_(t) + '</div>'; };
  const rows = emMasthead_(when, 'By invitation') +
    '<tr><td class="em-pad" style="padding:28px 32px 4px;font-family:' + B.serif + ';font-size:17px;line-height:1.75;color:' + B.text + '">' + emParas_('Dear ' + friendFirst + ',\n\n' + note) + '<p style="margin:0 0 6px;font-style:italic">' + emE_(sig) + '</p></td></tr>' +
    '<tr><td class="em-pad" style="padding:18px 32px 0"><div style="border-top:1px solid ' + B.rule + ';height:1px;line-height:1px;font-size:1px">&nbsp;</div></td></tr>' +
    '<tr><td class="em-pad" style="padding:20px 32px 6px;font-family:' + B.serif + ';font-size:16px;line-height:1.75;color:' + B.text + '">' + label('About The Signal') + emE_(about) + '</td></tr>' +
    '<tr><td class="em-pad" style="padding:6px 32px 4px;font-family:' + B.serif + ';font-size:15px;line-height:1.7;color:' + B.text + '">' + emE_(browse) + ' <a href="' + emE_(B.siteUrl) + '" style="color:#8a6d1f;font-weight:700">' + emE_(browseLink) + '</a>.</td></tr>' +
    '<tr><td class="em-pad" align="center" style="padding:22px 32px 6px"><div class="em-btn">' + emBtn_(d.joinUrl, 'Yes, add me to The Signal', B.ink, B.cream, 'center') + '</div></td></tr>' +
    '<tr><td class="em-pad" align="center" style="padding:0 32px 16px;' + small + '">' + emE_(micro) + '</td></tr>' +
    '<tr><td class="em-pad" style="padding:0 32px 8px;' + small + '">' + emE_(out) + '</td></tr>' +
    emFooterC_({}, reason);
  const html = emDoc_(subject, note.slice(0, 90), rows);
  const text = 'THE SIGNAL \u00b7 By invitation\n\nDear ' + friendFirst + ',\n\n' + note + '\n\n' + sig + '\n\n-----------\nABOUT THE SIGNAL\n' + about + '\n\n' + browse + ' ' + B.siteUrl + '\n\nYes, add me to The Signal: ' + d.joinUrl + '\n' + micro + '\n\n' + out + '\n\n\u2014 Anand Sinha\nEditor, The Signal\n\n' + reason;
  return emMsg_({ from: EM_FROM.thesignal.from, name: who || 'A reader of The Signal' }, EM_FROM.editor.from, d.to, subject, html, text);
}
// EM-11 newsletter
function emNewsletter_(d) {
  const r = emLayoutC_news_(d);
  return emMsg_(EM_FROM.thesignal, EM_FROM.editor.from, d.to, d.subject || ('The Signal \u2014 ' + d.dateLabel), r.html, r.text);
}
// EM-12 guest author correspondence
function emGuest_(d) {
  const reason = 'You are receiving this because you are corresponding with the editor of The Signal. Reply to this email to continue.';
  const html = emLayoutB_({ title: d.subject, body: d.body, sigName: 'Anand Sinha', sigRole: 'Editor, The Signal', reason: reason });
  return emMsg_(EM_FROM.editor, EM_FROM.editor.from, d.to, d.subject, html, String(d.body).trim() + '\n\n\u2014 Anand Sinha\nEditor, The Signal\n\n' + reason);
}

// ============================================================
// ENGINE ADAPTER — EmailControl calls this for receipts and approved replies
// ============================================================
function emRenderEngine_(tpl, area, src) {
  if (!area || !src) return null;
  const to = String(src[area.email] || '').trim().toLowerCase();
  const d = { to: to, name: src[area.name], article: area.article ? src[area.article] : '' };
  if (tpl === 'receipt') {
    if (src.MsgID && to && typeof ctlLink_ === 'function' && ['contact', 'question', 'feedback'].indexOf(area.key) >= 0) d.subscribeUrl = ctlLink_(String(src.MsgID), 'subscribe');
    return emAck_(area.key, d);
  }
  if (tpl === 'ratecap') return emAck_('ratecap', d);
  if (tpl === 'ratechange') return emAck_('ratechange', d);
  if (tpl === 'ratefirst') return emAck_('ratefirst', d);
  if (tpl === 'reply')   { d.body = String(src.DraftReply || ''); return emReply_(area.key, d); }
  return null;
}

// ============================================================
// SAMPLES — one of everything, with invented data
// ============================================================
function emSampleSrc_(areaKey, extra) {
  const a = CTL_AREAS[areaKey]; const s = { Timestamp: new Date(), MsgID: a.prefix + '-0042', Screen: 'Clean', ScreenReason: '', DraftReply: '', Stars: '' };
  s[a.name] = 'Priya Rao'; s[a.email] = 'reader@example.com';
  s[a.msg] = 'I enjoyed the piece on delimitation. Could you explain what the 1976 freeze actually froze, and why it was extended in 2001?';
  if (a.article) s[a.article] = 'The Count and the Map \u2014 Part III';
  s.DraftReply = 'Dear Priya,\n\nThank you for reading, and for a sharp question. The freeze fixed the number of seats allotted to each state, not the lines of the constituencies. It was extended in 2001 until the first census taken after 2026.\n\nI have set out both sides of the argument in Part III. I would be glad to hear what you make of it.\n\nWith thanks,\nAnand';
  Object.keys(extra || {}).forEach(function (k) { s[k] = extra[k]; });
  return s;
}
function emSampleMessages_() {
  const out = []; const add = function (id, label, msg) { out.push({ id: id, label: label, msg: msg }); };
  const to = 'reader@example.com';
  const cAnn = { name: 'Priya Rao', to: to, dateLabel: 'December 2026', issueLabel: 'Issue 33', category: 'Culture & Civilization', title: 'The Architecture of Amnesia',
    subtitle: 'When a civilization remembers its rituals but forgets the wisdom behind them.',
    deck: 'We have inherited one of the world\u2019s oldest living philosophical traditions. Yet, increasingly, the knowledge that gives meaning to our practices is not being passed on.',
    articleUrl: EM_BRAND.siteUrl + 'architecture-of-amnesia.html', heroUrl: EM_BRAND.base + 'hero-sample.jpg', heroAlt: 'Abstract gold arcs on black',
    note: 'This one took longer than most. I would value your thoughts once you have read it.', unsubUrl: 'https://anandsinhausa.com/signal/unsubscribe-sample' };
  add('EM-01', 'General inquiry acknowledgment', ctlBuild_('receipt', {}, CTL_AREAS.contact, emSampleSrc_('contact')));
  add('EM-02', 'General inquiry response (your words)', ctlBuild_('reply', {}, CTL_AREAS.contact, emSampleSrc_('contact')));
  add('EM-03', 'AskAnand acknowledgment', ctlBuild_('receipt', {}, CTL_AREAS.question, emSampleSrc_('question')));
  add('EM-04', 'AskAnand response (your words)', ctlBuild_('reply', {}, CTL_AREAS.question, emSampleSrc_('question')));
  add('EM-05', 'Article feedback acknowledgment', ctlBuild_('receipt', {}, CTL_AREAS.feedback, emSampleSrc_('feedback')));
  add('EM-05R', 'Rating note (variant of EM-05)', ctlBuild_('ratecap', {}, CTL_AREAS.rate, emSampleSrc_('rate')));
  add('EM-06', 'Article feedback response (your words)', ctlBuild_('reply', {}, CTL_AREAS.feedback, emSampleSrc_('feedback')));
  add('EM-07', 'Subscription confirmation request', emConfirm_({ name: 'Priya Rao', to: to, confirmUrl: ctlBase_() + '?action=confirm&t=SAMPLE' }));
  add('EM-08', 'Subscription welcome', emWelcome_({ name: 'Priya Rao', to: to, unsubUrl: 'https://anandsinhausa.com/signal/unsubscribe-sample' }));
  add('EM-09', 'Unsubscribe confirmation', emUnsub_({ name: 'Priya Rao', to: to }));
  add('EM-10', 'New article announcement', emAnnounce_(cAnn));
  add('EM-10b', 'Announcement without a hero image', emAnnounce_(Object.assign({}, cAnn, { heroUrl: '', note: '' })));
  add('EM-11', 'The Signal newsletter', emNewsletter_({ name: 'Priya Rao', to: to, dateLabel: 'December 2026', issueLabel: 'Roundup', title: 'The Signal \u2014 December 2026', subtitle: 'Three editions you may have missed.',
    intro: 'December brought a long piece on memory, a short one on maps, and the start of a series on how a country counts itself. Here they are.',
    items: [
      { category: 'Culture & Civilization', title: 'The Architecture of Amnesia', deck: 'When a civilization remembers its rituals but forgets the wisdom behind them.', url: EM_BRAND.siteUrl + 'architecture-of-amnesia.html' },
      { category: 'Elections & Politics', title: 'The Count: Who Gets a Seat', deck: 'How apportionment decides what each state is worth in the House.', url: EM_BRAND.siteUrl + 'the-count.html' },
      { category: 'Geopolitics', title: 'The Map: Who Draws Your District', deck: 'The people, the rules and the courts behind every line on the ballot.', url: EM_BRAND.siteUrl + 'the-map.html' }],
    closing: 'Thank you for reading. Reply to this email with a question or a correction; I read everything.', unsubUrl: 'https://anandsinhausa.com/signal/unsubscribe-sample' }));
  add('EM-12', 'Guest author correspondence', emGuest_({ to: 'guest@example.com', subject: 'Your draft for The Signal', body: 'Dear Dr. Mehta,\n\nThank you for sending the draft. I have read it twice and have a few notes on structure and sourcing, which I will send by Friday.\n\nIn the meantime, could you confirm the dates in the third section?\n\nWith thanks,\nAnand' }));
  const rec = { To: '', MsgID: 'CT-0042', IdemKey: 'receipt|CT-0042' };
  add('EM-13a', 'Alert: reply needed (with context pack)', ctlBuild_('alert_review', rec, CTL_AREAS.contact, emSampleSrc_('contact')));
  add('EM-13b', 'Alert: held, needs your decision', ctlBuild_('alert_held', rec, CTL_AREAS.contact, emSampleSrc_('contact', { Screen: 'Held', ScreenReason: 'PROFANITY (idiot); DISPOSABLE (mailinator.com)' })));
  add('EM-13c', 'Alert: new message (no reply planned)', ctlBuild_('alert_info', rec, CTL_AREAS.rate, emSampleSrc_('rate', { Stars: 4, Comment: 'Clear and fair.' })));
  add('EM-13d', 'Daily summary', ctlBuild_('digest', { To: 'EMAILS (last 24h): Sent 6, Queued 1\nCONTACT: new Clean 3, Held 1 | replies waiting for you: 2 | held waiting for you: 1\nBLOCK PROPOSALS awaiting your YES/NO: 1\nMail quota left today: 88\nMode: KillSwitch=RUN, TestMode=ON, RequireEmail=OFF' }, null, null));
  add('EM-14', 'System error notification', ctlBuild_('error', { To: 'send failed for receipt|CT-0042: Service invoked too many times', MsgID: 'CT-0042', IdemKey: 'receipt|CT-0042' }, null, null));
  return out;
}

// Run from the editor. Sends ONLY to TEST_INBOX, every subject tagged [TEST EM-xx].
function sendAllTemplateSamples() {
  const inbox = (PropertiesService.getScriptProperties().getProperty('TEST_INBOX') || '').trim();
  if (!inbox) throw new Error('Set the TEST_INBOX Script Property first.');
  const aliases = GmailApp.getAliases().map(function (a) { return a.toLowerCase(); });
  const list = emSampleMessages_(); let n = 0;
  list.forEach(function (it) {
    const m = it.msg; const opts = { htmlBody: m.html, name: m.name };
    if (m.replyTo) opts.replyTo = m.replyTo;
    if (m.from && aliases.indexOf(m.from.toLowerCase()) > -1) opts.from = m.from;
    GmailApp.sendEmail(inbox, '[TEST ' + it.id + '] ' + m.subject, m.text, opts);
    n++; Utilities.sleep(700);
  });
  try { ctlAudit_('TEMPLATE_SAMPLES_SENT', '', '', n + ' emails', 'editor', 'to test inbox only'); } catch (e) {}
  console.log('Sent ' + n + ' sample emails to the test inbox. None went to readers.');
  return n;
}
