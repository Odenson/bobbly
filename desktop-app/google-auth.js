// Google sign-in for Blobby (REQ-089 to REQ-093, REQ-101). Knows OAuth only, not mail.
// No Electron here: safeStorage and fetch are passed in. Requiring this file does nothing.
// Secrets (client secret, refresh token, access token) never leave this module and are never logged.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const GMAIL_MODIFY = 'https://www.googleapis.com/auth/gmail.modify';
const STORE_FILE = 'google-credentials.bin';
const DEFAULT_HOSTS = ['oauth2.googleapis.com', 'accounts.google.com'];

const TEXT = {
  NOT_CONNECTED: 'Blobby is not connected to Gmail yet. Open settings and press Connect Gmail.',
  NO_CLIENT: 'Paste your Google client ID in settings first, then press Connect Gmail.',
  CANCELLED: 'Sign-in was cancelled. Press Connect Gmail to try again.',
  TIMEOUT: 'Sign-in took too long and was closed. Press Connect Gmail to try again.',
  BAD_STATE: 'That sign-in did not match this request, so I ignored it. Press Connect Gmail to try again.',
  REVOKED: "Google no longer accepts Blobby's sign-in. Open settings and press Connect Gmail again.",
  CONSENT_NEEDED: 'Blobby needs your OK for something new. Open settings and press Connect Gmail.',
  OFFLINE: 'I could not reach Google. Check the internet and try again.',
  QUOTA: 'Google says I am asking too often. Wait a few minutes and try again.',
  NO_ENCRYPTION: 'Windows will not let Blobby store the sign-in safely on this PC, so I did not save it.',
  NO_REFRESH: 'Google did not give Blobby a lasting sign-in. Remove Blobby under your Google account permissions, then press Connect Gmail again.',
  LISTEN_FAILED: 'I could not open the sign-in window on this PC. Press Connect Gmail to try again.'
};

class GoogleError extends Error {
  constructor(code, status) {
    super(TEXT[code] || 'Google returned an error.');
    this.name = 'GoogleError';
    this.code = code;
    if (status) this.status = status;
  }
}

