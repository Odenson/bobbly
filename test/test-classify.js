// Run: node test/test-classify.js
// REQ-095 (R9): desktop-app/classify.js gives the same decision and rule as Code.gs.
// R12 (REQ-023): direct engine matches the Apps Script rules.
// Part 1: cases copied from test-rules.js, run against classify.js.
// Part 2: parity run against Code.gs (loaded with vm like test-rules.js).
// Part 3: rule text and lists are identical.
const fs = require('fs'), vm = require('vm'), path = require('path');
let mod;
try { mod = require('../desktop-app/classify.js'); }
catch (e) { console.log('FAIL desktop-app/classify.js cannot be loaded: ' + e.message); process.exit(1); }
const code = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8');
const ctx = {}; vm.createContext(ctx); vm.runInContext(code, ctx);
const classify = mod.classify;
let fail = 0, count = 0;
function check(ok, msg) { count++; if (!ok) { fail++; console.log('FAIL ' + msg); } }
check(typeof classify === 'function', 'REQ-095 classify.js exports classify');
['emailOf', 'matchSender', 'isGov'].forEach(n => check(typeof mod[n] === 'function', 'REQ-095 classify.js exports ' + n));
const cases = [];
function t(from, subject, expect, extra) { cases.push({ from, subject, expect, extra: extra || {} }); }
// from the 26 Oct log
t('Temu <x@temuemail.com>', 'AU$17.91 pending', 'junk');
t('Woolworths <a@woolworths.com.au>', 'Hundreds of ways to save this week', 'junk');
t('Uber <a@uber.com>', '50% off your next 5 trips', 'junk');
t('Uber <a@uber.com>', 'Your Saturday trip receipt', 'keep');
t('Medibank <a@marketing.medibank.com.au>', 'want to earn double Live Better Rewards points?', 'junk');
t('Medibank <a@marketing.medibank.com.au>', "We're updating our Live Better Rewards T&Cs", 'keep');
t('LinkedIn <a@linkedin.com>', 'Avinash wants to join your network', 'junk');
t('SSAA <a@ssaa.org.au>', 'Newsletter', 'subs');
t('Medium <a@medium.com>', 'Daily Digest', 'subs');
t('SBS <a@sbs.com.au>', 'Sport', 'junk');
t('Amazon <a@amazon.com.au>', 'Your order has shipped', 'orders');
t('Amazon <a@amazon.com.au>', 'Deals you will love', 'junk');
t('Amazon Music <a@amazonmusic.com>', 'New releases', 'junk');
t('Temu <orders@order.temu.com>', 'Your parcel is on the way', 'orders');
t('AusPost <a@notifications.auspost.com.au>', 'Parcel update', 'orders');
t('iiNet <a@iinet.net.au>', 'Your tax invoice', 'keep');
t('AGL <a@agl.com.au>', 'Your bill is ready', 'keep');
t('AGL <a@members.agl.com.au>', 'Switch to AGL mobile', 'junk');
t('AGL <a@members.agl.com.au>', 'Your account is overdue', 'keep');
t('CBA <a@cba.com.au>', 'Alert', 'keep');
t('Google <a@accounts.google.com>', 'Security alert', 'keep');
t('Dan <a@dansnews.com.au>', 'Weekend deals', 'junk');
t('Dan <a@verify.danmurphys.com.au>', 'Your delivery code', 'keep');
t('PayPal <service@paypal.com.au>', 'Account notice', 'keep');
t('PayPal <a@news.paypal.com>', 'Send money fast', 'junk');
t('CEX <a@cex.io>', 'Weekly update', 'keep');
t('NT <a@nt.gov.au>', 'Permit', 'keep');
t('Council <a@whittlesea.vic.gov.au>', 'Rates', 'keep');
t('Booking <a@booking.com>', 'You have a message from TocToc Suites', 'keep');
t('Booking <a@booking.com>', 'Genius deals just for you', 'junk');
t('Booking <a@booking.com>', 'Something odd', 'review');
t('Gemini <google-gemini-noreply@google.com>', 'Gemini update', 'junk');
t('Calendar <calendar-notification@google.com>', 'Agenda for today', 'review');
t('Alerts <googlealerts-noreply@google.com>', 'Google Alert', 'subs');
t('WV <a@worldvision.com.au>', 'Stories of hope', 'subs');
t('WV <a@worldvision.com.au>', 'Your sponsorship account', 'review');
t('Random <a@unknown-shop.com>', 'Big sale', 'junk', { promo: true });
t('Medibank <a@medibank.com.au>', 'Something', 'review', { promo: true });
t('Friend <friend@example.com>', 'Dinner?', 'keep');
t('Bob <bob@example.com>', 'Hi Gary', 'keep', { replied: true });
t('Bob <bob@example.com>', 'Hi Gary', 'keep');
t('News <n@unknown-news.com>', 'Weekly', 'review', { bulk: true });
t('Boss <a@sbs.com.au>', 'x', 'keep', { starred: true });
// Extra protection-first and edge cases (REQ-095).
t('Boss <a@sbs.com.au>', 'x', 'keep', { starred: true, replied: true });
t('Temu <x@temuemail.com>', 'AU$17.91 pending', 'keep', { replied: true });
t('Temu <x@temuemail.com>', 'AU$17.91 pending', 'keep', { starred: true, promo: true });
t('Random <a@unknown-shop.com>', 'Big sale', 'keep', { promo: true, replied: true });
t('Random <a@unknown-shop.com>', 'Big sale', 'junk', { promo: true, bulk: true });
t('News <n@unknown-news.com>', 'Weekly', 'keep');

