# Numeric balance

Self-contained score, wave, HP, shield, and weapon numbers for the 2D side-scrolling shooter. The repository root otherwise holds asset-catalog directories (`templates/`, `index/`, `licenses/`, `dedup/`) and has no existing numeric module, so this delivery lives in `numbers/`.

Logic reads `numbers/config/balance.json`. Sealed constants are not hardcoded in the Python sources. Collision, physics, hitboxes, rendering, camera, audio, UI, level layout, and spawn timing are out of scope.

Run the commands below from the repository root. The module uses the Python 3 standard library only. This package is also named `numbers`, which is a standard-library module, so the repository root has to stay at the front of the import path.

## Tests

```bash
python3 -m unittest discover -s numbers/tests -t . -v
```

## Regenerate the projection

```bash
python3 -m numbers.regenerate
```

That rewrites `numbers/simulation/waves.json` and `numbers/simulation/ASSUMPTIONS.md` from the config. Do not hand-edit those two files.

## Layout

| Path | Role |
| --- | --- |
| `numbers/config/balance.json` | Every tunable |
| `numbers/balance.py` | Formulas and run state |
| `numbers/project.py` | Projection and assumptions text |
| `numbers/regenerate.py` | Writes the simulation files |
| `numbers/__init__.py` | Public exports |
| `numbers/tests/test_balance.py` | Sealed formulas, edges, and config loading |
| `numbers/simulation/waves.json` | Generated projection for the required waves |
| `numbers/simulation/ASSUMPTIONS.md` | Generated note on how the projection is counted |

## Rules encoded by the config

Shipped values below are the sealed rules. The functions read the keys, not these literals.

- Destroying one target adds `score.destroyMultiplier` times the current wave.
- Wave `waves.firstWave` spawns `waves.firstWaveSpawnCount` targets. Each later wave spawns `waves.spawnCountBase + wave * waves.spawnCountPerWave`.
- Target HP is `incomingTarget.hpBase + floor(wave / incomingTarget.hpWaveDivisor)`. A projectile hit subtracts that weapon's `damagePerProjectile`. HP at 0 is destroyed.
- `RunState.start` and `RunState.restart` set score to `run.initialScore`, wave to `run.initialWave`, and shield to `shield.initial`.
- Shield cannot rise above `shield.max`. Entering the next wave sets shield to `min(shield.max, current + shield.recoverOnWaveAdvance)`. Victory does not enter another wave, so it does not recover shield.
- An accepted hit on the player or the protected object subtracts `shield.lossPerValidHit`, then starts invincibility for `invincibility.durationMs`. The window is half-open: later hits with `time_ms < invincible_until_ms` do not remove shield and do not extend the window.
- Victory: every required target on `waves.victoryWave` is destroyed and shield is at least `shield.victoryMinimum`. The required playable range is `waves.requiredPlayableMin` through `waves.requiredPlayableMax`.
- Defeat: shield reaches `shield.defeatAt`. Score and wave stay as they were. Restart is the way back to the initial score, wave, and shield.
- `waves.optionalWavesBeyondVictory` does not replace the victory check. A full destroy of the victory wave is victory and does not advance.
- Primary weapon: `weapons.primary.projectileCount` projectiles, trajectory `weapons.primary.trajectory`, one shot per `weapons.primary.fireIntervalMs`. That interval must sit in `weapons.primary.nominalFireIntervalMs` ± `weapons.primary.fireIntervalToleranceMs`.
- Secondary weapon: numeric fields only (`weapons.secondary.damagePerProjectile`, `weapons.secondary.fireIntervalMs`, `weapons.secondary.projectileCount`, `weapons.secondary.spreadAngleDegrees`, `weapons.secondary.trajectory`). It must differ from the primary in projectile count or trajectory. This module does not fire, draw, or collide it.

Shipped sealed values in the config: multiplier 25, first wave spawns 7, later waves `5 + W * 2`, HP `2 + floor(W / 3)`, score 0, wave 1, shield 5, shield max 5, recover 1, loss per hit 1, defeat at 0, victory minimum 1, invincibility 800 ms, primary damage 1, primary projectile count 1, linear trajectory, primary interval 120 ms with a 20 ms tolerance, required waves 1 through 10, victory on wave 10. Secondary numbers are module defaults in the same file (3 spread projectiles, 280 ms, 30 degrees, 1 damage each).

## Public exports

