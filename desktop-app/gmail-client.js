// Fixed set of Gmail REST calls for the direct engine (REQ-096, REQ-100).
// Label changes only: add one ai-* label and remove INBOX, or the reverse. No other write call exists.
// No Electron. Nothing runs on require.
'use strict';

const BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const HOSTS = ['gmail.googleapis.com'];
const LOOPBACK = ['127.0.0.1', 'localhost'];
const LABELS = { junk: 'ai-junk-reviewed', subs: 'ai-subscriptions', orders: 'ai-order-status', review: 'ai-to-review' };
const AI_NAMES = Object.keys(LABELS).map(function (k) { return LABELS[k]; });
const HEADERS = ['From', 'Subject', 'To', 'Cc', 'List-Unsubscribe', 'Precedence'];

function gmailError(status, code, extra) {
  const e = new Error('Gmail returned an error (' + status + ').');
  e.name = 'GoogleError';
  e.status = status;
  e.code = code;
  if (extra) e.reason = extra;
  return e;
}

function createGmail(opts) {
  opts = opts || {};
  const getToken = opts.getToken;
  const doFetch = opts.fetch || require('./net').netFetch;
  const base = (opts.baseUrl || BASE).replace(/\/+$/, '');
  const concurrency = opts.concurrency || 5;
  const sleep = opts.sleep || function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  const aiIds = {}; // label ID -> name, learned from listLabels / createLabel

  const host = new URL(base).hostname;
  if (HOSTS.indexOf(host) < 0 && !(opts.baseUrl && LOOPBACK.indexOf(host) >= 0)) throw new Error('Host not allowed: ' + host);

  async function request(method, pathAndQuery, body) {
    const url = base + pathAndQuery;
    if (new URL(url).hostname !== host) throw new Error('Host not allowed');
    let tries = 0, refreshed = false, force = false;
    for (;;) {
      tries++;
      const token = await (force ? getToken({ force: true }) : getToken());
      force = false;
      let res;
      try {
        res = await doFetch(url, {
          method: method,
          headers: Object.assign({ Authorization: 'Bearer ' + token }, body ? { 'Content-Type': 'application/json' } : {}),
          body: body ? JSON.stringify(body) : undefined
        });
      } catch (e) {
        const err = new Error('I could not reach Google.');
        err.name = 'GoogleError'; err.code = 'OFFLINE';
        throw err;
      }
      if (res.ok) {
        const text = await res.text();
        return text ? JSON.parse(text) : {};
      }
      if (res.status === 401 && !refreshed) { refreshed = true; force = true; continue; }
      if ((res.status === 429 || res.status >= 500) && tries < 4) {
        const ra = Number(res.headers && res.headers.get && res.headers.get('Retry-After'));
        const backoff = 1000 * Math.pow(2, tries - 1) * (1 + Math.random() * 0.25);
        await sleep(ra > 0 ? Math.max(ra * 1000, 0) : backoff);
        continue;
      }
      let reason = '';
      try { const j = JSON.parse(await res.text()); reason = String(j && j.error && j.error.errors && j.error.errors[0] && j.error.errors[0].reason || ''); } catch (e) { /* no body */ }
      const quota = res.status === 429 || (res.status === 403 && /rate|quota/i.test(reason));
      throw gmailError(res.status, quota ? 'QUOTA' : (res.status === 401 ? 'REVOKED' : 'HTTP'), reason);
    }
  }

  function learn(l) { if (l && l.id && AI_NAMES.indexOf(l.name) >= 0) aiIds[l.id] = l.name; }

  async function listThreads(o) {
    const q = new URLSearchParams({ q: o.q, maxResults: String(Math.min(o.max || 100, 500)) });
    const r = await request('GET', '/threads?' + q.toString());
    return (r.threads || []).map(function (t) { return { id: t.id }; });
  }

  async function getThread(id) {
    const q = new URLSearchParams({ format: 'metadata' });
    HEADERS.forEach(function (h) { q.append('metadataHeaders', h); });
    const r = await request('GET', '/threads/' + encodeURIComponent(id) + '?' + q.toString());
    return {
      id: r.id,
      messages: (r.messages || []).map(function (m) {
        return { labelIds: m.labelIds || [], headers: (m.payload && m.payload.headers) || [] };
      })
    };
  }

  async function modifyThread(id, change) {
    const add = (change && change.add) || [], remove = (change && change.remove) || [];
    const isAi = function (x) { return Object.prototype.hasOwnProperty.call(aiIds, x); };
    const ok = (add.length === 1 && remove.length === 1) &&
      ((isAi(add[0]) && remove[0] === 'INBOX') || (add[0] === 'INBOX' && isAi(remove[0])));
    if (!ok) throw new Error('Blobby only moves mail between the Inbox and its own labels.');
    return request('POST', '/threads/' + encodeURIComponent(id) + '/modify', { addLabelIds: add, removeLabelIds: remove });
  }

  async function listLabels() {
    const r = await request('GET', '/labels');
    const ls = r.labels || [];
    ls.forEach(learn);
    return ls;
  }

  function getLabel(id) { return request('GET', '/labels/' + encodeURIComponent(id)); }

  async function createLabel(name) {
    if (AI_NAMES.indexOf(name) < 0) throw new Error('Blobby only creates its own labels.');
    const l = await request('POST', '/labels', { name: name, labelListVisibility: 'labelShow', messageListVisibility: 'show' });
    learn(l);
    return l;
  }

  function getProfile() { return request('GET', '/profile'); }

  async function mapLimit(items, fn) {
    const out = new Array(items.length);
    let next = 0;
    async function worker() {
      while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
    }
    const n = Math.min(concurrency, items.length);
    const ws = [];
    for (let i = 0; i < n; i++) ws.push(worker());
    await Promise.all(ws);
    return out;
  }

  return { listThreads: listThreads, getThread: getThread, modifyThread: modifyThread, listLabels: listLabels,
    getLabel: getLabel, createLabel: createLabel, getProfile: getProfile, mapLimit: mapLimit };
}

module.exports = { createGmail: createGmail, LABELS: LABELS };
