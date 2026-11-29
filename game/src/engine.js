// TumbleLab physics engine — a small, original 2D rigid-body engine.
// Circles and boxes only, sequential-impulse solver, fixed timestep.
// No dependencies, no network. Coordinates are pixels, y grows downward.

let nextId = 1;

export function makeBody(opts) {
  const b = {
    id: nextId++,
    shape: opts.shape, // 'circle' | 'box'
    x: opts.x, y: opts.y,
    vx: 0, vy: 0,
    angle: opts.angle || 0,
    av: 0, // angular velocity rad/s
    material: opts.material || 'wood',
    restitution: opts.restitution ?? 0.2,
    friction: opts.friction ?? 0.5,
    static: !!opts.static,
    color: opts.color || '#b07d4f',
    dark: opts.dark || '#8a5f36',
    light: opts.light || '#d29a68',
    tag: opts.tag || null, // challenge marker, e.g. 'crate'
    dead: false,
    sleeping: false, // settled bodies freeze until something disturbs them
    sleepTimer: 0,
  };
  if (b.shape === 'circle') {
    b.r = opts.r;
    const area = Math.PI * b.r * b.r;
    b.mass = b.static ? 0 : area * (opts.density ?? 0.6) / 1000;
    b.inertia = b.static ? 0 : (0.5 * b.mass * b.r * b.r);
  } else {
    b.w = opts.w; b.h = opts.h;
    b.mass = b.static ? 0 : (b.w * b.h * (opts.density ?? 0.6)) / 1000;
    b.inertia = b.static ? 0 : (b.mass * (b.w * b.w + b.h * b.h)) / 12;
  }
  b.invMass = b.mass > 0 ? 1 / b.mass : 0;
  b.invInertia = b.inertia > 0 ? 1 / b.inertia : 0;
  return b;
}

// A rope: a body point held at a fixed distance from a static anchor.
export function makeRope(anchorX, anchorY, body, localX, localY, length) {
  return { ax: anchorX, ay: anchorY, body, lx: localX, ly: localY, length };
}

function boxCorners(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const hw = b.w / 2, hh = b.h / 2;
  const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return pts.map(([px, py]) => ({
    x: b.x + px * c - py * s,
    y: b.y + px * s + py * c,
  }));
}

function boxAxes(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  return [{ x: c, y: s }, { x: -s, y: c }];
}

