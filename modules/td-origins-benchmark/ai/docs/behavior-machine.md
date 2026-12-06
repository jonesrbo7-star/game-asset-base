# Behavior machine

Enemy behavior is a pose function plus a few memory flags. `src/decide.js` exports `decidePose`. `updateEnemy` writes the pose after it has handled orders, blockers, and translation. Reading `readTelegraph` does not write the pose and does not change velocity.

Translation along the caller path happens only for a moving pose, only when `dt > 0`, and only when a pausing cast, channel, defeat wind-up, caller blocker, self-gate, or waypoint dwell is not holding the enemy. Displacement is `direction * speed * dt`, then clamped by burst-step, waypoint dwell, rewind floor, and the path ends. `speed` is the number the caller passed to `createEnemy`.

A zero `dt` may still arm a wind-up or refresh a blocker pose. It never changes `distance`. A negative or non-finite `dt` throws `RangeError` before any write.

## Memory flags

| Flag | Meaning |
| --- | --- |
| `cast` | Wind-up or channel cue. Payload is internal. The public cue is `readTelegraph`. |
| `channelActive` | Channeled Hex is open. |
| `rewindActive` | Segment Rewind is walking backward. Survives a ground blocker. |
| `rewindConsumed` | Segment Rewind already began. A later order emits `spent`. |
| `dwellActive` | Waiting on an intermediate waypoint. |
| `directive === "surge"` | Banner Directive applied. Suppresses dwell, burst-step holds, and self-gate. |
| `defeatPending` | Ash Burst wind-up is showing. The next positive `dt` emits the burst. |
| `arrived` / `removed` | Terminal. Further updates do not translate. |

## Pose priority

The first match wins:

1. `removed`, `arrived`, or `defeated-windup`
2. `channeling`
3. `windup` when the cast's `pausesToCast` is true
4. `held`, `braced`, or `anchored` when the caller reports a blocker and the enemy is not flying
5. `rewinding`
6. `reversing` when the movement pattern is `signal-reverse` and `reverseLane` is true
7. `self-gated` when the phase is closed and surge is not applied
8. `dwelling` when a dwell is active and neither `releaseDwell` nor surge applies
9. `burst-hold` on an odd segment unless surge or `burstRelease` applies
10. `march`

Flying enemies never take step 4. Their blocker output is `passing-through` when the caller reports a hold, and `clear` otherwise. A pausing cast can still stop a flyer. That pause comes from the cast flag, not from the blocker and not from reading the cue.

Ground hold poses follow the armor label:

| Armor class | Hold pose | Entry event |
| --- | --- | --- |
| `none` | `held` | none |
| `high-physical-armor` | `braced` | `brace` once per entry |
| `high-magic-resist` | `anchored` | `anchor` once per entry |

Flying kinds keep the armor label and use hold style `none`.

## Pose diagram

```mermaid
stateDiagram-v2
  [*] --> march
  march --> windup: pausing order arms
  windup --> march: resolveCast clears a normal cast
  windup --> channeling: Channeled Hex opens
  windup --> rewinding: Segment Rewind begins
  channeling --> march: seal or fizzle
  march --> rewinding: rewind already active
  rewinding --> held: ground blocker reported
  held --> rewinding: blocker clears and rewindActive
  march --> held: ground blocker, armor none
  march --> braced: ground blocker, high physical armor
  march --> anchored: ground blocker, high magic resist
  held --> march: blocker clears
  braced --> march: blocker clears
  anchored --> march: blocker clears
  march --> dwelling: intermediate waypoint
  dwelling --> march: releaseDwell or surge
  march --> burstHold: odd segment
  burstHold --> march: burstRelease or surge
  march --> selfGated: phase closed
  selfGated --> march: phaseOpen or surge
  march --> reversing: reverseLane
  reversing --> march: reverseLane clears
  march --> arrived: forward end of the path
  march --> defeatedWindup: markDefeated on Ash Burst
  defeatedWindup --> removed: dt greater than 0
  march --> removed: markDefeated on any other kind
```

`held` in the diagram also stands for the moment a rewind is only hidden by a blocker. `rewindActive` stays set, so the next clear report returns to `rewinding`.

## Decision flow

```mermaid
flowchart TD
  start[updateEnemy dt inputs] --> dtCheck{dt finite and at least 0?}
  dtCheck -->|no| deny[throw RangeError, write nothing]
  dtCheck -->|yes| orders[apply directive, classify blocker, arm or resolve]
  orders --> move{translation allowed and dt greater than 0?}
  move -->|yes| step[advance distance along the caller path]
  move -->|no| stay[leave distance unchanged]
  step --> pose[decidePose]
  stay --> pose
  pose --> cue[readTelegraph is a separate read]
```

## Orders

An order arms on the update where it is seen. That update does not resolve. `signals.resolveCast` resolves only a wind-up that is already in progress, and only when `dt > 0`. Leave the order false after the arming update. If it stays true, the following update can arm the same ability again. Segment Rewind will not arm twice; a later `orderRewind` emits `phase: "spent"`.

`readTelegraph` during a wind-up returns `{ cueId, phase, source, sourceId, pausesMovement }`. `pausesMovement` copies the cast flag. The reader does not apply it. Bolt hecklers set the flag false and keep flying. Other casts set it true and the pose machine pauses translation.