function b64u(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function describeError(e) {
  const code = e && e.code;
  if (code && TEXT[code]) return TEXT[code];
  const status = e && e.status ? e.status : 'unknown';
  return 'Google returned an error (' + status + '). Try again; if it keeps happening, check Settings.';
}

function createAuth(opts) {
  opts = opts || {};
  const dir = opts.dir;
  const safeStorage = opts.safeStorage;
  const doFetch = opts.fetch || require('./net').netFetch;
  const authBase = opts.authBase || 'https://accounts.google.com';
  const tokenBase = opts.tokenBase || 'https://oauth2.googleapis.com';
  const timeoutMs = opts.timeoutMs || 300000;
  const now = opts.now || Date.now;
  const random = opts.random || Math.random;
  const allowedHosts = opts.allowedHosts || DEFAULT_HOSTS;
  const file = path.join(dir || '.', STORE_FILE);

  function hostOk(url) { return allowedHosts.indexOf(new URL(url).hostname) >= 0; }
  if (!hostOk(tokenBase)) throw new Error('Host not allowed');

  let cached = null;      // { token, exp, key }
  let inflight = null;    // { key, promise }
  let pending = null;     // { cancel }

  // ---- store
  function canEncrypt() {
    try { return !!(safeStorage && safeStorage.isEncryptionAvailable()); } catch (e) { return false; }
  }
  function readStore() {
    if (!safeStorage) return null;
    try {
      const o = JSON.parse(safeStorage.decryptString(fs.readFileSync(file)));
      return o && typeof o === 'object' ? o : null;
    } catch (e) { return null; }
  }
  // Returns null on success or an error code. Nothing is written unless encryption worked.
  function writeStore(o) {
    if (!canEncrypt()) return 'NO_ENCRYPTION';
    const tmp = file + '.tmp';
    try {
      const enc = safeStorage.encryptString(JSON.stringify(o));
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(tmp, enc);
      fs.renameSync(tmp, file);
      return null;
    } catch (e) {
      try { fs.unlinkSync(tmp); } catch (e2) { /* none */ }
      return 'NO_ENCRYPTION';
    }
  }
  function dropMemory() { cached = null; inflight = null; }

  function saveClient(c) {
    const clientId = c && typeof c.clientId === 'string' ? c.clientId.trim() : '';
    const clientSecret = c && typeof c.clientSecret === 'string' ? c.clientSecret.trim() : '';
    if (!clientId) return { ok: false, error: 'Paste your Google client ID first.' };
    if (!canEncrypt()) return { ok: false, error: TEXT.NO_ENCRYPTION };
    const old = readStore();
    const same = old && old.clientId === clientId;
    // Same client ID and no secret given: keep the stored secret (the panel never shows it back).
    const secret = same && !clientSecret && typeof old.clientSecret === 'string' ? old.clientSecret : clientSecret;
    const o = { v: 1, clientId, clientSecret: secret, savedAt: new Date(now()).toISOString() };
    if (same && old.refreshToken) { o.refreshToken = old.refreshToken; o.scopes = old.scopes || []; }
    const err = writeStore(o);
    if (err) return { ok: false, error: TEXT[err] };
    dropMemory();
    return { ok: true, clientId };
  }

  function getState() {
    const s = readStore();
    const connected = !!(s && s.refreshToken);
    return {
      hasClient: !!(s && s.clientId),
      clientId: s && s.clientId ? s.clientId : '',
      connected,
      scopes: connected ? (s.scopes || []).slice() : []
    };
  }

  // ---- network (token host only)
  async function post(endpoint, form) {
    const url = tokenBase + endpoint;
    if (!hostOk(url)) throw new GoogleError('OFFLINE');
    let res;
    try {
      res = await doFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(form).toString()
      });
    } catch (e) { throw new GoogleError('OFFLINE'); }
    let body = {};
    try { const t = await res.text(); body = t ? JSON.parse(t) : {}; } catch (e) { body = {}; }
    return { status: res.status, ok: res.ok, body };
  }
  function tokenFail(r) {
    if (r.body && r.body.error === 'invalid_grant') return new GoogleError('REVOKED', r.status);
    if (r.status === 429) return new GoogleError('QUOTA', r.status);
    return new GoogleError('HTTP', r.status);
  }

  // ---- connect
  function beginConnect(scopes) {
    if (pending) pending.cancel();
    const want = Array.isArray(scopes) && scopes.length ? scopes : [GMAIL_MODIFY];
    const fail = (code, extra) => Object.assign({
      url: '',
      done: Promise.resolve({ ok: false, code, error: TEXT[code] })
    }, extra || {});

    if (!canEncrypt()) {
      // Refuse before the browser opens. The URL points nowhere and `blocked` tells the caller not to open it.
      return {
        url: authBase + '/o/oauth2/v2/auth?error=blocked&redirect_uri=' + encodeURIComponent('http://127.0.0.1:1'),
        blocked: true,
        done: Promise.resolve({ ok: false, code: 'NO_ENCRYPTION', error: TEXT.NO_ENCRYPTION })
      };
    }
    const store = readStore();
    if (!store || !store.clientId) return fail('NO_CLIENT');

    const state = b64u(crypto.randomBytes(32));
    const verifier = b64u(crypto.randomBytes(32));
    const challenge = b64u(crypto.createHash('sha256').update(verifier).digest());
    // The port must be known before listening finishes, so pick one in the private range.
    const port = 49152 + Math.floor(random() * 16383);
    const redirect = 'http://127.0.0.1:' + port;

    const url = authBase + '/o/oauth2/v2/auth?' + new URLSearchParams({
      response_type: 'code',
      client_id: store.clientId,
      redirect_uri: redirect,
      scope: want.join(' '),
      state,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      access_type: 'offline',
      prompt: 'consent'
    }).toString();

    let server, timer, settle;
    const done = new Promise(resolve => { settle = resolve; });
    let finished = false;
    function finish(result) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try { server.close(); } catch (e) { /* not listening */ }
      if (pending === handle) pending = null;
      settle(result);
    }
    const handle = { cancel: () => finish({ ok: false, code: 'CANCELLED', error: TEXT.CANCELLED }) };
    pending = handle;

    async function exchange(code) {
      try {
        const r = await post('/token', {
          client_id: store.clientId,
          client_secret: store.clientSecret || '',
          code,
          code_verifier: verifier,
          redirect_uri: redirect,
          grant_type: 'authorization_code'
        });
        if (!r.ok) throw tokenFail(r);
        if (!r.body.refresh_token) throw new GoogleError('NO_REFRESH');
        const granted = typeof r.body.scope === 'string' && r.body.scope ? r.body.scope.split(' ') : want;
        const latest = readStore() || store;
        const err = writeStore(Object.assign({}, latest, {
          v: 1, refreshToken: r.body.refresh_token, scopes: granted, savedAt: new Date(now()).toISOString()
        }));
        if (err) throw new GoogleError(err);
        dropMemory();
        return { ok: true };
      } catch (e) {
        const c = e && e.code ? e.code : 'HTTP';
        return { ok: false, code: c, error: describeError(e) };
      }
    }

    server = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      const reply = (status, text) => {
        res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', Connection: 'close' });
        res.end(text);
      };
      if (finished || req.method !== 'GET' || u.pathname !== '/') return reply(404, 'Not found');
      const q = u.searchParams;
      if (q.get('error')) {
        reply(200, 'Sign-in was cancelled. You can close this tab and go back to Blobby.');
        return finish({ ok: false, code: 'CANCELLED', error: TEXT.CANCELLED });
      }
      if (q.get('state') !== state) {
        reply(400, 'This sign-in did not match. Close this tab and try again in Blobby.');
        return finish({ ok: false, code: 'BAD_STATE', error: TEXT.BAD_STATE });
      }
      if (!q.get('code')) {
        reply(400, 'No sign-in code. Close this tab and try again in Blobby.');
        return finish({ ok: false, code: 'BAD_STATE', error: TEXT.BAD_STATE });
      }
      reply(200, 'You can close this tab and go back to Blobby.');
      const code = q.get('code');
      try { server.close(); } catch (e) { /* ignore */ }
      exchange(code).then(finish);
    });
    server.on('error', () => finish({ ok: false, code: 'LISTEN_FAILED', error: TEXT.LISTEN_FAILED }));
    server.listen(port, '127.0.0.1');
    timer = setTimeout(() => finish({ ok: false, code: 'TIMEOUT', error: TEXT.TIMEOUT }), timeoutMs);
    return { url, done };
  }

  function cancelConnect() { if (pending) pending.cancel(); }

  // ---- access token
  async function refresh(store) {
    const r = await post('/token', {
      client_id: store.clientId,
      client_secret: store.clientSecret || '',
      refresh_token: store.refreshToken,
      grant_type: 'refresh_token'
    });
    if (!r.ok || !r.body.access_token) throw tokenFail(r);
    const secs = Number(r.body.expires_in) || 3600;
    return { token: r.body.access_token, exp: now() + secs * 1000 };
  }

  // opts.force: drop the cached token first (used after Gmail answers 401).
  async function getAccessToken(scopes, o) {
    const store = readStore();
    if (!store || !store.refreshToken) throw new GoogleError('NOT_CONNECTED');
    const have = store.scopes || [];
    const need = Array.isArray(scopes) && scopes.length ? scopes : [GMAIL_MODIFY];
    if (need.some(s => have.indexOf(s) < 0)) throw new GoogleError('CONSENT_NEEDED');
    const key = store.clientId + '|' + store.refreshToken.length;
    if (o && o.force) cached = null;
    if (cached && cached.key === key && cached.exp - 60000 > now()) return cached.token;
    if (inflight && inflight.key === key && !(o && o.force)) return inflight.promise;
    const p = refresh(store).then(t => { cached = { token: t.token, exp: t.exp, key }; return t.token; });
    const entry = { key, promise: p };
    inflight = entry;
    const clear = () => { if (inflight === entry) inflight = null; };
    p.then(clear, clear);
    return p;
  }

  // ---- disconnect
  async function disconnect(o) {
    const forget = !!(o && o.forget);
    const store = readStore();
    let revoked = false;
    if (store && store.refreshToken) {
      try {
        const r = await post('/revoke', { token: store.refreshToken });
        revoked = r.status === 200;
      } catch (e) { revoked = false; }
    }
    dropMemory();
    if (forget) {
      try { fs.unlinkSync(file); } catch (e) { /* none */ }
    } else if (store) {
      const keep = { v: 1, clientId: store.clientId, clientSecret: store.clientSecret, savedAt: new Date(now()).toISOString() };
      // If the rewrite fails, remove the file so the token cannot stay behind.
      if (writeStore(keep)) { try { fs.unlinkSync(file); } catch (e) { /* none */ } }
    }
    return { ok: true, revoked };
  }

  return { saveClient, getState, beginConnect, cancelConnect, getAccessToken, disconnect, describeError };
}

module.exports = { createAuth, GMAIL_MODIFY, GoogleError, describeError };
