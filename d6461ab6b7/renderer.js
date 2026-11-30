const $ = (id) => document.getElementById(id);
const stage = $('stage');
let hideT = null, lastMsg = '';

function toast(msg, ms) {
  clearTimeout(hideT);
  $('say').textContent = msg; $('say').classList.add('on');
  if (ms) hideT = setTimeout(() => $('say').classList.remove('on'), ms);
}
window.blobby.onMood((d) => {
  stage.className = d.mood;
  if (d.msg) { lastMsg = d.msg; toast(d.msg, d.mood === 'thinking' ? 0 : d.mood === 'oops' ? 9000 : 5000); }
});

// Orbit buttons: hover shows what each does; click runs it.
document.querySelectorAll('.orb').forEach((b) => {
  b.addEventListener('mouseenter', () => toast(b.dataset.tip, 0));
  b.addEventListener('mouseleave', () => { $('say').classList.remove('on'); });
  b.addEventListener('click', () => window.blobby.cmd(b.dataset.cmd));
});
$('min').onclick = () => window.blobby.minimize();
$('quit').onclick = () => window.blobby.quit();
window.blobby.onUpdateReady(() => { $('upd').hidden = false; });
$('upd').onclick = () => window.blobby.restartToUpdate();

// Only Blobby and the buttons catch clicks; the rest of the window lets clicks through.
let ignoring = null;
window.addEventListener('mousemove', (e) => {
  const t = e.target;
  const over = !(t === document.documentElement || t === document.body || t === stage || t === $('say'));
  if (over !== ignoring) { ignoring = over; window.blobby.ignore(!over); }
});

// Drag Blobby to move him; a click without moving toggles the side sheet.
(function () {
  const svg = document.querySelector('svg');
  let sx, sy, moved, down = false;
  svg.addEventListener('mousedown', (e) => { down = true; moved = false; sx = e.screenX; sy = e.screenY; });
  window.addEventListener('mousemove', (e) => {
    if (!down) return;
    const dx = e.screenX - sx, dy = e.screenY - sy;
    if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    moved = true; window.blobby.moveBy(dx, dy); sx = e.screenX; sy = e.screenY;
  });
  window.addEventListener('mouseup', () => { if (down && !moved) window.blobby.toggle(); down = false; });
})();
