const sheet = document.getElementById('sheet');
const NAMES = { junk: 'Junk', subs: 'Subscriptions', orders: 'Orders', review: 'To review', keep: 'Staying in inbox' };
let view = null, filter = null, undoArmed = false;

function el(tag, props, ...kids) {
  const e = document.createElement(tag);
  Object.entries(props || {}).forEach(([k, v]) => { if (k === 'class') e.className = v; else if (k.startsWith('on')) e[k] = v; else e.setAttribute(k, v); });
  kids.forEach((k) => e.append(k && k.nodeType ? k : document.createTextNode(k == null ? '' : String(k))));
  return e;
}
function labelKey(l) { return { 'ai-junk-reviewed': 'junk', 'ai-subscriptions': 'subs', 'ai-order-status': 'orders', 'ai-to-review': 'review' }[l] || l; }
function header(title, sub) {
  return el('div', { class: 'head' }, el('h1', {}, title), el('span', { class: 'sub' }, sub || ''),
    el('button', { onclick: () => window.blobby.closePanel(), 'aria-label': 'Close' }, '×'));
}
function msg(text, spin) { return el('div', { class: 'msg' }, spin ? el('span', { class: 'spin' }) : '', text); }
function render(...parts) { sheet.replaceChildren(...parts); }

function mailUrl(account, id) { return 'https://mail.google.com/mail/u/' + account + '/#all/' + encodeURIComponent(id); }

function table(items, account, cols) {
  const head = el('tr', {}, ...cols.map((c) => el('th', {}, c.h)));
  const body = el('tbody');
  items.forEach((it) => {
    const tr = el('tr', { title: 'Open in Gmail' });
    if (it.undone) tr.className = 'undone';
    cols.forEach((c) => tr.append(c.cell(it)));
    if (it.id && account) tr.onclick = () => window.blobby.openMail(mailUrl(account, it.id));
    body.append(tr);
  });
  if (!items.length) body.append(el('tr', {}, el('td', { colspan: cols.length }, 'Nothing here.')));
  return el('div', { class: 'tw' }, el('table', {}, el('thead', {}, head), body));
}
const colLabel = { h: 'Label', cell: (it) => el('td', {}, el('span', { class: 'tag t-' + labelKey(it.label) }, NAMES[labelKey(it.label)] || it.label)) };
const colFrom = { h: 'From', cell: (it) => el('td', { class: 'f', title: it.from }, it.from) };
const colSubj = { h: 'Subject', cell: (it) => el('td', { class: 's', title: it.subject }, it.subject) };
const colRule = { h: 'Why', cell: (it) => el('td', { class: 'r' }, it.rule) };
const colTime = { h: 'When', cell: (it) => el('td', { class: 'r' }, it.time ? new Date(it.time).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '') };

function chips(keys, counts, total, current, onPick, allLabel) {
  const row = el('div', { class: 'chips' });
  const add = (k, text) => row.append(el('button', { class: 'chip' + (current === k ? ' on' : ''), onclick: () => onPick(k) }, text));
  add('all', allLabel + ' ' + total);
  keys.forEach((k) => add(k, (NAMES[k] || k) + ' ' + (counts[k] || 0)));
  return row;
}

function showPreview(v) {
  const d = v.data, items = d.items || [];
  const moving = items.filter((i) => i.label !== 'keep');
  const counts = {}; items.forEach((i) => { counts[i.label] = (counts[i.label] || 0) + 1; });
  filter = filter || 'all';
  const shown = filter === 'all' ? moving : items.filter((i) => i.label === filter);
  const title = v.intent === 'sort' ? `Ready to sort ${moving.length} emails` : `I'd sort ${moving.length} of ${d.scanned} emails`;
  const foot = el('div', { class: 'foot' }, el('span', {}, 'Nothing moves until you press Sort. Click a row to open it in Gmail.'),
    moving.length ? el('button', { class: 'btn', onclick: () => window.blobby.cmd('sort-run') }, `Sort these ${moving.length}`) : '');
  render(header(title, 'Check the list, then press Sort'),
    chips(['junk', 'subs', 'orders', 'review', 'keep'], counts, moving.length, filter, (k) => { filter = k; showPreview(v); }, 'To move'),
    table(shown, d.account, [colLabel, colFrom, colSubj, colRule]), foot);
}

