# 彗星守卫 · 横版总装

This directory is the assembly game. It draws, listens, times, and plays sound. Score, wave size, hit points, shield, fire rate, shots, comet motion, and win/lose all come from the official modules:

- `modules/numbers/index.js`
- `modules/collision/index.js`
- `modules/ai/index.js`
- `modules/levels/index.js`

It is not a second implementation of those rules, and it is not a substitute for the four modules. Nothing under `modules/`, `content/levels/`, `specs/spec.md`, or `docs/interface-contract.md` is edited here.

The sealed spec is `specs/spec.md` at `c46e04299fd3e7a94dccaaffc4dea9e752568894`. This build does **not** mark that 31-row table as accepted. See `CHECKLIST.md`.

## How to run

Serve the **repository root** so the module imports resolve. Opening the HTML file directly (`file://`) does not work: the official entries are ES modules, and Chrome and Edge block those imports from `file://`.

```bash
# from the repository root
python3 -m http.server 8080
```

Then open:

`http://127.0.0.1:8080/games/comet-guard-assembly/`

The page is static. After the server is running, disconnect the network and reload; the game does not request a CDN, an API, or remote art. Publishing only this folder will 404 the modules. The static site root has to be the repository, so `modules/` and `games/comet-guard-assembly/` are both on the same origin.

Target browsers in the spec are T-Chrome (Windows 10/11 x64, Chrome 157–159) and T-Edge (Windows 10/11 x64, Edge 156–158). This tree can be opened there the same way. A Linux load is not that evidence.

## Controls

| Action | Input |
| --- | --- |
| Start | 「开始并开启声音」, or Enter on the start screen |
| Move | WASD or arrow keys. Speed is 340 logical pixels per second. That speed is an assembly constant, not a sealed formula. |
| Aim | Mouse position over the battlefield |
| Shoot | Hold the left mouse button. Shots use `levels.tryFire` with `aimMode: 'pointer'`. |
| Auto-aim shot | Hold Space. The same call uses `aimMode: 'auto-nearest'`. The 0.12s gate still allows only one commit per interval. |
| Switch weapon | Q, or the 「副武器」 / 「主炮」 button. Start weapon is the primary cannon. |
| Pause / resume | P, Esc, or 「暂停」 / 「继续」. A manual pause stays paused until you continue. |
| Focus loss | Leaving the window or hiding the tab calls `levels.pause`. Coming back calls `levels.resume` when that pause was caused by focus, matching `docs/interface-contract.md` section 10. |
| Restart | R, or 「重新开始」. Score 0, wave 1, shield 5, primary weapon, player back at the start anchor. |
| Fullscreen | 「全屏」. The camera stays fixed on the whole 1280×720 field and letterboxes. It does not stretch. |
| Sound | 「开启声音」 unlocks Web Audio after a gesture. Nothing plays before that. 「静音」 and the volume slider change output. Pause and hide stop the sound. |

There is no jump. The spec does not require one.

## What a session does

Logical battlefield is 1280×720, created with `createRun`. While the phase is `wave`, each animation frame's real `dt` is split into slices of at most 0.1 seconds (a single frame is also clamped to 1 second so a stalled tab cannot fast-forward the wave). Each slice, in order:

1. `levels.tick` (timers, spawns, comet steps)
2. Move the player, and move shots whose `bornThisFrame` is false
3. `levels.tryFire` if the mouse or Space is held
4. `collision.step`, excluding shots born this slice
5. `levels.resolveAfterCollision`

Then the frame draws and updates audio. The camera center does not move.

Comet telegraph uses `deriveLavaCometCue` from the AI module. It does not change velocity.

## Derivation

OpenGame Comet Guard, `templates/games/comet-guard`, commit `ea55c73cc96c466b317fcfa50458babc8d68f9dd`. Details and the Apache-2.0 notice are in `DERIVATION.md`.

## Local harness

From the repository root:

```bash
node games/comet-guard-assembly/harness/smoke.mjs
node games/comet-guard-assembly/harness/autopilot.mjs
```

`smoke.mjs` checks the module wiring (split timesteps, pause freeze, one destroy worth 25 points, three secondary shots, restart). `autopilot.mjs` plays unattended and prints the outcome. Neither file is acceptance evidence.

Player-behavior logs are a separate stream from the FPS/memory recorder in `js/evidence-log.js`. The format lives in `perception/`. The page buffers those lines and can download a `.jsonl` file. It does not upload them. Node writes them under `logs/sessions/`, which is gitignored.

```bash
node games/comet-guard-assembly/harness/perception.mjs
```

That check fires the behavior hook. It does not mark the spec table as accepted, and it does not change the smoke assertions.

On the tree this was written against, `autopilot.mjs` reached wave 8 with score 14500 and then shield 0 (`defeat`). That run was not tuned by changing module formulas. Later user-submitted run screenshots, including a wave-10 victory screen, are in `evidence/` and are not a spec-table pass.
