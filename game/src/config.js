// TumbleLab — physics sandbox. Shared constants: materials, tools, presets, challenges.
// Every value here is tuned for a 1280x720 logical world (the canvas scales to fit).

export const WORLD = {
  width: 1280,
  height: 720,
  gravity: 1400, // px / s^2 at gravity scale 1
  maxBodies: 160,
  substeps: 2, // physics substeps per frame (dt = 1/120 each)
  iterations: 100, // solver iterations per substep: a tall stack only converges
  // with many passes (the impulse must travel up the whole chain and the
  // corner torques must cancel); fewer topples a 9-box tower on its own.
  airDrag: 0.999,
  angularDrag: 0.995,
};

// Materials: density relative to wood, bounciness, grip, look.
export const MATERIALS = {
  wood:   { label: 'Wood',   density: 0.6, restitution: 0.15, friction: 0.55, color: '#b07d4f', dark: '#8a5f36', light: '#d29a68' },
  steel:  { label: 'Steel',  density: 2.4, restitution: 0.25, friction: 0.35, color: '#8fa3b8', dark: '#5f7288', light: '#c3d2e2' },
  rubber: { label: 'Rubber', density: 0.9, restitution: 0.78, friction: 0.9,  color: '#d94f4f', dark: '#a83232', light: '#f07d7d' },
  glass:  { label: 'Glass',  density: 0.8, restitution: 0.35, friction: 0.2,  color: '#7ec8e3', dark: '#4a90ad', light: '#bfe8f7' },
  stone:  { label: 'Stone',  density: 1.9, restitution: 0.05, friction: 0.8,  color: '#9a9a92', dark: '#6f6f68', light: '#c2c2ba' },
};
export const MATERIAL_ORDER = ['wood', 'steel', 'rubber', 'glass', 'stone'];

// Spawn tools. `kind` is what a click/drag creates.
export const TOOLS = [
  { id: 'grab',   label: 'Grab',   hint: 'Drag bodies around' },
  { id: 'ball',   label: 'Ball',   hint: 'Click to drop, drag to throw' },
  { id: 'box',    label: 'Box',    hint: 'Click to drop, drag to throw' },
  { id: 'plank',  label: 'Plank',  hint: 'Click to drop, drag to throw' },
  { id: 'wheel',  label: 'Wheel',  hint: 'A big bouncy wheel' },
  { id: 'bomb',   label: 'Bomb',   hint: 'Click to detonate' },
  { id: 'erase',  label: 'Erase',  hint: 'Click a body to remove it' },
];

export const TOOL_SIZES = {
  ball: { r: 22 },
  wheel: { r: 42 },
  box: { w: 56, h: 56 },
  plank: { w: 130, h: 18 },
};

// Quick-build presets: one click fills the scene.
export const PRESETS = [
  { id: 'tower',     label: 'Tower',        hint: 'A tall stack, ready to topple' },
  { id: 'pyramid',   label: 'Pyramid',      hint: 'Crates stacked in a pyramid' },
  { id: 'bridge',    label: 'Bridge',       hint: 'Planks spanning a gap' },
  { id: 'dominoes',  label: 'Domino run',   hint: 'A line of dominoes to tip' },
  { id: 'pendulum',  label: 'Pendulum',     hint: 'A wrecking ball on a rope' },
  { id: 'seesaw',    label: 'Seesaw',       hint: 'A plank balanced on a pivot' },
];

// Challenges: a goal beyond free play. Each has a start preset, a win test
// (checked every frame by world.js) and a short brief shown in the panel.
export const CHALLENGES = [
  {
    id: 'sky',
    label: 'Sky Tower',
    goal: 'Stack blocks so the top crosses the red line and holds for 3 s.',
    targetY: 220,
  },
  {
    id: 'demo',
    label: 'Demolition',
    goal: 'Knock every crate off the platform. You get 3 bombs — use them well.',
    bombs: 3,
  },
  {
    id: 'bridge',
    label: 'Bridge the Gap',
    goal: 'Span the gap with planks, then release the steel ball. Get it to the far side.',
    gap: { x0: 520, x1: 760, y: 560 },
  },
];
