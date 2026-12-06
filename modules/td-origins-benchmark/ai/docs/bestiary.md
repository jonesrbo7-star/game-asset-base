# Bestiary

Names and behaviors for the enemy catalog. Armor labels are `none`, `high-physical-armor`, and `high-magic-resist`. This file records how to fire each special ability and each boss mechanic. It does not record a played campaign, and it does not mean the sealed spec table has passed.

Flying kinds keep an armor label and use hold style `none`. They do not enter `held`, `braced`, or `anchored`. Ground high physical armor braces when blocked. Ground high magic resist anchors when blocked. Ground with armor `none` uses `held`.

`pausesToCast` is true when that kind's cast or boss mechanic stops translation during the wind-up. Bolt hecklers are the exception: the heckle cue is visible and they keep flying.

## Special abilities

### briar-call — Briar Call

Summon. Ground callers name `fen-drifter`. Flying callers name `gale-mote`. The event does not create the attendant.

Trigger: arm with `signals.orderSummon` true. A later update with `dt > 0` and `signals.resolveCast` true emits `summon` with `summonKindId`, `anchor`, `pathId`, and `distance`. The arming update never resolves. Cue: `briar-windup`. The cast pauses translation.

### thorn-net — Thorn Net

Snare marker on the caster's path anchor. The marker does not stop anyone by itself. Ground enemies stop only when the caller reports a blocker.

Trigger: `signals.orderSnare`, then `resolveCast` with `dt > 0`. Event: `snare`. Cue: `thorn-windup`. The cast pauses translation.

### ash-burst — Ash Burst

Death burst at the defeat anchor.

Trigger: `markDefeated`. Pose becomes `defeated-windup` and the cue is `ash-windup`. `dt === 0` emits nothing. A later `dt > 0` emits `death-burst` and then `removed`. Position stays at the defeat anchor. Kinds without this ability are removed immediately and do not emit `death-burst`.

### kin-banner — Kin Banner

Aura that echoes ally ids the caller already gathered. It does not change those allies.

Trigger: `signals.orderAura` and optional `signals.alliesInAura`. Then `resolveCast` with `dt > 0`. Event: `aura` with `effectTag` `kindred-presence`. Cue: `kin-windup`. The cast pauses translation.

### quill-heckle — Quill Heckle

Ranged harass at a caller-named target id.

Trigger: `signals.orderHarass` and `signals.harassTarget` `{ id }`. Missing id emits `ability-ignored` and does not arm. Then `resolveCast` with `dt > 0` emits `ranged-harass`. Cue: `heckle-windup`. Ground hecklers and the reeve skirmisher pause. `bolt-heckler`, `bolt-plateheckler`, and `bolt-wardheckler` keep translating, and the cue's `pausesMovement` is false.

### spire-static — Spire Static

One scramble pulse at a caller-named target id. It does not open a channel.

Trigger: `signals.orderInterference` and `signals.interferenceTarget` `{ id }`. Then `resolveCast` with `dt > 0`. Event: `tower-interference` with `mode` `pulse` and `effectTag` `scramble`. Cue: `static-windup`. `interruptChannel` does not fizzle this pulse.

## Boss mechanics

These are not regular abilities. A normal marcher ignores the boss order signals.

### segment-rewind — Segment Rewind

Kind: `bend-warden`. Once, the warden pauses, walks backward to the start of the current segment, then faces forward.

Trigger: `signals.orderRewind` shows cue `rewind-omen` and pauses. `resolveCast` with `dt > 0` emits `boss-mechanic` `phase` `begin` and sets direction backward without translating on that step. Later positive steps walk back to `floorDistance`, then emit `phase` `complete`. Another `orderRewind` emits `phase` `spent` and does not reverse again. A ground blocker hides the pose as a hold, but `rewindActive` stays set until the floor is reached.

### banner-directive — Banner Directive

Kind: `choir-matron`. Issues `surge` for named allies. Surge clears waypoint dwell, burst-step holds, and self-gate. It does not clear a caller blocker, and it does not make a ground enemy fly.

Trigger: `signals.orderBanner` and optional `alliesInAura`. Cue: `banner-windup`. `resolveCast` with `dt > 0` emits `boss-mechanic` `phase` `issued` and `directive` `surge`. The matron does not mutate allies. The caller uses `applyDirective(ally, "surge")` or `inputs.directive`. Kin Banner does not issue surge.

