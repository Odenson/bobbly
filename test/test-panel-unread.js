// Run: node test/test-panel-unread.js
// REQ-107 Unread chip in the preview side sheet, REQ-108 no Unread chip in the log, REQ-033 preview filters.
// Loads desktop-app/panel.js in a vm with a small fake DOM (same approach as test-panel-settings.js).
// Add to both workflows (test.yml and publish-ui.yml): node test/test-panel-unread.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'desktop-app', 'panel.js'), 'utf8');

let fail = 0;
const tests = [];
function t(name, fn) { tests.push([name, fn]); }
function ok(c, m) { if (!c) throw new Error(m || 'assertion failed'); }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b)); }

function mk(tag) {
  const e = {
    nodeType: 1, tag, attrs: {}, children: [], className: '',
    setAttribute(k, v) { e.attrs[k] = String(v); },
    getAttribute(k) { return k in e.attrs ? e.attrs[k] : null; },
    append(...kids) { kids.forEach((k) => e.children.push(k)); },
    replaceChildren(...kids) { e.children = kids; },
    addEventListener() {},
    get textContent() { return e.children.map((c) => (c.nodeType === 3 ? c.data : c.textContent)).join(''); },
    set textContent(v) { e.children = [{ nodeType: 3, data: String(v) }]; },
  };
  return e;
}
const walk = (n, out = []) => { out.push(n); (n.children || []).forEach((c) => c.nodeType === 1 && walk(c, out)); return out; };

function setup() {
  const sheet = mk('div');
  let viewCb = null;
  const cmds = [];
  const blobby = { onView: (cb) => { viewCb = cb; }, closePanel() {}, cmd: (c) => cmds.push(c), openMail() {} };
  const document = { getElementById: () => sheet, createElement: mk, createTextNode: (d) => ({ nodeType: 3, data: String(d) }) };
  const ctx = { document, console, setTimeout, clearTimeout, window: null };
  ctx.window = ctx; ctx.blobby = blobby; ctx.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: 'panel.js' });
  const all = () => walk(sheet);
  const chipEls = () => all().filter((e) => e.tag === 'button' && /\bchip\b/.test(e.className));
  const chip = (re) => chipEls().find((e) => re.test(e.textContent));
  const click = (b) => b.onclick && b.onclick({ target: b });
  const rows = () => {
    const tb = all().find((e) => e.tag === 'tbody');
    return tb.children.filter((r) => r.tag === 'tr').map((r) => r.children.map((c) => c.textContent).join('|'));
  };
  const subjects = () => rows().map((r) => r.split('|')[2]);
  return { open: (v) => viewCb(v), chip, chipEls, click, rows, subjects, text: () => sheet.textContent, all, cmds };
}

const I = (id, label, unread) => Object.assign({ id, from: 'F' + id, subject: 'S' + id, label, rule: 'r' }, unread === undefined ? {} : { unread });
const ITEMS = [
  I('1', 'junk', true), I('2', 'junk', false), I('3', 'subs', true), I('4', 'orders', false),
  I('5', 'review', false), I('6', 'keep', true), I('7', 'keep', true), I('8', 'keep', false),
];
const prev = (items, extra) => Object.assign({ type: 'preview', data: { account: 0, scanned: items ? items.length : 0, items } }, extra || {});