| Name | What it does |
| --- | --- |
| `load_config` | Load and validate a config file. Default path is the shipped file. Returns a new dict each call. |
| `default_config_path` | Path to `numbers/config/balance.json`. |
| `validate_config` | Raise `BalanceConfigError` when the closed schema or a relation between keys fails. |
| `spawn_count` | Required targets for a wave. |
| `target_max_hp` | Max HP of one incoming target on a wave. |
| `total_hp_pool` | `spawn_count` times `target_max_hp`. |
| `score_for_destroy` | Points for destroying one target on a wave. |
| `apply_target_damage` | HP after one hit. Stops at 0. |
| `projectile_hits_to_clear` | `ceil(hp / damagePerProjectile)`. |
| `shot_damage` | `damagePerProjectile * projectileCount`. |
| `shots_to_clear_target` | Shots to destroy one target if the whole shot hits it. |
| `shots_to_clear_wave` | Spawn count times `shots_to_clear_target`. |
| `time_to_last_shot_ms` | Time of the last shot. First shot is at 0. Zero shots take 0 ms. |
| `shield_after_wave_advance` | Shield after entering the next wave. |
| `hits_to_fail` | Accepted shield hits needed to reach `shield.defeatAt`. |
| `minimum_time_to_defeat_ms` | Earliest defeating hit if the first hit is at t = 0 and the run is not already invincible. |
| `weapon` | Copy of the `primary` or `secondary` block. |
| `primary_fire_interval_within_tolerance` | Whether an interval is inside the primary nominal ± tolerance band. |
| `weapons_are_distinguishable` | Secondary differs in projectile count or trajectory. |
| `project_balance` | Projection dict for the configured wave range. |
| `projection_to_json` | Stable JSON text for a projection, with a trailing newline. |
| `render_assumptions` | Assumptions note for a projection. Numbers are filled from config. |
| `simulation_dir` | `numbers/simulation`. |
| `write_simulation` | Write `waves.json` and `ASSUMPTIONS.md`. |
| `RunState` | One run: score, wave, shield, invincibility, victory, and defeat. |
| `IncomingTarget` | HP of one target. No position. |
| `ResolutionResult` | Result of `RunState.destroy_target` or `RunState.target_left`. |
| `ShieldHitResult` | Result of `RunState.apply_shield_hit`. |
| `TargetHitResult` | Result of `RunState.hit_target`. |
| `BalanceConfigError` | Invalid config. |
| `QuotaExceeded` | More resolutions than the wave's required spawn count. |
| `OUTCOME_PLAYING` | Outcome string while the run is in progress. |
| `OUTCOME_VICTORY` | Outcome string after the victory check passes. |
| `OUTCOME_DEFEAT` | Outcome string after shield reaches the defeat floor. |

## `RunState`

Construct with `RunState.start`. The caller's config dict is copied. `RunState.restart` restores the initial score, wave, shield, clock, invincibility, and per-wave counts from that copy.

| Attribute | Meaning |
| --- | --- |
| `RunState.config` | Isolated config copy. |
| `RunState.score` | Current score. |
| `RunState.wave` | Current wave. |
| `RunState.shield` | Current shield. |
| `RunState.time_ms` | Run clock in milliseconds. Moves only when `RunState.advance_time` is called. |
| `RunState.invincible_until_ms` | Invincible while `time_ms` is strictly below this. 0 at start. |
| `RunState.destroyed_this_wave` | Destroys recorded on the current wave. |
| `RunState.left_this_wave` | Departures recorded on the current wave. |
| `RunState.outcome` | `OUTCOME_PLAYING`, `OUTCOME_VICTORY`, or `OUTCOME_DEFEAT`. |

| Member | Meaning |
| --- | --- |
| `RunState.start` | New run at the configured initial score, wave, and shield. |
| `RunState.restart` | Same reset on an existing run. |
| `RunState.advance_time` | Add milliseconds to the clock. Does not change score, wave, or shield. |
| `RunState.required_spawn` | Targets still required for the current wave's quota. |
| `RunState.is_invincible` | Clock is inside the invincibility window. |
| `RunState.is_playing` | Outcome is playing. |
| `RunState.is_victory` | Outcome is victory. |
| `RunState.is_defeat` | Outcome is defeat. |
| `RunState.wave_resolved` | Quota is met and the run is still playing (victory wave ended without victory). |
| `RunState.apply_shield_hit` | One hit on the player or the protected object. Same numbers either way. |
| `RunState.destroy_target` | One destroy: add score, then maybe advance or win. |
| `RunState.target_left` | One departure: no score, still counts toward the quota. |
| `RunState.hit_target` | Apply damage to an `IncomingTarget`. A killing blow records a destroy. |

`RunState.hit_target` expects `damagePerProjectile` once per connecting projectile. A shot's combined damage matches that only when every projectile in the shot hits that target.

## `IncomingTarget`

| Member | Meaning |
| --- | --- |
| `IncomingTarget.spawn` | Full HP for a wave. |
| `IncomingTarget.apply_hit` | Subtract damage. Returns whether this hit destroyed it. |
| `IncomingTarget.wave` | Wave the target was spawned for. |
| `IncomingTarget.max_hp` | HP at spawn. |
| `IncomingTarget.hp` | Remaining HP. |

## Result fields

