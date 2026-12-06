# Enemy behavior

## Module purpose

This module is the enemy behavior layer for a new tower-defense project. Callers supply a path, a speed, a time step, blocker reports, and orders. The module returns a pose, a path position, a telegraph cue, and intent events such as summon, snare, aura, ranged harass, tower interference, and boss mechanics.

It marches enemies along preset paths, including more than one entrance when the caller passes more than one path. It distinguishes flying enemies from ground enemies when the caller reports a blocker. It runs special abilities and boss mechanics as an explicit pose machine.

It is not a playable game. It does not place build sites, spawn campaign waves, draw a picture, play sound, or resolve combat. It does not read or write score, wave, shield, or HP. It does not write damage, gold, or cooldown numbers.

## Entry and exports

Entry: `modules/td-origins-benchmark/ai/index.js` (ES module, named exports).

| Export | Role |
| --- | --- |
| `createEnemy(config)` | Build one enemy. `config` is `{ id?, kindId, path, speed, startDistance? }`. |
| `updateEnemy(enemy, dt, inputs?)` | Advance one enemy by `dt` seconds. Returns `{ state, events, telegraph }`. |
| `markDefeated(enemy)` | Caller reports defeat. Ash Burst winds up. Other kinds are removed. |
| `applyDirective(enemy, "surge")` | Apply a Banner Directive. Does not move the enemy by itself. |
| `readTelegraph(enemy)` | Read-only cue, or `null`. |
| `decidePose(model, context)` | Pure pose function used by the step. |
| `listKinds()` / `getKind(id)` / `KIND_COUNT` | Catalog copies. |
| `kindSignature(id)` | Behavior signature used to keep kinds distinct. |
| `readBestiaryEntry(kindId)` | Kind plus its ability or boss text. |
| `listAbilities()` / `listBossMechanics()` | Ability and boss definitions, including triggers. |
| `ARMOR_CLASSES` / `LOCOMOTIONS` / `MOVEMENTS` | Closed labels. |
| `SIGNAL_NAMES` | Closed set of signal fields. |
| `MOVING_POSES` | Poses that are allowed to translate: `march`, `reversing`, `rewinding`. |
| `setLogger` / `clearLogger` / `setClock` / `clearClock` | Evidence hooks. |

`updateEnemy` mutates the enemy created by `createEnemy` and also returns a plain snapshot. The snapshot does not share the live `position` object.

## Dependencies

None. The library imports only files under this directory. It does not import numbers, collision, levels, render, camera, audio, or DOM, and it does not import `modules/ai`.

The evidence runner uses Node's built-in `node:fs`, `node:path`, `node:url`, and `node:assert`. A local `package.json` sets `"type": "module"` so `index.js` loads as an ES module.

## How to call

`path` is caller data: an id plus at least two waypoints. The module copies the points. It does not store a map.

`speed` is a caller-supplied distance per second. The catalog does not choose one. `dt` is seconds. `dt === 0` leaves distance unchanged. A negative or non-finite `dt` throws `RangeError` before any write.

```javascript
import { createEnemy, updateEnemy, readTelegraph } from "./index.js";

const path = {
  id: "east-gate",
  waypoints: [
    { x: 0, y: 0 },
    { x: 40, y: 0 },
  ],
};

const marcher = createEnemy({
  id: "drifter-1",
  kindId: "fen-drifter",
  path,
  speed: 10,
});

const step = updateEnemy(marcher, 1, {});
// step.state.position is { x: 10, y: 0 }
// step.state.blockerResponse is "clear"

const held = updateEnemy(marcher, 1, {
  blocker: { shouldHold: true, role: "barracks" },
});
// held.state.blockerResponse is "blocked"
// held.state.state is "held"
// held.state.distance stays 10

const flyer = createEnemy({
  id: "mote-1",
  kindId: "gale-mote",
  path,
  speed: 10,
});
const fly = updateEnemy(flyer, 1, {
  blocker: { shouldHold: true, occupancy: 1, role: "reinforcement" },
});
// fly.state.blockerResponse is "passing-through"
// fly.state.position is { x: 10, y: 0 }
```

Blocker input is `{ shouldHold?, occupancy?, role? }`. A hold is requested when `shouldHold` is true or `occupancy` is greater than 0. `role` is `"barracks"` or `"reinforcement"` and is echoed while a hold is requested. Ground enemies stop. Flying enemies report `passing-through` and keep moving unless their own cast pauses them. The module does not test hitboxes.

Orders live on `inputs.signals`. The arming update shows the telegraph and does not resolve. A later update with `dt > 0` and `resolveCast: true` resolves it. Turn the order off after the arming update so the next step does not arm it again.

