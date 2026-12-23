const sheet = document.getElementById('sheet');
const NAMES = { junk: 'Junk', subs: 'Subscriptions', orders: 'Orders', review: 'To review', keep: 'Staying in inbox', custom: 'Your labels' };
let view = null, filter = null, undoArmed = false;
let overrides = {}, editingId = null; // owner's label choices in the preview (B-013): id -> 'junk'|...|'keep' or { text }
const CHOICES = [['junk', 'Junk'], ['subs', 'Subscriptions'], ['orders', 'Orders'], ['review', 'To review'], ['keep', 'Leave in inbox']];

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

function chips(keys, counts, total, current, onPick, allLabel, extra) {
  const row = el('div', { class: 'chips' });
  const add = (k, text) => row.append(el('button', { class: 'chip' + (current === k ? ' on' : ''), onclick: () => onPick(k) }, text));
  add('all', allLabel + ' ' + total);
  keys.forEach((k) => add(k, (NAMES[k] || k) + ' ' + (counts[k] || 0)));
  if (extra) add(extra.key, extra.text);
  return row;
}

function effective(it) {
  const o = overrides[it.id];
  if (!o) return it;
  if (typeof o === 'string') return Object.assign({}, it, { label: o, custom: false, edited: true });
  return Object.assign({}, it, { label: o.text, custom: true, edited: true });
}
function pickLabel(v, id, choice) { // choice: a standard key, or { text }
  const orig = (v.data.items || []).find((i) => i.id === id);
  if (orig && typeof choice === 'string' && choice === orig.label && !orig.custom) delete overrides[id]; else overrides[id] = choice;
  editingId = null; showPreview(v);
}
function editorCell(v, it) {
  const sel = el('select', { 'aria-label': 'Change label' });
  CHOICES.forEach(([k, n]) => sel.append(el('option', { value: k }, n)));
  sel.append(el('option', { value: '_other' }, 'Other (type your own)...'));
  const known = CHOICES.some(([k]) => k === it.label) && !it.custom;
  sel.value = known ? it.label : '_other';
  const txt = el('input', { class: 'lblin', placeholder: 'Label name', maxlength: '40', 'aria-label': 'Your own label name' });
  if (it.custom) txt.value = it.label;
  const set = el('button', { class: 'btn no', type: 'button' }, 'Set');
  const box = el('div', { class: 'edit' }, sel, txt, set, el('button', { class: 'btn no', type: 'button', onclick: () => { editingId = null; showPreview(v); } }, 'Cancel'));
  const sync = () => { const o = sel.value === '_other'; txt.hidden = !o; set.hidden = !o; };
  sel.onchange = () => { if (sel.value === '_other') { sync(); txt.focus && txt.focus(); } else pickLabel(v, it.id, sel.value); };
  const commit = () => { const t = txt.value.trim(); if (t) pickLabel(v, it.id, { text: t }); };
  set.onclick = commit;
  txt.onkeydown = (e) => { if (e.key === 'Enter') commit(); else if (e.key === 'Escape') { e.stopPropagation(); editingId = null; showPreview(v); } };
  sync();
  return el('td', { class: 'ed', onclick: (e) => e.stopPropagation && e.stopPropagation() }, box);
}
function labelCol(v) {
  return { h: 'Label', cell: (it) => {
    if (editingId === it.id) return editorCell(v, it);
    const k = it.custom ? 'custom' : labelKey(it.label);
    const tag = el('span', { class: 'tag t-' + k }, (it.custom ? it.label : NAMES[k] || it.label) + (it.edited ? ' \u270e' : ''));
    if (!v.editable) return el('td', {}, tag);
    const b = el('button', { class: 'tagbtn', type: 'button', title: 'Change this label', onclick: (e) => { e.stopPropagation(); editingId = it.id; showPreview(v); } }, tag);
    return el('td', {}, b);
  } };
}

