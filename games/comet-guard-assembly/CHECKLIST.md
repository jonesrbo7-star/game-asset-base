# Spec table — not accepted

`specs/spec.md` section 3 has 31 rows. This assembly does not mark any row passed. Rows below say what the code attempts and what evidence is missing. "Code path exists" is not a pass. T-Chrome and T-Edge recordings, screenshots, frame-time logs, and memory samples are not in this commit.

| Row | Attempted in this directory | Why it is not accepted |
| --- | --- | --- |
| 1 | `index.html` starts on a start screen when served locally. | No T-Chrome or T-Edge recording. |
| 2 | Fixed side view, wider than tall, horizontal ground, comets enter from the left and right via the AI module, player moves on both axes. | No gameplay recording. |
| 3 | Ships, comets, station, and ground are gradient/curve drawings, with smoothing left on. | No magnified runtime screenshot from a target browser. |
| 4 | 「全屏」 calls the browser Fullscreen API. The 1280×720 field letterboxes. | R1 fullscreen was not measured. |
| 5 | WASD / arrows move. Mouse aims and hold-fires. | No recording. |
| 6 | Move, aim, and fire are read together every slice. They do not disable each other. | No recording of the three at once. |
| 7 | `window.__cometGuard.inputFeedbackMs` stores input-to-feedback delays when the page is running. | No timestamped 60 FPS capture. The array is a harness, not a result. |
| 8 | A hit is settled inside `collision.step` and drawn on that animation frame (white flash, HP marks, floater). | No frame-by-frame recording. |
| 9 | Shield loss and the 0.8s window come from the collision and numbers modules. | No HUD recording. |
| 10 | Start, pause, resume, victory, defeat, and restart call the levels module. | Victory was not observed in the unattended run (see below). No recording of all six. |
| 11 | Spawn count, HP, score `25 × wave`, shield `min(5, shield + 1)`, wave-10 victory, and defeat are only the module functions. | No full 1-to-10 clear was recorded. The unattended pilot died on wave 8. |
| 12 | Primary is one straight shot. Secondary is the module's three-shot spread. Q switches. | No side-by-side recording. `smoke.mjs` only checks that three projectiles are created. |
| 13 | Destroy score is `applyDestroyScore` inside the collision module. | `smoke.mjs` saw score 25 for one wave-1 destroy. That is a Node check, not a HUD recording. |
| 14 | Letterboxing keeps the logical field's aspect ratio at any window size. | R1–R4 were not shot. |
| 15 | Wave 5 can contain many comets. HUD, ship, and station stay in the field. | No wave-5 screenshot with three targets. |
| 16 | Runtime art is painted curves, not a single flat rectangle or ellipse standing in for a body. | No acceptance screenshot. |
| 17 | Volume slider, mute, and synthesized fire / hit / shield sounds after unlock. | No soundtrack recording. Latency was not measured on a target browser. |
| 18 | No audio node starts until a gesture. 「开启声音」 and 「开始并开启声音」 are visible first. | No capture of a cold load with a silent soundtrack. |
| 19 | Manual pause freezes via `levels.pause`. Blur or hide does the same and, on return, `levels.resume` if that pause was the focus one. | `content/levels/copy.json` says gaining focus must not resume by itself. This build follows interface-contract section 10 instead. Not recorded. |
| 20 | Motion multiplies by the real `dt` after splitting. | No 55–65 FPS versus 30–40 FPS pair. |
| 21 | Files are local. A static server does not need network access once it is up. | No offline recording. |
| 22 | Same files are the static deployment. Serve the repository root. | No hosted-static recording. `file://` will not load the modules. |
| 23 | Art and sound are generated in code. Template webp files were not copied. See `DERIVATION.md`. | No third-party audit. |
| 24 | The page keeps recent frame intervals on `window.__cometGuard.frameIntervalsMs`. | Not a 10-minute log, not Windows, no CPU/GPU/RAM report, no `performance.memory` series. |
| 25 | Nothing here is labeled as an official performance or video record. | There is no official record to cross-check. |
| 26 | A blank page or a clean syntax check is not treated as done. | Still not a substitute for playing it. |
| 27 | Visual checks need runtime pictures. | Those pictures are not in this commit. |
| 28 | `DERIVATION.md` names the template path and `ea55c73cc96c466b317fcfa50458babc8d68f9dd`. | The rest of section 2.1 (every core feature actually passing) is not met. |
| 29 | Runnable page, source, static hosting notes, controls, this gap list. | Missing the spec's screenshots, fps/memory data, test recordings, and a recorded rollback drill. |
| 30 | Node harnesses ran without throwing. | No long play session on T-Chrome or T-Edge, and no 10-minute frame log. |
| 31 | C1–C22 have code or notes in this directory. | No per-item verification record from a target browser. |

## Harness observations (not rows passed)

From the repository root, Node 22:

- `node games/comet-guard-assembly/harness/smoke.mjs` printed `{"ok":true,...,"score":25,"secondaryProjectiles":3,"splitSlices":3}`.
- `node games/comet-guard-assembly/harness/autopilot.mjs` printed `{"phase":"defeat","score":14500,"wave":8,"shield":0,"peakWave":8,"steps":1308,"simulatedSec":130.8}`.

The pilot is not a player. It died because shield reached 0 under the official hit rules. Formulas were not changed to avoid that.

## Other gaps

- A focused frame longer than 1 second is clamped before it is split. Hidden time is not added, because hide/blur pauses first.
- `content/levels` gate charts (which doors open on which beat) are not what `modules/ai` spawns. Spawns alternate sides and use the module's `spawnIndex` height. The assembly does not invent a second spawner to match the drawings.
- The collidable station is the levels-module circle, not the arena diagram's `y: 0.72` anchor.
- Player speed is 340 logical pixels per second.
- There is no jump and no touch-drag control.
- Rollback tag: this commit is the first assembly drop. There is no earlier assembly build to roll back to.
