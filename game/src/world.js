// TumbleLab scene state: bodies, ropes, particles, presets and challenges.
// Owns the world object the engine steps, and the win conditions.

import { MATERIALS, WORLD, TOOL_SIZES, CHALLENGES } from './config.js';
import { makeBody, makeRope, wakeBody } from './engine.js';

export function createWorld() {
  const world = {
    bodies: [],
    ropes: [],
    particles: [],
    gravity: WORLD.gravity,
    wind: 0,
    iterations: WORLD.iterations,
    shake: 0,
    time: 0,
    challenge: null, // { id, state: 'running'|'won', startedAt, holdT, ... }
    stats: { spawned: 0, impacts: 0 },
    // Ground + side walls, as static bodies (invisible; render draws them).
    groundY: 660,
  };
  addStatic(world);
  return world;
}

function addStatic(world) {
  // Floor.
  world.bodies.push(makeBody({
    shape: 'box', x: WORLD.width / 2, y: world.groundY + 30, w: WORLD.width + 400, h: 60,
    static: true, material: 'stone', restitution: 0.1, friction: 0.9, tag: 'frame',
    color: '#6b7c5e', dark: '#4e5c44', light: '#8a9a78',
  }));
  // Left and right walls keep things in frame.
  world.bodies.push(makeBody({
    shape: 'box', x: -30, y: WORLD.height / 2, w: 60, h: WORLD.height * 2,
    static: true, restitution: 0.2, friction: 0.5, tag: 'frame', color: '#6b7c5e', dark: '#4e5c44', light: '#8a9a78',
  }));
  world.bodies.push(makeBody({
    shape: 'box', x: WORLD.width + 30, y: WORLD.height / 2, w: 60, h: WORLD.height * 2,
    static: true, restitution: 0.2, friction: 0.5, tag: 'frame', color: '#6b7c5e', dark: '#4e5c44', light: '#8a9a78',
  }));
}

export function spawnBody(world, shape, x, y, material, opts = {}) {
  if (world.bodies.length >= WORLD.maxBodies) return null;
  // Tool names are aliases: a ball or wheel is a circle body.
  if (shape === 'ball' || shape === 'wheel') shape = 'circle';
  const m = MATERIALS[material] || MATERIALS.wood;
  const body = makeBody({
    shape,
    x, y,
    r: opts.r ?? (shape === 'circle' ? TOOL_SIZES.ball.r : 0),
    w: opts.w ?? (shape === 'box' ? TOOL_SIZES.box.w : 0),
    h: opts.h ?? (shape === 'box' ? TOOL_SIZES.box.h : 0),
    angle: opts.angle ?? 0,
    material,
    density: m.density,
    restitution: m.restitution,
    friction: m.friction,
    color: m.color, dark: m.dark, light: m.light,
    tag: opts.tag || null,
  });
  if (opts.vx) body.vx = opts.vx;
  if (opts.vy) body.vy = opts.vy;
  world.bodies.push(body);
  world.stats.spawned++;
  return body;
}

export function wakeAll(world) {
  for (const b of world.bodies) wakeBody(b);
}

export function explode(world, x, y, power = 900) {
  const R = 220;
  for (const b of world.bodies) {
    if (b.dead || b.static) continue;
    const dx = b.x - x, dy = b.y - y;
    const d = Math.hypot(dx, dy);
    if (d > R || d < 1) continue;
    wakeBody(b);
    const fall = 1 - d / R;
    // Velocity kick: power / mass with distance falloff, plus a strong
    // upward pop so crates lift off the platform (losing their friction
    // grip) and arc off it — a wood crate gets ~2900 px/s at point blank
    // plus a ~540 px/s pop, a steel box ~460. (The old factor 60
    // launched crates into orbit: 45,000 px/s; 0.9 was too weak.)
    const f = power * fall * b.invMass * 4.5;
    b.vx += (dx / d) * f;
    b.vy += (dy / d) * f - power * fall * 0.6;
    b.av += (Math.random() - 0.5) * 8 * fall;
  }
  world.shake = Math.max(world.shake, 14);
  burst(world, x, y, 26, '#ff9a3d', 260);
  burst(world, x, y, 14, '#5b5b5b', 140);
}

export function burst(world, x, y, n, color, speed) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    world.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60,
      life: 0.5 + Math.random() * 0.5, max: 1, size: 2 + Math.random() * 4, color,
    });
  }
}

export function stepParticles(world, dt) {
  for (const p of world.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 500 * dt; p.vx *= 0.99;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 40);
}

// ---- presets: one-click scenes ----

