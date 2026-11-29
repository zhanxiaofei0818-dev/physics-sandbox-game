// TumbleLab — boot, game loop, toolbar wiring, sound, challenges UI.
// The page is a static site: no network requests, no build step.

import { WORLD, MATERIALS, MATERIAL_ORDER, TOOLS, PRESETS, CHALLENGES } from './config.js';
import { stepWorld } from './engine.js';
import { createWorld, buildPreset, startChallenge, releaseBridgeBall, updateChallenge, stepParticles, burst, spawnBody, wakeAll } from './world.js';
import { render } from './render.js';
import { createInput, stepGrab } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = WORLD.width;
canvas.height = WORLD.height;

const world = createWorld();
const ui = {
  tool: 'grab',
  material: 'wood',
  materials: MATERIALS,
  paused: false,
  slowmo: false,
  sound: true,
  bombsUsed: 0,
  setTool(id) {
    ui.tool = id;
    document.querySelectorAll('[data-tool]').forEach((el) => el.classList.toggle('active', el.dataset.tool === id));
    document.getElementById('hint').textContent = TOOLS.find((t) => t.id === id).hint;
  },
  togglePause() {
    ui.paused = !ui.paused;
    document.getElementById('pause-btn').textContent = ui.paused ? '▶ Resume' : '⏸ Pause';
  },
  clearScene() {
    world.bodies = world.bodies.filter((b) => b.static && b.w > WORLD.width);
    world.ropes = [];
    world.particles = [];
    world.challenge = null;
    updateChallengePanel();
  },
  resetScene() {
    world.bodies = [];
    world.ropes = [];
    world.particles = [];
    world.challenge = null;
    // Re-add floor and walls by rebuilding the world contents.
    const fresh = createWorld();
    world.bodies = fresh.bodies;
    buildPreset(world, 'tower');
    updateChallengePanel();
  },
  onBomb() {
    if (world.challenge && world.challenge.id === 'demo') {
      world.challenge.bombsLeft--;
      updateChallengePanel();
    }
  },
};

const input = createInput(canvas, world, ui);

// ---- sound: tiny synthesized thuds, no audio assets ----
let audioCtx = null;
function thud(strength) {
  if (!ui.sound) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.09);
    gain.gain.setValueAtTime(Math.min(0.25, strength / 900), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(t); osc.stop(t + 0.13);
  } catch { /* audio is a garnish; never break the game */ }
}

// ---- toolbar ----
const toolBar = document.getElementById('tools');
for (const t of TOOLS) {
  const btn = document.createElement('button');
  btn.dataset.tool = t.id;
  btn.className = 'tool' + (t.id === ui.tool ? ' active' : '');
  btn.innerHTML = `<span class="tool-name">${t.label}</span><span class="tool-key">${TOOLS.indexOf(t) + 1}</span>`;
  btn.title = `${t.label} — ${t.hint}`;
  btn.addEventListener('click', () => ui.setTool(t.id));
  toolBar.appendChild(btn);
}

const matBar = document.getElementById('materials');
for (const id of MATERIAL_ORDER) {
  const m = MATERIALS[id];
  const btn = document.createElement('button');
  btn.dataset.material = id;
  btn.className = 'mat' + (id === ui.material ? ' active' : '');
  btn.style.setProperty('--sw', m.color);
  btn.innerHTML = `<span class="swatch"></span>${m.label}<span class="mat-props">d${m.density} · b${m.restitution}</span>`;
  btn.title = `${m.label}: density ${m.density}, bounce ${m.restitution}, grip ${m.friction}`;
  btn.addEventListener('click', () => {
    ui.material = id;
    document.querySelectorAll('[data-material]').forEach((el) => el.classList.toggle('active', el.dataset.material === id));
  });
  matBar.appendChild(btn);
}

const presetBar = document.getElementById('presets');
for (const p of PRESETS) {
  const btn = document.createElement('button');
  btn.className = 'preset';
  btn.textContent = p.label;
  btn.title = p.hint;
  btn.addEventListener('click', () => { buildPreset(world, p.id); updateChallengePanel(); });
  presetBar.appendChild(btn);
}

// ---- challenges panel ----
const challengeList = document.getElementById('challenges');
for (const c of CHALLENGES) {
  const card = document.createElement('div');
  card.className = 'challenge';
  card.id = 'challenge-' + c.id;
  card.innerHTML = `
    <div class="ch-title">${c.label}</div>
    <div class="ch-goal">${c.goal}</div>
    <div class="ch-status">Not started</div>
    <button class="ch-btn">Start challenge</button>`;
  card.querySelector('.ch-btn').addEventListener('click', () => {
    startChallenge(world, c.id);
    updateChallengePanel();
  });
  challengeList.appendChild(card);
}
// Release-ball button lives under the bridge card.
const releaseBtn = document.createElement('button');
releaseBtn.id = 'release-btn';
releaseBtn.textContent = '🎈 Release the ball';
releaseBtn.style.display = 'none';
releaseBtn.addEventListener('click', () => { releaseBridgeBall(world); updateChallengePanel(); });
challengeList.appendChild(releaseBtn);

