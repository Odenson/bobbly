// Run: node test/test-orbit.js
// Orbit buttons are hidden by default and shown on focus/click (plan hide-orbit-bubbles).
// Static checks of desktop-app/index.html plus behaviour of desktop-app/renderer.js in a vm
// with a small hand-made fake DOM. Real focus, painting and click-through are manual only.
// REQ-031, REQ-061 (Restart button unaffected), REQ-067 to REQ-073.
// Both workflows (test.yml and publish-ui.yml) must run: node test/test-orbit.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const APP = path.join(__dirname, '..', 'desktop-app');
const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8');
const rendererSrc = fs.readFileSync(path.join(APP, 'renderer.js'), 'utf8');

let fail = 0;
const tests = [];
function t(name, fn) { tests.push([name, fn]); }
function ok(c, m) { if (!c) throw new Error(m || 'assertion failed'); }
function eq(a, b, m) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || '') + ' got ' + JSON.stringify(a) + ', expected ' + JSON.stringify(b)); }

// ---- fake DOM ----
function makeEl(id, cls) {
  const set = new Set((cls || '').split(/\s+/).filter(Boolean));
  const el = {
    id, hidden: false, dataset: {}, listeners: {}, textContent: '',
    classList: {
      add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c),
      toggle: (c, force) => { const on = force === undefined ? !set.has(c) : !!force; if (on) set.add(c); else set.delete(c); return on; },
    },
    addEventListener(type, fn) { (el.listeners[type] = el.listeners[type] || []).push(fn); },
  };
  Object.defineProperty(el, 'className', {
    get: () => [...set].join(' '),
    set: (v) => { set.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => set.add(c)); },
  });
  return el;
}

function setup() {
  const calls = { ignore: [], toggle: 0, moveBy: [], cmd: [], windowFocus: 0 };
  const body = makeEl('body'), documentElement = makeEl('html');
  const stage = makeEl('stage', 'idle'), say = makeEl('say', 'bubble');
  const min = makeEl('min'), quit = makeEl('quit'), upd = makeEl('upd', 'upd'); upd.hidden = true;
  const svg = makeEl('svg');
  const tips = ['Preview tip', 'Sort tip', 'Review tip', 'Settings tip'];
  const orbs = tips.map((tip, i) => { const o = makeEl('o' + i, 'orb'); o.dataset.cmd = 'c' + i; o.dataset.tip = tip; return o; });
  const byId = { stage, say, min, quit, upd };
  const win = { listeners: {}, addEventListener(type, fn) { (win.listeners[type] = win.listeners[type] || []).push(fn); } };
  let moodCb = null, updCb = null;
  const timers = [];
  const state = { under: null, hasFocus: true };
  const runTimers = (ms) => { timers.filter((q) => q.live && q.ms === ms).forEach((q) => { q.live = false; q.fn(); }); };
  const document = {
    body, documentElement,
    getElementById: (id) => byId[id] || null,
    querySelectorAll: (sel) => (sel === '.orb' ? orbs : []),
    querySelector: (sel) => (sel === 'svg' ? svg : null),
    elementFromPoint: () => state.under,
    hasFocus: () => state.hasFocus,
    addEventListener: win.addEventListener,
  };
  const ctx = {
    document, console,
    setTimeout: (fn, ms) => { const id = timers.length + 1; timers.push({ id, fn, ms, live: true }); return id; },
    clearTimeout: (id) => { const x = timers.find((q) => q.id === id); if (x) x.live = false; },
    blobby: {
      onMood: (cb) => { moodCb = cb; }, onUpdateReady: (cb) => { updCb = cb; },
      ignore: (v) => calls.ignore.push(v), toggle: () => { calls.toggle++; },
      moveBy: (x, y) => calls.moveBy.push([x, y]), cmd: (c) => calls.cmd.push(c),
      minimize() {}, quit() {}, restartToUpdate() {},
    },
  };
  ctx.window = ctx;
  ctx.addEventListener = win.addEventListener;
  ctx.focus = () => { calls.windowFocus++; };
  vm.createContext(ctx);
  vm.runInContext(rendererSrc, ctx, { filename: 'renderer.js' });
  const fire = (target, type, ev) => {
    const e = Object.assign({ target, type, preventDefault() { e.prevented = true; } }, ev || {});
    const list = target === 'window' ? win.listeners[type] : target === 'document' ? win.listeners[type] : target.listeners[type];
    (list || []).forEach((fn) => fn(e));
    // events bubble to window for the ones the renderer listens to there
    if (target !== 'window' && ['mousemove', 'mouseup', 'focusin'].includes(type)) (win.listeners[type] || []).forEach((fn) => fn(e));
    return e;
  };
  return { body, stage, say, svg, orbs, min, quit, upd, timers, runTimers, calls, state, fire, mood: (d) => moodCb(d), updateReady: () => updCb(), win: 'window' };
}
const shown = (s) => s.body.classList.contains('show-orbit');

