/* 3D showcase for locked outfits. CSS does the 3D (see .show in app.css); this
   file only moves two angles, which every .card3d reads as --rx and --ry.
   It turns a full 360. Photos have no back view, so the reverse side of the
   card shows the same clothes mirrored. */
{
const REST = { x: 5, y: -16 }, TILT = 28, SPEED = 45; // degrees, degrees a second
const now = { ...REST }, goal = { ...REST };
const clamp = (v, m) => Math.max(-m, Math.min(m, v));
let drag = null, frame = 0, last = 0, spin = false;
try { spin = localStorage.getItem('wardrobe-spin') === '1'; } catch { /* storage blocked: start still */ }

const paint = () => document.querySelectorAll('.card3d').forEach(e => {
  e.style.setProperty('--rx', now.x.toFixed(2) + 'deg'); e.style.setProperty('--ry', now.y.toFixed(2) + 'deg');
});
const tick = t => {
  frame = 0;
  if (!document.querySelector('.card3d')) return;
  const dt = Math.min(50, t - last || 16); last = t;
  if (spin && !drag) goal.y += SPEED * dt / 1000;
  const k = 1 - Math.exp(-dt / (drag ? 45 : 130));
  now.x += (goal.x - now.x) * k; now.y += (goal.y - now.y) * k;
  paint();
  if (spin || drag || Math.abs(goal.x - now.x) + Math.abs(goal.y - now.y) > .05) wake();
};
const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };
const aim = (x, y) => { goal.x = clamp(x, TILT); goal.y = y; wake(); };
const reset = () => aim(REST.x, REST.y + 360 * Math.round((now.y - REST.y) / 360)); // nearest front view

W.showcase = {
  mount() { paint(); wake(); },
  spinning: () => spin,
  toggle() {
    spin = !spin;
    try { localStorage.setItem('wardrobe-spin', spin ? '1' : '0'); } catch { /* not remembered */ }
    document.querySelectorAll('[data-a=spin]').forEach(b => b.setAttribute('aria-pressed', spin));
    if (!spin) reset();
    wake();
  },
};
addEventListener('pointerdown', e => {
  const s = e.target.closest('.show'); if (!s || e.target.closest('button') || e.button) return;
  drag = { id: e.pointerId, px: e.clientX, py: e.clientY, x: now.x, y: now.y, v: 0, t: e.timeStamp, lx: e.clientX };
  s.setPointerCapture(e.pointerId); goal.x = now.x; goal.y = now.y;
});
addEventListener('pointermove', e => { 
  if (drag?.id !== e.pointerId) return;
  drag.v = (e.clientX - drag.lx) / Math.max(1, e.timeStamp - drag.t); drag.lx = e.clientX; drag.t = e.timeStamp;
  aim(drag.x - (e.clientY - drag.py) * .22, drag.y + (e.clientX - drag.px) * .6);
});
const drop = e => { if (drag?.id === e.pointerId) { if (e.timeStamp - drag.t < 60) goal.y += clamp(drag.v * 110, 200); drag = null; wake(); } }; // a flick carries on
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
addEventListener('dblclick', e => { if (e.target.closest('.show') && !e.target.closest('button')) reset(); });
addEventListener('keydown', e => {
  const d = { ArrowLeft: [0, -20], ArrowRight: [0, 20], ArrowUp: [6, 0], ArrowDown: [-6, 0] }[e.key];
  if (d && e.target.classList?.contains('show')) { e.preventDefault(); aim(goal.x + d[0], goal.y + d[1]); }
});
}
