# Collision and physics

Reusable hitbox, swept-collision, and side-scroller physics module for assembling the Comet Guard side-scroller. One `step(world, dt, input)` call is one frame. Motion uses the supplied time delta in full, so a 2.00s horizontal move at 60fps and at 35fps lands on the same distance.

This module does not implement waves, HUD, audio, art, weapons beyond a straight shot, or the browser matrix. Jump is an optional landing impulse. It is **not** a core feature C1–C22. The sealed spec does not require a jump key; dodging is by movement. `input.jump` does not clear left/right movement, aim, or fire.

## Template

| | |
| --- | --- |
| Repo | https://github.com/jonesrbo7-star/opengame |
| Path | `templates/games/comet-guard` |
| SHA used | `629a925ad47fb3b35ca33a6b0de1b4fa9e032b4e` |
| Spec frozen SHA | `ea55c73cc96c466b317fcfa50458babc8d68f9dd` |
| Spec | PR #2, `specs/spec.md` at `c46e04299fd3e7a94dccaaffc4dea9e752568894` |

`629a925` exists and contains `templates/games/comet-guard`, so it is the commit this module was written against. The spec’s frozen reference remains `ea55c73`. Nothing in that spec’s locked loops, lists, or pass lines is reduced here.

The template game is one `index.html` whose `update(dt)` loop uses real `dt`, circle tests, and these contact numbers. This module keeps those numbers and the `update(dt)` name (`update` is `step`).

| Template `update(dt)` | Module |
| --- | --- |
| `ship` circle radius 18, speed 310 px/s | `player` |
| `bullets` radius 5, speed 760, life 1.9s, cooldown 0.12s | `projectiles` |
| `comets` (lava), hp `2 + floor(wave / 3)` | `targets`, default hp 2, default radius 28 (template range 22–37) |
| station radius 55, shared shield 5 | `protected`, `world.shield` |
| `invulnerable = 0.8` | `world.iframes` |
| `Math.hypot` overlap | overlap plus swept tests |

Coordinates match the template canvas: **y grows downward**. Gravity is `+2200` px/s². An optional jump sets `vy` to `-640`. Those two values are side-scroller additions; they are not template constants and not core features.

## API

```javascript
import {
  createWorld, addSolid, addPlayer, addProtected, addTarget, addProjectile,
  step, collectHitboxes,
} from "./src/index.js";

const world = createWorld();
addSolid(world, { x: 0, y: 400, w: 2000, h: 40 });          // terrain AABB
addPlayer(world, { x: 80, y: 360 });                         // circle r = 18
addProtected(world, { x: 900, y: 345, r: 55 });              // station circle
addTarget(world, { x: 1200, y: 360, vx: -140, r: 28, hp: 2 });

const result = step(world, dtSeconds, {
  left: false,   // A / ArrowLeft
  right: true,   // D / ArrowRight
  aim: { x: pointerX - world.player.x, y: pointerY - world.player.y },
  fire: pointerDown || spaceDown,
  // jump: optional; do not list it under C1–C22
});
```

`result.events` is the same frame as `result.frame`.

| Event | When |
| --- | --- |
| `projectile-hit` | Shot meets a lava comet. `outputs` includes `hp`, `flash`, and `hit-number`. `removed` is added when hp reaches 0. |
| `projectile-blocked` | The shot’s sweep hits terrain first. |
| `shield-hit` | A comet meets the player or the protected object while `iframes` is 0. Shield decreases by 1 and `iframes` becomes 0.8 in that same step. |
| `shield-blocked` | The same overlap during i-frames. Shield does not change. |

The first contact in a step starts i-frames, so a second comet in that same step cannot also reduce shield. Overlap while not invincible always produces `shield-hit` (shield change and i-frames together).

Solids block motion so a body cannot tunnel. The protected object’s circle is the hurt box. Its bounding square blocks the player only; comets still overlap it to spend shield. Projectiles and comets are swept, including the case where the end positions do not overlap.

## Run the tests

```bash
cd modules/collision
npm test
```

Node 22. No extra packages. The evidence test rewrites the logs below from that run.

## Paths

Source:

- `modules/collision/src/constants.js`
- `modules/collision/src/hitbox.js`
- `modules/collision/src/sweep.js`
- `modules/collision/src/physics.js`
- `modules/collision/src/combat.js`
- `modules/collision/src/world.js`
- `modules/collision/src/index.js`

Tests:

- `modules/collision/test/hitbox.test.js`
- `modules/collision/test/sweep.test.js`
- `modules/collision/test/combat.test.js`
- `modules/collision/test/physics.test.js`
- `modules/collision/test/evidence.test.js`
- `modules/collision/test/helpers.js`

Evidence (written by `npm test`, not hand-filled):

- `modules/collision/evidence/collision-physics.json`
- `modules/collision/evidence/collision-physics.log`
- `modules/collision/evidence/node-test-stdout.log`

## What the evidence covers

| Evidence case | Spec |
| --- | --- |
| Projectile vs lava comet, hit outputs in the same frame (`hp`, flash, hit number) | Row 8, section 2.5 |
| Fast projectile whose end position misses the comet, swept hit still in that frame | Row 8 |
| Player overlap: shield 5→4 and i-frames 0.8 in that frame | Row 9, section 2.5 |
| Protected-object overlap: same shield and 0.8s i-frames | Row 9 |
| Further overlaps during i-frames do not reduce shield; after 0.8s a new hit does | Row 9, section 2.7.3 |
| Thin floor and thin wall: resolved position stays on the near side | Section 2.5 anti-tunnel (穿模防止) |
| Fall, land, rest on the floor; optional jump then land, with horizontal move, aim, and a shot still active | Grounded physics. Jump is not C1–C22 |
| 2.00s move at 1/60 and 1/35: displacement delta far under 10% of the longer run | Section 2.9 as a module property only |

Not claimed: the section 2.9 two-video browser suite, T-Chrome, T-Edge, or any other spec row.