function projectBox(b, axis) {
  const corners = boxCorners(b);
  let min = Infinity, max = -Infinity;
  for (const p of corners) {
    const d = p.x * axis.x + p.y * axis.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function pointInBox(px, py, b) {
  const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
  const dx = px - b.x, dy = py - b.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  return Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2;
}

// Apply an impulse at a world point (linear + angular).
// A sleeping body takes no impulse: it behaves as static until woken.
export function applyImpulse(b, ix, iy, px, py) {
  if (b.invMass === 0 || b.sleeping) return;
  b.vx += ix * b.invMass;
  b.vy += iy * b.invMass;
  const rx = px - b.x, ry = py - b.y;
  b.av += (rx * iy - ry * ix) * b.invInertia;
}

function velocityAt(b, px, py) {
  const rx = px - b.x, ry = py - b.y;
  return { x: b.vx - b.av * ry, y: b.vy + b.av * rx };
}

// Effective inverse mass/inertia: a sleeping body behaves as static.
function effInvMass(b) { return b.sleeping ? 0 : b.invMass; }
function effInvInertia(b) { return b.sleeping ? 0 : b.invInertia; }

// Resolve one contact point between two bodies (velocity only).
// Sequential impulse with restitution only for real impacts (resting
// contacts get e = 0, so a stack does not jitter itself apart). The normal
// and friction impulses ACCUMULATE on the contact across the solver's
// iterations (c.accN / c.accF): without that, friction is clamped per
// iteration and 100 iterations apply 100x the intended friction, which
// stops a rolling ball dead and glues stacks together.
function solveContact(c, restitution, friction) {
  const { a, b, px, py, nx, ny } = c;
  const va = velocityAt(a, px, py);
  const vb = velocityAt(b, px, py);
  const rvx = vb.x - va.x, rvy = vb.y - va.y;
  const vn = rvx * nx + rvy * ny;
  // A real impact wakes a sleeping body; a gentle touch does not — the
  // sleeper then acts as static support, which is exactly right for a
  // block placed softly on a settled stack.
  if (vn < -60) {
    if (a.sleeping) wakeBody(a);
    if (b.sleeping) wakeBody(b);
  }
  const rax = px - a.x, ray = py - a.y;
  const rbx = px - b.x, rby = py - b.y;
  const raCn = rax * ny - ray * nx;
  const rbCn = rbx * ny - rby * nx;
  const massSum = effInvMass(a) + effInvMass(b) + (raCn * raCn) * effInvInertia(a) + (rbCn * rbCn) * effInvInertia(b);
  if (massSum === 0) return 0;
  let jn = 0;
  if (vn < 0) {
    const e = vn < -60 ? restitution : 0;
    jn = (-(1 + e) * vn) / massSum;
    c.accN += jn;
    const jnx = nx * jn, jny = ny * jn;
    applyImpulse(a, -jnx, -jny, px, py);
    applyImpulse(b, jnx, jny, px, py);
    // Friction impulse (tangent). Its total over the substep is clamped by
    // the total normal impulse so far — Coulomb friction, not per-iteration.
    const tx = -ny, ty = nx;
    const va2 = velocityAt(a, px, py);
    const vb2 = velocityAt(b, px, py);
    const vt = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
    const raCt = rax * ty - ray * tx;
    const rbCt = rbx * ty - rby * tx;
    const massT = effInvMass(a) + effInvMass(b) + (raCt * raCt) * effInvInertia(a) + (rbCt * rbCt) * effInvInertia(b);
    if (massT > 0) {
      let jt = -vt / massT;
      const maxFriction = Math.abs(c.accN) * friction - Math.abs(c.accF);
      jt = Math.max(-Math.max(0, maxFriction), Math.min(Math.max(0, maxFriction), jt));
      c.accF += jt;
      applyImpulse(a, -tx * jt, -ty * jt, px, py);
      applyImpulse(b, tx * jt, ty * jt, px, py);
    }
  }
  return Math.abs(jn);
}

// Positional correction, Box2D-lite style: move the bodies apart directly
// along the normal, split by inverse mass. Run once per substep on the
// contact list found at the substep's start — never as a velocity impulse,
// which pumps energy into a stack every iteration.
function correctPositions(contacts) {
  for (const c of contacts) {
    const ima = effInvMass(c.a), imb = effInvMass(c.b);
    const invSum = ima + imb;
    if (invSum === 0) continue;
    const corr = Math.max(c.depth - 0.5, 0) * 0.8;
    if (corr <= 0) continue;
    const ax = (c.nx * corr * ima) / invSum;
    const ay = (c.ny * corr * ima) / invSum;
    const bx = (c.nx * corr * imb) / invSum;
    const by = (c.ny * corr * imb) / invSum;
    c.a.x -= ax; c.a.y -= ay;
    c.b.x += bx; c.b.y += by;
  }
}

// Wake a body: it takes impulses and gravity again.
export function wakeBody(b) {
  b.sleeping = false;
  b.sleepTimer = 0;
}

function collideCircleCircle(a, b, contacts) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const rSum = a.r + b.r;
  if (distSq >= rSum * rSum || distSq === 0) return;
  const dist = Math.sqrt(distSq);
  const nx = dx / dist, ny = dy / dist;
  const depth = rSum - dist;
  contacts.push({ a, b, px: a.x + nx * (a.r - depth / 2), py: a.y + ny * (a.r - depth / 2), nx, ny, depth, accN: 0, accF: 0 });
}

function collideCircleBox(circle, box, contacts) {
  // Circle center in the box's local frame.
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const dx = circle.x - box.x, dy = circle.y - box.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const hw = box.w / 2, hh = box.h / 2;
  const cx = Math.max(-hw, Math.min(hw, lx));
  const cy = Math.max(-hh, Math.min(hh, ly));
  const ddx = lx - cx, ddy = ly - cy;
  const distSq = ddx * ddx + ddy * ddy;
  if (distSq >= circle.r * circle.r) return;
  let nx, ny, depth, px, py;
  if (distSq > 1e-9) {
    const dist = Math.sqrt(distSq);
    // Local normal points from the box toward the circle.
    const lnx = ddx / dist, lny = ddy / dist;
    const cc = Math.cos(box.angle), ss = Math.sin(box.angle);
    nx = lnx * cc - lny * ss; ny = lnx * ss + lny * cc;
    depth = circle.r - dist;
    px = box.x + (cx * cc - cy * ss);
    py = box.y + (cx * ss + cy * cc);
  } else {
    // Center inside the box: push out along the smallest penetration axis.
    const penX = hw - Math.abs(lx), penY = hh - Math.abs(ly);
    const cc = Math.cos(box.angle), ss = Math.sin(box.angle);
    if (penX < penY) {
      const sgn = lx >= 0 ? 1 : -1;
      nx = sgn * cc; ny = sgn * ss;
      depth = penX + circle.r;
    } else {
      const sgn = ly >= 0 ? 1 : -1;
      nx = -sgn * ss; ny = sgn * cc;
      depth = penY + circle.r;
    }
    px = circle.x; py = circle.y;
  }
  // Contact is stored circle-first (a = circle, b = box) with the normal
  // pointing from a toward b, so flip: our normal points box -> circle.
  contacts.push({ a: circle, b: box, px, py, nx: -nx, ny: -ny, depth, accN: 0, accF: 0 });
}

function collideBoxBox(a, b, contacts) {
  const axes = [...boxAxes(a), ...boxAxes(b)];
  let minOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const pa = projectBox(a, axis);
    const pb = projectBox(b, axis);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = axis;
    }
  }
  // Normal must point from a toward b.
  let nx = bestAxis.x, ny = bestAxis.y;
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx * nx + dy * ny < 0) { nx = -nx; ny = -ny; }
  // Contact points: vertices of each box that lie inside the other.
  // The two sets land on the same physical spots (mirrored), so dedupe
  // points within a few pixels — solving the same contact twice over-stiffens
  // the pair and feeds the stack jitter.
  const points = [];
  const addPoint = (p) => {
    for (const q of points) {
      if (Math.abs(q.x - p.x) < 4 && Math.abs(q.y - p.y) < 4) return;
    }
    points.push(p);
  };
  for (const p of boxCorners(a)) if (pointInBox(p.x, p.y, b)) addPoint(p);
  for (const p of boxCorners(b)) if (pointInBox(p.x, p.y, a)) addPoint(p);
  if (points.length === 0) {
    // Edge-edge case: use the midpoint between the two centers, pushed apart.
    points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  for (const p of points) {
    contacts.push({ a, b, px: p.x, py: p.y, nx, ny, depth: minOverlap, accN: 0, accF: 0 });
  }
}

