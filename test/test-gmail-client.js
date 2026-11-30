// Run: node test/test-gmail-client.js
// REQ-096 (R10): Gmail client offers only the fixed calls; modify accepts only ai-* add + INBOX remove (or reverse).
// REQ-100 / REQ-006 (R16): new modules talk only to the allowed Google hosts (source scan).
// Fake Gmail server on 127.0.0.1. Assumption: modifyThread accepts an ai-* label ID once the client has seen it
// from listLabels() or createLabel(); any other label ID throws before any request.
const http = require('http'), fs = require('fs'), path = require('path');
let fail = 0, count = 0;
function check(ok, msg) { count++; if (!ok) { fail++; console.log('FAIL ' + msg); } }
let createGmail;
try { ({ createGmail } = require('../desktop-app/gmail-client.js')); }
catch (e) { console.log('FAIL desktop-app/gmail-client.js cannot be loaded: ' + e.message); process.exit(1); }
check(typeof createGmail === 'function', 'REQ-096 gmail-client.js exports createGmail');

const NAMES = ['ai-junk-reviewed', 'ai-subscriptions', 'ai-order-status', 'ai-to-review'];
const IDS = { 'ai-junk-reviewed': 'Label_1', 'ai-subscriptions': 'Label_2', 'ai-order-status': 'Label_3', 'ai-to-review': 'Label_4' };
let reqs, plan, inflight, maxInflight, delayMs;
function reset() { reqs = []; plan = []; inflight = 0; maxInflight = 0; delayMs = 0; }
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', d => body += d);
  req.on('end', () => {
    const u = new URL(req.url, 'http://x');
    reqs.push({ method: req.method, path: u.pathname, query: u.searchParams, body, auth: req.headers.authorization });
    inflight++; maxInflight = Math.max(maxInflight, inflight);
    setTimeout(() => {
      inflight--;
      const p = plan.shift();
      if (p) { res.writeHead(p.status, Object.assign({ 'content-type': 'application/json' }, p.headers || {})); return res.end(JSON.stringify(p.body || {})); }
      res.writeHead(200, { 'content-type': 'application/json' });
      const pth = u.pathname.replace(/^\/gmail\/v1\/users\/me/, '');
      if (pth === '/threads') return res.end(JSON.stringify({ threads: [{ id: 't1' }, { id: 't2' }] }));
      if (pth.indexOf('/threads/') === 0 && pth.slice(-7) === '/modify') return res.end('{}');
      if (pth.indexOf('/threads/') === 0) return res.end(JSON.stringify({ id: pth.split('/')[2], messages: [{ labelIds: ['INBOX'], payload: { headers: [{ name: 'From', value: 'a@b.c' }] } }] }));
      if (pth === '/labels' && req.method === 'GET') return res.end(JSON.stringify({ labels: NAMES.map(n => ({ id: IDS[n], name: n })).concat([{ id: 'INBOX', name: 'INBOX' }]) }));
      if (pth === '/labels' && req.method === 'POST') { const n = JSON.parse(body).name; return res.end(JSON.stringify({ id: IDS[n] || 'Label_9', name: n })); }
      if (pth.indexOf('/labels/') === 0) return res.end(JSON.stringify({ id: pth.split('/')[2], threadsUnread: 7 }));
      if (pth === '/profile') return res.end(JSON.stringify({ emailAddress: 'me@example.com' }));
      res.end('{}');
    }, delayMs);
  });
});

let tokenCalls, sleeps;
function make(extra) {
  tokenCalls = 0; sleeps = [];
  return createGmail(Object.assign({
    getToken: async () => { tokenCalls++; return 'tok-' + tokenCalls; },
    fetch: fetch,
    baseUrl: 'http://127.0.0.1:' + server.address().port + '/gmail/v1/users/me',
    sleep: async ms => { sleeps.push(ms); }
  }, extra || {}));
}
const labelsOf = r => (r && r.labels) || r;
async function rejects(fn) { try { await fn(); return false; } catch (e) { return true; } }

