# Report

This is not an acceptance sign-off. The spec’s pass condition is a run on Windows T-Chrome and T-Edge. This host is Ubuntu 24.04.5 with headless Google Chrome 157.0.8103.50. Rows below are either **self-test observed** on that host or **unverified** for acceptance. None are marked as an official pass.

## How to run

```sh
cd games/2d-side-scrolling-shooter
python3 -m http.server 8765
```

Open `http://127.0.0.1:8765/` (or open `index.html` / `release/index.html` directly). Controls are in `README.md`: move WASD or arrows, aim with the mouse, hold the left button to fire, hold Space to auto-aim and fire, P or Esc to pause and resume, R to restart, 1 / 2 / Q or the weapon button for the cannon, the slider and Mute for audio, F for fullscreen.

## Section 2.10 on this host

Not met, because the machine, the OS, the duration, and Edge are all outside the spec.

| Field | What this host actually reported |
| --- | --- |
| OS | Ubuntu 24.04.5 LTS, kernel 6.12.115+ (not Windows 10/11) |
| CPU | `Intel(R) Xeon(R) Processor` |
| GPU | SwiftShader via ANGLE (`evidence/logs/environment.json`) |
| RAM | 15.6 GB |
| Browser | Google Chrome 157.0.8103.50, headless. UA: `HeadlessChrome/157.0.0.0` |
| Edge | not installed |

A ~159s waves-1–10 session logged per-second FPS at 60, with 0 seconds under 55 and 0 frame gaps ≥ 100ms (`evidence/logs/fps-sample.json`). That is not a 10-minute log. Heap samples for that same short session are in `evidence/logs/memory-sample.json`. That is not a 30-minute run and not a T-Edge reading. **The section 2.10 pass lines are unverified.**

## Movement at two frame rates (self-test only)

`evidence/logs/dt-movement.json`, Chrome on this host, 10s each, D held for 2.00s ± 0.05s once per run, ship speed 280 px/s:

| Run | 10s frame-rate mean | Game’s per-second mean | Hold | Displacement |
| --- | --- | --- | --- | --- |
| No extra load | 60.00 FPS | (session stayed at 60) | 2016 ms | 564.65 px |
| `?stress=12` | 39.54 FPS | 34.5 FPS | 2016 ms | 564.59 px |

Absolute difference 0.056 px, which is 0.01% of the longer displacement. The 10% line in section 2.9 held on this host. It was not repeated on Windows.

## Formula check from the victory run

`evidence/logs/formula-audit.json` reports no mismatches. Spawn counts were 7, 9, 11, 13, 15, 17, 19, 21, 23, 25. Final score 26125 equals `25 × Σ (W × count(W))` for waves 1–10, and shield was still 5. Restart then showed wave 1, score 0, shield 5, main cannon (`evidence/logs/restart.json`).

Input to visible change on this host: move 3.3ms, fire 10.3ms (`evidence/logs/input-latency.json`). Fire tones that played were scheduled within 1ms (`evidence/logs/audio-log.json`). Before the first click, `audioState` was `none` and no tone had `played: true`.

## Row summary

**Unverified for acceptance (do not count as passed):** 1, 4, 14, 24, 29, 30, and any reading of 31 that demands T-Chrome and T-Edge recordings. Detail is in `KNOWN-ISSUES.md`.

**Self-test observed on this Linux Chrome, not an acceptance pass:**

