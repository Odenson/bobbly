// Run: node test/test-move-log.js
// REQ-099 (R15): direct `changes` = latest 200 moves, newest first, undone marked.
// REQ-097 (R13): each move appended to the log; REQ-098 (R14): undo recorded by appending only.
const fs = require('fs'), os = require('os'), path = require('path');
let fail = 0, count = 0;
function check(ok, msg) { count++; if (!ok) { fail++; console.log('FAIL ' + msg); } }
let createLog;
try { ({ createLog } = require('../desktop-app/move-log.js')); }
catch (e) { console.log('FAIL desktop-app/move-log.js cannot be loaded: ' + e.message); process.exit(1); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blobby-log-'));
let seq = 0;
const fresh = () => path.join(dir, 'log' + (++seq) + '.jsonl');
const mv = (runId, id, extra) => Object.assign({ runId, time: '2026-01-01T00:00:' + String(id % 60).padStart(2, '0') + 'Z', id: 't' + id,
  from: 'Shop <a@shop.com>', subject: 'Sale ' + id, label: 'ai-junk-reviewed', rule: '3-9 junk sender' }, extra || {});
const size = f => fs.existsSync(f) ? fs.statSync(f).size : 0;

// requiring makes no file
check(fs.readdirSync(dir).length === 0, 'REQ-099 requiring creates no file');

// empty / missing file
let f = fresh(), log = createLog(f);
check(log.latestOpenRun() === null, 'REQ-098 no file: latestOpenRun is null');
check(Array.isArray(log.latestChanges(200)) && log.latestChanges(200).length === 0, 'REQ-099 no file: changes is empty');

// append move: one JSON line each, with the fields
log.appendMove(mv('run-A', 1)); log.appendMove(mv('run-A', 2));
let lines = fs.readFileSync(f, 'utf8').split('\n').filter(Boolean);
check(lines.length === 2, 'REQ-097 one line per move');
let o = JSON.parse(lines[0]);
check(o.t === 'move' && o.runId === 'run-A' && o.id === 't1' && o.from === 'Shop <a@shop.com>' && o.subject === 'Sale 1' && o.label === 'ai-junk-reviewed' && o.rule === '3-9 junk sender' && o.time, 'REQ-097 move line has t,runId,time,id,from,subject,label,rule');
check(fs.readFileSync(f, 'utf8').endsWith('\n'), 'REQ-097 every line ends with newline');
// move is on disk immediately (before the next thread)
check(createLog(f).latestOpenRun().moves.length === 2, 'REQ-097 a second reader sees moves already on disk');

// latestOpenRun
let open = log.latestOpenRun();
check(open && open.runId === 'run-A' && open.moves.length === 2 && open.moves.every(m => m.id && m.label), 'REQ-098 latestOpenRun returns runId and its moves');

// undo appends, never rewrites
let before = fs.readFileSync(f);
log.appendUndo({ runId: 'run-A', time: '2026-01-01T01:00:00Z' });
let after = fs.readFileSync(f);
check(after.length > before.length && after.slice(0, before.length).equals(before), 'REQ-098 undo only appends: earlier bytes unchanged');
lines = after.toString().split('\n').filter(Boolean);
o = JSON.parse(lines[lines.length - 1]);
check(o.t === 'undo' && o.runId === 'run-A' && o.time === '2026-01-01T01:00:00Z', 'REQ-098 undo line has t,runId,time');
check(log.latestOpenRun() === null, 'REQ-098 after undo nothing is open');

// second undo takes the previous run
f = fresh(); log = createLog(f);
log.appendMove(mv('run-1', 1)); log.appendMove(mv('run-1', 2));
log.appendMove(mv('run-2', 3));
check(log.latestOpenRun().runId === 'run-2', 'REQ-098 latest run is open first');
log.appendUndo({ runId: 'run-2', time: 'T' });
check(log.latestOpenRun().runId === 'run-1' && log.latestOpenRun().moves.length === 2, 'REQ-098 after undoing run-2, run-1 is next');
log.appendMove(mv('run-3', 4));
check(log.latestOpenRun().runId === 'run-3', 'REQ-098 a new run after an undo is the latest open');
log.appendUndo({ runId: 'run-3', time: 'T' });
check(log.latestOpenRun().runId === 'run-1', 'REQ-098 undone runs are skipped');
log.appendUndo({ runId: 'run-1', time: 'T' });
check(log.latestOpenRun() === null, 'REQ-098 everything undone gives null');

// changes: newest first, undone marked, shape like Code.gs
let ch = log.latestChanges(200);
check(ch.length === 4, 'REQ-099 changes lists all moves (' + ch.length + ')');
check(ch.map(x => x.id).join() === 't4,t3,t2,t1', 'REQ-099 newest first: ' + ch.map(x => x.id).join());
check(ch.every(x => x.undone === true), 'REQ-099 undone moves marked true');
const it = ch[0];
check(it.runId === 'run-3' && it.id === 't4' && it.subject === 'Sale 4' && it.label === 'ai-junk-reviewed' && it.rule === '3-9 junk sender' && typeof it.time === 'string' && /Shop/.test(it.from), 'REQ-099 item has runId,time,id,from,subject,label,rule');
f = fresh(); log = createLog(f);
log.appendMove(mv('r1', 1)); log.appendMove(mv('r2', 2)); log.appendUndo({ runId: 'r2', time: 'T' });
ch = log.latestChanges(200);
check(ch[0].id === 't2' && ch[0].undone === true && ch[1].id === 't1' && ch[1].undone === false, 'REQ-099 only undone run is marked');
f = fresh(); log = createLog(f);
log.appendUndo({ runId: 'r1', time: 'T' }); log.appendMove(mv('r1', 1));
check(log.latestChanges(200)[0].undone === false, 'REQ-099 an undo line before the moves does not mark them');

// 200 limit
f = fresh(); log = createLog(f);
for (let i = 1; i <= 250; i++) log.appendMove(mv('big', i));
ch = log.latestChanges(200);
check(ch.length === 200 && ch[0].id === 't250' && ch[199].id === 't51', 'REQ-099 limit of 200, newest first (' + ch.length + ', ' + (ch[0] && ch[0].id) + '..' + (ch[199] && ch[199].id) + ')');
check(log.latestChanges(5).length === 5, 'REQ-099 limit argument respected');
check(log.latestOpenRun().moves.length === 250, 'REQ-098 open run keeps all 250 moves');

// append-only: bytes only grow, earlier bytes never change
f = fresh(); log = createLog(f);
let prev = Buffer.alloc(0), grew = true, prefix = true;
const ops = [() => log.appendMove(mv('r', 1)), () => log.appendMove(mv('r', 2)), () => log.appendUndo({ runId: 'r', time: 'T' }),
  () => log.latestOpenRun(), () => log.latestChanges(200), () => log.appendMove(mv('s', 3)), () => log.appendUndo({ runId: 's', time: 'T' })];
ops.forEach(op => { op(); const cur = fs.readFileSync(f); if (cur.length < prev.length) grew = false; if (!cur.slice(0, prev.length).equals(prev)) prefix = false; prev = cur; });
check(grew && prefix, 'REQ-098 file bytes only grow; reads never rewrite');

// special characters survive
f = fresh(); log = createLog(f);
log.appendMove(mv('r', 1, { subject: 'He said "hi"\nnew line, é中', from: '"O\'Neil, B" <b@x.com>' }));
check(createLog(f).latestChanges(1)[0].subject === 'He said "hi"\nnew line, é中', 'REQ-099 quotes, newlines and unicode round trip');
check(fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).length === 1, 'REQ-097 newline in subject stays on one log line');

