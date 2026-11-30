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
  b.addEventListener('focusin', () => setOrbit(true));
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
// Orbit buttons show on click/focus and hide on blur (class on body: onMood overwrites #stage's class).
function setOrbit(on) {
  document.body.classList.toggle('show-orbit', on);
  if (!on && tipShown) { $('say').classList.remove('on'); tipShown = false; }
  syncIgnore();
}
window.addEventListener('focus', () => setOrbit(true));
window.addEventListener('blur', () => setOrbit(false));
window.addEventListener('mousemove', (e) => {
  lastX = e.clientX; lastY = e.clientY;
  updateIgnore(e.target);
});

// Drag Blobby to move him; a click without moving toggles the side sheet.
(function () {
  const svg = document.querySelector('svg');
  let sx, sy, moved, down = false;
  svg.addEventListener('focusin', () => setOrbit(true));
  svg.addEventListener('keydown', (e) => {
    if (e.target === svg && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); window.blobby.toggle(); }
  });
  svg.addEventListener('mousedown', (e) => { setOrbit(true); window.focus(); down = true; moved = false; sx = e.screenX; sy = e.screenY; });
  window.addEventListener('mousemove', (e) => {
    if (!down) return;
    const dx = e.screenX - sx, dy = e.screenY - sy;
    if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    moved = true; window.blobby.moveBy(dx, dy); sx = e.screenX; sy = e.screenY;
  });
  window.addEventListener('mouseup', () => { if (down && !moved) window.blobby.toggle(); down = false; });
})();