async function main() {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  // ---- API surface: no write calls beyond the fixed set
  reset(); let g = make();
  const fns = Object.keys(g).filter(k => typeof g[k] === 'function').sort();
  ['listThreads', 'getThread', 'modifyThread', 'listLabels', 'getLabel', 'createLabel', 'getProfile'].forEach(n =>
    check(typeof g[n] === 'function', 'REQ-096 client has ' + n));
  const allowed = ['listThreads', 'getThread', 'modifyThread', 'listLabels', 'getLabel', 'createLabel', 'getProfile', 'mapLimit'];
  const extra = fns.filter(f => allowed.indexOf(f) < 0);
  check(extra.length === 0, 'REQ-096 client exposes no other methods, found: ' + extra.join(','));
  check(!fns.some(f => /trash|delete|spam|send|draft|message|unsub/i.test(f)), 'REQ-096 no trash/delete/spam/send/draft/unsubscribe method');

  // ---- request shapes
  reset(); g = make();
  const th = await g.listThreads({ q: 'in:inbox -label:ai-to-review', max: 100 });
  let r = reqs[0];
  check(r.method === 'GET' && r.path === '/gmail/v1/users/me/threads', 'REQ-096 listThreads GET /threads');
  check(r.query.get('q') === 'in:inbox -label:ai-to-review' && r.query.get('maxResults') === '100', 'REQ-096 listThreads sends q and maxResults');
  check(/^Bearer tok-/.test(r.auth || ''), 'REQ-096 requests carry Bearer token from getToken');
  check(Array.isArray(th) && th.length === 2 && th[0].id === 't1', 'REQ-096 listThreads returns [{id}]');
  reset(); plan = [{ status: 200, body: {} }]; g = make();
  const none = await g.listThreads({ q: 'x', max: 5 });
  check(Array.isArray(none) && none.length === 0, 'REQ-096 listThreads returns [] when Google sends no threads');

  reset(); g = make();
  const t = await g.getThread('abc');
  r = reqs[0];
  check(r.method === 'GET' && r.path === '/gmail/v1/users/me/threads/abc', 'REQ-096 getThread GET /threads/{id}');
  check(r.query.get('format') === 'metadata', 'REQ-096 getThread uses format=metadata');
  const mh = r.query.getAll('metadataHeaders').sort().join(',');
  check(mh === 'Cc,From,List-Unsubscribe,Precedence,Subject,To', 'REQ-096 getThread asks only for the six headers, got ' + mh);
  check(t && t.id === 'abc' && Array.isArray(t.messages), 'REQ-096 getThread returns id and messages');

  reset(); g = make();
  const ls = labelsOf(await g.listLabels());
  check(reqs[0].method === 'GET' && reqs[0].path === '/gmail/v1/users/me/labels', 'REQ-096 listLabels GET /labels');
  check(Array.isArray(ls) && ls.some(l => l.name === 'ai-to-review' && l.id === 'Label_4'), 'REQ-096 listLabels returns label id and name');
  reset(); g = make();
  const lb = await g.getLabel('INBOX');
  check(reqs[0].method === 'GET' && reqs[0].path === '/gmail/v1/users/me/labels/INBOX' && lb.threadsUnread === 7, 'REQ-096 getLabel GET /labels/{id} returns threadsUnread');
  reset(); g = make();
  const pr = await g.getProfile();
  check(reqs[0].method === 'GET' && reqs[0].path === '/gmail/v1/users/me/profile' && pr.emailAddress === 'me@example.com', 'REQ-096 getProfile GET /profile');

  // ---- createLabel
  reset(); g = make();
  const cl = await g.createLabel('ai-to-review');
  check(reqs[0].method === 'POST' && reqs[0].path === '/gmail/v1/users/me/labels' && JSON.parse(reqs[0].body).name === 'ai-to-review', 'REQ-096 createLabel POSTs the name');
  check(cl && cl.id === 'Label_4', 'REQ-096 createLabel returns the label with id');
  reset(); g = make();
  check(await rejects(() => g.createLabel('Work')), 'REQ-096 createLabel rejects a non ai-* name');
  check(await rejects(() => g.createLabel('TRASH')), 'REQ-096 createLabel rejects TRASH');
  check(reqs.length === 0, 'REQ-096 rejected createLabel makes no request');

  // ---- modifyThread
  reset(); g = make(); await g.listLabels(); reqs.length = 0;
  await g.modifyThread('t1', { add: ['Label_1'], remove: ['INBOX'] });
  r = reqs[0];
  check(r && r.method === 'POST' && r.path === '/gmail/v1/users/me/threads/t1/modify', 'REQ-096 modifyThread POST /threads/{id}/modify');
  let b = r && JSON.parse(r.body);
  check(b && JSON.stringify(b.addLabelIds) === '["Label_1"]' && JSON.stringify(b.removeLabelIds) === '["INBOX"]', 'REQ-096 modify body adds ai label, removes INBOX');
  reqs.length = 0;
  await g.modifyThread('t1', { add: ['INBOX'], remove: ['Label_1'] });
  b = reqs[0] && JSON.parse(reqs[0].body);
  check(b && JSON.stringify(b.addLabelIds) === '["INBOX"]' && JSON.stringify(b.removeLabelIds) === '["Label_1"]', 'REQ-096 undo shape: add INBOX, remove ai label');
  reqs.length = 0;
  const bad = [
    { add: ['TRASH'], remove: ['INBOX'] }, { add: ['SPAM'], remove: ['INBOX'] }, { add: ['Label_1'], remove: ['UNREAD'] },
    { add: ['Label_1', 'STARRED'], remove: ['INBOX'] }, { add: ['Label_77'], remove: ['INBOX'] }, { add: ['Label_1'], remove: [] },
    { add: [], remove: ['INBOX'] }, { add: ['Label_1'], remove: ['INBOX', 'UNREAD'] }, { add: ['INBOX'], remove: ['INBOX'] },
    { add: ['INBOX'], remove: ['TRASH'] }, { add: ['Label_1', 'Label_2'], remove: ['INBOX'] }, { add: ['Label_1'], remove: ['Label_2'] },
    { add: ['INBOX'], remove: [] }, {}
  ];
  for (const m of bad) check(await rejects(() => g.modifyThread('t1', m)), 'REQ-096 modifyThread rejects ' + JSON.stringify(m));
  check(reqs.length === 0, 'REQ-096 rejected modify calls make no request (made ' + reqs.length + ')');

  // ---- retry
  reset(); plan = [{ status: 429 }, { status: 429 }]; g = make();
  const pf = await g.getProfile();
  check(reqs.length === 3 && pf.emailAddress === 'me@example.com', 'REQ-096 retries 429 then succeeds (requests: ' + reqs.length + ')');
  check(sleeps.length === 2 && sleeps[0] > 0 && sleeps[1] >= sleeps[0], 'REQ-096 backoff sleeps grow: ' + JSON.stringify(sleeps));
  reset(); plan = [{ status: 503 }]; g = make(); await g.getProfile();
  check(reqs.length === 2, 'REQ-096 retries 5xx');
  reset(); plan = [{ status: 500 }, { status: 500 }, { status: 500 }, { status: 500 }, { status: 500 }]; g = make();
  check(await rejects(() => g.getProfile()), 'REQ-096 gives up with an error after repeated 5xx');
  check(reqs.length === 4, 'REQ-096 at most 4 tries (made ' + reqs.length + ')');
  reset(); plan = [{ status: 429, headers: { 'Retry-After': '7' } }]; g = make(); await g.getProfile();
  check(sleeps.length === 1 && sleeps[0] >= 7000, 'REQ-096 honours Retry-After (slept ' + sleeps[0] + ')');
  reset(); plan = [{ status: 404, body: { error: { message: 'nope' } } }]; g = make();
  check(await rejects(() => g.getThread('zzz')) && reqs.length === 1, 'REQ-096 404 is not retried');
  reset(); plan = [{ status: 401 }]; g = make(); await g.getProfile();
  check(reqs.length === 2 && tokenCalls === 2 && reqs[0].auth !== reqs[1].auth, 'REQ-096 401 retries once with a fresh token');
  reset(); plan = [{ status: 401 }, { status: 401 }]; g = make();
  check(await rejects(() => g.getProfile()) && reqs.length === 2, 'REQ-096 second 401 is not retried');

  // ---- concurrency about 5
  reset(); delayMs = 40; g = make();
  const ids = []; for (let i = 0; i < 15; i++) ids.push('t' + i);
  const out = await g.mapLimit(ids, id => g.getThread(id));
  check(out.length === 15 && out[3].id === 't3', 'REQ-096 mapLimit keeps input order');
  check(maxInflight <= 5 && maxInflight >= 2, 'REQ-096 mapLimit runs about 5 at a time (max in flight ' + maxInflight + ')');

  // ---- no secrets in errors
  reset(); plan = [{ status: 403, body: { error: { message: 'denied' } } }]; g = make();
  try { await g.getProfile(); check(false, 'REQ-096 403 should throw'); } catch (e) { check(!/tok-\d/.test(String(e && e.message)), 'REQ-060 error message holds no token'); }

  server.close();
  sourceScan();
  console.log(fail ? fail + ' FAILED of ' + count : 'all passed (' + count + ' checks)');
  process.exit(fail ? 1 : 0);
}

