// Blobby sort rules for the direct Gmail engine. Same code and rule text as apps-script/Code.gs (REQ-095).
// Pure functions, no network, no Electron. Keep in step with Code.gs; test/test-classify.js checks parity.
'use strict';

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

module.exports = {
  classify: classify, emailOf: emailOf, matchSender: matchSender, isGov: isGov,
  PROTECTED_SENDERS: PROTECTED_SENDERS, PROTECT_SUBJECT: PROTECT_SUBJECT, AGL_PROTECT_SUBJECT: AGL_PROTECT_SUBJECT,
  JUNK_SENDERS: JUNK_SENDERS, SUBS_SENDERS: SUBS_SENDERS, ORDER_SENDERS: ORDER_SENDERS,
  AMAZON_ORDER_SUBJECT: AMAZON_ORDER_SUBJECT, BOOKING_PROTECT: BOOKING_PROTECT, BOOKING_PROMO: BOOKING_PROMO,
  MEDIBANK_PROTECT: MEDIBANK_PROTECT, MEDIBANK_PROMO: MEDIBANK_PROMO, WORLDVISION_ACCOUNT: WORLDVISION_ACCOUNT,
  NEVER_PROMO_JUNK: NEVER_PROMO_JUNK
};