function updateChallengePanel() {
  const ch = world.challenge;
  for (const c of CHALLENGES) {
    const card = document.getElementById('challenge-' + c.id);
    const status = card.querySelector('.ch-status');
    const btn = card.querySelector('.ch-btn');
    card.classList.remove('active', 'won');
    if (!ch || ch.id !== c.id) {
      status.textContent = 'Not started';
      btn.textContent = 'Start challenge';
      continue;
    }
    card.classList.add('active');
    if (ch.state === 'won') {
      card.classList.add('won');
      status.textContent = '★ Completed! ★';
      btn.textContent = 'Play again';
    } else {
      let extra = ch.message || '';
      if (ch.id === 'demo') extra += ` Crates left: ${ch.cratesLeft ?? '—'} · Bombs left: ${Math.max(0, ch.bombsLeft)}`;
      if (ch.id === 'sky' && ch.progress != null) extra += ` Height: ${Math.round(ch.progress * 100)}%`;
      if (ch.holdT > 0) extra += ` Holding… ${ch.holdT.toFixed(1)}s`;
      status.textContent = extra;
      btn.textContent = 'Restart';
    }
  }
  releaseBtn.style.display = ch && ch.id === 'bridge' && ch.state === 'running' && !ch.released ? 'block' : 'none';
}

// ---- header controls ----
document.getElementById('pause-btn').addEventListener('click', ui.togglePause);
document.getElementById('slowmo-btn').addEventListener('click', (e) => {
  ui.slowmo = !ui.slowmo;
  e.target.classList.toggle('active', ui.slowmo);
  e.target.textContent = ui.slowmo ? 'Slow-mo: on' : 'Slow-mo';
});
document.getElementById('sound-btn').addEventListener('click', (e) => {
  ui.sound = !ui.sound;
  e.target.textContent = ui.sound ? '🔊 Sound' : '🔇 Muted';
});
document.getElementById('clear-btn').addEventListener('click', ui.clearScene);
document.getElementById('reset-btn').addEventListener('click', ui.resetScene);
document.getElementById('help-btn').addEventListener('click', () => {
  document.getElementById('help').classList.toggle('open');
});
document.getElementById('gravity').addEventListener('input', (e) => {
  const scale = Number(e.target.value);
  world.gravity = WORLD.gravity * scale;
  document.getElementById('gravity-val').textContent = scale.toFixed(1) + '×';
  wakeAll(world); // settled bodies must feel the new gravity
});
document.getElementById('wind-left').addEventListener('click', () => { world.wind = -260; wakeAll(world); setWindLabel(); });
document.getElementById('wind-none').addEventListener('click', () => { world.wind = 0; setWindLabel(); });
document.getElementById('wind-right').addEventListener('click', () => { world.wind = 260; wakeAll(world); setWindLabel(); });
function setWindLabel() {
  document.getElementById('wind-val').textContent = world.wind === 0 ? 'calm' : (world.wind < 0 ? '← blowing' : 'blowing →');
}

// ---- game loop ----
let last = performance.now();
let fps = 60;
let frames = 0;
let fpsT = 0;
const view = { ghost: null, dragFrom: null, grabbed: null, mouse: { x: 0, y: 0 } };

function frame(now) {
  requestAnimationFrame(frame);
  const dtMs = Math.min(50, now - last);
  last = now;
  fpsT += dtMs; frames++;
  if (fpsT >= 500) { fps = Math.round(frames * 1000 / fpsT); frames = 0; fpsT = 0; }

  const scale = ui.slowmo ? 0.35 : 1;
  const dt = (1 / 60) * scale;
  if (!ui.paused) {
    world.time += dt;
    for (let s = 0; s < WORLD.substeps; s++) {
      stepGrab(input, dt / WORLD.substeps);
      stepWorld(world, dt / WORLD.substeps, (x, y, j) => {
        world.stats.impacts++;
        if (j > 260) burst(world, x, y, 3, '#cbb98f', 120);
        if (j > 500) thud(j);
      });
    }
    stepParticles(world, dt);
    updateChallenge(world, dt);
    if (world.challenge) updateChallengePanel();
  }
  view.ghost = input.ghost;
  view.dragFrom = input.dragFrom;
  view.grabbed = input.grabbed ? input.grabbed.body : null;
  view.mouse = input.mouse;
  render(ctx, world, view);
  document.getElementById('stat-bodies').textContent = world.bodies.filter((b) => !b.static).length;
  document.getElementById('stat-fps').textContent = fps;
}

// ---- scene from the URL (?scene=tower|bridge|dominoes|pendulum|pyramid|seesaw
// or ?challenge=sky|demo|bridge) so a scene can be deep-linked and screenshotted ----
const params = new URLSearchParams(location.search);
const scene = params.get('scene');
const challenge = params.get('challenge');
if (challenge) startChallenge(world, challenge);
else if (scene) buildPreset(world, scene);
else buildPreset(world, 'tower');
updateChallengePanel();
requestAnimationFrame(frame);

// Test hooks (used by the automated interaction tests, not by players).
window.__game = {
  world, ui, input,
  spawn: (shape, x, y, material, opts) => spawnBody(world, shape, x, y, material, opts),
  startChallenge: (id) => { startChallenge(world, id); updateChallengePanel(); },
  releaseBall: () => { releaseBridgeBall(world); updateChallengePanel(); },
  preset: (id) => { buildPreset(world, id); updateChallengePanel(); },
};
