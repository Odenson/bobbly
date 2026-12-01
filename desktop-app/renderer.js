const $ = (id) => document.getElementById(id);
const stage = $('stage');
let hideT = null, lastMsg = '', tipShown = false;

function toast(msg, ms) {
  clearTimeout(hideT);
  $('say').textContent = msg; $('say').classList.add('on');
  if (ms) hideT = setTimeout(() => $('say').classList.remove('on'), ms);
}
window.blobby.onMood((d) => {
  stage.className = d.mood;
  if (d.msg) { lastMsg = d.msg; tipShown = false; toast(d.msg, d.mood === 'thinking' ? 0 : d.mood === 'oops' ? 9000 : 5000); }
});

// Orbit buttons: hover shows what each does; click runs it.
document.querySelectorAll('.orb').forEach((b) => {
  b.addEventListener('mouseenter', () => { toast(b.dataset.tip, 0); tipShown = true; });
  b.addEventListener('mouseleave', () => { $('say').classList.remove('on'); tipShown = false; });
  b.addEventListener('focusin', () => setFocused(true));
  b.addEventListener('click', () => window.blobby.cmd(b.dataset.cmd));
});
$('min').onclick = () => window.blobby.minimize();
$('quit').onclick = () => window.blobby.quit();
window.blobby.onUpdateReady(() => { $('upd').hidden = false; });
$('upd').onclick = () => window.blobby.restartToUpdate();

// Only Blobby and the visible buttons catch clicks; the rest of the window lets clicks through.
// Hidden buttons (orbit buttons, minimise, close: no show-orbit on body) never catch, even while they fade out.
let ignoring = null, lastX = null, lastY = null;
function catches(t) {
  if (!t || t === document.documentElement || t === document.body || t === stage || t === $('say')) return false;
  const hideable = (t.classList && t.classList.contains('orb')) || t.id === 'min' || t.id === 'quit';
  if (hideable && !document.body.classList.contains('show-orbit')) return false;
  return true;
}
function updateIgnore(t) {
  const over = catches(t);
  if (over !== ignoring) { ignoring = over; window.blobby.ignore(!over); }
}
function syncIgnore() {
  if (lastX === null) return;
  updateIgnore(document.elementFromPoint(lastX, lastY));
}
// Orbit buttons show while the window has focus OR the pointer is over Blobby or his buttons
// (class on body: onMood overwrites #stage's class). A short grace delay lets the pointer cross the
// gaps between Blobby and the buttons; leaving the window also starts it. Hover state never outlives the pointer.
const HOVER_GRACE_MS = 700;
let focused = false, hovered = false, leaveT = null;
function setOrbit(on) {
  document.body.classList.toggle('show-orbit', on);
  if (!on && tipShown) { $('say').classList.remove('on'); tipShown = false; }
  syncIgnore();
}
function render() { setOrbit(focused || hovered); }
function setFocused(f) { focused = f; render(); }
const blobbySvg = document.querySelector('svg');
function isHoverTarget(t) {
  if (!t) return false;
  const button = (t.classList && t.classList.contains('orb')) || t.id === 'min' || t.id === 'quit' || !!(t.closest && t.closest('.orb,.tiny'));
  if (button) return document.body.classList.contains('show-orbit'); // hidden buttons are not hover targets
  return t === blobbySvg || !!(t.closest && t.closest('svg'));
}
function startLeave() {
  if (!hovered || leaveT !== null) return;
  leaveT = setTimeout(() => { leaveT = null; hovered = false; render(); }, HOVER_GRACE_MS);
}
function onPointer(t) {
  if (isHoverTarget(t)) {
    if (leaveT !== null) { clearTimeout(leaveT); leaveT = null; }
    if (!hovered) { hovered = true; render(); }
  } else startLeave();
}
window.addEventListener('focus', () => setFocused(true));
window.addEventListener('blur', () => setFocused(false));
document.addEventListener('mouseleave', startLeave);
window.addEventListener('mousemove', (e) => {
  lastX = e.clientX; lastY = e.clientY;
  onPointer(e.target);
  updateIgnore(e.target);
});

// Drag Blobby to move him; a click without moving toggles the side sheet.
(function () {
  const svg = document.querySelector('svg');
  let sx, sy, moved, down = false;
  svg.addEventListener('focusin', () => setFocused(true));
  svg.addEventListener('keydown', (e) => {
    if (e.target === svg && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); window.blobby.toggle(); }
  });
  svg.addEventListener('mousedown', (e) => { setFocused(true); window.focus(); down = true; moved = false; sx = e.screenX; sy = e.screenY; });
  window.addEventListener('mousemove', (e) => {
    if (!down) return;
    const dx = e.screenX - sx, dy = e.screenY - sy;
    if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    moved = true; window.blobby.moveBy(dx, dy); sx = e.screenX; sy = e.screenY;
  });
  window.addEventListener('mouseup', () => { if (down && !moved) window.blobby.toggle(); down = false; });
})();
