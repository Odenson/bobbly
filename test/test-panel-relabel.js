// B-013 Click a suggested label in the preview to change it (standard label or free text). Same fake DOM as test-panel-unread.js.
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
  const blobby = { onView: (cb) => { viewCb = cb; }, closePanel() {}, cmd: (c, a) => cmds.push([c, a]), openMail() {} };
  const document = { getElementById: () => sheet, createElement: mk, createTextNode: (d) => ({ nodeType: 3, data: String(d) }) };
  const ctx = { document, console, setTimeout, clearTimeout, window: null };
  ctx.window = ctx; ctx.blobby = blobby; ctx.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: 'panel.js' });
  const all = () => walk(sheet);
  const chipEls = () => all().filter((e) => e.tag === 'button' && /\bchip\b/.test(e.className));
  const chip = (re) => chipEls().find((e) => re.test(e.textContent));
  const click = (b) => b.onclick && b.onclick({ target: b, stopPropagation() {} });
  const rows = () => {
    const tb = all().find((e) => e.tag === 'tbody');
    return tb.children.filter((r) => r.tag === 'tr').map((r) => r.children.map((c) => c.textContent).join('|'));
  };
  const subjects = () => rows().map((r) => r.split('|')[2]);
  return { open: (v) => viewCb(v), chip, chipEls, click, rows, subjects, text: () => sheet.textContent, all, cmds };
}


const I = (id, label) => ({ id, from: 'F' + id, subject: 'S' + id, label, rule: 'r' });
const ITEMS = [I('1', 'junk'), I('2', 'junk'), I('3', 'subs'), I('4', 'keep')];
const prev = (editable) => ({ type: 'preview', editable, data: { account: 0, scanned: 4, items: ITEMS } });
const tagBtns = (s) => s.all().filter((e) => e.tag === 'button' && e.className === 'tagbtn');
const firstText = (s) => s.rows().map((r) => r.split('|')[0]);

t('labels are clickable only when editable', () => {
  const a = setup(); a.open(prev(false)); eq(tagBtns(a).length, 0, 'not editable');
  const b = setup(); b.open(prev(true)); eq(tagBtns(b).length, 3, 'editable: one per moving row');
});
t('choosing a standard label changes the row and the counts', () => {
  const s = setup(); s.open(prev(true));
  s.click(tagBtns(s)[0]);
  const sel = s.all().find((e) => e.tag === 'select');
  sel.value = 'orders'; sel.onchange();
  eq(firstText(s)[0].replace(/ \u270e/, ''), 'Orders');
  ok(/\u270e/.test(firstText(s)[0]), 'edited mark');
  ok(s.chip(/^Orders 1$/) && s.chip(/^Junk 1$/), 'counts follow');
});
t('free text label shows under Your labels and is sent on Sort', () => {
  const s = setup(); s.open(prev(true));
  s.click(tagBtns(s)[1]);
  const sel = s.all().find((e) => e.tag === 'select'); sel.value = '_other'; sel.onchange();
  const inp = s.all().find((e) => e.tag === 'input'); inp.value = ' Hobby ';
  inp.onkeydown({ key: 'Enter' });
  ok(s.chip(/^Your labels 1$/), 'chip');
  ok(/Hobby/.test(firstText(s)[1]), 'row shows typed label');
  s.click(s.all().find((e) => e.tag === 'button' && /^Sort these/.test(e.textContent)));
  eq(s.cmds, [['sort-run', { '2': { text: 'Hobby' } }]]);
});
t('Leave in inbox lowers the Sort count; back to the original clears the choice', () => {
  const s = setup(); s.open(prev(true));
  s.click(tagBtns(s)[2]);
  let sel = s.all().find((e) => e.tag === 'select'); sel.value = 'keep'; sel.onchange();
  ok(/Sort these 2/.test(s.text()), 'two left to move');
  s.click(tagBtns(s)[0]);
  sel = s.all().find((e) => e.tag === 'select'); sel.value = 'junk'; sel.onchange();
  ok(!/\u270e/.test(firstText(s)[0]), 'no mark when same as suggestion');
});
t('a new preview forgets earlier choices', () => {
  const s = setup(); s.open(prev(true));
  s.click(tagBtns(s)[0]);
  const sel = s.all().find((e) => e.tag === 'select'); sel.value = 'orders'; sel.onchange();
  s.open(prev(true));
  ok(!/\u270e/.test(s.text()), 'cleared');
});

(async () => {
  for (const [name, fn] of tests) { try { fn(); } catch (e) { fail++; console.log('FAIL ' + name + ': ' + e.message); } }
  console.log(fail ? 'FAILED ' + fail : 'passed all ' + tests.length + ' tests');
  process.exit(fail ? 1 : 0);
})();