function clearDynamic(world) {
  // Keep only the permanent frame (floor + walls, tagged 'frame'). Every
  // other static — a preset's cliffs, a challenge's platform — belongs to
  // the scene that added it and must go when the scene changes, or it
  // accumulates and later scenes spawn inside it (dominoes inside the
  // bridge cliffs, the sky base on the seesaw fulcrum).
  world.bodies = world.bodies.filter((b) => b.tag === 'frame');
  world.ropes = [];
  world.particles = [];
  world.challenge = null;
}

export function buildPreset(world, id) {
  clearDynamic(world);
  const g = world.groundY;
  const add = (shape, x, y, material, opts) => spawnBody(world, shape, x, y, material, opts);
  if (id === 'tower') {
    for (let i = 0; i < 9; i++) {
      const y = g - 28 - i * 56;
      add('box', 640, y, i % 3 === 0 ? 'steel' : 'wood', { angle: 0 });
    }
    // Resting gently on top, not dropped: a bouncy ball would knock it over.
    // Top box top face is at g-28-8*56-28; the ball rests on it.
    add('ball', 640, g - 28 - 8 * 56 - 28 - 22, 'steel', { r: 22 });
  } else if (id === 'pyramid') {
    const rows = 5;
    for (let r = 0; r < rows; r++) {
      const n = rows - r;
      for (let i = 0; i < n; i++) {
        add('box', 640 + (i - (n - 1) / 2) * 58, g - 28 - r * 56, r % 2 ? 'stone' : 'wood');
      }
    }
    add('ball', 640, g - 28 - (rows - 1) * 56 - 28 - 24, 'rubber', { r: 24 });
  } else if (id === 'bridge') {
    // Two cliffs with a gap; planks laid across.
    world.bodies.push(makeBody({
      shape: 'box', x: 420, y: g - 40, w: 260, h: 80, static: true,
      material: 'stone', restitution: 0.1, friction: 0.9, color: '#7d7468', dark: '#5d554b', light: '#9d9484',
    }));
    world.bodies.push(makeBody({
      shape: 'box', x: 860, y: g - 40, w: 260, h: 80, static: true,
      material: 'stone', restitution: 0.1, friction: 0.9, color: '#7d7468', dark: '#5d554b', light: '#9d9484',
    }));
    for (let i = 0; i < 4; i++) {
      add('box', 520 + i * 80, g - 92, 'wood', { w: 86, h: 16, angle: 0 });
    }
    add('ball', 420, g - 80 - 26, 'steel', { r: 26 });
    add('ball', 860, g - 80 - 20, 'rubber', { r: 20 });
  } else if (id === 'dominoes') {
    for (let i = 0; i < 14; i++) {
      add('box', 220 + i * 62, g - 55, i % 2 ? 'rubber' : 'wood', { w: 18, h: 110, angle: 0 });
    }
    add('ball', 150, g - 22, 'steel', { r: 22, vx: 420 });
  } else if (id === 'pendulum') {
    const ball = add('ball', 880, 300, 'steel', { r: 46 });
    world.ropes.push(makeRope(640, 90, ball, 0, 0, 300));
    for (let i = 0; i < 6; i++) {
      add('box', 980 + (i % 2) * 58, g - 28 - Math.floor(i / 2) * 56, 'wood');
    }
  } else if (id === 'seesaw') {
    world.bodies.push(makeBody({
      shape: 'box', x: 640, y: g - 18, w: 40, h: 36, static: true,
      material: 'stone', restitution: 0.1, friction: 0.9, color: '#7d7468', dark: '#5d554b', light: '#9d9484',
    }));
    add('box', 640, g - 46, 'wood', { w: 340, h: 16, angle: 0 });
    add('ball', 520, g - 90, 'rubber', { r: 24 });
    add('box', 790, g - 28, 'steel', { w: 52, h: 52 });
  }
}

// ---- challenges ----

