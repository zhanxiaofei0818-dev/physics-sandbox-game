// TumbleLab renderer — draws the world on a 2D canvas.
// Materials get a drawn texture (grain, sheen, speckles) so the scene reads
// as built, not flat. All drawing is procedural; no image assets.

import { WORLD } from './config.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky(ctx, w, h, t) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#7ec0ee');
  sky.addColorStop(0.55, '#a8d8f0');
  sky.addColorStop(1, '#e8f3df');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // Sun.
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath(); ctx.arc(w - 130, 90, 42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255, 217, 77, 0.25)';
  ctx.beginPath(); ctx.arc(w - 130, 90, 62, 0, Math.PI * 2); ctx.fill();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 340 + t * 12) % (w + 260)) - 130;
    const cy = 70 + i * 46;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 62, 20, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 34, cy + 6, 44, 16, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 38, cy + 8, 38, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = '#9dc08a';
  ctx.beginPath();
  ctx.moveTo(0, h - 120);
  ctx.quadraticCurveTo(w * 0.25, h - 210, w * 0.5, h - 130);
  ctx.quadraticCurveTo(w * 0.75, h - 190, w, h - 120);
  ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
}

function drawGround(ctx, world, w) {
  const g = world.groundY;
  ctx.fillStyle = '#6b7c5e';
  ctx.fillRect(0, g, w, 60);
  ctx.fillStyle = '#7d8f6e';
  ctx.fillRect(0, g, w, 8);
  // Grass tufts.
  ctx.strokeStyle = '#55684a';
  ctx.lineWidth = 2;
  for (let x = 14; x < w; x += 46) {
    ctx.beginPath();
    ctx.moveTo(x, g + 2); ctx.lineTo(x - 4, g - 10);
    ctx.moveTo(x + 8, g + 2); ctx.lineTo(x + 10, g - 8);
    ctx.stroke();
  }
  // Challenge gap markers (bridge challenge): the cliffs are static bodies,
  // but the gap itself gets a striped warning edge.
  const ch = world.challenge;
  if (ch && ch.id === 'bridge') {
    ctx.fillStyle = 'rgba(255, 80, 80, 0.85)';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GAP — bridge it!', (ch.def.gap.x0 + ch.def.gap.x1) / 2, g + 90);
  }
}

