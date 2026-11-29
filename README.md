# physics-sandbox-game

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/zhanxiaofei0818-dev/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/zhanxiaofei0818-dev/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

**TumbleLab** — a real 2D physics sandbox game. Grab, stack, throw, topple and explode: every body is simulated with gravity, collisions, friction, restitution and ropes, in vanilla JavaScript with no libraries and no network requests.

- **7 tools**: Grab, Ball, Box, Plank, Wheel, Bomb, Erase — click to drop, drag to throw.
- **5 materials**: Wood, Steel, Rubber, Glass, Stone — each with its own density, bounce and grip, so a steel ball smashes what a rubber ball bounces off.
- **6 quick builds**: Tower, Pyramid, Bridge, Domino run, Pendulum, Seesaw.
- **3 challenges**: Sky Tower (stack above the red line), Demolition (3 bombs, knock every crate off), Bridge the Gap (span it, roll the steel ball across).
- **World controls**: gravity slider, wind, pause, slow-mo, synthesized impact sounds.

## Run it

```sh
# serve game/ with any static server, then open http://localhost:8080
python3 -m http.server 8080 --directory game
```

Or open `game/index.html` directly in a desktop browser (module scripts need HTTP, so use a server for the real thing).

Deep links: `?scene=tower|pyramid|bridge|dominoes|pendulum|seesaw` loads a preset;
`?challenge=sky|demo|bridge` starts a challenge.

## Layout

- `game/` — the game itself: `index.html`, `style.css`, `src/config.js` (materials, tools, presets, challenges), `src/engine.js` (the rigid-body engine), `src/world.js` (scenes, presets, win conditions), `src/render.js` (canvas drawing), `src/input.js` (mouse + keyboard), `src/main.js` (loop + UI).
- `main.ts` — the make.fun hand-in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `screenshots/` — 4 real renders of the game running in a browser.

---

<sub>Entered on [make.fun](https://make.fun/?ref=8rphe70g&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