export function startChallenge(world, id) {
  const def = CHALLENGES.find((c) => c.id === id);
  if (!def) return;
  clearDynamic(world);
  const g = world.groundY;
  const ch = { id, def, state: 'running', holdT: 0, bombsLeft: def.bombs ?? 0, message: '' };
  world.challenge = ch;
  if (id === 'sky') {
    // A starter base so the player builds upward from something.
    spawnBody(world, 'box', 640, g - 28, 'stone', { w: 120, h: 56, angle: 0 });
    spawnBody(world, 'box', 640, g - 84, 'wood', { w: 110, h: 56, angle: 0 });
    ch.message = 'Stack blocks above the red line!';
  } else if (id === 'demo') {
    // A crate tower on a raised platform; knock every crate off it.
    world.bodies.push(makeBody({
      shape: 'box', x: 640, y: g - 30, w: 360, h: 60, static: true,
      material: 'stone', restitution: 0.1, friction: 0.9, color: '#7d7468', dark: '#5d554b', light: '#9d9484',
    }));
    for (let r = 0; r < 3; r++) {
      for (let i = 0; i < 3 - r; i++) {
        spawnBody(world, 'box', 640 + (i - (2 - r) / 2) * 58, g - 88 - r * 56, 'wood', { tag: 'crate', angle: 0 });
      }
    }
    ch.message = '3 bombs. Knock every crate off the platform!';
  } else if (id === 'bridge') {
    // Two cliffs with a narrow (100 px) gap, and a steel ball on a launch
    // post on the left cliff. One 130 px plank spans the gap flat, resting
    // on both cliffs at the same height — overlapping planks stack into a
    // staircase and tip each other over, so the gap is deliberately
    // narrower than a single plank.
    world.bodies.push(makeBody({
      shape: 'box', x: 420, y: g - 40, w: 260, h: 80, static: true,
      material: 'stone', restitution: 0.1, friction: 0.9, color: '#7d7468', dark: '#5d554b', light: '#9d9484',
    }));
    world.bodies.push(makeBody({
      shape: 'box', x: 820, y: g - 40, w: 340, h: 80, static: true,
      material: 'stone', restitution: 0.1, friction: 0.9, color: '#7d7468', dark: '#5d554b', light: '#9d9484',
    }));
    world.bodies.push(makeBody({
      shape: 'box', x: 975, y: g - 110, w: 30, h: 60, static: true,
      material: 'stone', restitution: 0.1, friction: 0.9, color: '#7d7468', dark: '#5d554b', light: '#9d9484',
    }));
    // The ball waits on a small launch post on the left cliff until the
    // player releases it. It starts above the cliff so that on release it
    // drops ONTO the plank bridge (landing mid-plank) instead of hitting
    // the first plank's end face and shoving it off the cliff.
    world.bodies.push(makeBody({
      shape: 'box', x: 510, y: g - 120, w: 24, h: 80, static: true,
      material: 'wood', restitution: 0.1, friction: 0.9, color: '#b07d4f', dark: '#8a5f36', light: '#d29a68',
    }));
    const ball = spawnBody(world, 'ball', 510, g - 186, 'steel', { r: 26, tag: 'ball' });
    ball.static = true;
    ch.ball = ball;
    ch.message = 'Build a bridge, then release the ball!';
  }
}

export function releaseBridgeBall(world) {
  const ch = world.challenge;
  if (!ch || ch.id !== 'bridge' || !ch.ball) return;
  ch.ball.static = false;
  ch.ball.invMass = 1 / ch.ball.mass;
  ch.ball.invInertia = 1 / ch.ball.inertia;
  // A real push: the ball rolls off the post and drops onto the plank
  // bridge, then keeps rolling across to the far side.
  ch.ball.vx = 300;
  ch.ball.vy = 0;
  ch.ball.sleeping = false;
  ch.released = true;
  ch.message = 'Ball rolling… get it to the far side!';
}

// Checked every frame while a challenge runs. Returns 'won' once.
export function updateChallenge(world, dt) {
  const ch = world.challenge;
  if (!ch || ch.state !== 'running') return;
  const g = world.groundY;
  let ok = false;
  if (ch.id === 'sky') {
    // Highest dynamic body top above the target line?
    let top = Infinity;
    for (const b of world.bodies) {
      if (b.static || b.dead) continue;
      const r = b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
      const speed = Math.hypot(b.vx, b.vy);
      if (speed > 60) continue; // only count settled pieces
      top = Math.min(top, b.y - r);
    }
    ok = top < ch.def.targetY;
    ch.progress = top === Infinity ? 0 : Math.max(0, Math.min(1, (g - top) / (g - ch.def.targetY)));
  } else if (ch.id === 'demo') {
    // Crates still resting on the platform (x within it, y near it — a
    // crate launched straight up or dropped to the floor is off, even if
    // it is still above the platform).
    let on = 0;
    for (const b of world.bodies) {
      if (b.tag !== 'crate' || b.dead) continue;
      if (b.x > 460 && b.x < 820 && b.y > g - 220 && b.y < g - 40) on++;
    }
    ch.cratesLeft = on;
    ok = on === 0;
  } else if (ch.id === 'bridge') {
    const ball = ch.ball;
    if (ball && ch.released) {
      ok = ball.x > 760 && ball.y > g - 160 && Math.abs(ball.vx) < 80 && Math.abs(ball.vy) < 80;
      ch.progress = Math.max(0, Math.min(1, (ball.x - 420) / 440));
    }
  }
  if (ok) {
    ch.holdT += dt;
    if (ch.holdT > (ch.id === 'bridge' ? 1.5 : 3)) {
      ch.state = 'won';
      ch.message = 'Challenge complete!';
      burst(world, 640, 240, 40, '#ffd34d', 320);
    }
  } else {
    ch.holdT = 0;
  }
}
