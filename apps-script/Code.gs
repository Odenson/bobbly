/**
 * Blobby mail sorter (Google Apps Script). No AI, plain rules.
 *
 * SAFETY: this script only adds a label and moves a thread out of the Inbox
 * (archive). It never deletes, never marks spam, never unsubscribes, never sends.
 * Every move is written to a Google Sheet so it can be undone.
 *
 * Actions (called by the Blobby desktop app as a web app):
 *   ?action=status   label counts and last run
 *   ?action=preview  report only, changes nothing
 *   ?action=sort     applies labels and archives (max CONFIG.MAX_THREADS per run)
 *   ?action=undo     puts the last sort run back in the Inbox
 *   ?action=changes  lists recent moves from the log (read only)
 * Every call needs &token=<CONFIG.SECRET>.
 */

// Bump when behaviour changes. Every doGet reply carries it; Blobby warns if it is older than expected.
var SCRIPT_VERSION = 2;

var CONFIG = {
  SECRET: 'CHANGE-ME-to-a-long-random-phrase',
  MAX_THREADS: 100,        // threads looked at per run
  LABELS: {
    junk: 'ai-junk-reviewed',
    subs: 'ai-subscriptions',
    orders: 'ai-order-status',
    review: 'ai-to-review'
  }
};

// ---------------------------------------------------------------- rules data

// Rule 0: senders that always stay in the Inbox. Domain matches include subdomains.
var PROTECTED_SENDERS = [
  'paypal.com.au', 'iinet.net.au', 'agl.com.au', 'cba.com.au', 'commbank.com.au',
  'vicroads.vic.gov.au', 'accounts.google.com', 'mail.anthropic.com', 'link.com',
  'tm.openai.com', 'lightspeedhq.com', 'cex.io', 'linkt.com.au', 'thelott.com',
  'whittlesea.vic.gov.au', 'teamapp.com', 'drawnames.com.au', 'danmurphys.com.au',
  'friend@example.com'
];
var PROTECT_SUBJECT = /\b(receipts?|invoices?|tax invoice|bills?|billing|verification|verify|security alert|password|passcode|one-time|your code|sign-?in)\b/i;
var AGL_PROTECT_SUBJECT = /\b(bill|overdue|payment|statement|usage|account|invoice|reminder|meter)\b/i;

// Rule 3, 7, 8, 9: plain junk.
var JUNK_SENDERS = [
  'sbs.com.au', 'temuemail.com', 'temuofficial.com', 'linkedin.com', 'seek.com.au',
  'uber.com', 'revolut.com', 'woolworths.com.au', 'tasmanbutchers.com.au',
  'flightcentre.com.au', 'iselect.com.au', 'marrinergroup.com.au', 'tegdainty.com',
  'jaycar.com.au', 'artisansbottega.com.au', 'ikea.com.au', 'fullife.com.au',
  'msi.email', 'uggexpress.com.au', 'abc.net.au', 'sevenrooms.com',
  'velocityfrequentflyer.com', 'shop.app', 'dansnews.com.au', 'steampowered.com',
  'quora.com', 'codecademy.com', 'datacamp.com', 'avast.com', 'tenniscomms.com.au',
  'spika.com.au', 'superdry.com.au', 'news.paypal.com', 'ihg.com', 'engage.canva.com',
  'postman.com', 'grammarly.com', 'coursera.org', 'moulinrougemusical.com',
  'winctrl.com', 'berettaaustralia.com.au', 'desky.com.au', 'g.shopifyemail.com',
  'noreply-photos@google.com', 'google-gemini-noreply@google.com',
  'amazonmusic.com', 'store-news@amazon.com.au'
];

var SUBS_SENDERS = [
  'ssaa.org.au', 'ssaavic.com.au', 'medium.com', 'email.claude.com',
  'feedback@australiansuper.com', 'googlealerts-noreply@google.com',
  'email.openai.com', 'creator.patreon.com'
];

var ORDER_SENDERS = [
  'orders@order.temu.com', 't.shopifyemail.com', 'notifications.auspost.com.au', 'judge.me'
];