function undoButton(text) {
  const b = el('button', { class: 'btn warn' }, undoArmed ? 'Really put them back?' : text);
  b.onclick = () => { if (!undoArmed) { undoArmed = true; b.textContent = 'Really put them back?'; setTimeout(() => { undoArmed = false; b.textContent = text; }, 4000); } else { undoArmed = false; window.blobby.cmd('undo'); } };
  return b;
}

function showSorted(v) {
  const d = v.data, items = (d.items || []).filter((i) => i.label !== 'keep');
  render(header(`Sorted ${d.moved} emails`, 'All moved out of your inbox, nothing deleted'),
    table(items, d.account, [colLabel, colFrom, colSubj, colRule]),
    el('div', { class: 'foot' }, el('span', {}, 'Click a row to open it in Gmail.'), undoButton('Undo this batch')));
}

function showLog(v) {
  const d = v.data, items = d.items || [];
  const counts = {}; items.forEach((i) => { const k = labelKey(i.label); counts[k] = (counts[k] || 0) + 1; });
  filter = filter || 'all';
  const shown = filter === 'all' ? items : items.filter((i) => labelKey(i.label) === filter);
  render(header('What I sorted', `latest ${items.length} moves, newest first`),
    chips(['junk', 'subs', 'orders', 'review'], counts, items.length, filter, (k) => { filter = k; showLog(v); }, 'All'),
    table(shown, d.account, [colLabel, colFrom, colSubj, colTime]),
    el('div', { class: 'foot' }, el('span', {}, 'Struck-through rows were put back. Click a row to open it in Gmail.'), undoButton('Undo last batch')));
}

const CHECK_TEXT = {
  latest: "You're on the latest look",
  ready: 'New look ready. It switches when you close this sheet',
  'needs-app-update': 'I need an app update first',
  busy: 'A check is already running. Try again soon.',
  failed: "I couldn't check for a new look. Check your internet and try again.",
};

function showSettings(v) {
  const url = el('input', { id: 'url', placeholder: 'https://script.google.com/macros/s/.../exec', value: (v.cfg && v.cfg.url) || '' });
  const tok = el('input', { id: 'tok', type: 'password', value: (v.cfg && v.cfg.token) || '' });
  const showBox = el('input', { id: 'showtok', type: 'checkbox' });
  showBox.onchange = () => { tok.type = showBox.checked ? 'text' : 'password'; };
  const parts = [
    el('label', { for: 'url' }, 'Web app link (from Google Apps Script)'), url,
    el('label', { for: 'tok' }, 'Secret (the same one you put in Code.gs)'), tok,
    el('div', { class: 'showrow' }, showBox, el('label', { for: 'showtok' }, 'Show')),
  ];
  if (typeof window.blobby.getVersions === 'function') {
    const info = el('div', { class: 'vers' });
    parts.push(info);
    Promise.resolve().then(() => window.blobby.getVersions()).then((r) => {
      if (!r) return;
      const look = r.ui && r.source !== 'builtin' ? 'Look ' + r.ui + ' (downloaded)' : 'Look (built in)';
      info.append(el('div', {}, 'Blobby ' + r.app), el('div', {}, look));
    }).catch(() => {});
  }
  if (typeof window.blobby.checkUiNow === 'function') {
    const status = el('div', { class: 'status' });
    const check = el('button', { class: 'btn no' }, 'Check for a new look now');
    check.onclick = async () => {
      if (check.disabled) return;
      check.disabled = true; status.textContent = 'Checking...';
      let key = 'failed';
      try { const r = await window.blobby.checkUiNow(); if (r && CHECK_TEXT[r.status]) key = r.status; } catch (e) { key = 'failed'; }
      check.disabled = false; status.textContent = CHECK_TEXT[key];
    };
    parts.push(check, status);
  }
  parts.push(el('div', { class: 'foot' }, el('button', { class: 'btn', onclick: () => window.blobby.setCfg({ url: url.value, token: tok.value }) }, 'Save')));
  render(header('Settings', v.first ? 'One time setup' : ''), el('div', { class: 'form' }, ...parts));
}

window.blobby.onView((v) => {
  if (!view || view.type !== v.type) { filter = null; }
  view = v; undoArmed = false;
  if (v.type === 'working') render(header('Blobby'), msg(v.text, true));
  else if (v.type === 'error') render(header('Oops'), msg(v.text));
  else if (v.type === 'preview') showPreview(v);
  else if (v.type === 'sorted') showSorted(v);
  else if (v.type === 'log') showLog(v);
  else if (v.type === 'settings') showSettings(v);
});
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.blobby.closePanel(); });
