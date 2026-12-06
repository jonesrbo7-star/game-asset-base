"""Balance projection derived from a loaded config. Do not hand-edit the output."""

from __future__ import annotations

import json
from pathlib import Path

from numbers.balance import (
    default_config_path,
    hits_to_fail,
    load_config,
    minimum_time_to_defeat_ms,
    projectile_hits_to_clear,
    score_for_destroy,
    shield_after_wave_advance,
    shot_damage,
    shots_to_clear_target,
    shots_to_clear_wave,
    spawn_count,
    target_max_hp,
    time_to_last_shot_ms,
    validate_config,
    weapon,
)

SIMULATION_JSON_NAME = "waves.json"
ASSUMPTIONS_NAME = "ASSUMPTIONS.md"


def project_balance(config: dict) -> dict:
    """Project waves, clear times, score, and shield budget from ``config``."""
    validate_config(config)
    primary = weapon(config, "primary")
    secondary = weapon(config, "secondary")
    victory_wave = config["waves"]["victoryWave"]
    entering = config["shield"]["initial"]
    cumulative = 0
    rows = []
    for wave in range(config["simulation"]["waveMin"], config["simulation"]["waveMax"] + 1):
        spawn = spawn_count(wave, config)
        hp = target_max_hp(wave, config)
        score = spawn * score_for_destroy(wave, config)
        cumulative += score
        hits_target = projectile_hits_to_clear(hp, primary["damagePerProjectile"])
        after = None
        if wave < victory_wave:
            after = shield_after_wave_advance(entering, config)
        rows.append(
            {
                "wave": wave,
                "spawnCount": spawn,
                "hpPerTarget": hp,
                "totalHpPool": spawn * hp,
                "hitsToClearTarget": hits_target,
                "hitsToClearWave": spawn * hits_target,
                "scoreIfAllDestroyed": score,
                "cumulativeScoreIfAllDestroyed": cumulative,
                "shieldBudget": entering,
                "hitsToFail": hits_to_fail(entering, config),
                "shieldAfterClearUntouched": after,
                "primary": _weapon_block(wave, hp, primary, config),
                "secondary": _weapon_block(wave, hp, secondary, config),
            }
        )
        if after is not None:
            entering = after
    return {
        "configPath": _config_display_path(),
        "timeFormula": "(shotsToClearWave - 1) * fireIntervalMs, first shot at t = 0",
        "hitModel": (
            "each shot applies all of its projectiles to one target; "
            "damage past 0 does not spill to the next target"
        ),
        "shieldBudget": _shield_block(config),
        "waves": rows,
    }


def projection_to_json(projection: dict) -> str:
    """Stable JSON text for a projection, including a trailing newline."""
    return json.dumps(projection, indent=2, sort_keys=True) + "\n"