var AMAZON_ORDER_SUBJECT = /\b(order|ordered|ship|shipped|shipment|deliver|delivered|delivery|track|tracking|return|refund|dispatch|dispatched|arriv)/i;
var BOOKING_PROTECT = /(booking|reservation|confirm|message from|payment|your stay|property|reply|respond|cancel|change|fraud)/i;
var BOOKING_PROMO = /(deal|genius|price drop|% off|newsletter|save|offer|inspiration|ideas|trip)/i;
var MEDIBANK_PROTECT = /(terms|t&cs|policy|cover|claim|premium|membership|payment|statement|updating)/i;
var MEDIBANK_PROMO = /(rewards|offer|earn|points|win|prize|discount)/i;
var WORLDVISION_ACCOUNT = /(account|update|donation|receipt|payment|sponsor)/i;

// Mail from these gets judged by a person, never auto-junked by the Promotions rule.
var NEVER_PROMO_JUNK = [
  'medibank.com.au', 'australiansuper.com', 'cba.com.au', 'commbank.com.au',
  'booking.com', 'worldvision.com.au'
];

// ---------------------------------------------------------------- classifier

function emailOf(s) {
  s = String(s || '');
  var m = /<([^>]+)>/.exec(s);
  return (m ? m[1] : s).trim().toLowerCase();
}

function matchSender(email, list) {
  var domain = email.indexOf('@') >= 0 ? email.split('@')[1] : email;
  for (var i = 0; i < list.length; i++) {
    var d = list[i];
    if (d.indexOf('@') >= 0) { if (email === d) return true; }
    else if (domain === d || domain.slice(-(d.length + 1)) === '.' + d) return true;
  }
  return false;
}

function isGov(email) {
  var domain = email.split('@')[1] || '';
  return /(^|\.)gov(\.[a-z]{2})?$/.test(domain);
}

function keep(rule) { return { action: 'keep', rule: rule }; }
function to(label, rule) { return { action: label, rule: rule }; }

/**
 * info: { from, subject, replied, starred, promo, bulk }
 * returns { action: 'keep' | 'junk' | 'subs' | 'orders' | 'review', rule: string }
 */
function classify(info) {
  var from = emailOf(info.from);
  var subj = String(info.subject || '');

  // Rule 0: protection first.
  if (info.starred) return keep('0 starred');
  if (info.replied) return keep('0 you have replied to this person or thread');
  var isMembersAgl = matchSender(from, ['members.agl.com.au']);
  if (isMembersAgl) {
    if (AGL_PROTECT_SUBJECT.test(subj)) return keep('0 AGL account mail');
    return to('junk', '9 AGL promo');
  }
  if (matchSender(from, PROTECTED_SENDERS)) return keep('0 protected sender');
  if (isGov(from)) return keep('0 government');
  if (PROTECT_SUBJECT.test(subj)) return keep('0 receipt, bill, code or security subject');

  // Booking.com (0a, 8b)
  if (matchSender(from, ['booking.com'])) {
    if (BOOKING_PROTECT.test(subj)) return keep('0a Booking.com stay mail');
    if (BOOKING_PROMO.test(subj)) return to('junk', '8b Booking.com promo');
    return to('review', '11 Booking.com unclear');
  }
  // Medibank (0b, 8a)
  if (matchSender(from, ['medibank.com.au'])) {
    if (MEDIBANK_PROTECT.test(subj)) return keep('0b Medibank account mail');
    if (MEDIBANK_PROMO.test(subj)) return to('junk', '8a Medibank promo');
    return to('review', '11 Medibank unclear');
  }

  // Amazon (6, 6a)
  if (matchSender(from, ['amazon.com.au', 'amazon.com']) && !matchSender(from, ['store-news@amazon.com.au'])) {
    return AMAZON_ORDER_SUBJECT.test(subj) ? to('orders', '6 Amazon order') : to('junk', '6a Amazon non-order');
  }

  // Orders before junk so orders@order.temu.com beats Temu marketing.
  if (matchSender(from, ORDER_SENDERS)) return to('orders', '6 order sender');
  if (matchSender(from, ['worldvision.com.au'])) {
    return WORLDVISION_ACCOUNT.test(subj) ? to('review', '11 World Vision account') : to('subs', 'World Vision');
  }
  if (matchSender(from, SUBS_SENDERS)) return to('subs', '1-5 subscription');
  if (matchSender(from, ['calendar-notification@google.com'])) return to('review', '11 daily agenda');
  if (matchSender(from, JUNK_SENDERS)) return to('junk', '3-9 junk sender');

  // Rule 10: Gmail Promotions tab.
  if (info.promo && !matchSender(from, NEVER_PROMO_JUNK)) return to('junk', '10 Promotions tab');

  // Rule 11: anything else. Only bulk-looking mail goes to review; personal mail stays put.
  if (info.bulk) return to('review', '11 unrecognised bulk mail');
  return keep('personal mail, not matched');
}

