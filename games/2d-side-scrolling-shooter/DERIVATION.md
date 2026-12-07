# Derivation

This game is derived from OpenGame Comet Guard.

- Repository: https://github.com/jonesrbo7-star/opengame
- Path: `templates/games/comet-guard`
- Commit: `ea55c73cc96c466b317fcfa50458babc8d68f9dd`

That commit is a single-screen top-down station defense (`index.html` plus `game.json`). The bitmap files in that commit are Git LFS pointers (about 130 bytes each), not the image bytes, and `game.json` describes the ship and station as top-down. Those pointers were not copied in as art.

What this delivery keeps from that file:

- The page shape: one canvas, a HUD, and an overlay for start / pause / end.
- The frame loop: `requestAnimationFrame`, real `dt`, a cap so a stalled tab does not fast-forward the round.
- Input: WASD and arrows, mouse aim, hold-to-fire, Space auto-aim at the nearest comet, P / Esc pause, R restart, pause when the window blurs.
- The locked numbers: wave 1 spawns 7 comets; wave W (W ≥ 2) spawns `5 + W × 2`; comet HP is `2 + floor(W / 3)`; a kill scores `25 × W`; shield starts at 5, max 5, and the next wave sets `min(5, shield + 1)`; a hit starts 0.8s of invulnerability; the main cannon waits 0.12s between shots.
- The synthesized tones (`AudioContext` oscillators: fire, hit, destroy, shield, wave). No audio files are fetched.

What was rewritten so the playable game is a side-scroller:

- Side view. The ground is the horizontal axis. The ship moves along it. Lava comets enter from the right and travel toward the station, which stays on the left and can be hit.
- Far ridges scroll; the station stays planted on the trench floor so it cannot slide out of view.
- Wave 10 cleared with shield ≥ 1 is a victory. The template never ended in a win.
- A second weapon (Spread): three projectiles on different straight paths. The round always starts on the main cannon.
- A volume slider beside mute, a fullscreen control, and the FPS / heap log from spec section 2.10.

The playable game is not a top-down remix. There is no declaration of “未使用 Comet Guard 源码”.

## Where the locked rules run

| Item | Where |
| --- | --- |
| Start, pause, resume, restart | `game.js` `begin`, `pause`, `resume`, and the on-screen buttons |
| Move / aim / fire together | `update` reads keys, pointer, and fire in the same step |
| Main cannon 0.12s, one straight shot | `fire`, `FORMULAS.fireInterval` |
| Spread | `setWeapon`, keys 1 / 2 / Q, three `pushBullet` calls |
| Score `25 × wave` | `hitComet` |
| Shield, 0.8s invulnerability | `impact`, `FORMULAS.invuln` |
| Station can be hit | ellipse test in `update` against `station` |
| Waves 1–10 | `FORMULAS.count`, `FORMULAS.hp`, victory when wave 10 is clear |
| Victory / defeat text | `showScreen` |
| Fullscreen | F and the Full button |
| Volume, mute, no audio before a gesture | `unlockAudio`, `tone` returns until then |
| Offline / static | relative `assets/` and `game.js` only |
| FPS and heap | `sampleFrame` |