def render_assumptions(config: dict, projection: dict) -> str:
    """Short note describing how the projection was derived. Numbers come from config."""
    validate_config(config)
    primary = weapon(config, "primary")
    secondary = weapon(config, "secondary")
    shield = config["shield"]
    waves = config["waves"]
    first = projection["waves"][0]
    last = projection["waves"][-1]
    lines = [
        "# Balance projection assumptions",
        "",
        "Generated from `{path}` by `python3 -m numbers.regenerate`.",
        "Do not hand-edit. Regenerate after any config change.",
        "",
        "## What a shot means",
        "",
        "A valid hit is one projectile that connects. It deals that weapon's damagePerProjectile.",
        "A primary shot fires {p_shots}, each dealing {p_damage} damage,",
        "on a {p_trajectory} trajectory, every {p_interval} ms.",
        "When the primary projectile count is 1, one primary shot is one valid hit of {p_damage} damage.",
        "A secondary shot fires {s_shots}, each dealing {s_damage} damage,",
        "on a {s_trajectory} trajectory (spread angle {s_angle} degrees), every {s_interval} ms.",
        "Secondary is numeric configuration only. This module does not render it or test collision.",
        "",
        "Hits to clear one target use ceil(hp / damagePerProjectile) for the primary weapon.",
        "Hits to clear a wave are that number times the spawn count, because each target",
        "is reduced to 0 on its own.",
        "Shots bundle every projectile in the shot onto the aimed target.",
        "Shot damage is damagePerProjectile times projectileCount.",
        "Shots to clear one target are ceil(hp / shotDamage).",
        "Shots to clear a wave are the spawn count times the shots for one target.",
        "The clock starts at the first shot (t = 0) and does not add projectile travel.",
        "Each later shot waits fireIntervalMs. Time-to-clear is the time of the last shot:",
        "(shotsToClearWave - 1) times fireIntervalMs.",
        "The gap between targets is the same fire interval. There is no extra retarget delay.",
        "A spread that hits several targets in a real game is outside this projection;",
        "every projectile in a shot is assumed to strike the one aimed target.",
        "",
        "The primary timing band is nominal {nominal} ms plus or minus {tolerance} ms.",
        "The shipped primary interval is {p_interval} ms, which sits inside that band.",
        "",
        "## Score, shield, and the end of a run",
        "",
        "Destroying one target adds `destroyMultiplier * currentWave`",
        "({multiplier} * W). A target that leaves without being destroyed adds no score",
        "and still counts toward the wave quota.",
        "The first wave spawns `firstWaveSpawnCount` targets ({first_spawn}).",
        "Each later wave spawns `spawnCountBase + wave * spawnCountPerWave`",
        "({base} + W * {per}).",
        "Target HP is `hpBase + floor(wave / hpWaveDivisor)`",
        "({hp_base} + floor(W / {divisor})).",
        "One valid hit reduces HP by the projectile damage. At the shipped primary damage,",
        "that is {p_damage} per hit. The target is destroyed at 0.",
        "",
        "A new run sets score to {initial_score}, wave to {initial_wave}, and shield to {initial_shield}.",
        "Restart sets those same fields and clears invincibility and per-wave counts.",
        "Shield never exceeds {shield_max}. Entering the next wave sets shield to",
        "`min(max, current + recoverOnWaveAdvance)` (recover {recover}).",
        "Declaring victory does not enter another wave, so it does not recover shield.",
        "An accepted hit on the player or the protected object removes {loss} shield,",
        "then starts invincibility for {inv} ms.",
        "The window is half-open: times from the hit up to, but not including, the end.",
        "Hits inside the window do not remove shield and do not extend the window.",
        "Shield at {defeat_at} is defeat. Score and wave stay at the values they had.",
        "Hits to fail equal the number of accepted hits that reach that floor.",
        "From max shield, untouched, that is {hits_from_max} hits.",
        "The earliest defeat, with the first hit at t = 0 and later hits the instant",
        "invincibility ends, is {defeat_ms} ms.",
        "The per-wave shield budget is the shield an untouched run has when the wave starts.",
        "Recovery cannot raise shield above the max, and the sealed rules do not define",
        "an incoming-target attack rate, so hits-to-fail is not turned into an enemy DPS time.",
        "",
        "Victory is only when every required target on wave {victory_wave} is destroyed",
        "and shield is at least {victory_min}.",
        "Letting a required target leave on that wave is not victory.",
        "Waves after {victory_wave} stay optional. Enabling them does not replace this check:",
        "destroying every required target on the victory wave records victory and does not advance.",
        "The projection table stops at the required playable range ({wave_min} through {wave_max}).",
        "The same formulas still answer for a later wave index if a caller asks.",
        "",
        "## Worked examples from this config",
        "",
        "Wave {w1}: spawn {w1_spawn}, HP per target {w1_hp}, total HP {w1_pool},",
        "hits to clear one target {w1_hits_one}, hits to clear the wave {w1_hits_wave},",
        "primary time-to-clear {w1_primary_ms} ms, secondary time-to-clear {w1_secondary_ms} ms,",
        "score if all are destroyed {w1_score}, shield budget {w1_shield}, hits to fail {w1_fail}.",
        "Wave {w_last}: spawn {wl_spawn}, HP per target {wl_hp}, total HP {wl_pool},",
        "cumulative score if every target so far was destroyed {wl_cum},",
        "primary time-to-clear {wl_primary_ms} ms, secondary time-to-clear {wl_secondary_ms} ms,",
        "shield budget {wl_shield}, hits to fail {wl_fail}.",
        "Clearing this wave by destruction with shield still at least {victory_min} is victory,",
        "so the untouched shield is not increased by a wave-advance recovery.",
        "",
        "## Out of scope",
        "",
        "Collision, physics, hitboxes, rendering, camera, audio, UI, level layout,",
        "and spawn timing are not part of this module.",
        "Callers register each destroyed or departed target once against the required count.",
        "",
    ]
    text = "\n".join(lines).format(
        path=_config_display_path(),
        p_shots=_counted(primary["projectileCount"], "projectile", "projectiles"),
        p_damage=primary["damagePerProjectile"],
        p_trajectory=primary["trajectory"],
        p_interval=primary["fireIntervalMs"],
        s_shots=_counted(secondary["projectileCount"], "projectile", "projectiles"),
        s_damage=secondary["damagePerProjectile"],
        s_trajectory=secondary["trajectory"],
        s_angle=secondary["spreadAngleDegrees"],
        s_interval=secondary["fireIntervalMs"],
        nominal=primary["nominalFireIntervalMs"],
        tolerance=primary["fireIntervalToleranceMs"],
        multiplier=config["score"]["destroyMultiplier"],
        first_spawn=waves["firstWaveSpawnCount"],
        base=waves["spawnCountBase"],
        per=waves["spawnCountPerWave"],
        hp_base=config["incomingTarget"]["hpBase"],
        divisor=config["incomingTarget"]["hpWaveDivisor"],
        initial_score=config["run"]["initialScore"],
        initial_wave=config["run"]["initialWave"],
        initial_shield=shield["initial"],
        shield_max=shield["max"],
        recover=shield["recoverOnWaveAdvance"],
        loss=shield["lossPerValidHit"],
        inv=config["invincibility"]["durationMs"],
        defeat_at=shield["defeatAt"],
        hits_from_max=hits_to_fail(shield["max"], config),
        defeat_ms=minimum_time_to_defeat_ms(shield["max"], config),
        victory_wave=waves["victoryWave"],
        victory_min=shield["victoryMinimum"],
        wave_min=config["simulation"]["waveMin"],
        wave_max=config["simulation"]["waveMax"],
        w1=first["wave"],
        w1_spawn=first["spawnCount"],
        w1_hp=first["hpPerTarget"],
        w1_pool=first["totalHpPool"],
        w1_hits_one=first["hitsToClearTarget"],
        w1_hits_wave=first["hitsToClearWave"],
        w1_primary_ms=first["primary"]["timeToClearWaveMs"],
        w1_secondary_ms=first["secondary"]["timeToClearWaveMs"],
        w1_score=first["scoreIfAllDestroyed"],
        w1_shield=first["shieldBudget"],
        w1_fail=first["hitsToFail"],
        w_last=last["wave"],
        wl_spawn=last["spawnCount"],
        wl_hp=last["hpPerTarget"],
        wl_pool=last["totalHpPool"],
        wl_cum=last["cumulativeScoreIfAllDestroyed"],
        wl_primary_ms=last["primary"]["timeToClearWaveMs"],
        wl_secondary_ms=last["secondary"]["timeToClearWaveMs"],
        wl_shield=last["shieldBudget"],
        wl_fail=last["hitsToFail"],
    )
    return text


