// TumbleLab input — mouse and keyboard tools.
// Grab drags a body on a spring; spawn tools click to drop, drag to throw;
// bomb detonates on click; erase removes on click. Keyboard shortcuts 1-7
// pick tools, Space pauses, C clears, R resets the scene.

import { TOOL_SIZES } from './config.js';
import { bodyAt, applyImpulse, wakeBody } from './engine.js';
import { spawnBody, explode } from './world.js';

export function createInput(canvas, world, ui) {
  const input = {
    mouse: { x: 0, y: 0, down: false },
    grabbed: null, // { body, gx, gy } — grab point in body-local coords
    dragFrom: null, // { x, y } — spawn drag start (world coords)
    ghost: null,
  };

  function toWorld(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = 1280 / rect.width;
    const scaleY = 720 / rect.height;
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  }

  function spawnShapeAt(x, y, vx, vy) {
    const tool = ui.tool;
    const mat = ui.material;
    if (tool === 'ball') return spawnBody(world, 'circle', x, y, mat, { r: TOOL_SIZES.ball.r, vx, vy });
    if (tool === 'wheel') return spawnBody(world, 'circle', x, y, mat, { r: TOOL_SIZES.wheel.r, vx, vy });
    if (tool === 'box') return spawnBody(world, 'box', x, y, mat, { w: TOOL_SIZES.box.w, h: TOOL_SIZES.box.h, vx, vy });
    if (tool === 'plank') return spawnBody(world, 'box', x, y, mat, { w: TOOL_SIZES.plank.w, h: TOOL_SIZES.plank.h, angle: 0, vx, vy });
    return null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    const p = toWorld(e);
    input.mouse.x = p.x; input.mouse.y = p.y; input.mouse.down = true;
    canvas.setPointerCapture(e.pointerId);
    if (ui.tool === 'grab') {
      const b = bodyAt(world.bodies, p.x, p.y);
      if (b) {
        wakeBody(b);
        const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
        const dx = p.x - b.x, dy = p.y - b.y;
        input.grabbed = { body: b, lx: dx * c - dy * s, ly: dx * s + dy * c };
      }
    } else if (ui.tool === 'bomb') {
      const ch = world.challenge;
      // The 3-bomb limit holds for the whole demo challenge, won or not —
      // without the state check a 4th bomb after winning would detonate
      // and drive bombsLeft negative.
      if (ch && ch.id === 'demo' && ch.bombsLeft <= 0) {
        document.getElementById('hint').textContent = 'Out of bombs! Restart the challenge for 3 more.';
      } else {
        explode(world, p.x, p.y);
        ui.onBomb?.();
      }
    } else if (ui.tool === 'erase') {
      const b = bodyAt(world.bodies, p.x, p.y);
      if (b) b.dead = true;
    } else {
      input.dragFrom = { x: p.x, y: p.y };
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = toWorld(e);
    input.mouse.x = p.x; input.mouse.y = p.y;
    if (input.grabbed) return;
    if (input.dragFrom) {
      // Ghost follows the drag end; the throw vector is drag start -> end.
      updateGhost(p);
    } else if (ui.tool === 'ball' || ui.tool === 'wheel' || ui.tool === 'box' || ui.tool === 'plank') {
      updateGhost(p);
    }
  });

  function updateGhost(p) {
    const tool = ui.tool;
    const mat = ui.materials[ui.material];
    const base = { x: p.x, y: p.y, color: mat.color, dark: mat.dark };
    if (tool === 'ball') input.ghost = { ...base, shape: 'circle', r: TOOL_SIZES.ball.r };
    else if (tool === 'wheel') input.ghost = { ...base, shape: 'circle', r: TOOL_SIZES.wheel.r };
    else if (tool === 'box') input.ghost = { ...base, shape: 'box', w: TOOL_SIZES.box.w, h: TOOL_SIZES.box.h, angle: 0 };
    else if (tool === 'plank') input.ghost = { ...base, shape: 'box', w: TOOL_SIZES.plank.w, h: TOOL_SIZES.plank.h, angle: 0 };
    else input.ghost = null;
  }

  canvas.addEventListener('pointerup', (e) => {
    const p = toWorld(e);
    input.mouse.down = false;
    if (input.grabbed) { input.grabbed = null; return; }
    if (input.dragFrom) {
      const dx = p.x - input.dragFrom.x, dy = p.y - input.dragFrom.y;
      const dist = Math.hypot(dx, dy);
      let vx = 0, vy = 0;
      if (dist > 12) {
        // Throw opposite the drag, like pulling back a slingshot.
        vx = -dx * 6; vy = -dy * 6;
      }
      spawnShapeAt(input.dragFrom.x, input.dragFrom.y, vx, vy);
      input.dragFrom = null;
      input.ghost = null;
    }
  });

  canvas.addEventListener('pointerleave', () => {
    input.ghost = null;
    input.dragFrom = null;
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    const keys = ['grab', 'ball', 'box', 'plank', 'wheel', 'bomb', 'erase'];
    if (e.key >= '1' && e.key <= '7') ui.setTool(keys[Number(e.key) - 1]);
    else if (e.key === ' ') { e.preventDefault(); ui.togglePause(); }
    else if (e.key === 'c' || e.key === 'C') ui.clearScene();
    else if (e.key === 'r' || e.key === 'R') ui.resetScene();
  });

  return input;
}

// Called every physics substep: pulls the grabbed body toward the mouse
// with a stiff spring (force at the grab point, so it can also spin).
export function stepGrab(input, dt) {
  const g = input.grabbed;
  if (!g) return;
  const b = g.body;
  if (b.dead) { input.grabbed = null; return; }
  if (b.sleeping) wakeBody(b); // a held body stays awake while it is dragged
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const px = b.x + g.lx * c - g.ly * s;
  const py = b.y + g.lx * s + g.ly * c;
  const mx = input.mouse.x, my = input.mouse.y;
  const dx = mx - px, dy = my - py;
  // Spring force, capped so a grabbed body never explodes the solver.
  const k = 60;
  let fx = dx * k, fy = dy * k;
  const fl = Math.hypot(fx, fy);
  const maxF = 9000;
  if (fl > maxF) { fx = fx / fl * maxF; fy = fy / fl * maxF; }
  // Damping at the grab point keeps it from oscillating forever.
  const rx = px - b.x, ry = py - b.y;
  const pvx = b.vx - b.av * ry, pvy = b.vy + b.av * rx;
  fx -= pvx * 8; fy -= pvy * 8;
  applyImpulse(b, fx * dt, fy * dt, px, py);
}

// Re-exported for main.js (the engine keeps applyImpulse internal otherwise).
export { applyImpulse };
