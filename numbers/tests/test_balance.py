"""Locks the sealed numeric rules and the config-driven edges around them."""

from __future__ import annotations

import copy
import dataclasses
import json
import math
import re
import tempfile
import unittest
from pathlib import Path

import numbers
from numbers.balance import (
    OUTCOME_DEFEAT,
    OUTCOME_PLAYING,
    OUTCOME_VICTORY,
    BalanceConfigError,
    IncomingTarget,
    QuotaExceeded,
    ResolutionResult,
    RunState,
    ShieldHitResult,
    TargetHitResult,
    apply_target_damage,
    default_config_path,
    hits_to_fail,
    load_config,
    minimum_time_to_defeat_ms,
    primary_fire_interval_within_tolerance,
    score_for_destroy,
    shield_after_wave_advance,
    shot_damage,
    shots_to_clear_target,
    shots_to_clear_wave,
    spawn_count,
    target_max_hp,
    time_to_last_shot_ms,
    total_hp_pool,
    validate_config,
    weapon,
    weapons_are_distinguishable,
)
from numbers.project import (
    ASSUMPTIONS_NAME,
    SIMULATION_JSON_NAME,
    project_balance,
    projection_to_json,
    render_assumptions,
    simulation_dir,
    write_simulation,
)

ROOT = Path(__file__).resolve().parents[2]
SOURCE_FILES = (
    ROOT / "numbers" / "balance.py",
    ROOT / "numbers" / "project.py",
    ROOT / "numbers" / "regenerate.py",
    ROOT / "numbers" / "__init__.py",
)
SEALED_LITERALS = (
    re.compile(r"\b25\b"),
    re.compile(r"\b800\b"),
    re.compile(r"\b120\b"),
    re.compile(r"\b280\b"),
    re.compile(r"0\.80"),
    re.compile(r"0\.8"),
    re.compile(r"0\.12"),
)


def sealed_spawn(wave: int) -> int:
    if wave == 1:
        return 7
    return 5 + wave * 2


def sealed_hp(wave: int) -> int:
    return 2 + wave // 3


def clear_current_wave(state: RunState, mode: str = "destroy"):
    result = None
    for _ in range(state.required_spawn):
        if mode == "destroy":
            result = state.destroy_target()
        elif mode == "leave":
            result = state.target_left()
        else:
            raise AssertionError(mode)
        if not result.accepted:
            raise AssertionError("wave clear was not accepted")
    return result


def advance_to_wave(state: RunState, wave: int) -> None:
    while state.wave < wave:
        if not state.is_playing:
            raise AssertionError("run ended before the requested wave")
        clear_current_wave(state)


def accept_shield_hits(state: RunState, count: int):
    duration = state.config["invincibility"]["durationMs"]
    result = None
    for index in range(count):
        result = state.apply_shield_hit()
        if not result.accepted:
            raise AssertionError("expected an accepted shield hit")
        if index + 1 < count and state.is_playing:
            state.advance_time(duration)
    return result


def leaf_paths(value, prefix: str = ""):
    if isinstance(value, dict):
        for key, child in value.items():
            path = f"{prefix}.{key}" if prefix else key
            yield from leaf_paths(child, path)
    else:
        yield prefix