### channeled-hex — Channeled Hex

Kind: `spire-hexarch`. A flying caster pauses to channel a hex, then seals or fizzles. Blockers stay `passing-through`.

Trigger: `signals.orderHex` and `signals.hexTarget` `{ id }`. Cue: `hex-windup`. `resolveCast` with `dt > 0` opens the channel, switches the cue to `hex-channel`, and emits `phase` `tick` with `mode` `channel`. `interruptChannel` on that same resolve step emits `phase` `fizzle` and does not channel. `sealHex` on the opening step does not seal. While channeling, each `dt > 0` emits another tick and does not translate. `dt === 0` emits no tick. `interruptChannel` emits `fizzle`. `sealHex` emits `seal` with `effectTag` `hex-seal`. If both are set, fizzle wins. Spire Static's pulse is not this channel.

## Catalog

54 kinds. Each row is a different behavior signature.

| id | name | locomotion | movement | armorClass | holdStyle | ability | pausesToCast | boss | summon |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| fen-drifter | Fen Drifter | ground | steady | none | plain | — | false | — | — |
| fen-plateback | Fen Plateback | ground | steady | high-physical-armor | brace | — | false | — | — |
| fen-wardshell | Fen Wardshell | ground | steady | high-magic-resist | anchor | — | false | — | — |
| briar-caller | Briar Caller | ground | steady | none | plain | briar-call | true | — | fen-drifter |
| briar-platecaller | Briar Platecaller | ground | steady | high-physical-armor | brace | briar-call | true | — | fen-drifter |
| briar-wardcaller | Briar Wardcaller | ground | steady | high-magic-resist | anchor | briar-call | true | — | fen-drifter |
| thorn-netter | Thorn Netter | ground | steady | none | plain | thorn-net | true | — | — |
| thorn-platenetter | Thorn Platenetter | ground | steady | high-physical-armor | brace | thorn-net | true | — | — |
| thorn-wardnetter | Thorn Wardnetter | ground | steady | high-magic-resist | anchor | thorn-net | true | — | — |
| ash-urn | Ash Urn | ground | steady | none | plain | ash-burst | true | — | — |
| ash-plateurn | Ash Plateurn | ground | steady | high-physical-armor | brace | ash-burst | true | — | — |
| ash-wardurn | Ash Wardurn | ground | steady | high-magic-resist | anchor | ash-burst | true | — | — |
| kin-chanter | Kin Chanter | ground | steady | none | plain | kin-banner | true | — | — |
| kin-platechanter | Kin Platechanter | ground | steady | high-physical-armor | brace | kin-banner | true | — | — |
| kin-wardchanter | Kin Wardchanter | ground | steady | high-magic-resist | anchor | kin-banner | true | — | — |
| quill-heckler | Quill Heckler | ground | steady | none | plain | quill-heckle | true | — | — |
| quill-plateheckler | Quill Plateheckler | ground | steady | high-physical-armor | brace | quill-heckle | true | — | — |
| quill-wardheckler | Quill Wardheckler | ground | steady | high-magic-resist | anchor | quill-heckle | true | — | — |
| static-veil | Static Veil | ground | steady | none | plain | spire-static | true | — | — |
| static-plateveil | Static Plateveil | ground | steady | high-physical-armor | brace | spire-static | true | — | — |
| static-wardveil | Static Wardveil | ground | steady | high-magic-resist | anchor | spire-static | true | — | — |
| gale-mote | Gale Mote | flying | steady | none | none | — | false | — | — |
| gale-plateback | Gale Plateback | flying | steady | high-physical-armor | none | — | false | — | — |
| gale-wardshell | Gale Wardshell | flying | steady | high-magic-resist | none | — | false | — | — |
| gale-caller | Gale Caller | flying | steady | none | none | briar-call | true | — | gale-mote |
| gale-platecaller | Gale Platecaller | flying | steady | high-physical-armor | none | briar-call | true | — | gale-mote |
| gale-wardcaller | Gale Wardcaller | flying | steady | high-magic-resist | none | briar-call | true | — | gale-mote |
| cinder-mote | Cinder Mote | flying | steady | none | none | ash-burst | true | — | — |
| cinder-plateback | Cinder Plateback | flying | steady | high-physical-armor | none | ash-burst | true | — | — |
| cinder-wardshell | Cinder Wardshell | flying | steady | high-magic-resist | none | ash-burst | true | — | — |
| sky-chanter | Sky Chanter | flying | steady | none | none | kin-banner | true | — | — |
| sky-platechanter | Sky Platechanter | flying | steady | high-physical-armor | none | kin-banner | true | — | — |
| sky-wardchanter | Sky Wardchanter | flying | steady | high-magic-resist | none | kin-banner | true | — | — |
| bolt-heckler | Bolt Heckler | flying | steady | none | none | quill-heckle | false | — | — |
| bolt-plateheckler | Bolt Plateheckler | flying | steady | high-physical-armor | none | quill-heckle | false | — | — |
| bolt-wardheckler | Bolt Wardheckler | flying | steady | high-magic-resist | none | quill-heckle | false | — | — |
| storm-veil | Storm Veil | flying | steady | none | none | spire-static | true | — | — |
| storm-plateveil | Storm Plateveil | flying | steady | high-physical-armor | none | spire-static | true | — | — |
| storm-wardveil | Storm Wardveil | flying | steady | high-magic-resist | none | spire-static | true | — | — |
| moss-dweller | Moss Dweller | ground | waypoint-dwell | none | plain | — | false | — | — |
| moss-plateback | Moss Plateback | ground | waypoint-dwell | high-physical-armor | brace | — | false | — | — |
| moss-wardchanter | Moss Wardchanter | ground | waypoint-dwell | high-magic-resist | anchor | kin-banner | true | — | — |
| odd-strider | Odd Strider | ground | burst-step | none | plain | — | false | — | — |
| odd-platenetter | Odd Platenetter | ground | burst-step | high-physical-armor | brace | thorn-net | true | — | — |
| odd-wardshell | Odd Wardshell | ground | burst-step | high-magic-resist | anchor | — | false | — | — |
| gate-pilgrim | Gate Pilgrim | ground | self-gate | none | plain | — | false | — | — |
| gate-plateback | Gate Plateback | ground | self-gate | high-physical-armor | brace | — | false | — | — |
| gate-wardveil | Gate Wardveil | ground | self-gate | high-magic-resist | anchor | spire-static | true | — | — |
| reeve-skirmisher | Reeve Skirmisher | ground | signal-reverse | none | plain | quill-heckle | true | — | — |
| reeve-plateback | Reeve Plateback | ground | signal-reverse | high-physical-armor | brace | — | false | — | — |
| reeve-wardcaller | Reeve Wardcaller | ground | signal-reverse | high-magic-resist | anchor | briar-call | true | — | fen-drifter |
| bend-warden | Bend Warden | ground | steady | none | plain | — | true | segment-rewind | — |
| choir-matron | Choir Matron | ground | steady | high-magic-resist | anchor | — | true | banner-directive | — |
| spire-hexarch | Spire Hexarch | flying | steady | high-physical-armor | none | — | true | channeled-hex | — |

Movement patterns:

- `steady` translates whenever no higher pause applies.
- `waypoint-dwell` stops on each intermediate waypoint until `releaseDwell` or surge. A two-point path has no intermediate waypoint.
- `burst-step` stops at the entrance of each odd-numbered segment until `burstRelease` or surge.
- `self-gate` translates only while `phaseOpen` is true, or while surge is applied.
- `signal-reverse` faces backward while `reverseLane` is true. Reaching the forward end is terminal.

## Cue list

| Cue | Phase | Who |
| --- | --- | --- |
| `briar-windup` | windup | Briar Call |
| `thorn-windup` | windup | Thorn Net |
| `ash-windup` | windup | Ash Burst |
| `kin-windup` | windup | Kin Banner |
| `heckle-windup` | windup | Quill Heckle |
| `static-windup` | windup | Spire Static |
| `rewind-omen` | windup | Segment Rewind |
| `banner-windup` | windup | Banner Directive |
| `hex-windup` | windup | Channeled Hex, before the channel |
| `hex-channel` | channel | Channeled Hex, while channeling |

`readTelegraph` returns those cue fields only. It does not encode potency.