function findContacts(bodies) {
  const contacts = [];
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (a.dead) continue;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (b.dead) continue;
      if (a.static && b.static) continue;
      // Cheap bounding-circle reject.
      const ra = a.shape === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2;
      const rb = b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
      const dx = b.x - a.x, dy = b.y - a.y;
      if (dx * dx + dy * dy > (ra + rb) * (ra + rb)) continue;
      if (a.shape === 'circle' && b.shape === 'circle') collideCircleCircle(a, b, contacts);
      else if (a.shape === 'circle') collideCircleBox(a, b, contacts);
      else if (b.shape === 'circle') {
        // Keep a = circle so the normal convention holds; swap back.
        const before = contacts.length;
        collideCircleBox(b, a, contacts);
        for (let k = before; k < contacts.length; k++) {
          const c = contacts[k];
          contacts[k] = { a: c.b, b: c.a, px: c.px, py: c.py, nx: -c.nx, ny: -c.ny, depth: c.depth, accN: 0, accF: 0 };
        }
      } else collideBoxBox(a, b, contacts);
    }
  }
  return contacts;
}

export function stepWorld(world, dt, onImpact) {
  const bodies = world.bodies;
  const g = world.gravity;
  // Integrate forces (sleeping bodies are frozen: no gravity, no motion).
  for (const b of bodies) {
    if (b.dead || b.static || b.sleeping) continue;
    b.vy += g * dt;
    b.vx += (world.wind || 0) * dt;
    b.vx *= 0.9995; b.vy *= 0.9995;
    b.av *= 0.995;
  }
  // Contacts are found on the current positions, before integration (the
  // Box2D-lite order): the velocity solver then cancels the velocities that
  // would interpenetrate, instead of chasing penetration that integration
  // already created. The solver iterates over that fixed list.
  const contacts = findContacts(bodies);
  // Wake pass: a sleeping body wakes only when its support is gone — when
  // nothing touches it at all. Merely being touched by a slowly settling
  // neighbour must NOT wake it (that rule flickers a stack awake forever:
  // neighbours fall asleep at different moments). A real impact wakes it
  // inside solveContact, below, where the approach speed is known.
  const touched = new Set();
  for (const c of contacts) { touched.add(c.a); touched.add(c.b); }
  for (const b of bodies) {
    if (!b.sleeping || b.static || b.dead) continue;
    if (!touched.has(b)) wakeBody(b);
  }
  for (let it = 0; it < world.iterations; it++) {
    for (const c of contacts) {
      const restitution = Math.max(c.a.restitution, c.b.restitution);
      const friction = Math.sqrt(c.a.friction * c.b.friction);
      const j = solveContact(c, restitution, friction);
      if (it === 0 && onImpact && j > 60) {
        onImpact(c.px, c.py, j, c.a, c.b);
      }
    }
    // Ropes: keep the body point at its length from the anchor.
    for (const rope of world.ropes) {
      const b = rope.body;
      if (b.dead || b.static) continue;
      const c = Math.cos(b.angle), s = Math.sin(b.angle);
      const px = b.x + rope.lx * c - rope.ly * s;
      const py = b.y + rope.lx * s + rope.ly * c;
      const dx = px - rope.ax, dy = py - rope.ay;
      const dist = Math.hypot(dx, dy);
      if (dist === 0 || dist <= rope.length) continue;
      if (b.sleeping) wakeBody(b); // a taut rope yanks the body awake
      const nx = dx / dist, ny = dy / dist;
      const excess = dist - rope.length;
      // Positional pull, then kill the outward radial velocity.
      const pull = Math.min(excess * 0.5, 8);
      b.x -= nx * pull; b.y -= ny * pull;
      const v = velocityAt(b, px, py);
      const vn = v.x * nx + v.y * ny;
      if (vn > 0) {
        applyImpulse(b, -nx * vn * 0.9, -ny * vn * 0.9, px, py);
      }
    }
  }
  // Integrate positions (sleeping bodies stay put).
  for (const b of bodies) {
    if (b.dead || b.static || b.sleeping) continue;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.av * dt;
    // Settle damping: a body that is barely moving stops jittering instead
    // of feeding the solver's rounding error back into the stack.
    if (Math.abs(b.vx) < 15 && Math.abs(b.vy) < 15 && Math.abs(b.av) < 0.1) {
      b.vx *= 0.9; b.vy *= 0.9; b.av *= 0.85;
    }
  }
  // Sleep pass: a body that has sat nearly still, in contact with something,
  // for ~0.2 s freezes. A tall stack settles and stays put instead of slowly
  // walking itself apart; anything that disturbs it wakes it (see above).
  for (const b of bodies) {
    if (b.dead || b.static || b.sleeping) continue;
    if (touched.has(b) && Math.abs(b.vx) < 12 && Math.abs(b.vy) < 12 && Math.abs(b.av) < 0.15) {
      b.sleepTimer++;
      if (b.sleepTimer > 24) {
        b.sleeping = true;
        b.vx = 0; b.vy = 0; b.av = 0;
      }
    } else {
      b.sleepTimer = 0;
    }
  }
  // One positional correction pass on freshly found contacts.
  correctPositions(findContacts(bodies));
  // Cull the dead and the lost (fell far below the world).
  world.bodies = bodies.filter((b) => !b.dead && b.y < 4000);
}

// Point query: topmost body containing (x, y). Circles and boxes.
export function bodyAt(bodies, x, y) {
  for (let i = bodies.length - 1; i >= 0; i--) {
    const b = bodies[i];
    if (b.dead || b.static) continue;
    if (b.shape === 'circle') {
      const dx = x - b.x, dy = y - b.y;
      if (dx * dx + dy * dy <= b.r * b.r) return b;
    } else if (pointInBox(x, y, b)) {
      return b;
    }
  }
  return null;
}