if (!fail) for (const c of cases) {
  const r = classify(Object.assign({ from: c.from, subject: c.subject }, c.extra));
  check(r && r.action === c.expect, c.from + ' | ' + c.subject + ' -> ' + (r && r.action) + ' expected ' + c.expect);
}

// ---- Part 2: parity. Same fixtures to both, compare action and rule.
const lists = ['PROTECTED_SENDERS', 'JUNK_SENDERS', 'SUBS_SENDERS', 'ORDER_SENDERS', 'NEVER_PROMO_JUNK'];
const senders = ['friend@example.com', 'a@members.agl.com.au', 'a@unknown-shop.com', 'a@nt.gov.au', 'a@x.gov', 'a@x.gov.au',
  'a@amazon.com.au', 'store-news@amazon.com.au', 'a@booking.com', 'a@medibank.com.au', 'a@worldvision.com.au',
  'calendar-notification@google.com', 'a@sub.sbs.com.au', 'a@notsbs.com.au', ''];
lists.forEach(n => (ctx[n] || []).forEach(e => { senders.push(e.indexOf('@') >= 0 ? e : 'a@' + e); senders.push('a@mail.' + e.replace(/^.*@/, '')); }));
const subjects = ['', 'Hello', 'Your tax invoice', 'Your bill is ready', 'Security alert', 'Your order has shipped',
  'Deals you will love', '50% off', 'Genius deals', 'You have a message from X', 'earn double points', "We're updating our T&Cs",
  'Your account is overdue', 'Stories of hope', 'Your sponsorship account', 'Weekend sale', 'Your one-time passcode'];
const flagSets = [{}, { replied: true }, { starred: true }, { promo: true }, { bulk: true }, { promo: true, bulk: true },
  { replied: true, promo: true }, { starred: true, bulk: true }];
let n = 0, diff = 0;
senders.forEach(s => ['', 'Name <' + s + '>'].forEach(from => subjects.forEach(sub => flagSets.forEach(f => {
  const info = Object.assign({ from: from || s, subject: sub }, f);
  const a = classify(Object.assign({}, info)), b = ctx.classify(Object.assign({}, info));
  n++;
  if (!a || a.action !== b.action || a.rule !== b.rule) {
    diff++;
    if (diff <= 10) console.log('FAIL parity ' + JSON.stringify(info) + ' classify.js=' + JSON.stringify(a) + ' Code.gs=' + JSON.stringify(b));
  }
}))));
check(diff === 0, 'REQ-095 parity: ' + diff + ' of ' + n + ' fixtures differ');
// info with missing fields
check(JSON.stringify(classify({})) === JSON.stringify(ctx.classify({})), 'REQ-095 parity on empty info');

// ---- Part 3: helpers and rule data identical to Code.gs.
['emailOf', 'matchSender', 'isGov'].forEach(fnName => {
  const samples = ['Bob <B@Example.com>', 'a@x.gov', 'a@x.gov.au', 'a@gov.au', 'plain', '', null, undefined];
  samples.forEach(s => {
    let a, b;
    if (fnName === 'matchSender') { a = mod.matchSender(String(s || ''), ['x.gov', 'example.com']); b = ctx.matchSender(String(s || ''), ['x.gov', 'example.com']); }
    else if (fnName === 'isGov') { a = mod.isGov(String(s || '')); b = ctx.isGov(String(s || '')); }
    else { a = mod.emailOf(s); b = ctx.emailOf(s); }
    check(a === b, 'REQ-095 ' + fnName + '(' + JSON.stringify(s) + ') differs: ' + a + ' vs ' + b);
  });
});
const isRe = x => Object.prototype.toString.call(x) === '[object RegExp]';
const names = Object.keys(ctx).filter(k => /^[A-Z_]+$/.test(k) && (Array.isArray(ctx[k]) || isRe(ctx[k])) && k !== 'CONFIG');
check(names.length >= 10, 'REQ-095 found rule lists in Code.gs (' + names.length + ')');
names.forEach(k => {
  check(mod[k] !== undefined, 'REQ-095 classify.js exports rule list ' + k);
  if (mod[k] === undefined) return;
  const same = isRe(ctx[k])
    ? (isRe(mod[k]) && mod[k].source === ctx[k].source && mod[k].flags === ctx[k].flags)
    : JSON.stringify(mod[k]) === JSON.stringify(ctx[k]);
  check(same, 'REQ-095 rule list ' + k + ' text differs from Code.gs');
});
console.log(fail ? fail + ' FAILED of ' + count : 'all passed (' + count + ' checks, ' + n + ' parity fixtures)');
process.exit(fail ? 1 : 0);