t('REQ-107 preview shows "Unread N" chip counting every category incl. keep', () => {
  const s = setup(); s.open(prev(ITEMS));
  ok(s.chip(/^Unread 4$/), 'chips: ' + s.chipEls().map((c) => c.textContent).join(', '));
});
t('REQ-107 Unread chip comes after the category chips', () => {
  const s = setup(); s.open(prev(ITEMS));
  const texts = s.chipEls().map((c) => c.textContent);
  eq(texts[texts.length - 1], 'Unread 4'); ok(texts.length >= 7, 'expected To move + 5 category + Unread: ' + texts);
  eq(texts[0], 'To move 5');
});
t('REQ-107, REQ-033 picking Unread lists exactly the unread items (keep included)', () => {
  const s = setup(); s.open(prev(ITEMS));
  s.click(s.chip(/^Unread/));
  eq(s.subjects().sort(), ['S1', 'S3', 'S6', 'S7']);
});
t('REQ-107 an unread item still appears under its own category chip and To move', () => {
  const s = setup(); s.open(prev(ITEMS));
  s.click(s.chip(/^Junk/)); eq(s.subjects().sort(), ['S1', 'S2']);
  s.click(s.chip(/^Staying in inbox/)); eq(s.subjects().sort(), ['S6', 'S7', 'S8']);
  s.click(s.chip(/^To move/)); ok(s.subjects().includes('S1') && s.subjects().includes('S3'), 'To move lost unread items');
  eq(s.subjects().length, 5);
});
t('REQ-107 other chip counts are unchanged by unread', () => {
  const s = setup(); s.open(prev(ITEMS));
  ok(s.chip(/^Junk 2$/) && s.chip(/^Subscriptions 1$/) && s.chip(/^Orders 1$/) && s.chip(/^To review 1$/) && s.chip(/^Staying in inbox 3$/), s.chipEls().map((c) => c.textContent).join(', '));
});
t('REQ-107 items with no unread field count 0; chip still shows', () => {
  const s = setup(); s.open(prev([I('1', 'junk'), I('2', 'keep')]));
  ok(s.chip(/^Unread 0$/), 'chip missing or wrong');
  s.click(s.chip(/^Unread/)); eq(s.rows().length, 1); ok(/Nothing here/.test(s.rows()[0]));
});
t('REQ-107 missing items gives "Unread 0" and does not throw', () => {
  const s = setup(); s.open(prev(undefined));
  ok(s.chip(/^Unread 0$/));
});
t('REQ-107 Unread shows rows with their own label tags', () => {
  const s = setup(); s.open(prev(ITEMS));
  s.click(s.chip(/^Unread/));
  const r = s.rows().find((x) => /S6/.test(x)); ok(/^Staying in inbox\|/.test(r), r);
});
t('REQ-107 title and "Sort these N" are unchanged and stay on moving items', () => {
  const s = setup(); s.open(prev(ITEMS));
  const before = [s.text().match(/I'd sort \d+ of \d+ emails/)[0], s.text().match(/Sort these \d+/)[0]];
  eq(before, ["I'd sort 5 of 8 emails", 'Sort these 5']);
  s.click(s.chip(/^Unread/));
  eq([s.text().match(/I'd sort \d+ of \d+ emails/)[0], s.text().match(/Sort these \d+/)[0]], before);
});
t('REQ-107 title for intent sort and Sort button remain based on moving', () => {
  const s = setup(); s.open(prev(ITEMS, { intent: 'sort' }));
  s.click(s.chip(/^Unread/));
  ok(/Ready to sort 5 emails/.test(s.text()) && /Sort these 5/.test(s.text()), s.text());
});
t('REQ-107 Sort button still runs sort-run after picking Unread', () => {
  const s = setup(); s.open(prev(ITEMS)); s.click(s.chip(/^Unread/));
  const b = s.all().find((e) => e.tag === 'button' && /Sort these/.test(e.textContent)); s.click(b);
  eq(s.cmds, ['sort-run']);
});
t('REQ-107 no unread among moving items: Unread still lists unread keep items, no Sort change', () => {
  const s = setup(); s.open(prev([I('1', 'junk', false), I('2', 'keep', true)]));
  ok(s.chip(/^Unread 1$/)); s.click(s.chip(/^Unread/)); eq(s.subjects(), ['S2']);
  ok(/Sort these 1/.test(s.text()));
});
t('REQ-107 Unread label does not leak into label tags (NAMES unchanged)', () => {
  const s = setup(); s.open(prev(ITEMS));
  ok(!s.all().some((e) => /\btag\b/.test(e.className) && /Unread/.test(e.textContent)));
});

const LOG = [
  { id: 'a', label: 'ai-junk-reviewed', from: 'A', subject: 'LA', rule: 'r', time: 1 },
  { id: 'b', label: 'ai-subscriptions', from: 'B', subject: 'LB', rule: 'r', time: 2 },
  { id: 'c', label: 'ai-order-status', from: 'C', subject: 'LC', rule: 'r', time: 3 },
];
t('REQ-108 log has no Unread chip', () => {
  const s = setup(); s.open({ type: 'log', data: { account: 0, items: LOG } });
  ok(s.chipEls().length > 0, 'no chips at all');
  ok(!s.chipEls().some((c) => /Unread/.test(c.textContent)), 'Unread chip in log');
  ok(!/Unread/.test(s.text()), 'Unread text in log');
});
t('REQ-108 log after Unread was picked in preview shows the full log (filter reset to all)', () => {
  const s = setup(); s.open(prev(ITEMS)); s.click(s.chip(/^Unread/));
  s.open({ type: 'log', data: { account: 0, items: LOG } });
  eq(s.rows().length, 3); ok(!/Nothing here/.test(s.text()));
  ok(s.chip(/^All 3$/), 'All chip missing'); ok(/\bon\b/.test(s.chip(/^All/).className), 'All chip not selected');
});
t('REQ-108 log after Unread then sorted view then log is also full', () => {
  const s = setup(); s.open(prev(ITEMS)); s.click(s.chip(/^Unread/));
  s.open({ type: 'sorted', data: { account: 0, moved: 1, items: [I('1', 'junk', true)] } });
  s.open({ type: 'log', data: { account: 0, items: LOG } });
  eq(s.rows().length, 3);
});
t('REQ-108 log category chips still filter the log', () => {
  const s = setup(); s.open({ type: 'log', data: { account: 0, items: LOG } });
  s.click(s.chip(/^Junk/)); eq(s.subjects().length, 1);
});
t('REQ-107 reopening preview after the log starts at To move', () => {
  const s = setup(); s.open(prev(ITEMS)); s.click(s.chip(/^Unread/));
  s.open({ type: 'log', data: { account: 0, items: LOG } });
  s.open(prev(ITEMS)); eq(s.rows().length, 5);
});
t('REQ-107 panel.js still builds chips without innerHTML', () => {
  ok(!/innerHTML/.test(src), 'innerHTML used');
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + e.message); }
  }
  console.log(fail ? fail + ' of ' + tests.length + ' failed' : 'all ' + tests.length + ' passed');
  process.exit(fail ? 1 : 0);
})();
