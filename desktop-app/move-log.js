// Append-only JSON-lines move log for the direct Gmail engine (REQ-097, REQ-098, REQ-099).
// The file is only ever appended to, never rewritten. No Electron, no network.
'use strict';
const fs = require('fs');
const path = require('path');

function createLog(file) {
  function append(obj) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    let line = JSON.stringify(obj) + '\n';
    // A crash can leave a half line. Start on a fresh line so the new record stays readable.
    let fd;
    try {
      fd = fs.openSync(file, 'r');
      const size = fs.fstatSync(fd).size;
      if (size > 0) {
        const b = Buffer.alloc(1);
        fs.readSync(fd, b, 0, 1, size - 1);
        if (b[0] !== 10) line = '\n' + line;
      }
    } catch (e) { /* no file yet */ }
    finally { if (fd !== undefined) fs.closeSync(fd); }
    fs.appendFileSync(file, line);
  }

  function read() {
    let text;
    try { text = fs.readFileSync(file, 'utf8'); } catch (e) { return []; }
    const out = [];
    text.split('\n').forEach(function (l) {
      if (!l) return;
      try { const o = JSON.parse(l); if (o && (o.t === 'move' || o.t === 'undo')) out.push(o); } catch (e) { /* skip bad line */ }
    });
    return out;
  }

  function appendMove(m) {
    append({ t: 'move', runId: m.runId, time: m.time, id: m.id, from: m.from, subject: m.subject, label: m.label, rule: m.rule });
  }
  function appendUndo(u) { append({ t: 'undo', runId: u.runId, time: u.time }); }

  function latestOpenRun() {
    const recs = read();
    const lastMove = {}, lastUndo = {};
    recs.forEach(function (r, i) { if (r.t === 'move') lastMove[r.runId] = i; else lastUndo[r.runId] = i; });
    let best = null;
    Object.keys(lastMove).forEach(function (id) {
      const u = lastUndo[id] === undefined ? -1 : lastUndo[id];
      if (u > lastMove[id]) return;
      if (best === null || lastMove[id] > lastMove[best]) best = id;
    });
    if (best === null) return null;
    const u = lastUndo[best] === undefined ? -1 : lastUndo[best];
    const moves = recs.filter(function (r, i) { return r.t === 'move' && r.runId === best && i > u; });
    return { runId: best, moves: moves };
  }

  function latestChanges(limit) {
    const recs = read();
    const lastUndo = {};
    recs.forEach(function (r, i) { if (r.t === 'undo') lastUndo[r.runId] = i; });
    const items = [];
    for (let i = recs.length - 1; i >= 0 && items.length < limit; i--) {
      const r = recs[i];
      if (r.t !== 'move') continue;
      const from = String(r.from || '');
      items.push({ runId: r.runId, time: String(r.time), id: r.id, from: from.replace(/<.*>/, '').trim() || from,
        subject: r.subject, label: r.label, rule: r.rule, undone: lastUndo[r.runId] !== undefined && lastUndo[r.runId] > i });
    }
    return items;
  }

  return { appendMove: appendMove, appendUndo: appendUndo, latestOpenRun: latestOpenRun, latestChanges: latestChanges };
}

module.exports = { createLog: createLog };
