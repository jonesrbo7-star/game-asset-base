# Spec table — not accepted

`specs/spec.md` section 3 has 31 rows. This assembly does not mark any row passed. Rows below say what the code attempts and what evidence is missing. "Code path exists" is not a pass. Two user-submitted run screenshots are in `evidence/`. They have no browser chrome, so they are not T-Chrome or T-Edge evidence. Target-browser recordings, frame-time logs, and memory samples are still not in this commit.

| Row | Attempted in this directory | Why it is not accepted |
| --- | --- | --- |
| 1 | `index.html` starts on a start screen when served locally. | No T-Chrome or T-Edge recording. |
| 2 | Fixed side view, wider than tall, horizontal ground, comets enter from the left and right via the AI module, player moves on both axes. | `evidence/wave-08-in-progress.png` and `evidence/wave-10-victory.png` show that side view. There is still no gameplay recording, and the images do not identify the browser. |
| 3 | Ships, comets, station, and ground are gradient/curve drawings, with smoothing left on. | No magnified runtime screenshot from a target browser. |
| 4 | 「全屏」 calls the browser Fullscreen API. The 1280×720 field letterboxes. | R1 fullscreen was not measured. |
| 5 | WASD / arrows move. Mouse aims and hold-fires. | No recording. |
| 6 | Move, aim, and fire are read together every slice. They do not disable each other. | No recording of the three at once. |
| 7 | `window.__cometGuard.inputFeedbackMs` stores input-to-feedback delays when the page is running. | No timestamped 60 FPS capture. The array is a harness, not a result. |
| 8 | A hit is settled inside `collision.step` and drawn on that animation frame (white flash, HP marks, floater). | No frame-by-frame recording. |
| 9 | Shield loss and the 0.8s window come from the collision and numbers modules. | No HUD recording. |
| 10 | Start, pause, resume, victory, defeat, and restart call the levels module. | The unattended Node run did not reach victory. `evidence/wave-10-victory.png` is a later user-submitted victory screen (wave 10, score 26125, shield pips still 5, 「重新开始」). Start, pause, resume, defeat, and restart are not in these two images. No recording of all six. |
| 11 | Spawn count, HP, score `25 × wave`, shield `min(5, shield + 1)`, wave-10 victory, and defeat are only the module functions. | The unattended pilot still died on wave 8 (score 14500, shield 0). `evidence/wave-10-victory.png` is the first in-repo wave-10 clear screenshot (score 26125, shield still shown). It is not a per-wave spawn or HP log, and the browser is not identified. |
| 12 | Primary is one straight shot. Secondary is the module's three-shot spread. Q switches. | No side-by-side recording. `smoke.mjs` only checks that three projectiles are created. |
| 13 | Destroy score is `applyDestroyScore` inside the collision module. | `smoke.mjs` saw score 25 for one wave-1 destroy. That is a Node check, not a HUD recording. |
| 14 | Letterboxing keeps the logical field's aspect ratio at any window size. | R1–R4 were not shot. |
| 15 | Wave 5 can contain many comets. HUD, ship, and station stay in the field. | No wave-5 screenshot with three targets. |
| 16 | Runtime art is painted curves, not a single flat rectangle or ellipse standing in for a body. | `evidence/wave-08-in-progress.png` and `evidence/wave-10-victory.png` are runtime pictures of that art. They are not an acceptance judgment, and they do not identify the browser. |
| 17 | Volume slider, mute, and synthesized fire / hit / shield sounds after unlock. | No soundtrack recording. Latency was not measured on a target browser. |
| 18 | No audio node starts until a gesture. 「开启声音」 and 「开始并开启声音」 are visible first. | No capture of a cold load with a silent soundtrack. |
| 19 | Manual pause freezes via `levels.pause`. Blur or hide does the same and, on return, `levels.resume` if that pause was the focus one. | `content/levels/copy.json` says gaining focus must not resume by itself. This build follows interface-contract section 10 instead. Not recorded. |
| 20 | Motion multiplies by the real `dt` after splitting. | No 55–65 FPS versus 30–40 FPS pair. |
| 21 | Files are local. A static server does not need network access once it is up. | No offline recording. |
| 22 | Same files are the static deployment. Serve the repository root. | No hosted-static recording. `file://` will not load the modules. |
| 23 | Art and sound are generated in code. Template webp files were not copied. See `DERIVATION.md`. | No third-party audit. |
| 24 | The page keeps recent frame intervals on `window.__cometGuard.frameIntervalsMs`. An exportable logger can also be started from the page (`js/evidence-log.js`). | The logger is not a 10-minute T-Chrome or T-Edge log. It does not start that test on load, it does not label the browser, and this commit has no hardware report or official memory series. |
| 25 | Nothing here is labeled as an official performance or video record. | There is no official record to cross-check. |
| 26 | A blank page or a clean syntax check is not treated as done. | Still not a substitute for playing it. |
| 27 | Visual checks need runtime pictures. | Two runtime pictures are in `evidence/`. There is still no dynamic recording, and OS/browser cannot be read from the images. |
| 28 | `DERIVATION.md` names the template path and `ea55c73cc96c466b317fcfa50458babc8d68f9dd`. | The rest of section 2.1 (every core feature actually passing) is not met. |
| 29 | Runnable page, source, static hosting notes, controls, this gap list. | Two run screenshots are in `evidence/`. The spec's screenshot set (start, wave 1, wave 5, each forced resolution), fps/memory data, test recordings, and a recorded rollback drill are still missing. |
| 30 | Node harnesses ran without throwing. | Not passed. No long play session identified as T-Chrome or T-Edge, and no 10-minute frame log. The exportable logger does not fill this row. |
| 31 | C1–C22 have code or notes in this directory. | No per-item verification record from a target browser. |