function drawBody(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  // Soft shadow under the body is drawn by the caller in world space; here
  // only the body itself, with a darker outline and a material texture.
  ctx.fillStyle = b.color;
  ctx.strokeStyle = b.dark;
  ctx.lineWidth = 2.5;
  if (b.shape === 'circle') {
    ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Material detail.
    if (b.material === 'steel') {
      ctx.strokeStyle = b.light; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, b.r * 0.62, Math.PI * 0.9, Math.PI * 1.7); ctx.stroke();
      ctx.fillStyle = b.dark;
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
    } else if (b.material === 'rubber') {
      ctx.fillStyle = b.light;
      ctx.beginPath(); ctx.arc(-b.r * 0.3, -b.r * 0.3, b.r * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = b.dark; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, b.r * 0.72, 0, Math.PI * 2); ctx.stroke();
    } else if (b.material === 'glass') {
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = b.light;
      ctx.beginPath(); ctx.arc(-b.r * 0.28, -b.r * 0.3, b.r * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (b.material === 'stone') {
      ctx.fillStyle = b.dark;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc((i - 1) * b.r * 0.4, (i % 2 ? -1 : 1) * b.r * 0.3, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Wood: a ring line like a cut log.
      ctx.strokeStyle = b.dark; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, b.r * 0.6, 0, Math.PI * 2); ctx.stroke();
    }
    // Spoke so rotation reads.
    ctx.strokeStyle = b.dark; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(b.r * 0.85, 0); ctx.stroke();
  } else {
    const hw = b.w / 2, hh = b.h / 2;
    roundRect(ctx, -hw, -hh, b.w, b.h, Math.min(6, hh));
    ctx.fill(); ctx.stroke();
    if (b.material === 'wood') {
      ctx.strokeStyle = b.dark; ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-hw + 6, -hh / 3); ctx.lineTo(hw - 6, -hh / 3);
      ctx.moveTo(-hw + 6, hh / 3); ctx.lineTo(hw - 6, hh / 3);
      ctx.stroke();
      // End grain dots.
      ctx.fillStyle = b.dark;
      ctx.beginPath(); ctx.arc(-hw + 8, 0, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(hw - 8, 0, 2.5, 0, Math.PI * 2); ctx.fill();
    } else if (b.material === 'steel') {
      ctx.fillStyle = b.light;
      ctx.fillRect(-hw + 5, -hh + 4, b.w - 10, 5);
      ctx.fillStyle = b.dark;
      ctx.beginPath(); ctx.arc(-hw + 10, -hh + 10, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(hw - 10, hh - 10, 2.5, 0, Math.PI * 2); ctx.fill();
    } else if (b.material === 'glass') {
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = b.light;
      ctx.fillRect(-hw + 5, -hh + 4, b.w - 10, 6);
      ctx.globalAlpha = 1;
    } else if (b.material === 'stone') {
      ctx.fillStyle = b.dark;
      ctx.beginPath(); ctx.arc(-b.w / 5, -b.h / 5, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(b.w / 5, b.h / 5, 2.5, 0, Math.PI * 2); ctx.fill();
    } else if (b.material === 'rubber') {
      ctx.fillStyle = b.light;
      ctx.beginPath(); ctx.arc(0, 0, Math.min(b.w, b.h) * 0.18, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

export function render(ctx, world, view) {
  const w = WORLD.width, h = WORLD.height;
  ctx.save();
  if (world.shake > 0.5) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  drawSky(ctx, w, h, world.time);
  drawGround(ctx, world, w);
  // Sky-tower target line.
  const ch = world.challenge;
  if (ch && ch.id === 'sky') {
    ctx.strokeStyle = '#e23b3b';
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.beginPath(); ctx.moveTo(0, ch.def.targetY); ctx.lineTo(w, ch.def.targetY); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#e23b3b';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TARGET LINE — stack above this', 16, ch.def.targetY - 10);
  }
  // Ropes.
  ctx.strokeStyle = '#4a3b28';
  ctx.lineWidth = 3;
  for (const rope of world.ropes) {
    const b = rope.body;
    const c = Math.cos(b.angle), s = Math.sin(b.angle);
    const px = b.x + rope.lx * c - rope.ly * s;
    const py = b.y + rope.lx * s + rope.ly * c;
    ctx.beginPath(); ctx.moveTo(rope.ax, rope.ay); ctx.lineTo(px, py); ctx.stroke();
    ctx.fillStyle = '#4a3b28';
    ctx.beginPath(); ctx.arc(rope.ax, rope.ay, 6, 0, Math.PI * 2); ctx.fill();
  }
  // Bodies (skip the invisible static floor/walls: they are drawn as ground).
  for (const b of world.bodies) {
    if (b.dead) continue;
    if (b.static && b.w > WORLD.width) continue; // floor / walls
    // Soft contact shadow.
    if (!b.static) {
      const r = b.shape === 'circle' ? b.r : Math.max(b.w, b.h) / 2;
      ctx.fillStyle = 'rgba(0,0,0,0.10)';
      ctx.beginPath();
      ctx.ellipse(b.x, Math.min(world.groundY + 4, b.y + r * 0.9), r * 0.8, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    drawBody(ctx, b);
  }
  // Particles.
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Ghost preview for the active spawn tool.
  if (view.ghost) {
    const g = view.ghost;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle || 0);
    ctx.fillStyle = g.color;
    ctx.strokeStyle = g.dark;
    ctx.lineWidth = 2;
    if (g.shape === 'circle') {
      ctx.beginPath(); ctx.arc(0, 0, g.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      roundRect(ctx, -g.w / 2, -g.h / 2, g.w, g.h, 4);
      ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    if (view.dragFrom) {
      // Throw arrow.
      ctx.strokeStyle = '#222';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(view.dragFrom.x, view.dragFrom.y);
      ctx.lineTo(g.x, g.y);
      ctx.stroke();
    }
  }
  // Grabbed body highlight.
  if (view.grabbed) {
    const b = view.grabbed;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    ctx.strokeStyle = '#ffd34d';
    ctx.lineWidth = 3;
    if (b.shape === 'circle') {
      ctx.beginPath(); ctx.arc(0, 0, b.r + 5, 0, Math.PI * 2); ctx.stroke();
    } else {
      roundRect(ctx, -b.w / 2 - 5, -b.h / 2 - 5, b.w + 10, b.h + 10, 8);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(255, 211, 77, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(view.mouse.x, view.mouse.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  ctx.restore();
}