`ResolutionResult.accepted`, `ResolutionResult.score_delta`, `ResolutionResult.score`, `ResolutionResult.shield`, `ResolutionResult.wave_before`, `ResolutionResult.wave_after`, `ResolutionResult.wave_advanced`, `ResolutionResult.outcome`.

`ShieldHitResult.accepted`, `ShieldHitResult.ignored_as_invincible`, `ShieldHitResult.shield_before`, `ShieldHitResult.shield_after`, `ShieldHitResult.invincible_until_ms`, `ShieldHitResult.score`, `ShieldHitResult.wave`, `ShieldHitResult.outcome`.

`TargetHitResult.accepted`, `TargetHitResult.destroyed`, `TargetHitResult.target_hp`, `TargetHitResult.score_delta`, `TargetHitResult.score`, `TargetHitResult.shield`, `TargetHitResult.wave_before`, `TargetHitResult.wave_after`, `TargetHitResult.wave_advanced`, `TargetHitResult.outcome`.

## Config keys

| Key | Role |
| --- | --- |
| `score.destroyMultiplier` | Points per destroy equal this times the current wave. |
| `waves.firstWave` | Wave index that uses the fixed spawn count. |
| `waves.victoryWave` | Wave whose full destroy can end the run in victory. |
| `waves.requiredPlayableMin` | First required wave. Must equal `waves.firstWave`. |
| `waves.requiredPlayableMax` | Last required wave. Must equal `waves.victoryWave`. |
| `waves.firstWaveSpawnCount` | Targets spawned on the first wave. |
| `waves.spawnCountBase` | Base term of the later-wave spawn formula. |
| `waves.spawnCountPerWave` | Per-wave term of the later-wave spawn formula. |
| `waves.optionalWavesBeyondVictory` | When true, a victory wave that was not fully destroyed may continue. A full destroy still victories. |
| `incomingTarget.hpBase` | Base incoming-target HP. |
| `incomingTarget.hpWaveDivisor` | Divisor inside `floor(wave / divisor)`. |
| `shield.initial` | Shield at start and restart. |
| `shield.max` | Shield cap. |
| `shield.recoverOnWaveAdvance` | Added when entering the next wave, then capped. |
| `shield.lossPerValidHit` | Removed by one accepted shield hit. |
| `shield.defeatAt` | Shield at or below this value is defeat. |
| `shield.victoryMinimum` | Shield required, with a full destroy, for victory. |
| `invincibility.durationMs` | Invincibility length after an accepted shield hit. |
| `run.initialScore` | Score at start and restart. |
| `run.initialWave` | Wave at start and restart. Must equal `waves.firstWave`. |
| `weapons.primary.damagePerProjectile` | Damage of one primary projectile. |
| `weapons.primary.projectileCount` | Primary projectiles per shot. |
| `weapons.primary.trajectory` | Primary trajectory id. Shipped value `linear`. |
| `weapons.primary.fireIntervalMs` | Primary milliseconds between shots. |
| `weapons.primary.nominalFireIntervalMs` | Center of the allowed primary interval band. |
| `weapons.primary.fireIntervalToleranceMs` | Half-width of that band. |
| `weapons.secondary.damagePerProjectile` | Damage of one secondary projectile. |
| `weapons.secondary.projectileCount` | Secondary projectiles per shot. |
| `weapons.secondary.trajectory` | Secondary trajectory id. Shipped value `spread`. |
| `weapons.secondary.fireIntervalMs` | Secondary milliseconds between shots. |
| `weapons.secondary.spreadAngleDegrees` | Numeric spread angle. Not rendered. |
| `simulation.waveMin` | First wave row in the projection. Must match the required minimum. |
| `simulation.waveMax` | Last wave row in the projection. Must match the required maximum. |

## Projection fields

`numbers/simulation/waves.json` is one object:

- `configPath`, `timeFormula`, `hitModel`: how to read the rows.
- `shieldBudget`: initial and max shield, hits to fail, invincibility, earliest defeat time, and `recoveryByShield` (shield before an advance, hits to fail, shield after the advance).
- `waves`: one row per required wave.

Each wave row includes `wave`, `spawnCount`, `hpPerTarget`, `totalHpPool`, `hitsToClearTarget`, `hitsToClearWave`, `scoreIfAllDestroyed`, `cumulativeScoreIfAllDestroyed`, `shieldBudget`, `hitsToFail`, and `shieldAfterClearUntouched` (`null` on the victory wave, because victory does not advance). `primary` and `secondary` each include shot damage, shots to clear one target, shots to clear the wave, and time-to-clear in milliseconds.

`shieldBudget` on a row is the shield an untouched run has when that wave starts. Recovery cannot exceed `shield.max`. Hits to fail is how many accepted hits from that shield reach defeat. The sealed rules do not define an incoming attack rate, so this is not an enemy time-to-kill.

The counting rules are written out in `numbers/simulation/ASSUMPTIONS.md`.
