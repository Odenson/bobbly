// Run: node test/test-google-auth.js
// REQ-090 (R4): loopback + PKCE S256 + state; one-shot listener; timeout.
// REQ-091 (R5): only gmail.modify requested.
// REQ-092 (R6): refresh token only encrypted via safeStorage; no plain-text fallback; access token never on disk.
// REQ-089 / REQ-060: client secret and tokens never in returned objects, errors or logs.
// REQ-093 (R7): disconnect revokes, always removes token, keeps or forgets client ID/secret.
// REQ-101 (R17): plain-words error text with a next step.
// Fake Google token/revoke server and fake browser on 127.0.0.1. Assumes option names from tech-spec:
// createAuth({ dir, safeStorage, fetch, authBase, tokenBase, timeoutMs, allowedHosts }); store file google-credentials.bin.
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const realLog = console.log.bind(console);
let fail = 0, count = 0;
function check(ok, msg) { count++; if (!ok) { fail++; realLog('FAIL ' + msg); } }
let mod;
try { mod = require('../desktop-app/google-auth.js'); }
catch (e) { realLog('FAIL desktop-app/google-auth.js cannot be loaded: ' + e.message); process.exit(1); }
const { createAuth, GMAIL_MODIFY } = mod;
check(typeof createAuth === 'function', 'REQ-090 google-auth.js exports createAuth');
check(GMAIL_MODIFY === 'https://www.googleapis.com/auth/gmail.modify', 'REQ-091 GMAIL_MODIFY constant is the gmail.modify scope');

// capture logs
const logs = [];
for (const k of ['log', 'info', 'warn', 'error']) console[k] = (...a) => { logs.push(a.map(String).join(' ')); };

const SECRET = 'CLIENT-SECRET-xyz987', CID = 'client-id-123.apps.googleusercontent.com';
const RT = 'REFRESH-TOKEN-abc111', AT = 'ACCESS-TOKEN-def222';
const b64u = b => Buffer.from(b).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// fake safeStorage: scrambles bytes so plain text never appears in the file
function fakeStorage(avail) {
  return {
    isEncryptionAvailable: () => avail !== false,
    encryptString: s => { if (avail === 'throw') throw new Error('boom'); return Buffer.from('ENC1' + Buffer.from(s, 'utf8').map(b => b ^ 0x5a).toString('latin1'), 'latin1'); },
    decryptString: buf => Buffer.from(Buffer.from(buf).toString('latin1').slice(4), 'latin1').map(b => b ^ 0x5a).toString('utf8')
  };
}