// ---------------------------------------------------------------- Gmail plumbing

function me_() { return Session.getEffectiveUser().getEmail().toLowerCase(); }

function repliedToSet_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('repliedTo');
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  var set = {};
  var threads = GmailApp.search('in:sent newer_than:365d', 0, 300);
  var msgs = GmailApp.getMessagesForThreads(threads);
  for (var i = 0; i < msgs.length; i++) {
    for (var j = 0; j < msgs[i].length; j++) {
      var m = msgs[i][j];
      if (m.getFrom().toLowerCase().indexOf(me_()) < 0) continue;
      ['getTo', 'getCc'].forEach(function (fn) {
        String(m[fn]() || '').split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).forEach(function (p) {
          var e = emailOf(p); if (e) set[e] = 1;
        });
      });
    }
  }
  try { var s = JSON.stringify(set); if (s.length < 90000) cache.put('repliedTo', s, 21600); } catch (e) {}
  return set;
}

function ensureLabels_() {
  var out = {};
  Object.keys(CONFIG.LABELS).forEach(function (k) {
    var n = CONFIG.LABELS[k];
    out[k] = GmailApp.getUserLabelByName(n) || GmailApp.createLabel(n);
  });
  return out;
}

function header_(msg, name) { try { return String(msg.getHeader(name) || ''); } catch (e) { return ''; } }

function scan_(limit) {
  var threads = GmailApp.search('in:inbox -label:' + CONFIG.LABELS.junk + ' -label:' + CONFIG.LABELS.subs +
    ' -label:' + CONFIG.LABELS.orders + ' -label:' + CONFIG.LABELS.review, 0, limit);
  var promoIds = {};
  GmailApp.search('in:inbox category:promotions', 0, 200).forEach(function (t) { promoIds[t.getId()] = 1; });
  var replied = repliedToSet_();
  var msgsByThread = GmailApp.getMessagesForThreads(threads);
  var me = me_();
  var out = [];
  for (var i = 0; i < threads.length; i++) {
    var t = threads[i], msgs = msgsByThread[i];
    if (!msgs.length) continue;
    var first = msgs[0];
    var from = emailOf(first.getFrom());
    var iSent = msgs.some(function (m) { return m.getFrom().toLowerCase().indexOf(me) >= 0; });
    var hasDraft = msgs.some(function (m) { return m.isDraft(); });
    var info = {
      from: first.getFrom(),
      subject: first.getSubject(),
      replied: iSent || hasDraft || !!replied[from],
      starred: t.hasStarredMessages(),
      promo: !!promoIds[t.getId()],
      bulk: !!header_(first, 'List-Unsubscribe') || /bulk|list/i.test(header_(first, 'Precedence'))
    };
    var d = classify(info);
    out.push({ thread: t, id: t.getId(), from: first.getFrom(), subject: first.getSubject(), action: d.action, rule: d.rule, unread: t.isUnread() });
  }
  return out;
}

function summarise_(rows, mode) {
  var counts = { junk: 0, subs: 0, orders: 0, review: 0, keep: 0 };
  var samples = { junk: [], subs: [], orders: [], review: [] };
  rows.forEach(function (r) {
    counts[r.action]++;
    if (samples[r.action] && samples[r.action].length < 6) {
      samples[r.action].push({ from: r.from.replace(/<.*>/, '').trim() || r.from, subject: r.subject, rule: r.rule });
    }
  });
  var items = rows.map(function (r) {
    return { id: r.id, from: r.from.replace(/<.*>/, '').trim() || r.from, subject: r.subject, label: r.action, rule: r.rule, unread: !!r.unread };
  });
  return { mode: mode, account: me_(), scanned: rows.length, counts: counts, samples: samples, items: items,
           wouldMove: counts.junk + counts.subs + counts.orders + counts.review };
}

// ---------------------------------------------------------------- log sheet

function logSheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('LOG_SHEET_ID');
  var ss;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create('Blobby move log');
    ss.getActiveSheet().appendRow(['runId', 'time', 'threadId', 'from', 'subject', 'label', 'rule', 'undone']);
    props.setProperty('LOG_SHEET_ID', ss.getId());
  }
  return ss.getSheets()[0];
}