class BalanceTests(unittest.TestCase):
    def test_shipped_config_matches_sealed_rules(self) -> None:
        cfg = load_config()
        self.assertEqual(cfg["score"]["destroyMultiplier"], 25)
        self.assertEqual(cfg["waves"]["firstWave"], 1)
        self.assertEqual(cfg["waves"]["victoryWave"], 10)
        self.assertEqual(cfg["waves"]["requiredPlayableMin"], 1)
        self.assertEqual(cfg["waves"]["requiredPlayableMax"], 10)
        self.assertEqual(cfg["waves"]["firstWaveSpawnCount"], 7)
        self.assertEqual(cfg["waves"]["spawnCountBase"], 5)
        self.assertEqual(cfg["waves"]["spawnCountPerWave"], 2)
        self.assertFalse(cfg["waves"]["optionalWavesBeyondVictory"])
        self.assertEqual(cfg["incomingTarget"]["hpBase"], 2)
        self.assertEqual(cfg["incomingTarget"]["hpWaveDivisor"], 3)
        self.assertEqual(cfg["shield"]["initial"], 5)
        self.assertEqual(cfg["shield"]["max"], 5)
        self.assertEqual(cfg["shield"]["recoverOnWaveAdvance"], 1)
        self.assertEqual(cfg["shield"]["lossPerValidHit"], 1)
        self.assertEqual(cfg["shield"]["defeatAt"], 0)
        self.assertEqual(cfg["shield"]["victoryMinimum"], 1)
        self.assertEqual(cfg["invincibility"]["durationMs"], 800)
        self.assertEqual(cfg["run"]["initialScore"], 0)
        self.assertEqual(cfg["run"]["initialWave"], 1)
        primary = cfg["weapons"]["primary"]
        self.assertEqual(primary["damagePerProjectile"], 1)
        self.assertEqual(primary["projectileCount"], 1)
        self.assertEqual(primary["trajectory"], "linear")
        self.assertEqual(primary["fireIntervalMs"], 120)
        self.assertEqual(primary["nominalFireIntervalMs"], 120)
        self.assertEqual(primary["fireIntervalToleranceMs"], 20)
        secondary = cfg["weapons"]["secondary"]
        self.assertEqual(secondary["damagePerProjectile"], 1)
        self.assertEqual(secondary["projectileCount"], 3)
        self.assertEqual(secondary["trajectory"], "spread")
        self.assertEqual(secondary["fireIntervalMs"], 280)
        self.assertEqual(secondary["spreadAngleDegrees"], 30)
        self.assertTrue(weapons_are_distinguishable(cfg))
        self.assertNotEqual(primary["projectileCount"], secondary["projectileCount"])
        self.assertNotEqual(primary["trajectory"], secondary["trajectory"])
        self.assertTrue(primary_fire_interval_within_tolerance(100, cfg))
        self.assertTrue(primary_fire_interval_within_tolerance(120, cfg))
        self.assertTrue(primary_fire_interval_within_tolerance(140, cfg))
        self.assertFalse(primary_fire_interval_within_tolerance(99, cfg))
        self.assertFalse(primary_fire_interval_within_tolerance(141, cfg))

    def test_load_config_reads_the_file_and_isolates_callers(self) -> None:
        self.assertEqual(default_config_path().name, "balance.json")
        first = load_config()
        second = load_config(default_config_path())
        self.assertEqual(first, second)
        self.assertIsNot(first, second)
        first["score"]["destroyMultiplier"] = 4
        self.assertEqual(load_config()["score"]["destroyMultiplier"], 25)
        edited = load_config()
        edited["score"]["destroyMultiplier"] = 4
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "balance.json"
            path.write_text(json.dumps(edited), encoding="utf-8")
            loaded = load_config(path)
            self.assertEqual(score_for_destroy(3, loaded), 12)
            loaded["score"]["destroyMultiplier"] = 9
            self.assertEqual(load_config(path)["score"]["destroyMultiplier"], 4)
            path.write_text("[]", encoding="utf-8")
            with self.assertRaises(BalanceConfigError):
                load_config(path)

    def test_formulas_for_required_waves_and_later_indexes(self) -> None:
        cfg = load_config()
        for wave in range(1, 11):
            self.assertEqual(spawn_count(wave, cfg), sealed_spawn(wave))
            self.assertEqual(target_max_hp(wave, cfg), sealed_hp(wave))
            self.assertEqual(total_hp_pool(wave, cfg), sealed_spawn(wave) * sealed_hp(wave))
            self.assertEqual(score_for_destroy(wave, cfg), 25 * wave)
        self.assertEqual(spawn_count(11, cfg), 5 + 11 * 2)
        self.assertEqual(target_max_hp(11, cfg), 2 + 11 // 3)
        self.assertEqual(spawn_count(12, cfg), 5 + 12 * 2)
        self.assertEqual(target_max_hp(12, cfg), 2 + 12 // 3)
        self.assertEqual(sealed_hp(2), 2)
        self.assertEqual(sealed_hp(3), 3)
        self.assertEqual(sealed_hp(6), 4)
        self.assertEqual(sealed_hp(9), 5)
        self.assertEqual(sealed_hp(10), 5)

    def test_wave_1_spawn_is_not_the_later_wave_formula(self) -> None:
        cfg = load_config()
        cfg["waves"]["firstWaveSpawnCount"] = 4
        cfg["waves"]["spawnCountBase"] = 100
        cfg["waves"]["spawnCountPerWave"] = 0
        self.assertEqual(spawn_count(1, cfg), 4)
        self.assertEqual(spawn_count(2, cfg), 100)

    def test_hp_and_score_follow_config(self) -> None:
        cfg = load_config()
        cfg["incomingTarget"]["hpBase"] = 10
        cfg["incomingTarget"]["hpWaveDivisor"] = 4
        self.assertEqual(target_max_hp(3, cfg), 10)
        self.assertEqual(target_max_hp(4, cfg), 11)
        cfg["score"]["destroyMultiplier"] = 3
        self.assertEqual(score_for_destroy(4, cfg), 12)

    def test_damage_stops_at_zero_and_uses_the_passed_amount(self) -> None:
        self.assertEqual(apply_target_damage(2, 1), 1)
        self.assertEqual(apply_target_damage(1, 1), 0)
        self.assertEqual(apply_target_damage(0, 1), 0)
        self.assertEqual(apply_target_damage(2, 5), 0)
        with self.assertRaises(ValueError):
            apply_target_damage(2, 0)
        with self.assertRaises(TypeError):
            spawn_count(True, load_config())
        with self.assertRaises(ValueError):
            spawn_count(0, load_config())

    def test_shield_formula_caps_and_counts_hits_to_fail(self) -> None:
        cfg = load_config()
        self.assertEqual(shield_after_wave_advance(5, cfg), 5)
        self.assertEqual(shield_after_wave_advance(4, cfg), 5)
        self.assertEqual(shield_after_wave_advance(1, cfg), 2)
        self.assertEqual(shield_after_wave_advance(0, cfg), 1)
        self.assertEqual(hits_to_fail(5, cfg), 5)
        self.assertEqual(hits_to_fail(1, cfg), 1)
        self.assertEqual(hits_to_fail(0, cfg), 0)
        self.assertEqual(minimum_time_to_defeat_ms(5, cfg), 4 * 800)
        self.assertEqual(minimum_time_to_defeat_ms(1, cfg), 0)
        cfg["shield"]["max"] = 3
        cfg["shield"]["recoverOnWaveAdvance"] = 2
        self.assertEqual(shield_after_wave_advance(2, cfg), 3)
        self.assertEqual(shield_after_wave_advance(3, cfg), 3)

    def test_shot_timing_uses_weapon_config(self) -> None:
        cfg = load_config()
        primary = weapon(cfg, "primary")
        secondary = weapon(cfg, "secondary")
        self.assertEqual(shot_damage(primary), 1)
        self.assertEqual(shot_damage(secondary), 3)
        self.assertEqual(time_to_last_shot_ms(0, primary["fireIntervalMs"]), 0)
        self.assertEqual(time_to_last_shot_ms(1, primary["fireIntervalMs"]), 0)
        hp = target_max_hp(10, cfg)
        self.assertEqual(shots_to_clear_target(hp, primary), hp)
        secondary_shots = math.ceil(hp / shot_damage(secondary))
        self.assertEqual(shots_to_clear_target(hp, secondary), secondary_shots)
        self.assertEqual(
            shots_to_clear_wave(10, secondary, cfg),
            spawn_count(10, cfg) * secondary_shots,
        )
        shots = shots_to_clear_wave(1, primary, cfg)
        self.assertEqual(
            time_to_last_shot_ms(shots, primary["fireIntervalMs"]),
            (shots - 1) * primary["fireIntervalMs"],
        )

    def test_start_restart_and_config_isolation(self) -> None:
        cfg = load_config()
        snapshot = copy.deepcopy(cfg)
        state = RunState.start(cfg)
        self.assertEqual(state.score, 0)
        self.assertEqual(state.wave, 1)
        self.assertEqual(state.shield, 5)
        self.assertEqual(state.outcome, OUTCOME_PLAYING)
        self.assertFalse(state.is_invincible)
        self.assertEqual(state.time_ms, 0)
        state.destroy_target()
        state.apply_shield_hit()
        self.assertEqual(cfg, snapshot)
        state.config["score"]["destroyMultiplier"] = 1
        other = RunState.start(cfg)
        self.assertEqual(other.score, 0)
        self.assertEqual(score_for_destroy(1, other.config), 25)
        state.restart()
        self.assertEqual(state.score, 0)
        self.assertEqual(state.wave, 1)
        self.assertEqual(state.shield, 5)
        self.assertFalse(state.is_invincible)
        self.assertEqual(state.outcome, OUTCOME_PLAYING)
        landed = state.apply_shield_hit()
        self.assertTrue(landed.accepted)
        self.assertEqual(state.shield, 4)

    def test_score_uses_the_wave_at_destroy_time(self) -> None:
        state = RunState.start(load_config())
        for _ in range(6):
            state.destroy_target()
        self.assertEqual(state.score, 6 * 25)
        self.assertEqual(state.wave, 1)
        last = state.destroy_target()
        self.assertEqual(last.score_delta, 25)
        self.assertTrue(last.wave_advanced)
        self.assertEqual(last.wave_before, 1)
        self.assertEqual(last.wave_after, 2)
        self.assertEqual(last.outcome, OUTCOME_PLAYING)
        self.assertEqual(state.score, 7 * 25)
        self.assertEqual(state.shield, 5)
        nxt = state.destroy_target()
        self.assertEqual(nxt.score_delta, 50)
        self.assertEqual(state.score, 7 * 25 + 50)

    def test_leaving_adds_no_score_and_still_clears_the_wave(self) -> None:
        state = RunState.start(load_config())
        for _ in range(6):
            state.destroy_target()
        left = state.target_left()
        self.assertEqual(left.score_delta, 0)
        self.assertEqual(state.score, 150)
        self.assertEqual(state.wave, 2)
        self.assertEqual(state.destroyed_this_wave, 0)
        state = RunState.start(load_config())
        clear_current_wave(state, mode="leave")
        self.assertEqual(state.score, 0)
        self.assertEqual(state.wave, 2)
        self.assertEqual(state.shield, 5)

    def test_shield_recover_cap_and_no_recover_on_victory(self) -> None:
        cfg = load_config()
        state = RunState.start(cfg)
        clear_current_wave(state)
        self.assertEqual(state.wave, 2)
        self.assertEqual(state.shield, 5)

        state = RunState.start(cfg)
        accept_shield_hits(state, 1)
        self.assertEqual(state.shield, 4)
        clear_current_wave(state)
        self.assertEqual(state.shield, 5)
        self.assertEqual(state.wave, 2)

        state = RunState.start(cfg)
        accept_shield_hits(state, 4)
        self.assertEqual(state.shield, 1)
        self.assertTrue(state.is_playing)
        clear_current_wave(state)
        self.assertEqual(state.shield, 2)
        self.assertEqual(state.wave, 2)

        state = RunState.start(cfg)
        advance_to_wave(state, 10)
        accept_shield_hits(state, 2)
        self.assertEqual(state.shield, 3)
        clear_current_wave(state)
        self.assertTrue(state.is_victory)
        self.assertEqual(state.outcome, OUTCOME_VICTORY)
        self.assertEqual(state.wave, 10)
        self.assertEqual(state.shield, 3)

    def test_invincibility_blocks_extra_shield_loss_until_the_window_ends(self) -> None:
        cfg = load_config()
        duration = cfg["invincibility"]["durationMs"]
        state = RunState.start(cfg)
        first = state.apply_shield_hit()
        self.assertTrue(first.accepted)
        self.assertEqual(state.shield, 4)
        self.assertEqual(state.invincible_until_ms, duration)
        self.assertEqual(first.score, 0)
        for _ in range(9):
            ignored = state.apply_shield_hit()
            self.assertTrue(ignored.ignored_as_invincible)
            self.assertFalse(ignored.accepted)
        self.assertEqual(state.shield, 4)
        self.assertEqual(state.invincible_until_ms, duration)
        state.advance_time(1)
        ignored = state.apply_shield_hit()
        self.assertTrue(ignored.ignored_as_invincible)
        self.assertEqual(state.invincible_until_ms, duration)
        state.advance_time(duration - 2)
        self.assertEqual(state.time_ms, duration - 1)
        self.assertTrue(state.apply_shield_hit().ignored_as_invincible)
        state.advance_time(1)
        landed = state.apply_shield_hit()
        self.assertTrue(landed.accepted)
        self.assertEqual(state.shield, 3)
        self.assertEqual(state.invincible_until_ms, state.time_ms + duration)

    def test_wave_advance_does_not_cancel_invincibility(self) -> None:
        state = RunState.start(load_config())
        state.apply_shield_hit()
        until = state.invincible_until_ms
        clear_current_wave(state)
        self.assertEqual(state.wave, 2)
        self.assertEqual(state.shield, 5)
        self.assertEqual(state.invincible_until_ms, until)
        self.assertTrue(state.is_invincible)
        ignored = state.apply_shield_hit()
        self.assertTrue(ignored.ignored_as_invincible)
        self.assertEqual(state.shield, 5)

    def test_defeat_at_zero_preserves_score_and_wave(self) -> None:
        cfg = load_config()
        state = RunState.start(cfg)
        advance_to_wave(state, 4)
        state.destroy_target()
        score = state.score
        killing = accept_shield_hits(state, 5)
        self.assertTrue(killing.outcome == OUTCOME_DEFEAT)
        self.assertTrue(state.is_defeat)
        self.assertEqual(state.shield, 0)
        self.assertEqual(state.score, score)
        self.assertEqual(state.wave, 4)
        self.assertEqual(killing.score, score)
        self.assertEqual(killing.wave, 4)
        self.assertEqual(state.time_ms, 4 * 800)
        self.assertEqual(state.invincible_until_ms, 5 * 800)
        later = state.apply_shield_hit()
        self.assertFalse(later.accepted)
        self.assertFalse(later.ignored_as_invincible)
        self.assertEqual(state.shield, 0)
        ignored = state.destroy_target()
        self.assertFalse(ignored.accepted)
        self.assertEqual(state.score, score)
        state.restart()
        self.assertEqual(state.score, 0)
        self.assertEqual(state.wave, 1)
        self.assertEqual(state.shield, 5)
        self.assertTrue(state.is_playing)

    def test_shield_at_one_survives_hits_inside_invincibility(self) -> None:
        state = RunState.start(load_config())
        accept_shield_hits(state, 4)
        self.assertEqual(state.shield, 1)
        for _ in range(3):
            ignored = state.apply_shield_hit()
            self.assertTrue(ignored.ignored_as_invincible)
        self.assertEqual(state.shield, 1)
        self.assertTrue(state.is_playing)
        state.advance_time(state.config["invincibility"]["durationMs"])
        self.assertTrue(state.apply_shield_hit().accepted)
        self.assertTrue(state.is_defeat)
        self.assertEqual(state.shield, 0)

    def test_configurable_loss_and_zero_invincibility(self) -> None:
        cfg = load_config()
        cfg["shield"]["lossPerValidHit"] = 2
        state = RunState.start(cfg)
        self.assertEqual(hits_to_fail(5, cfg), 3)
        state.apply_shield_hit()
        self.assertEqual(state.shield, 3)
        state.advance_time(cfg["invincibility"]["durationMs"])
        state.apply_shield_hit()
        self.assertEqual(state.shield, 1)
        state.advance_time(cfg["invincibility"]["durationMs"])
        state.apply_shield_hit()
        self.assertEqual(state.shield, 0)
        self.assertTrue(state.is_defeat)

        cfg = load_config()
        cfg["invincibility"]["durationMs"] = 0
        state = RunState.start(cfg)
        state.apply_shield_hit()
        state.apply_shield_hit()
        self.assertEqual(state.shield, 3)
        self.assertTrue(state.is_playing)

    def test_target_hp_and_score_only_on_the_killing_hit(self) -> None:
        cfg = load_config()
        state = RunState.start(cfg)
        damage = weapon(cfg, "primary")["damagePerProjectile"]
        target = IncomingTarget.spawn(state.wave, cfg)
        self.assertEqual(target.max_hp, 2)
        self.assertEqual(target.hp, 2)
        first = state.hit_target(target, damage)
        self.assertFalse(first.destroyed)
        self.assertEqual(target.hp, 1)
        self.assertEqual(first.score_delta, 0)
        second = state.hit_target(target, damage)
        self.assertTrue(second.destroyed)
        self.assertEqual(target.hp, 0)
        self.assertEqual(second.score_delta, 25)
        self.assertEqual(state.score, 25)
        third = state.hit_target(target, damage)
        self.assertFalse(third.destroyed)
        self.assertEqual(state.score, 25)

        advance_to_wave(state, 3)
        wave_three = IncomingTarget.spawn(3, cfg)
        self.assertEqual(wave_three.hp, 3)
        for _ in range(2):
            self.assertFalse(state.hit_target(wave_three, damage).destroyed)
        killed = state.hit_target(wave_three, damage)
        self.assertTrue(killed.destroyed)
        self.assertEqual(killed.score_delta, 75)

        other = RunState.start(cfg)
        burst = IncomingTarget.spawn(1, cfg)
        result = other.hit_target(burst, 5)
        self.assertTrue(result.destroyed)
        self.assertEqual(burst.hp, 0)
        self.assertEqual(result.score_delta, 25)

    def test_hit_target_rejects_the_wrong_wave_and_a_resolved_quota(self) -> None:
        cfg = load_config()
        state = RunState.start(cfg)
        with self.assertRaises(ValueError):
            state.hit_target(IncomingTarget.spawn(2, cfg), 1)
        advance_to_wave(state, 10)
        clear_current_wave(state, mode="leave")
        extra = IncomingTarget.spawn(10, cfg)
        with self.assertRaises(QuotaExceeded):
            state.hit_target(extra, 1)
        self.assertEqual(extra.hp, extra.max_hp)
        with self.assertRaises(QuotaExceeded):
            state.destroy_target()

    def test_victory_requires_wave_10_full_destroy_and_shield_at_least_1(self) -> None:
        cfg = load_config()
        state = RunState.start(cfg)
        advance_to_wave(state, 9)
        clear_current_wave(state)
        self.assertTrue(state.is_playing)
        self.assertEqual(state.wave, 10)
        self.assertFalse(state.is_victory)

        state = RunState.start(cfg)
        advance_to_wave(state, 10)
        required = state.required_spawn
        for _ in range(required - 1):
            state.destroy_target()
        score = state.score
        self.assertTrue(state.is_playing)
        state.target_left()
        self.assertEqual(state.score, score)
        self.assertTrue(state.wave_resolved)
        self.assertFalse(state.is_victory)
        self.assertEqual(state.wave, 10)
        self.assertTrue(state.is_playing)

        state = RunState.start(cfg)
        advance_to_wave(state, 10)
        accept_shield_hits(state, 4)
        self.assertEqual(state.shield, 1)
        clear_current_wave(state)
        self.assertTrue(state.is_victory)
        self.assertEqual(state.wave, 10)
        self.assertEqual(state.shield, 1)
        ignored = state.apply_shield_hit()
        self.assertFalse(ignored.accepted)
        self.assertEqual(state.shield, 1)
        state.restart()
        self.assertEqual((state.score, state.wave, state.shield), (0, 1, 5))
        self.assertTrue(state.is_playing)

    def test_victory_minimum_and_victory_wave_come_from_config(self) -> None:
        cfg = load_config()
        cfg["shield"]["victoryMinimum"] = 2
        state = RunState.start(cfg)
        advance_to_wave(state, 10)
        accept_shield_hits(state, 4)
        self.assertEqual(state.shield, 1)
        clear_current_wave(state)
        self.assertTrue(state.wave_resolved)
        self.assertFalse(state.is_victory)
        self.assertEqual(state.wave, 10)

        cfg = load_config()
        cfg["waves"]["victoryWave"] = 3
        cfg["waves"]["requiredPlayableMax"] = 3
        cfg["simulation"]["waveMax"] = 3
        state = RunState.start(cfg)
        expected = 0
        for wave in range(1, 4):
            self.assertEqual(state.wave, wave)
            expected += sealed_spawn(wave) * 25 * wave
            clear_current_wave(state)
            self.assertEqual(state.score, expected)
        self.assertTrue(state.is_victory)
        self.assertEqual(state.wave, 3)

    def test_optional_later_waves_do_not_replace_wave_10_victory(self) -> None:
        cfg = load_config()
        cfg["waves"]["optionalWavesBeyondVictory"] = True
        state = RunState.start(cfg)
        advance_to_wave(state, 10)
        clear_current_wave(state)
        self.assertTrue(state.is_victory)
        self.assertEqual(state.wave, 10)

        state = RunState.start(cfg)
        advance_to_wave(state, 10)
        score = state.score
        clear_current_wave(state, mode="leave")
        self.assertTrue(state.is_playing)
        self.assertFalse(state.is_victory)
        self.assertEqual(state.wave, 11)
        self.assertEqual(state.score, score)
        self.assertEqual(state.required_spawn, 5 + 11 * 2)
        self.assertEqual(state.shield, 5)

    def test_full_destroy_run_matches_projection_score(self) -> None:
        cfg = load_config()
        state = RunState.start(cfg)
        projection = project_balance(cfg)
        for row in projection["waves"]:
            self.assertTrue(state.is_playing)
            self.assertEqual(state.wave, row["wave"])
            self.assertEqual(state.required_spawn, row["spawnCount"])
            self.assertEqual(state.shield, row["shieldBudget"])
            clear_current_wave(state)
            self.assertEqual(state.score, row["cumulativeScoreIfAllDestroyed"])
        self.assertTrue(state.is_victory)
        self.assertEqual(state.wave, 10)
        self.assertEqual(state.shield, 5)
        ignored = state.destroy_target()
        self.assertFalse(ignored.accepted)
        self.assertEqual(state.score, projection["waves"][-1]["cumulativeScoreIfAllDestroyed"])

    def test_hits_after_defeat_do_not_damage_a_target(self) -> None:
        state = RunState.start(load_config())
        accept_shield_hits(state, 5)
        target = IncomingTarget.spawn(1, state.config)
        result = state.hit_target(target, 1)
        self.assertFalse(result.accepted)
        self.assertEqual(target.hp, 2)

    def test_projection_locks_spawn_hp_score_time_and_shield(self) -> None:
        cfg = load_config()
        projection = project_balance(cfg)
        self.assertEqual([row["wave"] for row in projection["waves"]], list(range(1, 11)))
        cumulative = 0
        primary = weapon(cfg, "primary")
        secondary = weapon(cfg, "secondary")
        for row in projection["waves"]:
            wave = row["wave"]
            spawn = sealed_spawn(wave)
            hp = sealed_hp(wave)
            self.assertEqual(row["spawnCount"], spawn)
            self.assertEqual(row["hpPerTarget"], hp)
            self.assertEqual(row["totalHpPool"], spawn * hp)
            self.assertEqual(row["hitsToClearTarget"], hp)
            self.assertEqual(row["hitsToClearWave"], spawn * hp)
            self.assertEqual(row["scoreIfAllDestroyed"], spawn * 25 * wave)
            cumulative += spawn * 25 * wave
            self.assertEqual(row["cumulativeScoreIfAllDestroyed"], cumulative)
            self.assertEqual(row["shieldBudget"], 5)
            self.assertEqual(row["hitsToFail"], 5)
            if wave < 10:
                self.assertEqual(row["shieldAfterClearUntouched"], 5)
            else:
                self.assertIsNone(row["shieldAfterClearUntouched"])
            self.assert_weapon_block(row["primary"], spawn, hp, primary)
            self.assert_weapon_block(row["secondary"], spawn, hp, secondary)
        budget = projection["shieldBudget"]
        self.assertEqual(budget["hitsToFailFromInitial"], 5)
        self.assertEqual(budget["hitsToFailFromMax"], 5)
        self.assertEqual(budget["invincibilityDurationMs"], 800)
        self.assertEqual(budget["minimumTimeToDefeatFromMaxShieldMs"], 4 * 800)
        recovery = [
            (row["shieldBefore"], row["hitsToFail"], row["shieldAfterAdvance"])
            for row in budget["recoveryByShield"]
        ]
        self.assertEqual(
            recovery,
            [(1, 1, 2), (2, 2, 3), (3, 3, 4), (4, 4, 5), (5, 5, 5)],
        )

    def test_projection_shield_curve_and_score_follow_config(self) -> None:
        cfg = load_config()
        cfg["shield"]["initial"] = 1
        projection = project_balance(cfg)
        self.assertEqual(
            [row["shieldBudget"] for row in projection["waves"]],
            [1, 2, 3, 4, 5, 5, 5, 5, 5, 5],
        )
        self.assertEqual(
            [row["hitsToFail"] for row in projection["waves"]],
            [1, 2, 3, 4, 5, 5, 5, 5, 5, 5],
        )
        self.assertEqual(projection["waves"][0]["shieldAfterClearUntouched"], 2)
        self.assertIsNone(projection["waves"][-1]["shieldAfterClearUntouched"])
        cfg = load_config()
        cfg["score"]["destroyMultiplier"] = 4
        projection = project_balance(cfg)
        self.assertEqual(projection["waves"][0]["scoreIfAllDestroyed"], 7 * 4)

    def test_committed_simulation_matches_the_generator(self) -> None:
        cfg = load_config()
        projection = project_balance(cfg)
        directory = simulation_dir()
        json_text = (directory / SIMULATION_JSON_NAME).read_text(encoding="utf-8")
        note = (directory / ASSUMPTIONS_NAME).read_text(encoding="utf-8")
        self.assertEqual(json_text, projection_to_json(projection))
        self.assertEqual(note, render_assumptions(cfg, projection))
        self.assertIn("one valid hit", note)
        self.assertIn("Do not hand-edit", note)
        with tempfile.TemporaryDirectory() as tmp:
            json_path, note_path = write_simulation(Path(tmp), cfg)
            self.assertEqual(json_path.read_text(encoding="utf-8"), json_text)
            self.assertEqual(note_path.read_text(encoding="utf-8"), note)

    def test_config_rejects_broken_relations(self) -> None:
        cfg = load_config()
        del cfg["score"]["destroyMultiplier"]
        with self.assertRaises(BalanceConfigError):
            validate_config(cfg)

        cfg = load_config()
        cfg["score"]["destroyMultiplier"] = True
        with self.assertRaises(BalanceConfigError):
            validate_config(cfg)

        cfg = load_config()
        cfg["score"]["bonus"] = 1
        with self.assertRaises(BalanceConfigError):
            validate_config(cfg)

        cfg = load_config()
        cfg["weapons"]["primary"]["fireIntervalMs"] = 99
        with self.assertRaises(BalanceConfigError):
            validate_config(cfg)
        cfg["weapons"]["primary"]["fireIntervalMs"] = 100
        validate_config(cfg)

        cfg = load_config()
        cfg["weapons"]["secondary"]["projectileCount"] = 1
        cfg["weapons"]["secondary"]["trajectory"] = "linear"
        self.assertFalse(weapons_are_distinguishable(cfg))
        with self.assertRaises(BalanceConfigError):
            validate_config(cfg)

        cfg = load_config()
        cfg["weapons"]["secondary"]["trajectory"] = "linear"
        self.assertTrue(weapons_are_distinguishable(cfg))
        validate_config(cfg)
        cfg = load_config()
        cfg["weapons"]["secondary"]["projectileCount"] = 1
        self.assertTrue(weapons_are_distinguishable(cfg))
        validate_config(cfg)

    def test_sources_do_not_hardcode_sealed_literals(self) -> None:
        for path in SOURCE_FILES:
            text = path.read_text(encoding="utf-8")
            for pattern in SEALED_LITERALS:
                self.assertIsNone(
                    pattern.search(text),
                    f"{path.name} contains sealed literal {pattern.pattern}",
                )

    def test_readme_lists_public_surface_and_config_keys(self) -> None:
        readme = (ROOT / "numbers" / "README.md").read_text(encoding="utf-8")
        for name in numbers.__all__:
            self.assertIn(f"`{name}`", readme)
        for cls in (RunState, IncomingTarget):
            for name in vars(cls):
                if name.startswith("_"):
                    continue
                self.assertIn(f"`{cls.__name__}.{name}`", readme)
        for cls in (ResolutionResult, ShieldHitResult, TargetHitResult, IncomingTarget):
            for field in dataclasses.fields(cls):
                self.assertIn(f"`{cls.__name__}.{field.name}`", readme)
        state = RunState.start(load_config())
        for name in (
            "config",
            "score",
            "wave",
            "shield",
            "time_ms",
            "invincible_until_ms",
            "destroyed_this_wave",
            "left_this_wave",
            "outcome",
        ):
            self.assertTrue(hasattr(state, name))
            self.assertIn(f"`RunState.{name}`", readme)
        for path in leaf_paths(load_config()):
            self.assertIn(f"`{path}`", readme)

    def assert_weapon_block(self, block: dict, spawn: int, hp: int, weapon_cfg: dict) -> None:
        shot = shot_damage(weapon_cfg)
        shots_one = math.ceil(hp / shot)
        shots_wave = spawn * shots_one
        self.assertEqual(block["shotsToClearTarget"], shots_one)
        self.assertEqual(block["shotsToClearWave"], shots_wave)
        self.assertEqual(block["shotDamage"], shot)
        self.assertEqual(block["fireIntervalMs"], weapon_cfg["fireIntervalMs"])
        interval = weapon_cfg["fireIntervalMs"]
        self.assertEqual(block["timeToClearTargetMs"], (shots_one - 1) * interval)
        self.assertEqual(block["timeToClearWaveMs"], (shots_wave - 1) * interval)


if __name__ == "__main__":
    unittest.main()