// ---- Source scan (REQ-096, REQ-100, REQ-006)
const ALLOWED_HOSTS = ['script.google.com', 'accounts.google.com', 'oauth2.googleapis.com', 'gmail.googleapis.com', 'www.googleapis.com'];
function scan(src) {
  const bad = [];
  [/\/(trash|untrash|batchDelete|drafts|messages|spam|send|unsubscribe)\b/i, /:(trash|untrash|send|batchDelete)\b/i, /method\s*:\s*['"`]DELETE/i,
   /\.(trash|untrash|batchDelete|sendMessage|unsubscribe)\s*\(/i].forEach(re => { const m = re.exec(src); if (m) bad.push('forbidden: ' + m[0]); });
  const re = /https?:\/\/([^\/\s'"`:?#)]+)([^\s'"`]*)/g; let m;
  while ((m = re.exec(src))) {
    const host = m[1].toLowerCase();
    if (host === '127.0.0.1' || host === 'localhost') continue;
    if (ALLOWED_HOSTS.indexOf(host) < 0) bad.push('host: ' + host);
    else if (host === 'www.googleapis.com' && m[2].indexOf('/auth/') !== 0) bad.push('www.googleapis.com outside scope string: ' + m[0]);
  }
  return bad;
}
function sourceScan() {
  // scanner self-check: it must catch bad code
  check(scan("fetch(base + '/threads/' + id + '/trash')").length > 0, 'REQ-096 scan flags a /trash call');
  check(scan("fetch(base + '/messages/' + id)").length > 0, 'REQ-096 scan flags a /messages call');
  check(scan("fetch(base + '/drafts/send')").length > 0, 'REQ-096 scan flags /drafts');
  check(scan("var x = { method: 'DELETE' }").length > 0, 'REQ-096 scan flags method DELETE');
  check(scan("fetch('https://evil.example.com/x')").length > 0, 'REQ-100 scan flags another host');
  check(scan("fetch('https://www.googleapis.com/gmail/v1/users/me/threads')").length > 0, 'REQ-100 scan flags www.googleapis.com used as a host');
  check(scan("var s = 'https://www.googleapis.com/auth/gmail.modify'; var h = 'List-Unsubscribe'; var q = thread.messages;").length === 0, 'REQ-100 scan allows scope string, List-Unsubscribe header and thread.messages');
  check(scan("var a = 'https://gmail.googleapis.com/gmail/v1/users/me'; var b = 'https://oauth2.googleapis.com'; var c = 'https://accounts.google.com/o/oauth2/v2/auth';").length === 0, 'REQ-100 scan allows the listed hosts');
  const dir = path.join(__dirname, '..', 'desktop-app');
  let scanned = 0;
  ['google-auth.js', 'gmail-client.js', 'sorter.js', 'move-log.js', 'classify.js'].forEach(f => {
    const p = path.join(dir, f);
    if (!fs.existsSync(p)) return;
    scanned++;
    const bad = scan(fs.readFileSync(p, 'utf8'));
    check(bad.length === 0, 'REQ-096/REQ-100 source scan ' + f + ': ' + bad.join('; '));
  });
  check(scanned >= 1, 'REQ-096 source scan covered at least gmail-client.js');
}
main().catch(e => { console.log('FAIL unexpected error: ' + (e && e.stack || e)); process.exit(1); });
