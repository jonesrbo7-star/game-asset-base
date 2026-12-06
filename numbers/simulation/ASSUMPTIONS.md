# Balance projection assumptions

Generated from `numbers/config/balance.json` by `python3 -m numbers.regenerate`.
Do not hand-edit. Regenerate after any config change.

## What a shot means

A valid hit is one projectile that connects. It deals that weapon's damagePerProjectile.
A primary shot fires 1 projectile, each dealing 1 damage,
on a linear trajectory, every 120 ms.
When the primary projectile count is 1, one primary shot is one valid hit of 1 damage.
A secondary shot fires 3 projectiles, each dealing 1 damage,
on a spread trajectory (spread angle 30 degrees), every 280 ms.
Secondary is numeric configuration only. This module does not render it or test collision.

Hits to clear one target use ceil(hp / damagePerProjectile) for the primary weapon.
Hits to clear a wave are that number times the spawn count, because each target
is reduced to 0 on its own.
Shots bundle every projectile in the shot onto the aimed target.
Shot damage is damagePerProjectile times projectileCount.
Shots to clear one target are ceil(hp / shotDamage).
Shots to clear a wave are the spawn count times the shots for one target.
The clock starts at the first shot (t = 0) and does not add projectile travel.
Each later shot waits fireIntervalMs. Time-to-clear is the time of the last shot:
(shotsToClearWave - 1) times fireIntervalMs.
The gap between targets is the same fire interval. There is no extra retarget delay.
A spread that hits several targets in a real game is outside this projection;
every projectile in a shot is assumed to strike the one aimed target.

The primary timing band is nominal 120 ms plus or minus 20 ms.
The shipped primary interval is 120 ms, which sits inside that band.

## Score, shield, and the end of a run

Destroying one target adds `destroyMultiplier * currentWave`
(25 * W). A target that leaves without being destroyed adds no score
and still counts toward the wave quota.
The first wave spawns `firstWaveSpawnCount` targets (7).
Each later wave spawns `spawnCountBase + wave * spawnCountPerWave`
(5 + W * 2).
Target HP is `hpBase + floor(wave / hpWaveDivisor)`
(2 + floor(W / 3)).
One valid hit reduces HP by the projectile damage. At the shipped primary damage,
that is 1 per hit. The target is destroyed at 0.

A new run sets score to 0, wave to 1, and shield to 5.
Restart sets those same fields and clears invincibility and per-wave counts.
Shield never exceeds 5. Entering the next wave sets shield to
`min(max, current + recoverOnWaveAdvance)` (recover 1).
Declaring victory does not enter another wave, so it does not recover shield.
An accepted hit on the player or the protected object removes 1 shield,
then starts invincibility for 800 ms.
The window is half-open: times from the hit up to, but not including, the end.
Hits inside the window do not remove shield and do not extend the window.
Shield at 0 is defeat. Score and wave stay at the values they had.
Hits to fail equal the number of accepted hits that reach that floor.
From max shield, untouched, that is 5 hits.
The earliest defeat, with the first hit at t = 0 and later hits the instant
invincibility ends, is 3200 ms.
The per-wave shield budget is the shield an untouched run has when the wave starts.
Recovery cannot raise shield above the max, and the sealed rules do not define
an incoming-target attack rate, so hits-to-fail is not turned into an enemy DPS time.

Victory is only when every required target on wave 10 is destroyed
and shield is at least 1.
Letting a required target leave on that wave is not victory.
Waves after 10 stay optional. Enabling them does not replace this check:
destroying every required target on the victory wave records victory and does not advance.
The projection table stops at the required playable range (1 through 10).
The same formulas still answer for a later wave index if a caller asks.

## Worked examples from this config

Wave 1: spawn 7, HP per target 2, total HP 14,
hits to clear one target 2, hits to clear the wave 14,
primary time-to-clear 1560 ms, secondary time-to-clear 1680 ms,
score if all are destroyed 175, shield budget 5, hits to fail 5.
Wave 10: spawn 25, HP per target 5, total HP 125,
cumulative score if every target so far was destroyed 26125,
primary time-to-clear 14880 ms, secondary time-to-clear 13720 ms,
shield budget 5, hits to fail 5.
Clearing this wave by destruction with shield still at least 1 is victory,
so the untouched shield is not increased by a wave-advance recovery.

## Out of scope

Collision, physics, hitboxes, rendering, camera, audio, UI, level layout,
and spawn timing are not part of this module.
Callers register each destroyed or departed target once against the required count.