// ---------------------------------------------------------------- actions

function preview_() { return summarise_(scan_(CONFIG.MAX_THREADS), 'preview'); }

function sort_() {
  var labels = ensureLabels_();
  var rows = scan_(CONFIG.MAX_THREADS);
  var runId = 'run-' + new Date().toISOString();
  var now = new Date().toISOString();
  var log = [];
  rows.forEach(function (r) {
    if (r.action === 'keep') return;
    r.thread.addLabel(labels[r.action]);
    r.thread.moveToArchive();           // removes INBOX only, nothing is deleted
    log.push([runId, now, r.id, r.from, r.subject, CONFIG.LABELS[r.action], r.rule, '']);
  });
  if (log.length) {
    var sh = logSheet_();
    sh.getRange(sh.getLastRow() + 1, 1, log.length, 8).setValues(log);
  }
  var s = summarise_(rows, 'sort');
  s.runId = runId; s.moved = log.length;
  return s;
}

function undo_() {
  var sh = logSheet_();
  var last = sh.getLastRow();
  if (last < 2) return { mode: 'undo', restored: 0, note: 'Nothing to undo.' };
  var data = sh.getRange(2, 1, last - 1, 8).getValues();
  var runId = null;
  for (var i = data.length - 1; i >= 0; i--) { if (!data[i][7]) { runId = data[i][0]; break; } }
  if (!runId) return { mode: 'undo', restored: 0, note: 'Nothing to undo.' };
  var restored = 0, now = new Date().toISOString();
  for (var j = 0; j < data.length; j++) {
    if (data[j][0] !== runId || data[j][7]) continue;
    var t = GmailApp.getThreadById(data[j][2]);
    if (t) {
      var lbl = GmailApp.getUserLabelByName(data[j][5]);
      if (lbl) t.removeLabel(lbl);
      t.moveToInbox();
      restored++;
    }
    sh.getRange(j + 2, 8).setValue(now);
  }
  return { mode: 'undo', runId: runId, restored: restored };
}

// Returns the most recent logged moves (newest first) so Gary can open each email.
function changes_() {
  var sh = logSheet_();
  var last = sh.getLastRow();
  var items = [];
  if (last >= 2) {
    var from = Math.max(2, last - 199);
    var data = sh.getRange(from, 1, last - from + 1, 8).getValues();
    for (var i = data.length - 1; i >= 0; i--) {
      items.push({ runId: data[i][0], time: String(data[i][1]), id: data[i][2], from: String(data[i][3]).replace(/<.*>/, '').trim() || String(data[i][3]),
                   subject: data[i][4], label: data[i][5], rule: data[i][6], undone: !!data[i][7] });
    }
  }
  return { mode: 'changes', account: me_(), items: items };
}

function status_() {
  var out = { mode: 'status', inbox: GmailApp.getInboxUnreadCount(), labels: {} };
  Object.keys(CONFIG.LABELS).forEach(function (k) {
    var l = GmailApp.getUserLabelByName(CONFIG.LABELS[k]);
    out.labels[k] = l ? l.getUnreadCount() : 0;
  });
  return out;
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  var res;
  if (CONFIG.SECRET === 'CHANGE-ME-to-a-long-random-phrase') {
    res = { error: 'The secret in Code.gs has not been set yet. Change CONFIG.SECRET in Code.gs, redeploy, then paste the same secret in Blobby settings.' };
  } else if (!p.token) {
    res = { error: 'Blobby sent no secret. Open settings and paste the secret.' };
  } else if (p.token !== CONFIG.SECRET) {
    res = { error: 'The secret in Blobby settings does not match the one in Code.gs. Use Show to compare them.' };
  } else {
    var lock = LockService.getScriptLock();
    try {
      lock.waitLock(20000);
      if (p.action === 'preview') res = preview_();
      else if (p.action === 'sort') res = sort_();
      else if (p.action === 'undo') res = undo_();
      else if (p.action === 'changes') res = changes_();
      else res = status_();
    } catch (err) {
      res = { error: String(err && err.message || err) };
    } finally {
      try { lock.releaseLock(); } catch (e2) {}
    }
  }
  res.scriptVersion = SCRIPT_VERSION;
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}