| Row | What was observed |
| --- | --- |
| 2 | Side view, ground along the bottom, ship moves horizontally, comets enter from the right, actions are move / aim / fire. `evidence/video/gameplay.webm`, `evidence/screenshots/wave-1.png` |
| 3 | Ship, comet, and station edges in the running shots are painted sprites, not a pixel grid. `wave-5.png` |
| 5 | Keyboard move and mouse aim/fire. `input-latency.json`, video |
| 6 | Move, aim, and fire in one stretch. Latency log shows a move and a shot in the same moment; bullets are on the resolution shots |
| 7 | 3.3ms from D to a ≥1px move; 10.3ms from mousedown to a bullet. Both under 50ms here |
| 8 | Hit log records HP drop, flash, and the floating number on the detection frame. `collision-log.json` |
| 9 | Shield hits log `shield-minus-1` and 0.8s invulnerability. Offline loss reached shield 0. `defeat.png` |
| 10 | Start, pause, resume, victory, defeat, restart all occurred. `pause-log.json`, `restart.json`, `victory.png`, `defeat.png` |
| 11 | Waves 1–10 used the written counts and HP. Victory at wave 10 with shield 5. Defeat shows wave and score. Restart resets |
| 12 | Main cannon is one straight bolt. Spread fires three orbs on a fan. `weapon-main.png`, `weapon-spread.png`. Shot spacing on the audio log was ~133ms (inside 120±20ms) |
| 13 | Every kill in `flow-log.json` added `25 × wave`. Wave 4 clear score was 2750; victory score was 26125 |
| 15 | `wave-5.png`: wave 5, score 2750, shield 5, three comets, ship, and station all visible |
| 16 | Those screenshots are the generated sprites and the painted sky/ground, not flat rectangles, flat ellipses, missing-texture blocks, or an engine grid |
| 17 | Slider to 30, Mute, then Unmute, recorded in the self-test notes. Fire tones played after unlock |
| 18 | Fresh load: no audio context, button label “Enable sound”, zero played tones |
| 19 | Pause and blur froze score, wave, shield, ship, and comets; resume did not reset the round. A manual pause stayed paused across a focus event. `pause-log.json` |
| 20 | See the movement table above |
| 21 | `file://` with the browser context offline reached defeat and restart. `offline-flow.json`, `defeat-offline.png`. No non-file requests |
| 22 | `python3 -m http.server` served the page through a full win. `static-deploy-flow.json` |
| 23 | `ASSETS.md`. No external image or audio URLs (`environment.json` external request list is empty) |
| 25 | Logs and screenshots in `evidence/` are from the commands in `tools/self-test.mjs` and the follow-up retake on this host. Numbers were not filled in by hand |
| 26 | The page was played, not judged from a compile or a blank document |
| 27 | Art calls use the screenshots and `gameplay.webm`, not a design file |
| 28 | `DERIVATION.md`: repository, path, SHA `ea55c73cc96c466b317fcfa50458babc8d68f9dd` |
| 31 | C1–C22 were exercised on this Chrome as far as a non-Windows host allows. C1 and C17 are only partly evidenced (see unverified rows). C20 and C21 have logs. C22 uses the screenshots |

Rows **1, 4, 14, 24, 29, 30** stay unverified:

- **1** needs T-Chrome and T-Edge. Only this Linux Chrome launched the start screen.
- **4 and 14** need the spec’s displays. Viewports here matched the pixel sizes and headless fullscreen reported 1920×1080, with a shot on screen (`r1-1920x1080.png`, `r1-1920x1080-fullscreen.png`, `r2-1366x768.png`, `r3-1280x720.png`, `r4-2560x1440.png`). That is not a Windows monitor.
- **24** needs the 10-minute and 30-minute data on both target browsers. Not run.
- **29** the file set is in this directory, including this report, `KNOWN-ISSUES.md`, and `rollback/best/`. The 10-minute / 30-minute Windows performance package is missing, so the row is not complete.
- **30** this host did not crash or lose input during the victory run, and the short FPS log has no 3-second dip under 55 and no ≥100ms frame. The spec’s “no severe stutter” line is defined on the 10-minute log, which does not exist.

## Hard conditions

| # | Acceptance |
| --- | --- |
| 1–2 | Unverified on T-Chrome and T-Edge. The scripted run on this Chrome did start, clear waves 1–10, win, and restart, and a second run lost and restarted |
| 3–4 | Screenshots exist; not an acceptance signature |
| 5 | Unverified. No 10-minute log, and this GPU is SwiftShader |
| 6–7 | Combat actions C5–C15 were exercised here, including simultaneous move / aim / fire |
| 8 | Pause and blur behaved as section 2.11 on this host |
| 9 | Viewport matrix was shot here; not on Windows displays |
| 10 | Unverified. Section 2.10 data was not collected on the required hardware |
| 11 | `wave-5.png` shows ship, station, three comets, and shield |
| 12 | Offline file run and static server run both finished a round |
| 13 | Same limit as row 31 |
| 14 | `KNOWN-ISSUES.md` |

## Evidence index

- Video: `evidence/video/gameplay.webm` (start, move, fire, weapon change, pause, mute)
- Shots: `evidence/screenshots/` (`start-screen`, `wave-1`, `wave-5`, `victory`, `defeat`, `defeat-offline`, `paused`, `weapon-main`, `weapon-spread`, `r1-1920x1080`, `r1-1920x1080-fullscreen`, `r2-1366x768`, `r3-1280x720`, `r4-2560x1440`)
- Logs: `evidence/logs/`