function showPreview(v) {
  const d = v.data, items = (d.items || []).map(effective);
  const moving = items.filter((i) => i.label !== 'keep');
  const counts = {}; items.forEach((i) => { const k = i.custom ? 'custom' : i.label; counts[k] = (counts[k] || 0) + 1; });
  const unread = items.filter((i) => i.unread).length;
  filter = filter || 'all';
  if (filter === 'custom' && !counts.custom) filter = 'all';
  const shown = filter === 'all' ? moving : filter === 'unread' ? items.filter((i) => i.unread) : filter === 'custom' ? items.filter((i) => i.custom) : items.filter((i) => i.label === filter && !i.custom);
  const title = v.intent === 'sort' ? `Ready to sort ${moving.length} emails` : `I'd sort ${moving.length} of ${d.scanned} emails`;
  const hint = v.editable ? 'Nothing moves until you press Sort. Click a label to change it, or a row to open it in Gmail.' : 'Nothing moves until you press Sort. Click a row to open it in Gmail.';
  const foot = el('div', { class: 'foot' }, el('span', {}, hint),
    moving.length ? el('button', { class: 'btn', onclick: () => window.blobby.cmd('sort-run', v.editable ? overrides : undefined) }, `Sort these ${moving.length}`) : '');
  render(header(title, 'Check the list, then press Sort'),
    chips(['junk', 'subs', 'orders', 'review'].concat(counts.custom ? ['custom'] : [], ['keep']), counts, moving.length, filter, (k) => { filter = k; showPreview(v); }, 'To move', { key: 'unread', text: 'Unread ' + unread }),
    table(shown, d.account, [labelCol(v), colFrom, colSubj, colRule]), foot);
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
  if (filter === 'unread') filter = 'all';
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

const GOOGLE_CALLS = ['engineGet', 'engineSet', 'googleStatus', 'googleSaveClient', 'googleConnect', 'googleDisconnect'];
const SAVE_FAILED = 'I could not save that. Try again.';
const TRY_AGAIN = 'That did not work. Try again.';

// Gmail directly (REQ-087, 089, 093, 103). Adds controls to `parts` only if the bridge has all six calls.
// Updates the boxes in place, so typed text is never lost.
function gmailControls(parts) {
  const b = window.blobby;
  if (!GOOGLE_CALLS.every((n) => typeof b[n] === 'function')) return null;
  let engine = 'script', choice = 'script', picked = false, hasClient = false, savedId = '', connected = false, busy = false;
  const radio = (value, text) => {
    const r = el('input', { id: 'eng-' + value, type: 'radio', name: 'engine', value });
    r.onchange = () => { picked = true; choice = value; };
    return { r, row: el('div', { class: 'showrow' }, r, el('label', { for: 'eng-' + value }, text)) };
  };
  const rs = radio('script', 'Apps Script (default)'), rd = radio('direct', 'Gmail directly');
  rs.r.checked = true;
  const cid = el('input', { id: 'gcid', autocomplete: 'off' });
  const csec = el('input', { id: 'gcsec', type: 'password', autocomplete: 'off' });
  const showCs = el('input', { id: 'showcs', type: 'checkbox' });
  showCs.onchange = () => { csec.type = showCs.checked ? 'text' : 'password'; };
  const forget = el('input', { id: 'gforget', type: 'checkbox' });
  forget.checked = false;
  const line = el('div', { class: 'status' });
  const err = el('div', { class: 'status' });
  const connect = el('button', { class: 'btn no' }, 'Connect Gmail');
  const disconnect = el('button', { class: 'btn no' }, 'Disconnect');
  const showErr = (t) => { err.textContent = t || ''; };
  const draw = () => {
    csec.setAttribute('placeholder', hasClient ? 'saved (type to replace)' : '');
    disconnect.disabled = !connected || busy;
  };
  const setConnected = (on, address, note) => {
    connected = !!on;
    line.textContent = connected ? (address ? 'Connected as ' + address : 'Connected') : 'Not connected';
    if (note) showErr(note);
    draw();
  };
  const saveClient = async (keepSecret) => {
    const id = cid.value.trim();
    if (!id) return true;
    // Saved client, nothing new typed: skip, so the stored secret is not touched.
    if (hasClient && id === savedId && !csec.value) return true;
    let r = null;
    try { r = await b.googleSaveClient({ clientId: id, clientSecret: csec.value }); } catch (e) { r = null; }
    if (r && r.ok) { if (!keepSecret) csec.value = ''; hasClient = true; savedId = id; draw(); return true; }
    showErr((r && typeof r.error === 'string' && r.error) || SAVE_FAILED);
    return false;
  };
    const saveAll = async () => {
    showErr('');
    const jobs = [];
    if (picked && choice !== engine) { const want = choice; jobs.push(Promise.resolve().then(() => b.engineSet(want)).then(() => { engine = want; }, () => showErr(SAVE_FAILED))); }
    jobs.push(saveClient());
    await Promise.all(jobs);
  };
  connect.onclick = async () => {
    if (busy) return;
    busy = true; connect.disabled = true; showErr(''); draw();
    try {
      if (!(await saveClient(true))) return;
      let r = null;
      try { r = await b.googleConnect(); } catch (e) { r = null; }
      if (r && r.ok) { csec.value = ''; setConnected(true, typeof r.address === 'string' ? r.address : null); }
      else showErr((r && typeof r.error === 'string' && r.error) || TRY_AGAIN);
    } finally { busy = false; connect.disabled = false; draw(); }
  };
  disconnect.onclick = async () => {
    if (busy || !connected) return;
    busy = true; draw(); showErr('');
    const wipe = forget.checked === true;
    let r = null;
    try { r = await b.googleDisconnect({ forget: wipe }); } catch (e) { r = null; }
    busy = false;
    if (r && r.ok) {
      setConnected(false);
      if (wipe) { cid.value = ''; csec.value = ''; hasClient = false; savedId = ''; forget.checked = false; draw(); }
    } else { showErr(TRY_AGAIN); draw(); }
  };
  parts.push(
    el('div', { class: 'sep' }, 'How Blobby reaches Gmail'), rs.row, rd.row,
    el('div', { class: 'status' }, 'The two engines keep separate logs. Undo only works on the runs the active engine made itself (its own runs).'),
    el('label', { for: 'gcid' }, 'Google client ID (for Gmail directly)'), cid,
    el('label', { for: 'gcsec' }, 'Google client secret'), csec,
    el('div', { class: 'showrow' }, showCs, el('label', { for: 'showcs' }, 'Show')),
    line, err, connect, disconnect,
    el('div', { class: 'showrow' }, forget, el('label', { for: 'gforget' }, 'Forget the client ID and secret too')));
  draw();
  Promise.resolve().then(() => b.engineGet()).then((e) => {
    if (picked || (e !== 'script' && e !== 'direct')) return;
    engine = e; rs.r.checked = e === 'script'; rd.r.checked = e === 'direct';
  }).catch(() => {});
  Promise.resolve().then(() => b.googleStatus()).then((st) => {
    st = st || {};
    hasClient = st.hasClient === true;
    savedId = hasClient && typeof st.clientId === 'string' ? st.clientId : '';
    if (!cid.value && typeof st.clientId === 'string') cid.value = st.clientId;
    setConnected(st.connected === true, typeof st.address === 'string' ? st.address : null, typeof st.error === 'string' ? st.error : '');
  }).catch(() => setConnected(false));
  return { save: saveAll };
}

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
    parts.unshift(info); // top of Settings so the version is easy to find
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
  const gmail = typeof window.blobby.googleStatus === 'function' ? gmailControls(parts) : null;
  const save = () => {
    const pending = gmail ? gmail.save() : null; // starts engine and client saves first so main sees them before the link save
    window.blobby.setCfg({ url: url.value, token: tok.value });
    return pending;
  };
  parts.push(el('div', { class: 'foot' }, el('button', { class: 'btn', onclick: save }, 'Save')));
  render(header('Settings', v.first ? 'One time setup' : ''), el('div', { class: 'form' }, ...parts));
}

window.blobby.onView((v) => {
  if (!view || view.type !== v.type) { filter = null; }
  if (v.type === 'preview') { overrides = {}; editingId = null; }
  view = v; undoArmed = false;
  if (v.type === 'working') render(header('Blobby'), msg(v.text, true));
  else if (v.type === 'error') render(header('Oops'), msg(v.text));
  else if (v.type === 'preview') showPreview(v);
  else if (v.type === 'sorted') showSorted(v);
  else if (v.type === 'log') showLog(v);
  else if (v.type === 'settings') showSettings(v);
});
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.blobby.closePanel(); });