// ---- static: index.html ----
const rule = (sel) => { const m = new RegExp('(?:^|[}\\s])' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}').exec(html); return m ? m[1] : null; };

t('REQ-067: .orb is hidden by default (opacity 0, visibility hidden)', () => {
  const r = rule('.orb'); ok(r, '.orb rule missing');
  ok(/visibility\s*:\s*hidden/.test(r), 'visibility:hidden missing');
  ok(/opacity\s*:\s*0(?![.\d])/.test(r), 'opacity:0 missing');
});
t('REQ-068: body.show-orbit .orb is visible', () => {
  const r = rule('body.show-orbit .orb'); ok(r, 'body.show-orbit .orb rule missing');
  ok(/visibility\s*:\s*visible/.test(r), 'visibility:visible missing');
  ok(/opacity\s*:\s*1(?![.\d])/.test(r), 'opacity:1 missing');
});
t('REQ-070: hidden fade delays visibility, shown state does not', () => {
  ok(/visibility\s+0s\s+\.2s/.test(rule('.orb') || ''), 'hidden transition should delay visibility .2s');
  ok(/visibility\s+0s(?!\s*\.)/.test(rule('body.show-orbit .orb') || ''), 'shown transition should not delay visibility');
});
t('REQ-071: Blobby svg is keyboard focusable with role=button', () => {
  const m = /<svg\b[^>]*>/.exec(html); ok(m, 'svg missing');
  ok(/tabindex="0"/.test(m[0]), 'tabindex="0" missing'); ok(/role="button"/.test(m[0]), 'role="button" missing');
});
t('REQ-061: #upd is not tied to the show-orbit class', () => {
  ok(!/show-orbit[^{]*(#upd|\.upd)/.test(html), 'show-orbit rule touches the update button');
  ok(!/\.upd\s*\{[^}]*(visibility|opacity)/.test(html), '.upd must not be hidden by visibility/opacity');
});
t('REQ-031: all four orbit buttons still exist with their commands', () => {
  eq((html.match(/class="orb /g) || []).length, 4);
  for (const c of ['preview', 'sort', 'log', 'settings']) ok(html.includes('data-cmd="' + c + '"'), c);
});

// ---- behaviour: renderer.js ----
t('REQ-067: class absent after load even when the window reports focus', () => {
  const s = setup(); ok(s.state.hasFocus); ok(!shown(s));
});
t('REQ-068: window focus shows the buttons', () => { const s = setup(); s.fire(s.win, 'focus'); ok(shown(s)); });
t('REQ-068: svg mousedown shows buttons and calls window.focus()', () => {
  const s = setup(); s.fire(s.svg, 'mousedown', { screenX: 1, screenY: 1 });
  ok(shown(s)); eq(s.calls.windowFocus, 1);
});
t('REQ-068/071: focusin on the svg shows the buttons', () => { const s = setup(); s.fire(s.svg, 'focusin'); ok(shown(s)); });
t('REQ-071: focusin on an orb shows the buttons', () => { const s = setup(); s.fire(s.orbs[1], 'focusin'); ok(shown(s)); });
t('REQ-069: blur hides the buttons', () => {
  const s = setup(); s.fire(s.win, 'focus'); ok(shown(s)); s.fire(s.win, 'blur'); ok(!shown(s));
});
t('REQ-067: a mood message keeps the body class (not on #stage)', () => {
  const s = setup(); s.fire(s.win, 'focus');
  s.mood({ mood: 'happy', msg: 'Done' });
  eq(s.stage.className, 'happy'); ok(shown(s), 'show-orbit lost after mood');
  ok(!s.stage.classList.contains('show-orbit'));
  s.mood({ mood: 'idle' }); ok(shown(s));
});
t('REQ-072: blur clears a button tip from the bubble', () => {
  const s = setup(); s.fire(s.win, 'focus');
  s.fire(s.orbs[0], 'mouseenter'); ok(s.say.classList.contains('on')); eq(s.say.textContent, 'Preview tip');
  s.fire(s.win, 'blur'); ok(!s.say.classList.contains('on'), 'tip still showing after blur');
});
t('REQ-072: blur keeps a normal message', () => {
  const s = setup(); s.fire(s.win, 'focus');
  s.mood({ mood: 'happy', msg: 'Sorted 5 emails' });
  s.fire(s.win, 'blur'); ok(s.say.classList.contains('on')); eq(s.say.textContent, 'Sorted 5 emails');
});
t('REQ-072: a message after a tip is not cleared by blur', () => {
  const s = setup(); s.fire(s.win, 'focus');
  s.fire(s.orbs[0], 'mouseenter'); s.mood({ mood: 'oops', msg: 'Problem' });
  s.fire(s.win, 'blur'); ok(s.say.classList.contains('on')); eq(s.say.textContent, 'Problem');
});
t('REQ-070: blur with nothing under the mouse calls ignore(true)', () => {
  const s = setup(); s.fire(s.win, 'focus');
  s.fire(s.svg, 'mousemove', { clientX: 120, clientY: 150, screenX: 0, screenY: 0 });
  s.state.under = s.stage; s.calls.ignore.length = 0;
  s.fire(s.win, 'blur'); eq(s.calls.ignore.slice(-1), [true]);
});
t('REQ-070: when the buttons hide with nothing under the pointer, ignore(true) is called (fade window)', () => {
  const s = setup(); s.fire(s.win, 'focus');
  s.fire(s.orbs[0], 'mousemove', { clientX: 20, clientY: 210, screenX: 0, screenY: 0 });
  eq(s.calls.ignore.slice(-1), [false], 'visible orb should catch clicks');
  s.fire(s.win, 'blur'); ok(shown(s), 'pointer still over a button: stays visible');
  s.state.under = s.orbs[0];
  s.fire(s.stage, 'mousemove', { clientX: 5, clientY: 5, screenX: 0, screenY: 0 });
  s.runTimers(700); ok(!shown(s)); eq(s.calls.ignore.slice(-1), [true]);
});
t('REQ-070: mousemove over a hidden orb does not catch clicks', () => {
  const s = setup(); s.state.under = s.orbs[0];
  s.fire(s.orbs[0], 'mousemove', { clientX: 20, clientY: 210, screenX: 0, screenY: 0 });
  eq(s.calls.ignore.slice(-1), [true]);
});
t('REQ-074: .tiny is hidden by default and shown under body.show-orbit', () => {
  const h = rule('.tiny'); ok(h && /visibility\s*:\s*hidden/.test(h) && /opacity\s*:\s*0(?![.\d])/.test(h), '.tiny must default to hidden');
  const v = rule('body.show-orbit .tiny'); ok(v && /visibility\s*:\s*visible/.test(v) && /opacity\s*:\s*1(?![.\d])/.test(v), 'body.show-orbit .tiny must be visible');
  ok(!/body:hover\s+\.tiny/.test(html), 'tiny buttons must not show on plain hover');
});
t('REQ-074: mousemove over hidden minimise/close does not catch clicks', () => {
  const s = setup(); s.state.under = s.min;
  s.fire(s.min, 'mousemove', { clientX: 250, clientY: 85, screenX: 0, screenY: 0 });
  eq(s.calls.ignore.slice(-1), [true]);
});
t('REQ-074: minimise/close catch clicks when shown, and release them once the buttons hide', () => {
  const s = setup(); s.fire(s.win, 'focus'); s.state.under = s.min;
  s.fire(s.min, 'mousemove', { clientX: 250, clientY: 85, screenX: 0, screenY: 0 });
  eq(s.calls.ignore.slice(-1), [false]);
  s.fire(s.win, 'blur'); s.state.under = s.stage;
  s.fire(s.stage, 'mousemove', { clientX: 5, clientY: 5, screenX: 0, screenY: 0 });
  s.runTimers(700); ok(!shown(s)); eq(s.calls.ignore.slice(-1), [true]);
});
const mv = (s, el, x, y) => s.fire(el, 'mousemove', { clientX: x || 120, clientY: y || 150, screenX: 0, screenY: 0 });
t('REQ-075: hovering Blobby (no focus, no click) shows the buttons', () => {
  const s = setup(); ok(!shown(s)); mv(s, s.svg); ok(shown(s));
});
t('REQ-075: hovering a hidden button position does not show the buttons', () => {
  const s = setup(); mv(s, s.orbs[0], 20, 210); ok(!shown(s));
});
t('REQ-075: leaving Blobby hides the buttons after a short grace delay', () => {
  const s = setup(); mv(s, s.svg); mv(s, s.stage, 5, 5);
  ok(shown(s), 'still shown during the grace delay');
  eq(s.timers.filter((q) => q.live).map((q) => q.ms), [700]);
  s.runTimers(700); ok(!shown(s));
});
t('REQ-075: re-entering Blobby or a button within the grace delay keeps them shown', () => {
  const s = setup(); mv(s, s.svg); mv(s, s.stage, 5, 5); mv(s, s.orbs[1], 40, 150);
  eq(s.timers.filter((q) => q.live).length, 0, 'grace timer should be cancelled');
  ok(shown(s));
});
t('REQ-075: the pointer leaving the window starts the grace delay', () => {
  const s = setup(); mv(s, s.svg); s.fire('document', 'mouseleave');
  s.runTimers(700); ok(!shown(s));
});
t('REQ-075: focus keeps the buttons shown after the pointer leaves; blur then hides them', () => {
  const s = setup(); s.fire(s.win, 'focus'); mv(s, s.svg); mv(s, s.stage, 5, 5); s.runTimers(700);
  ok(shown(s), 'focused: stays shown'); s.fire(s.win, 'blur'); ok(!shown(s));
});
t('REQ-069/075: blur while the pointer is over Blobby keeps the buttons until the pointer leaves', () => {
  const s = setup(); s.fire(s.win, 'focus'); mv(s, s.svg); s.fire(s.win, 'blur'); ok(shown(s));
  mv(s, s.stage, 5, 5); s.runTimers(700); ok(!shown(s));
});
t('REQ-070: focus with the mouse over an orb calls ignore(false)', () => {
  const s = setup();
  s.fire(s.orbs[0], 'mousemove', { clientX: 20, clientY: 210, screenX: 0, screenY: 0 });
  s.state.under = s.orbs[0]; s.fire(s.win, 'focus');
  eq(s.calls.ignore.slice(-1), [false]);
});
t('REQ-070: blur before any mouse move does not throw or call ignore', () => {
  const s = setup(); s.fire(s.win, 'focus'); s.fire(s.win, 'blur'); eq(s.calls.ignore, []);
});
t('REQ-073: click without moving calls toggle, not moveBy', () => {
  const s = setup();
  s.fire(s.svg, 'mousedown', { screenX: 10, screenY: 10 });
  s.fire(s.win, 'mouseup', { screenX: 10, screenY: 10 });
  eq(s.calls.toggle, 1); eq(s.calls.moveBy, []);
});
t('REQ-073: dragging calls moveBy, not toggle', () => {
  const s = setup();
  s.fire(s.svg, 'mousedown', { screenX: 10, screenY: 10 });
  s.fire(s.win, 'mousemove', { target: s.svg, screenX: 40, screenY: 10, clientX: 5, clientY: 5 });
  s.fire(s.win, 'mouseup', { screenX: 40, screenY: 10 });
  eq(s.calls.moveBy, [[30, 0]]); eq(s.calls.toggle, 0);
});
t('REQ-071: Enter on the svg toggles the sheet', () => {
  const s = setup(); const e = s.fire(s.svg, 'keydown', { key: 'Enter' }); eq(s.calls.toggle, 1); ok(e.prevented);
});
t('REQ-071: Space on the svg toggles the sheet', () => {
  const s = setup(); s.fire(s.svg, 'keydown', { key: ' ' }); eq(s.calls.toggle, 1);
});
t('REQ-071: other keys on the svg do not toggle', () => {
  const s = setup(); s.fire(s.svg, 'keydown', { key: 'a' }); s.fire(s.svg, 'keydown', { key: 'Tab' }); eq(s.calls.toggle, 0);
});
t('REQ-071: Enter on an orb does not toggle the sheet', () => {
  const s = setup(); s.fire(s.orbs[0], 'keydown', { key: 'Enter' }); eq(s.calls.toggle, 0);
});
t('REQ-061: #upd is never hidden by blur or focus', () => {
  const s = setup(); s.updateReady(); eq(s.upd.hidden, false);
  s.fire(s.win, 'focus'); s.fire(s.win, 'blur'); s.fire(s.svg, 'focusin');
  eq(s.upd.hidden, false); ok(!s.upd.classList.contains('show-orbit'));
});
t('REQ-061: #upd stays hidden until an update is ready, regardless of focus', () => {
  const s = setup(); s.fire(s.win, 'focus'); eq(s.upd.hidden, true);
});
t('REQ-031: clicking an orb still runs its command', () => {
  const s = setup(); s.fire(s.win, 'focus'); s.fire(s.orbs[1], 'click'); eq(s.calls.cmd, ['c1']);
});

for (const [name, fn] of tests) {
  try { fn(); console.log('ok   ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n     ' + e.message); }
}
console.log(fail ? fail + ' of ' + tests.length + ' failed' : 'all ' + tests.length + ' passed');
process.exit(fail ? 1 : 0);