## Harness observations (not rows passed)

From the repository root, Node 22:

- `node games/comet-guard-assembly/harness/smoke.mjs` printed `{"ok":true,...,"score":25,"secondaryProjectiles":3,"splitSlices":3}`.
- `node games/comet-guard-assembly/harness/autopilot.mjs` printed `{"phase":"defeat","score":14500,"wave":8,"shield":0,"peakWave":8,"steps":1308,"simulatedSec":130.8}`.

The pilot is not a player. It died because shield reached 0 under the official hit rules. Formulas were not changed to avoid that. That defeat is not cancelled by the screenshots below.

## User-submitted run screenshots (not rows passed)

Committed as submitted, under `evidence/`. See `evidence/README.md`.

- `evidence/wave-08-in-progress.png` (2770×1488): wave 8, score 11500, 「主炮 - 直线」, 5 shield pips, several lava comets.
- `evidence/wave-10-victory.png` (2844×1534): victory overlay 「轨道守住了」, 「第 10 波的来袭目标已经全部清除，护盾仍在。」, 「第 10 波 · 分数 26125」, 5 shield pips, 「重新开始」.

The user sent these in the assembly-bot chat at about 19:15 Asia/Shanghai on 2026-12-06, when PR #9 had zero conversation comments and zero review comments. Neither file shows browser chrome, so they are not T-Chrome or T-Edge evidence. `wave-10-victory.png` is the first wave-10 clear screenshot in the repository. Target-browser recordings or logs, and section 2.10 10-minute FPS and memory data, are still missing. Those were part of the 2026-12-06 验收官 rejection of HEAD `3725f44c57edf8b9347f9678747e7e5685169b23`. They were not invented here.

## Other gaps

- A focused frame longer than 1 second is clamped before it is split. Hidden time is not added, because hide/blur pauses first.
- `content/levels` gate charts (which doors open on which beat) are not what `modules/ai` spawns. Spawns alternate sides and use the module's `spawnIndex` height. The assembly does not invent a second spawner to match the drawings.
- The collidable station is the levels-module circle, not the arena diagram's `y: 0.72` anchor.
- Player speed is 340 logical pixels per second.
- There is no jump and no touch-drag control.
- Rollback tag: this commit is the first assembly drop. There is no earlier assembly build to roll back to.

## Exportable logger (not a spec-row pass)

`js/evidence-log.js` can be started and stopped from the page. It does not start a 10-minute or 30-minute test on load. While it is recording, each rendered frame interval comes from the `requestAnimationFrame` timestamp, and each completed second adds a line with a timestamp and that second's average FPS. Every 5 seconds it records `performance.memory.usedJSHeapSize` when that property exists, and records that memory is unavailable when it does not. Downloads are `comet-guard-fps.json` and `comet-guard-memory.json`. The on-screen line and the file header include `navigator.userAgent` and the window size. A typed version string is stored as text only. The logger does not claim the browser is T-Chrome or T-Edge.

`window.__cometGuard.frameIntervalsMs` and `inputFeedbackMs` are unchanged hooks. `window.__cometGuard.evidence` is the logger. This is not a substitute for official T-Chrome or T-Edge logs and recordings. The autopilot defeat record and the two screenshots in `evidence/` stay. Row 30 is not passed.