| Signal | Effect |
| --- | --- |
| `orderSummon` | Arm Briar Call on a kind with `briar-call`. |
| `orderSnare` | Arm Thorn Net. |
| `orderAura` | Arm Kin Banner. Pair with `alliesInAura`. |
| `orderHarass` | Arm Quill Heckle. Requires `harassTarget: { id }`. |
| `orderInterference` | Arm Spire Static. Requires `interferenceTarget: { id }`. |
| `orderRewind` | Arm Segment Rewind on Bend Warden. |
| `orderBanner` | Arm Banner Directive on Choir Matron. |
| `orderHex` | Arm Channeled Hex on Spire Hexarch. Requires `hexTarget: { id }`. |
| `resolveCast` | Resolve a wind-up that is already showing, when `dt > 0`. |
| `alliesInAura` | Ids copied into aura and banner events. |
| `releaseDwell` | Leave a waypoint dwell. |
| `burstRelease` | Cross an odd burst-step segment. |
| `phaseOpen` | Let a self-gated enemy march. |
| `reverseLane` | Face a signal-reverse enemy backward. |
| `sealHex` / `interruptChannel` | Close a hex channel. Interrupt wins if both are set. |
| `clearDirective` | Remove `surge`. |

`inputs.directive: "surge"` applies Banner Directive at the start of the step. Surge clears waypoint dwell, burst-step holds, and self-gate. A caller blocker still stops a ground enemy.

Unknown input keys are rejected. Target objects accept only `{ id }`.

## State fields

`updateEnemy(...).state` and the matching fields on the enemy object:

| Field | Meaning |
| --- | --- |
| `id`, `kindId`, `name`, `tags` | Identity and behavior tags. |
| `pathId`, `pathLength`, `distance`, `segmentIndex`, `position` | Progress on the caller path. `position` is `{ x, y }`. |
| `speed`, `direction` | Caller speed, and `1` or `-1` along the path. |
| `locomotion`, `movement`, `armorClass`, `holdStyle` | `ground` or `flying`; movement pattern; `none`, `high-physical-armor`, or `high-magic-resist`; hold pose family. |
| `abilityId`, `boss`, `bossMechanicId`, `pausesToCast`, `summonKindId` | Catalog behavior. |
| `state` | Published pose. See `docs/behavior-machine.md`. |
| `blockerResponse`, `blockerRole` | `clear`, `blocked`, or `passing-through`, plus the echoed role. |
| `directive` | `null` or `"surge"`. |
| `removed`, `arrived`, `defeatPending` | Terminal and Ash Burst flags. |
| `rewindActive`, `channelActive`, `dwellActive` | Memory flags. |
| `mechanicMemory.rewindConsumed` | Segment Rewind has already begun. |
| `cast` | Public cue fields, or `null`. Prefer `readTelegraph`. |

Event `type` values that a fight can observe: `summon`, `snare`, `death-burst`, `aura`, `ranged-harass`, `tower-interference`, `boss-mechanic`, `brace`, `anchor`, `reached-end`, `removed`, `ability-ignored`, `directive-applied`.

`boss-mechanic.phase` is `begin`, `complete`, or `spent` for Segment Rewind; `issued` for Banner Directive; `tick`, `seal`, or `fizzle` for Channeled Hex.

## Logging hooks

`setLogger(fn)` receives plain objects `{ at, enemyId, kindId, type, ... }`. `at` is the return value of the function passed to `setClock`. Before `setClock`, and after `clearClock`, `at` is `null`. `clearLogger()` drops the hook. The step does not read the log back. Pose traces use `type: "pose"`. Intent events are logged with the same object that is returned in `events`.

## Evidence index

| Path | What it is |
| --- | --- |
| `evidence/run.mjs` | Runnable checks. Exit 0 and one JSON line on stdout when they pass. |
| `evidence/fixtures/paths.json` | Caller paths for those checks. Not a campaign map. |
| `docs/test-notes.md` | 测试说明：how to fire each ability and boss mechanic. |
| `docs/bestiary.md` | Catalog, ability triggers, boss triggers. |
| `docs/behavior-machine.md` | Pose diagram and decision flow. |

```bash
node modules/td-origins-benchmark/ai/evidence/run.mjs
```

Stderr lists each check. Stdout is a single JSON object with `ok`, `kinds`, `abilities`, `bossMechanics`, `checks`, and `specTableAccepted: false`. No screen recording is included. The runner does not claim the sealed spec table passed.

## Isolation declaration

This project did not use 2e3d1489 / PR #9 / comet-guard-assembly / comet-guard / jingyang-ridge as a gameplay or spec base.

Those trees were not used as a dependency, copy source, or implementation reference. This module does not import them. The sealed spec records that the template index has no reusable tower-defense template and that those two templates are not tower-defense bases. This module does not treat them as one.

## Not a spec-table pass

This change is enemy behavior only. It is not a full spec-table pass. It is not an acceptance of the game. Life totals, purse totals, potency, star ratings, wave schedules, build sites, and rendering belong to other work. The evidence runner proves the behaviors documented in `docs/test-notes.md` and nothing beyond them.