let reqs, tokenPlan, revokePlan;
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', d => body += d);
  req.on('end', () => {
    const form = Object.fromEntries(new URLSearchParams(body));
    const u = new URL(req.url, 'http://x');
    reqs.push({ method: req.method, path: u.pathname, form, ctype: req.headers['content-type'] });
    const plan = (u.pathname === '/revoke' ? revokePlan : tokenPlan).shift();
    if (plan) { res.writeHead(plan.status, { 'content-type': 'application/json' }); return res.end(JSON.stringify(plan.body || {})); }
    if (u.pathname === '/revoke') { res.writeHead(200); return res.end('{}'); }
    if (form.grant_type === 'refresh_token') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ access_token: AT, expires_in: 3600, token_type: 'Bearer', scope: GMAIL_MODIFY })); }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ access_token: AT, refresh_token: RT, expires_in: 3600, scope: GMAIL_MODIFY, token_type: 'Bearer' }));
  });
});

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'blobby-auth-')); }
function make(extra) {
  const dir = tmp();
  const port = server.address().port;
  const a = createAuth(Object.assign({
    dir, safeStorage: fakeStorage(true), fetch: fetch,
    tokenBase: 'http://127.0.0.1:' + port, timeoutMs: 3000, allowedHosts: ['127.0.0.1']
  }, extra || {}));
  return { a, dir };
}
function allFiles(dir) { const out = []; (function w(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? w(p) : out.push(p); } })(dir); return out; }
function diskText(dir) { return allFiles(dir).map(f => fs.readFileSync(f).toString('latin1')).join('\n'); }
function get(url) {
  return new Promise(resolve => {
    http.get(url, res => { let b = ''; res.on('data', d => b += d); res.on('end', () => resolve({ status: res.statusCode, body: b })); })
      .on('error', e => resolve({ error: e.code || String(e) }));
  });
}
function parseAuthUrl(url) { const u = new URL(url); return { u, p: u.searchParams, redirect: u.searchParams.get('redirect_uri') }; }
async function connect(a, opts) {
  opts = opts || {};
  const { url, done } = a.beginConnect();
  const { p, redirect } = parseAuthUrl(url);
  const q = opts.query || ('?code=AUTHCODE&state=' + encodeURIComponent(p.get('state')));
  const hit = await get(redirect + '/' + q);
  const r = await done;
  return { url, p, redirect, hit, r };
}
function noSecrets(v, msg) {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  check(s.indexOf(SECRET) < 0 && s.indexOf(RT) < 0 && s.indexOf(AT) < 0, msg);
}
const THROWS = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };
const closedPort = () => new Promise(r => { const s = http.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

async function main() {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  reqs = []; tokenPlan = []; revokePlan = [];

  // ---- saveClient / getState (REQ-089, REQ-060)
  {
    const { a, dir } = make();
    let s = a.getState();
    check(s && s.hasClient === false && s.connected === false, 'REQ-089 fresh state: no client, not connected');
    const bad = a.saveClient({ clientId: '', clientSecret: SECRET });
    check(bad && bad.ok === false && typeof bad.error === 'string' && bad.error.length > 0, 'REQ-089 empty client ID refused with a reason');
    const ok = a.saveClient({ clientId: CID, clientSecret: SECRET });
    check(ok && ok.ok === true && ok.clientId === CID, 'REQ-089 saveClient returns ok and the client ID');
    noSecrets(ok, 'REQ-060 saveClient reply holds no secret');
    s = a.getState();
    check(s.hasClient === true && s.clientId === CID && s.connected === false, 'REQ-089 getState shows client ID back');
    noSecrets(s, 'REQ-060 getState reply holds no secret or token');
    check(JSON.stringify(s).indexOf('clientSecret') < 0, 'REQ-089 getState has no clientSecret field');
    const files = allFiles(dir);
    check(files.length === 1 && path.basename(files[0]) === 'google-credentials.bin', 'REQ-092 one store file google-credentials.bin');
    const txt = diskText(dir);
    check(txt.indexOf(SECRET) < 0 && txt.indexOf(CID) < 0, 'REQ-089 stored client ID and secret are not plain text on disk');
    const fs2 = fakeStorage(true);
    const dec = JSON.parse(fs2.decryptString(fs.readFileSync(files[0])));
    check(dec.v === 1 && dec.clientId === CID && dec.clientSecret === SECRET, 'REQ-089 encrypted store holds {v:1, clientId, clientSecret}');
    const e = a.saveClient({ clientId: 'x', clientSecret: '' });
    check(e && e.ok === true, 'REQ-089 empty secret allowed');
  }
  {
    const { a, dir } = make({ safeStorage: fakeStorage(false) });
    const r = a.saveClient({ clientId: CID, clientSecret: SECRET });
    check(r && r.ok === false && /\S/.test(r.error || ''), 'REQ-092 saveClient without encryption refuses with a reason');
    check(allFiles(dir).length === 0, 'REQ-092 saveClient without encryption writes nothing');
  }

  // ---- connect: PKCE, state, scope (REQ-090, 091)
  {
    const { a } = make(); a.saveClient({ clientId: CID, clientSecret: SECRET });
    reqs = [];
    const { url, p, redirect, hit, r } = await connect(a);
    const u = new URL(url);
    check(u.origin === 'https://accounts.google.com' && u.pathname === '/o/oauth2/v2/auth', 'REQ-090 sign-in URL is the accounts.google.com auth endpoint');
    check(p.get('response_type') === 'code' && p.get('client_id') === CID, 'REQ-090 URL has response_type=code and the client ID');
    check(p.get('code_challenge_method') === 'S256' && /^[A-Za-z0-9_-]{43,}$/.test(p.get('code_challenge') || ''), 'REQ-090 URL uses S256 challenge');
    check(/^http:\/\/127\.0\.0\.1:\d+$/.test(redirect || ''), 'REQ-090 redirect URI is http://127.0.0.1:<port>');
    check((p.get('state') || '').length >= 32, 'REQ-090 URL has a random state of at least 32 chars');
    check(p.get('scope') === GMAIL_MODIFY, 'REQ-091 scope is exactly gmail.modify');
    check(p.get('access_type') === 'offline' && p.get('prompt') === 'consent', 'REQ-090 offline access with consent prompt (refresh token)');
    check(!/client_secret/.test(url) && url.indexOf(SECRET) < 0, 'REQ-060 sign-in URL holds no client secret');
    check(hit.status === 200 && /close this tab/i.test(hit.body), 'REQ-090 browser gets a plain "close this tab" page');
    check(r && r.ok === true, 'REQ-090 done resolves ok after a matching request');
    const ex = reqs.find(x => x.path === '/token' && x.form.grant_type === 'authorization_code');
    check(!!ex && ex.method === 'POST', 'REQ-090 code exchanged by POST /token');
    if (ex) {
      check(ex.form.code === 'AUTHCODE' && ex.form.client_id === CID && ex.form.client_secret === SECRET && ex.form.redirect_uri === redirect, 'REQ-090 exchange sends code, client_id, client_secret, redirect_uri');
      const chal = b64u(crypto.createHash('sha256').update(ex.form.code_verifier || '').digest());
      check(!!ex.form.code_verifier && chal === p.get('code_challenge'), 'REQ-090 PKCE: SHA-256 of code_verifier equals code_challenge');
      check(/^[A-Za-z0-9_-]{43,128}$/.test(ex.form.code_verifier || ''), 'REQ-090 verifier is 43-128 base64url chars');
    }
    // one-shot: listener closed
    const again = await get(redirect + '/?code=AUTHCODE&state=' + p.get('state'));
    check(!!again.error, 'REQ-090 listener is closed after one matching request');
    noSecrets(r, 'REQ-060 done result holds no secret or token');
    const s = a.getState();
    check(s.connected === true && s.scopes && s.scopes.length === 1 && s.scopes[0] === GMAIL_MODIFY, 'REQ-092 state connected with granted scope list');
    noSecrets(s, 'REQ-060 connected getState holds no secret or token');
  }
  // two sign-ins give different state / verifier
  {
    const { a } = make(); a.saveClient({ clientId: CID, clientSecret: SECRET });
    const c1 = a.beginConnect(); const s1 = new URL(c1.url).searchParams;
    a.cancelConnect(); await c1.done;
    const c2 = a.beginConnect(); const s2 = new URL(c2.url).searchParams;
    a.cancelConnect(); await c2.done;
    check(s1.get('state') !== s2.get('state') && s1.get('code_challenge') !== s2.get('code_challenge'), 'REQ-090 state and PKCE challenge differ per sign-in');
  }
  // state mismatch / missing
  for (const [label, q] of [['wrong state', '?code=AUTHCODE&state=WRONG'], ['missing state', '?code=AUTHCODE']]) {
    const { a, dir } = make(); a.saveClient({ clientId: CID, clientSecret: SECRET });
    reqs = [];
    const { hit, r, redirect } = await connect(a, { query: q });
    check(hit.status === 400, 'REQ-090 ' + label + ' gets HTTP 400');
    check(r && r.ok === false && r.code === 'BAD_STATE' && /\S/.test(r.error || ''), 'REQ-090 ' + label + ' resolves BAD_STATE with text');
    check(!reqs.some(x => x.path === '/token'), 'REQ-090 ' + label + ' makes no token call');
    check(a.getState().connected === false, 'REQ-090 ' + label + ' stores no token');
    const again = await get(redirect + '/'); check(!!again.error, 'REQ-090 listener closed after ' + label);
  }
  // other paths 404 and wait continues
  {
    const { a } = make(); a.saveClient({ clientId: CID, clientSecret: SECRET });
    const { url, done } = a.beginConnect(); const { p, redirect } = parseAuthUrl(url);
    const fav = await get(redirect + '/favicon.ico');
    check(fav.status === 404, 'REQ-090 other paths get 404');
    const hit = await get(redirect + '/?code=AUTHCODE&state=' + p.get('state'));
    const r = await done;
    check(hit.status === 200 && r.ok === true, 'REQ-090 sign-in still completes after a 404 request');
  }
  // access_denied, cancel, timeout, no client
  {
    const { a } = make(); a.saveClient({ clientId: CID, clientSecret: SECRET });
    const { r } = await connect(a, { query: '?error=access_denied' });
    check(r.ok === false && r.code === 'CANCELLED', 'REQ-101 access_denied resolves CANCELLED');
    const c = a.beginConnect(); a.cancelConnect(); const r2 = await c.done;
    check(r2.ok === false && r2.code === 'CANCELLED', 'REQ-101 cancelConnect resolves CANCELLED');
    const { redirect } = parseAuthUrl(c.url); const g = await get(redirect + '/'); check(!!g.error, 'REQ-090 cancelConnect closes listener');
  }
  {
    const { a } = make({ timeoutMs: 150 }); a.saveClient({ clientId: CID, clientSecret: SECRET });
    const t0 = Date.now();
    const { url, done } = a.beginConnect(); const { redirect } = parseAuthUrl(url);
    const r = await done;
    check(r.ok === false && r.code === 'TIMEOUT' && Date.now() - t0 < 2500, 'REQ-090 timeout resolves TIMEOUT (shortened by timeoutMs)');
    const g = await get(redirect + '/'); check(!!g.error, 'REQ-090 listener closed after timeout');
    check(a.getState().connected === false, 'REQ-090 timeout stores nothing');
  }
  {
    const { a } = make();
    const c = a.beginConnect(); const r = await c.done;
    check(r.ok === false && r.code === 'NO_CLIENT', 'REQ-101 connect without client ID resolves NO_CLIENT');
  }
  // no refresh token
  {
    const { a } = make(); a.saveClient({ clientId: CID, clientSecret: SECRET });
    tokenPlan.push({ status: 200, body: { access_token: AT, expires_in: 3600, scope: GMAIL_MODIFY } });
    const { r } = await connect(a);
    check(r.ok === false && r.code === 'NO_REFRESH' && /\S/.test(r.error || ''), 'REQ-092 response without refresh token resolves NO_REFRESH');
    check(a.getState().connected === false, 'REQ-092 NO_REFRESH leaves not connected');
  }

  // ---- storage without safeStorage (REQ-092)
  for (const [label, ss] of [['unavailable', fakeStorage(false)], ['missing', null], ['encrypt throws', fakeStorage('throw')]]) {
    // save a client first with working storage in the same dir, then connect with the bad one
    const dir = tmp();
    const good = createAuth({ dir, safeStorage: fakeStorage(true), fetch, tokenBase: 'http://127.0.0.1:' + server.address().port, timeoutMs: 3000, allowedHosts: ['127.0.0.1'] });
    good.saveClient({ clientId: CID, clientSecret: SECRET });
    const before = allFiles(dir).map(f => f + ':' + fs.readFileSync(f).toString('hex')).join('|');
    const bad = createAuth({ dir, safeStorage: ss, fetch, tokenBase: 'http://127.0.0.1:' + server.address().port, timeoutMs: 3000, allowedHosts: ['127.0.0.1'] });
    let r;
    try { const x = await connect(bad); r = x.r; } catch (e) { r = { ok: false, code: 'THREW', error: String(e.message) }; }
    check(r.ok === false && r.code === 'NO_ENCRYPTION' && /\S/.test(r.error || ''), 'REQ-092 safeStorage ' + label + ': NO_ENCRYPTION with plain-words reason (got ' + r.code + ')');
    const after = allFiles(dir).map(f => f + ':' + fs.readFileSync(f).toString('hex')).join('|');
    check(before === after, 'REQ-092 safeStorage ' + label + ': nothing new written, no temp file left');
    const txt = diskText(dir);
    check(txt.indexOf(RT) < 0 && txt.indexOf(AT) < 0, 'REQ-092 safeStorage ' + label + ': no token in plain text on disk');
    noSecrets(r, 'REQ-060 safeStorage ' + label + ': reason holds no secret or token');
  }
  {
    const { a, dir } = make({ safeStorage: null });
    const r = a.saveClient({ clientId: CID, clientSecret: SECRET });
    check(r.ok === false && allFiles(dir).length === 0, 'REQ-092 no safeStorage object: saveClient refuses, no file');
  }

  // ---- stored file content (REQ-092)
  {
    const { a, dir } = make(); a.saveClient({ clientId: CID, clientSecret: SECRET });
    await connect(a);
    await a.getAccessToken([GMAIL_MODIFY]);
    const files = allFiles(dir);
    check(files.length === 1, 'REQ-092 only the store file exists after connect and refresh (no temp, no plain config)');
    const txt = diskText(dir);
    check(txt.indexOf(RT) < 0, 'REQ-092 refresh token not plain text on disk');
    check(txt.indexOf(AT) < 0, 'REQ-092 access token never on disk');
    check(txt.indexOf(SECRET) < 0 && txt.indexOf(CID) < 0, 'REQ-089 client ID and secret not plain text on disk');
    const dec = JSON.parse(fakeStorage(true).decryptString(fs.readFileSync(files[0])));
    check(dec.refreshToken === RT && dec.scopes && dec.scopes[0] === GMAIL_MODIFY && !('accessToken' in dec) && JSON.stringify(dec).indexOf(AT) < 0, 'REQ-092 encrypted store holds refresh token and scopes, not the access token');
  }

  // ---- refresh / getAccessToken (REQ-092, REQ-101)
  {
    const { a } = make(); a.saveClient({ clientId: CID, clientSecret: SECRET });
    const e0 = await THROWS(() => a.getAccessToken([GMAIL_MODIFY]));
    check(e0 && e0.code === 'NOT_CONNECTED', 'REQ-101 getAccessToken before connect throws NOT_CONNECTED');
    await connect(a);
    reqs = [];
    const t = await a.getAccessToken([GMAIL_MODIFY]);
    check(t === AT, 'REQ-092 refresh returns the access token');
    const rq = reqs.find(x => x.path === '/token');
    check(rq && rq.form.grant_type === 'refresh_token' && rq.form.refresh_token === RT && rq.form.client_id === CID, 'REQ-092 refresh posts grant_type=refresh_token with the stored token');
    const t2 = await a.getAccessToken([GMAIL_MODIFY]);
    check(t2 === AT && reqs.filter(x => x.path === '/token').length === 1, 'REQ-092 access token cached in memory (one refresh call)');
    const e1 = await THROWS(() => a.getAccessToken(['https://mail.google.com/']));
    check(e1 && e1.code === 'CONSENT_NEEDED', 'REQ-091 scope not granted throws CONSENT_NEEDED');
    noSecrets(String(e1 && e1.message), 'REQ-060 error message holds no secret or token');
  }
  {
    const { a, dir } = make(); a.saveClient({ clientId: CID, clientSecret: SECRET }); await connect(a);
    tokenPlan.push({ status: 400, body: { error: 'invalid_grant' } });
    const e = await THROWS(() => a.getAccessToken([GMAIL_MODIFY]));
    check(e && e.code === 'REVOKED', 'REQ-101 invalid_grant throws REVOKED');
    noSecrets(String(e && e.message), 'REQ-060 REVOKED message holds no secret or token');
    check(diskText(dir).indexOf(AT) < 0, 'REQ-092 access token not on disk after failed refresh');
  }
  {
    const port = await closedPort();
    const dir = tmp();
    const good = createAuth({ dir, safeStorage: fakeStorage(true), fetch, tokenBase: 'http://127.0.0.1:' + server.address().port, timeoutMs: 3000, allowedHosts: ['127.0.0.1'] });
    good.saveClient({ clientId: CID, clientSecret: SECRET }); await connect(good);
    const off = createAuth({ dir, safeStorage: fakeStorage(true), fetch, tokenBase: 'http://127.0.0.1:' + port, timeoutMs: 3000, allowedHosts: ['127.0.0.1'] });
    const e = await THROWS(() => off.getAccessToken([GMAIL_MODIFY]));
    check(e && e.code === 'OFFLINE', 'REQ-101 network failure throws OFFLINE');
    check(off.getState().connected === true, 'REQ-101 offline does not remove the stored token');
  }

  // ---- saveClient keeps/clears refresh token
  {
    const { a } = make(); a.saveClient({ clientId: CID, clientSecret: SECRET }); await connect(a);
    a.saveClient({ clientId: CID, clientSecret: 'NEW' });
    check(a.getState().connected === true, 'REQ-089 same client ID keeps the refresh token');
    a.saveClient({ clientId: 'other-id', clientSecret: 'NEW' });
    check(a.getState().connected === false && a.getState().clientId === 'other-id', 'REQ-089 changed client ID clears the refresh token');
  }

  // ---- saveClient keeps the stored secret when the ID is unchanged and no secret is given
  {
    const { a, dir } = make(); a.saveClient({ clientId: CID, clientSecret: SECRET }); await connect(a);
    const onDisk = () => JSON.parse(fakeStorage(true).decryptString(fs.readFileSync(path.join(dir, 'google-credentials.bin'))));
    const r = a.saveClient({ clientId: CID, clientSecret: '' });
    check(r.ok === true && onDisk().clientSecret === SECRET, 'REQ-089 same ID with empty secret keeps the stored secret');
    check(a.getState().connected === true, 'REQ-089 same ID with empty secret keeps the refresh token');
    a.saveClient({ clientId: CID });
    check(onDisk().clientSecret === SECRET, 'REQ-089 same ID with no secret field keeps the stored secret');
    a.saveClient({ clientId: CID, clientSecret: 'NEW' });
    check(onDisk().clientSecret === 'NEW', 'REQ-089 same ID with a new secret replaces it');
    a.saveClient({ clientId: 'other-id', clientSecret: '' });
    check(onDisk().clientSecret === '' && !onDisk().refreshToken, 'REQ-089 changed ID uses the given (empty) secret and clears the token');
  }

  // ---- disconnect (REQ-093)
  {
    const { a, dir } = make(); a.saveClient({ clientId: CID, clientSecret: SECRET }); await connect(a);
    reqs = [];
    const r = await a.disconnect({ forget: false });
    check(r && r.ok === true && r.revoked === true, 'REQ-093 disconnect reports ok and revoked');
    const rv = reqs.find(x => x.path === '/revoke');
    check(rv && rv.method === 'POST' && (rv.form.token === RT), 'REQ-093 POST /revoke with the refresh token');
    const s = a.getState();
    check(s.connected === false && s.hasClient === true && s.clientId === CID, 'REQ-093 forget=false keeps client ID, token removed');
    const dec = JSON.parse(fakeStorage(true).decryptString(fs.readFileSync(path.join(dir, 'google-credentials.bin'))));
    check(dec.clientId === CID && dec.clientSecret === SECRET && !dec.refreshToken, 'REQ-093 forget=false keeps client secret, drops refresh token on disk');
    check(diskText(dir).indexOf(RT) < 0, 'REQ-093 refresh token gone from disk');
    const e = await THROWS(() => a.getAccessToken([GMAIL_MODIFY]));
    check(e && e.code === 'NOT_CONNECTED', 'REQ-093 after disconnect getAccessToken throws NOT_CONNECTED');
    noSecrets(r, 'REQ-060 disconnect reply holds no secret or token');
    const again = await a.disconnect({});
    check(again && again.ok === true, 'REQ-093 disconnect when already disconnected is ok');
  }
  {
    const { a, dir } = make(); a.saveClient({ clientId: CID, clientSecret: SECRET }); await connect(a);
    const r = await a.disconnect({ forget: true });
    check(r.ok === true, 'REQ-093 forget=true ok');
    const s = a.getState();
    check(s.connected === false && s.hasClient === false && !s.clientId, 'REQ-093 forget=true clears client ID and token');
    check(allFiles(dir).length === 0, 'REQ-093 forget=true removes the store file');
  }
  {
    const { a, dir } = make(); a.saveClient({ clientId: CID, clientSecret: SECRET }); await connect(a);
    revokePlan.push({ status: 400, body: { error: 'invalid_token' } });
    const r = await a.disconnect({ forget: false });
    check(r.ok === true && r.revoked === false, 'REQ-093 revoke failure (400): ok true, revoked false');
    check(a.getState().connected === false && diskText(dir).indexOf(RT) < 0, 'REQ-093 revoke failure still removes the local token');
  }
  {
    const port = await closedPort();
    const dir = tmp();
    const good = createAuth({ dir, safeStorage: fakeStorage(true), fetch, tokenBase: 'http://127.0.0.1:' + server.address().port, timeoutMs: 3000, allowedHosts: ['127.0.0.1'] });
    good.saveClient({ clientId: CID, clientSecret: SECRET }); await connect(good);
    const off = createAuth({ dir, safeStorage: fakeStorage(true), fetch, tokenBase: 'http://127.0.0.1:' + port, timeoutMs: 3000, allowedHosts: ['127.0.0.1'] });
    const r = await THROWS(() => off.disconnect({ forget: true })) || await off.disconnect({ forget: true });
    check(!(r instanceof Error), 'REQ-093 revoke with no internet does not throw');
    check(r.ok === true && r.revoked === false, 'REQ-093 revoke with no internet: revoked false');
    check(allFiles(dir).length === 0, 'REQ-093 revoke with no internet still deletes local data (forget)');
  }

  // ---- error wording (REQ-101)
  {
    const { a } = make();
    const cases = [
      ['NOT_CONNECTED', /not connected to Gmail/i, /Connect Gmail/],
      ['CANCELLED', /cancelled/i, /Connect Gmail/],
      ['TIMEOUT', /too long/i, /Connect Gmail/],
      ['REVOKED', /no longer accepts/i, /Connect Gmail again/],
      ['OFFLINE', /could not reach Google/i, /internet/i],
      ['QUOTA', /too often/i, /Wait a few minutes/i],
      ['NO_CLIENT', /client ID/i, /Connect Gmail/],
      ['CONSENT_NEEDED', /OK for something new/i, /Connect Gmail/],
      ['BAD_STATE', /did not match/i, /try again/i]
    ];
    for (const [code, a1, a2] of cases) {
      const t = a.describeError({ code, message: 'raw ' + RT + ' ' + SECRET + ' https://oauth2.googleapis.com/token' });
      check(typeof t === 'string' && a1.test(t) && a2.test(t), 'REQ-101 describeError ' + code + ' has plain text and a next step');
      check(!/https?:\/\//.test(t) && t.indexOf(RT) < 0 && t.indexOf(SECRET) < 0, 'REQ-101 describeError ' + code + ' has no token, secret or URL');
    }
    const other = a.describeError({ code: 'WHATEVER', status: 500, message: 'x ' + AT });
    check(/500/.test(other) && /try again/i.test(other) && other.indexOf(AT) < 0, 'REQ-101 unknown error: status and try-again, no token');
    const real = await THROWS(() => a.getAccessToken([GMAIL_MODIFY]));
    check(/not connected to Gmail/i.test(a.describeError(real)), 'REQ-101 describeError works on a real NOT_CONNECTED error');
  }

  // ---- no secrets in logs; no console in module (REQ-060)
  {
    const all = logs.join('\n');
    check(all.indexOf(SECRET) < 0 && all.indexOf(RT) < 0 && all.indexOf(AT) < 0, 'REQ-060 no client secret or token in any log line');
    const src = fs.readFileSync(path.join(__dirname, '..', 'desktop-app', 'google-auth.js'), 'utf8');
    check(!/\bconsole\./.test(src), 'REQ-060 google-auth.js does not use console');
    check(!/require\(['"]electron['"]\)/.test(src), 'REQ-090 google-auth.js does not require electron');
    check((src.match(/https:\/\/www\.googleapis\.com\/auth\/[a-z.]+/g) || []).every(s => s === GMAIL_MODIFY), 'REQ-091 only gmail.modify scope string in source');
  }

  server.close();
  realLog((fail ? fail + ' FAILED of ' : 'ok: ') + count + ' checks');
  process.exit(fail ? 1 : 0);
}
main().catch(e => { realLog('FAIL unexpected error: ' + (e && e.stack || e)); process.exit(1); });