def _weapon_block(wave: int, hp: int, weapon_cfg: dict, config: dict) -> dict:
    shots_target = shots_to_clear_target(hp, weapon_cfg)
    shots_wave = shots_to_clear_wave(wave, weapon_cfg, config)
    interval = weapon_cfg["fireIntervalMs"]
    return {
        "damagePerProjectile": weapon_cfg["damagePerProjectile"],
        "projectileCount": weapon_cfg["projectileCount"],
        "shotDamage": shot_damage(weapon_cfg),
        "fireIntervalMs": interval,
        "trajectory": weapon_cfg["trajectory"],
        "shotsToClearTarget": shots_target,
        "shotsToClearWave": shots_wave,
        "timeToClearTargetMs": time_to_last_shot_ms(shots_target, interval),
        "timeToClearWaveMs": time_to_last_shot_ms(shots_wave, interval),
    }


def _shield_block(config: dict) -> dict:
    shield = config["shield"]
    maximum = shield["max"]
    initial = shield["initial"]
    rows = []
    current = shield["defeatAt"] + 1
    while current <= maximum:
        after = shield_after_wave_advance(current, config)
        rows.append(
            {
                "shieldBefore": current,
                "hitsToFail": hits_to_fail(current, config),
                "shieldAfterAdvance": after,
                "hitsToFailAfterAdvance": hits_to_fail(after, config),
            }
        )
        current += 1
    return {
        "initialShield": initial,
        "shieldMax": maximum,
        "hitsToFailFromInitial": hits_to_fail(initial, config),
        "hitsToFailFromMax": hits_to_fail(maximum, config),
        "invincibilityDurationMs": config["invincibility"]["durationMs"],
        "minimumTimeToDefeatFromInitialShieldMs": minimum_time_to_defeat_ms(initial, config),
        "minimumTimeToDefeatFromMaxShieldMs": minimum_time_to_defeat_ms(maximum, config),
        "recoveryByShield": rows,
    }


def simulation_dir() -> Path:
    """Directory that holds the generated projection."""
    return Path(__file__).resolve().parent / "simulation"


def write_simulation(directory: Path | None = None, config: dict | None = None) -> tuple[Path, Path]:
    """Regenerate projection JSON and the assumptions note. Returns both paths."""
    target = simulation_dir() if directory is None else Path(directory)
    loaded = load_config() if config is None else config
    projection = project_balance(loaded)
    target.mkdir(parents=True, exist_ok=True)
    json_path = target / SIMULATION_JSON_NAME
    note_path = target / ASSUMPTIONS_NAME
    json_path.write_text(projection_to_json(projection), encoding="utf-8")
    note_path.write_text(render_assumptions(loaded, projection), encoding="utf-8")
    return json_path, note_path


def _counted(count: int, singular: str, plural: str) -> str:
    noun = singular if count == 1 else plural
    return f"{count} {noun}"


def _config_display_path() -> str:
    path = default_config_path()
    root = path.parents[2]
    return path.relative_to(root).as_posix()