// truncated last line is skipped
f = fresh(); log = createLog(f);
log.appendMove(mv('r', 1)); log.appendMove(mv('r', 2));
fs.appendFileSync(f, '{"t":"move","runId":"r","time":"x","id":"t3","fr');
let ok = true, res;
try { res = createLog(f); res.latestChanges(200); res.latestOpenRun(); } catch (e) { ok = false; }
check(ok, 'REQ-099 truncated last line does not throw');
check(ok && res.latestChanges(200).length === 2 && res.latestOpenRun().moves.length === 2, 'REQ-099 truncated last line is skipped');
// append after truncated line: new record must stay readable
let sz = size(f);
ok = true; try { res.appendUndo({ runId: 'r', time: 'T' }); } catch (e) { ok = false; }
check(ok && size(f) > sz, 'REQ-098 can still append after a truncated line');
check(ok && createLog(f).latestOpenRun() === null, 'REQ-098 undo written after a truncated line is read back');

// parent folder missing is handled or errors clearly (appendFileSync would throw ENOENT): only require no silent loss
f = path.join(dir, 'sub', 'x.jsonl');
let threw = false; try { createLog(f).appendMove(mv('r', 1)); } catch (e) { threw = true; }
check(threw || fs.existsSync(f), 'REQ-097 append to a missing folder either throws or creates the file (no silent loss)');

fs.rmSync(dir, { recursive: true, force: true });
console.log(fail ? fail + ' FAILED of ' + count : 'all passed (' + count + ' checks)');
process.exit(fail ? 1 : 0);
