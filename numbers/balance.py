"""Numeric rules for score, waves, incoming-target HP, shield, and weapons.

Every tunable is read from a config object loaded from ``numbers/config/balance.json``.
This module does not simulate collision, movement, rendering, or projectile flight.
"""

from __future__ import annotations

import copy
import json
from dataclasses import dataclass
from pathlib import Path

OUTCOME_PLAYING = "playing"
OUTCOME_VICTORY = "victory"
OUTCOME_DEFEAT = "defeat"

_WEAPON_NAMES = ("primary", "secondary")


class BalanceConfigError(ValueError):
    """The balance config is missing a key, has the wrong type, or breaks a relation."""


class QuotaExceeded(RuntimeError):
    """A wave already has as many resolved targets as its required spawn count."""


def default_config_path() -> Path:
    """Return the shipped balance config path inside this package."""
    return Path(__file__).resolve().parent / "config" / "balance.json"


def load_config(path: Path | str | None = None) -> dict:
    """Load and validate a balance config. Each call returns an independent dict."""
    config_path = Path(path) if path is not None else default_config_path()
    with config_path.open(encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data, dict):
        raise BalanceConfigError("config root must be a JSON object")
    validate_config(data)
    return copy.deepcopy(data)


def validate_config(config: dict) -> None:
    """Raise ``BalanceConfigError`` when ``config`` does not match the closed schema."""
    if not isinstance(config, dict):
        raise BalanceConfigError("config root must be an object")
    _exact_keys(
        config,
        {
            "score",
            "waves",
            "incomingTarget",
            "shield",
            "invincibility",
            "run",
            "weapons",
            "simulation",
        },
        "config",
    )
    score = _object(config, "score")
    _exact_keys(score, {"destroyMultiplier"}, "score")
    _int_at_least(score, "destroyMultiplier", 0, "score.destroyMultiplier")

    waves = _object(config, "waves")
    _exact_keys(
        waves,
        {
            "firstWave",
            "victoryWave",
            "requiredPlayableMin",
            "requiredPlayableMax",
            "firstWaveSpawnCount",
            "spawnCountBase",
            "spawnCountPerWave",
            "optionalWavesBeyondVictory",
        },
        "waves",
    )
    first_wave = _int_at_least(waves, "firstWave", 1, "waves.firstWave")
    victory_wave = _int_at_least(waves, "victoryWave", 1, "waves.victoryWave")
    playable_min = _int_at_least(waves, "requiredPlayableMin", 1, "waves.requiredPlayableMin")
    playable_max = _int_at_least(waves, "requiredPlayableMax", 1, "waves.requiredPlayableMax")
    _int_at_least(waves, "firstWaveSpawnCount", 1, "waves.firstWaveSpawnCount")
    _int_at_least(waves, "spawnCountBase", 0, "waves.spawnCountBase")
    _int_at_least(waves, "spawnCountPerWave", 0, "waves.spawnCountPerWave")
    _bool_key(waves, "optionalWavesBeyondVictory", "waves.optionalWavesBeyondVictory")
    if playable_min != first_wave:
        raise BalanceConfigError("waves.requiredPlayableMin must equal waves.firstWave")
    if playable_max != victory_wave:
        raise BalanceConfigError("waves.requiredPlayableMax must equal waves.victoryWave")
    if victory_wave < first_wave:
        raise BalanceConfigError("waves.victoryWave must be >= waves.firstWave")

    incoming = _object(config, "incomingTarget")
    _exact_keys(incoming, {"hpBase", "hpWaveDivisor"}, "incomingTarget")
    _int_at_least(incoming, "hpBase", 1, "incomingTarget.hpBase")
    _int_at_least(incoming, "hpWaveDivisor", 1, "incomingTarget.hpWaveDivisor")

    shield = _object(config, "shield")
    _exact_keys(
        shield,
        {
            "initial",
            "max",
            "recoverOnWaveAdvance",
            "lossPerValidHit",
            "defeatAt",
            "victoryMinimum",
        },
        "shield",
    )
    shield_max = _int_at_least(shield, "max", 1, "shield.max")
    initial_shield = _require_int(shield, "initial", "shield.initial")
    defeat_at = _require_int(shield, "defeatAt", "shield.defeatAt")
    victory_minimum = _require_int(shield, "victoryMinimum", "shield.victoryMinimum")
    _int_at_least(shield, "recoverOnWaveAdvance", 0, "shield.recoverOnWaveAdvance")
    _int_at_least(shield, "lossPerValidHit", 1, "shield.lossPerValidHit")
    if defeat_at < 0:
        raise BalanceConfigError("shield.defeatAt must be >= 0")
    if not defeat_at < victory_minimum <= shield_max:
        raise BalanceConfigError(
            "shield.victoryMinimum must be > shield.defeatAt and <= shield.max"
        )
    if not defeat_at < initial_shield <= shield_max:
        raise BalanceConfigError("shield.initial must be > shield.defeatAt and <= shield.max")

    invincibility = _object(config, "invincibility")
    _exact_keys(invincibility, {"durationMs"}, "invincibility")
    _int_at_least(invincibility, "durationMs", 0, "invincibility.durationMs")

    run = _object(config, "run")
    _exact_keys(run, {"initialScore", "initialWave"}, "run")
    _int_at_least(run, "initialScore", 0, "run.initialScore")
    initial_wave = _int_at_least(run, "initialWave", 1, "run.initialWave")
    if initial_wave != first_wave:
        raise BalanceConfigError("run.initialWave must equal waves.firstWave")

    weapons = _object(config, "weapons")
    _exact_keys(weapons, {"primary", "secondary"}, "weapons")
    _validate_weapon(
        weapons,
        "primary",
        {
            "damagePerProjectile",
            "projectileCount",
            "trajectory",
            "fireIntervalMs",
            "nominalFireIntervalMs",
            "fireIntervalToleranceMs",
        },
    )
    _validate_weapon(
        weapons,
        "secondary",
        {
            "damagePerProjectile",
            "projectileCount",
            "trajectory",
            "fireIntervalMs",
            "spreadAngleDegrees",
        },
    )
    _int_at_least(
        weapons["primary"],
        "nominalFireIntervalMs",
        1,
        "weapons.primary.nominalFireIntervalMs",
    )
    _int_at_least(
        weapons["primary"],
        "fireIntervalToleranceMs",
        0,
        "weapons.primary.fireIntervalToleranceMs",
    )
    _int_at_least(
        weapons["secondary"],
        "spreadAngleDegrees",
        0,
        "weapons.secondary.spreadAngleDegrees",
    )
    if not primary_fire_interval_within_tolerance(weapons["primary"]["fireIntervalMs"], config):
        raise BalanceConfigError(
            "weapons.primary.fireIntervalMs is outside nominalFireIntervalMs ± tolerance"
        )
    if not weapons_are_distinguishable(config):
        raise BalanceConfigError(
            "secondary must differ from primary in projectileCount or trajectory"
        )

    simulation = _object(config, "simulation")
    _exact_keys(simulation, {"waveMin", "waveMax"}, "simulation")
    wave_min = _int_at_least(simulation, "waveMin", 1, "simulation.waveMin")
    wave_max = _int_at_least(simulation, "waveMax", 1, "simulation.waveMax")
    if wave_min != playable_min or wave_max != playable_max:
        raise BalanceConfigError(
            "simulation.waveMin/waveMax must match the required playable wave range"
        )

    for wave in range(playable_min, playable_max + 1):
        try:
            spawn_count(wave, config)
            target_max_hp(wave, config)
        except ValueError as exc:
            raise BalanceConfigError(str(exc)) from exc


def spawn_count(wave: int, config: dict) -> int:
    """Required incoming targets for ``wave``.

    The first wave uses ``waves.firstWaveSpawnCount``. Every later wave uses
    ``waves.spawnCountBase + wave * waves.spawnCountPerWave``.
    """
    wave = _require_wave(wave)
    first = config["waves"]["firstWave"]
    if wave < first:
        raise ValueError(f"wave {wave} is below firstWave")
    if wave == first:
        count = config["waves"]["firstWaveSpawnCount"]
    else:
        count = config["waves"]["spawnCountBase"] + wave * config["waves"]["spawnCountPerWave"]
    if isinstance(count, bool) or not isinstance(count, int) or count < 1:
        raise ValueError(f"spawn count for wave {wave} must be an integer >= 1")
    return count


def target_max_hp(wave: int, config: dict) -> int:
    """Incoming-target HP: ``hpBase + floor(wave / hpWaveDivisor)``."""
    wave = _require_wave(wave)
    divisor = config["incomingTarget"]["hpWaveDivisor"]
    if isinstance(divisor, bool) or not isinstance(divisor, int) or divisor < 1:
        raise ValueError("hpWaveDivisor must be an integer >= 1")
    hp = config["incomingTarget"]["hpBase"] + wave // divisor
    if isinstance(hp, bool) or not isinstance(hp, int) or hp < 1:
        raise ValueError(f"target HP for wave {wave} must be an integer >= 1")
    return hp


def total_hp_pool(wave: int, config: dict) -> int:
    """Sum of max HP of every required target on ``wave``."""
    return spawn_count(wave, config) * target_max_hp(wave, config)


def score_for_destroy(wave: int, config: dict) -> int:
    """Points awarded for destroying one target on ``wave``."""
    wave = _require_wave(wave)
    return config["score"]["destroyMultiplier"] * wave


def apply_target_damage(current_hp: int, damage: int) -> int:
    """Return HP after one valid hit. HP stops at 0."""
    current_hp = _require_non_negative(current_hp, "current_hp")
    damage = _require_positive(damage, "damage")
    return max(0, current_hp - damage)


def projectile_hits_to_clear(hp: int, damage_per_projectile: int) -> int:
    """How many projectile hits it takes to bring ``hp`` to 0."""
    hp = _require_non_negative(hp, "hp")
    damage_per_projectile = _require_positive(damage_per_projectile, "damage_per_projectile")
    return _ceil_div(hp, damage_per_projectile)


def shot_damage(weapon_cfg: dict) -> int:
    """Damage applied when every projectile in one shot hits the same target."""
    damage = _require_positive(weapon_cfg["damagePerProjectile"], "damagePerProjectile")
    count = _require_positive(weapon_cfg["projectileCount"], "projectileCount")
    return damage * count


def shots_to_clear_target(hp: int, weapon_cfg: dict) -> int:
    """Shots to destroy one target if the whole shot lands on that target."""
    return _ceil_div(_require_non_negative(hp, "hp"), shot_damage(weapon_cfg))


def shots_to_clear_wave(wave: int, weapon_cfg: dict, config: dict) -> int:
    """Shots to destroy every required target on ``wave``, one target at a time."""
    per_target = shots_to_clear_target(target_max_hp(wave, config), weapon_cfg)
    return spawn_count(wave, config) * per_target


def time_to_last_shot_ms(shot_count: int, interval_ms: int) -> int:
    """Time of the last shot when the first shot is at t = 0.

    Zero shots take no time. One shot is fired at t = 0. Each later shot waits
    ``interval_ms``. Travel time is not included.
    """
    shot_count = _require_non_negative(shot_count, "shot_count")
    interval_ms = _require_positive(interval_ms, "interval_ms")
    if shot_count == 0:
        return 0
    return (shot_count - 1) * interval_ms


def shield_after_wave_advance(current_shield: int, config: dict) -> int:
    """Shield after entering the next wave: ``min(max, current + recover)``."""
    current_shield = _require_non_negative(current_shield, "current_shield")
    maximum = config["shield"]["max"]
    if current_shield > maximum:
        raise ValueError("current_shield exceeds shield.max")
    return min(maximum, current_shield + config["shield"]["recoverOnWaveAdvance"])


def hits_to_fail(current_shield: int, config: dict) -> int:
    """Counted shield hits needed to reach ``shield.defeatAt`` from ``current_shield``."""
    current_shield = _require_non_negative(current_shield, "current_shield")
    defeat_at = config["shield"]["defeatAt"]
    loss = config["shield"]["lossPerValidHit"]
    if current_shield <= defeat_at:
        return 0
    return _ceil_div(current_shield - defeat_at, loss)


def minimum_time_to_defeat_ms(current_shield: int, config: dict) -> int:
    """Earliest time of the defeating hit.

    Assumes the run is not currently invincible, the first counted hit is at
    t = 0, and each later counted hit arrives the instant invincibility ends.
    """
    hits = hits_to_fail(current_shield, config)
    if hits <= 1:
        return 0
    return (hits - 1) * config["invincibility"]["durationMs"]


def weapon(config: dict, name: str) -> dict:
    """Return a copy of the named weapon block. ``name`` is ``primary`` or ``secondary``."""
    if name not in _WEAPON_NAMES:
        raise KeyError(name)
    block = config["weapons"][name]
    if not isinstance(block, dict):
        raise BalanceConfigError(f"weapons.{name} must be an object")
    return dict(block)


def primary_fire_interval_within_tolerance(interval_ms: int, config: dict) -> bool:
    """Whether ``interval_ms`` lies in the primary nominal interval ± tolerance."""
    interval_ms = _require_non_negative(interval_ms, "interval_ms")
    nominal = config["weapons"]["primary"]["nominalFireIntervalMs"]
    tolerance = config["weapons"]["primary"]["fireIntervalToleranceMs"]
    return abs(interval_ms - nominal) <= tolerance


def weapons_are_distinguishable(config: dict) -> bool:
    """True when secondary differs in projectile count or trajectory."""
    primary = weapon(config, "primary")
    secondary = weapon(config, "secondary")
    return (
        primary["projectileCount"] != secondary["projectileCount"]
        or primary["trajectory"] != secondary["trajectory"]
    )


@dataclass
class ResolutionResult:
    """Outcome of registering one destroyed or departed target."""

    accepted: bool
    score_delta: int
    score: int
    shield: int
    wave_before: int
    wave_after: int
    wave_advanced: bool
    outcome: str


@dataclass(frozen=True)
class ShieldHitResult:
    """Outcome of one valid hit on the player or the protected object."""

    accepted: bool
    ignored_as_invincible: bool
    shield_before: int
    shield_after: int
    invincible_until_ms: int
    score: int
    wave: int
    outcome: str


@dataclass(frozen=True)
class TargetHitResult:
    """Outcome of applying one damage packet to an incoming target."""

    accepted: bool
    destroyed: bool
    target_hp: int
    score_delta: int
    score: int
    shield: int
    wave_before: int
    wave_after: int
    wave_advanced: bool
    outcome: str


@dataclass
class IncomingTarget:
    """HP of one incoming target. Position and collision are out of scope."""

    wave: int
    max_hp: int
    hp: int

    @classmethod
    def spawn(cls, wave: int, config: dict) -> IncomingTarget:
        """Create a target at full HP for ``wave``."""
        hp = target_max_hp(wave, config)
        return cls(wave=wave, max_hp=hp, hp=hp)

    def apply_hit(self, damage: int) -> bool:
        """Apply damage. Return True when this hit reduces HP from above 0 to 0."""
        if self.hp == 0:
            return False
        self.hp = apply_target_damage(self.hp, damage)
        return self.hp == 0


class RunState:
    """Score, wave, shield, and invincibility for one run.

    ``start`` and ``restart`` set score, wave, and shield from config.
    Destroying a target adds ``score_for_destroy`` for the current wave.
    A target that leaves without being destroyed resolves the quota and adds no score.
    When the quota is met on a wave before the victory wave, the run enters the next
    wave and recovers shield. Meeting the victory wave by destroying every required
    target with enough shield records victory and does not advance.
    A counted shield hit removes shield and starts invincibility. Hits while
    ``time_ms < invincible_until_ms`` do not remove shield and do not extend the timer.
    Shield at ``defeatAt`` records defeat.
    """

    def __init__(self, config: dict) -> None:
        if not isinstance(config, dict):
            raise BalanceConfigError("config must be an object")
        self.config = copy.deepcopy(config)
        validate_config(self.config)
        self.score = 0
        self.wave = 0
        self.shield = 0
        self.time_ms = 0
        self.invincible_until_ms = 0
        self.destroyed_this_wave = 0
        self.left_this_wave = 0
        self.outcome = OUTCOME_PLAYING
        self._apply_initial()

    @classmethod
    def start(cls, config: dict) -> RunState:
        """Start a run from ``config``. The caller's dict is not retained."""
        return cls(config)

    def restart(self) -> None:
        """Reset score, wave, shield, timers, and per-wave counts from config."""
        self._apply_initial()

    def advance_time(self, dt_ms: int) -> None:
        """Move the run clock forward by ``dt_ms`` milliseconds. Does not change outcome."""
        dt_ms = _require_non_negative(dt_ms, "dt_ms")
        self.time_ms += dt_ms

    @property
    def required_spawn(self) -> int:
        """Targets that must be resolved to finish the current wave."""
        return spawn_count(self.wave, self.config)

    @property
    def is_invincible(self) -> bool:
        """True during the half-open window ``[hit_time, hit_time + duration)``."""
        return self.time_ms < self.invincible_until_ms

    @property
    def is_playing(self) -> bool:
        return self.outcome == OUTCOME_PLAYING

    @property
    def is_victory(self) -> bool:
        return self.outcome == OUTCOME_VICTORY

    @property
    def is_defeat(self) -> bool:
        return self.outcome == OUTCOME_DEFEAT

    @property
    def wave_resolved(self) -> bool:
        """True when the current wave quota is met and the run is still playing.

        This happens when the victory wave was resolved without satisfying victory
        (not every required target was destroyed, or shield is below the minimum).
        """
        if not self.is_playing:
            return False
        return self.destroyed_this_wave + self.left_this_wave >= self.required_spawn

    def apply_shield_hit(self) -> ShieldHitResult:
        """Apply one hit to the player or the protected object.

        Ignored when the run is not playing, or when the clock is still inside
        invincibility. An accepted hit always starts a new invincibility window,
        including the hit that causes defeat.
        """
        if not self.is_playing:
            return self._shield_result(
                accepted=False,
                ignored_as_invincible=False,
                shield_before=self.shield,
            )
        if self.is_invincible:
            return self._shield_result(
                accepted=False,
                ignored_as_invincible=True,
                shield_before=self.shield,
            )
        shield_before = self.shield
        duration = self.config["invincibility"]["durationMs"]
        loss = self.config["shield"]["lossPerValidHit"]
        defeat_at = self.config["shield"]["defeatAt"]
        after = shield_before - loss
        if after <= defeat_at:
            after = defeat_at
            self.outcome = OUTCOME_DEFEAT
        self.shield = after
        self.invincible_until_ms = self.time_ms + duration
        return self._shield_result(
            accepted=True,
            ignored_as_invincible=False,
            shield_before=shield_before,
        )

    def destroy_target(self) -> ResolutionResult:
        """Record one destroyed target, then victory, wave advance, or neither."""
        return self._resolve(destroyed=True)

    def target_left(self) -> ResolutionResult:
        """Record one target that left without being destroyed. Score does not change."""
        return self._resolve(destroyed=False)

    def hit_target(self, target: IncomingTarget, damage: int) -> TargetHitResult:
        """Apply ``damage`` to ``target``. A killing blow records a destroy.

        Pass ``damagePerProjectile`` once per projectile. Passing a shot's combined
        damage is equivalent only when every projectile in that shot hits this target.
        """
        if not isinstance(target, IncomingTarget):
            raise TypeError("target must be an IncomingTarget")
        damage = _require_positive(damage, "damage")
        wave_before = self.wave
        if not self.is_playing:
            return self._target_result(
                accepted=False,
                destroyed=False,
                target_hp=target.hp,
                score_delta=0,
                wave_before=wave_before,
                wave_advanced=False,
            )
        if target.wave != self.wave:
            raise ValueError("target belongs to a different wave")
        if target.hp == 0:
            return self._target_result(
                accepted=True,
                destroyed=False,
                target_hp=target.hp,
                score_delta=0,
                wave_before=wave_before,
                wave_advanced=False,
            )
        self._ensure_quota()
        destroyed = target.apply_hit(damage)
        if not destroyed:
            return self._target_result(
                accepted=True,
                destroyed=False,
                target_hp=target.hp,
                score_delta=0,
                wave_before=wave_before,
                wave_advanced=False,
            )
        resolution = self.destroy_target()
        return self._target_result(
            accepted=True,
            destroyed=True,
            target_hp=target.hp,
            score_delta=resolution.score_delta,
            wave_before=wave_before,
            wave_advanced=resolution.wave_advanced,
        )

    def _apply_initial(self) -> None:
        self.score = self.config["run"]["initialScore"]
        self.wave = self.config["run"]["initialWave"]
        self.shield = self.config["shield"]["initial"]
        self.time_ms = 0
        self.invincible_until_ms = 0
        self.destroyed_this_wave = 0
        self.left_this_wave = 0
        self.outcome = OUTCOME_PLAYING

    def _resolve(self, *, destroyed: bool) -> ResolutionResult:
        wave_before = self.wave
        if not self.is_playing:
            return self._resolution(0, wave_before, accepted=False)
        self._ensure_quota()
        delta = score_for_destroy(self.wave, self.config) if destroyed else 0
        self.score += delta
        if destroyed:
            self.destroyed_this_wave += 1
        else:
            self.left_this_wave += 1
        self._try_resolve_wave()
        return self._resolution(delta, wave_before, accepted=True)

    def _ensure_quota(self) -> None:
        if self.destroyed_this_wave + self.left_this_wave >= self.required_spawn:
            raise QuotaExceeded(
                f"wave {self.wave} already resolved "
                f"{self.destroyed_this_wave + self.left_this_wave} targets"
            )

    def _try_resolve_wave(self) -> None:
        required = self.required_spawn
        resolved = self.destroyed_this_wave + self.left_this_wave
        if resolved < required:
            return
        all_destroyed = self.destroyed_this_wave == required
        victory_wave = self.config["waves"]["victoryWave"]
        if (
            self.wave == victory_wave
            and all_destroyed
            and self.shield >= self.config["shield"]["victoryMinimum"]
        ):
            self.outcome = OUTCOME_VICTORY
            return
        if self.wave == victory_wave:
            # A full clear of the victory wave is never replaced by a later wave.
            # Continuing is allowed only when some required targets were not destroyed.
            if all_destroyed or not self.config["waves"]["optionalWavesBeyondVictory"]:
                return
        self.wave += 1
        self.shield = shield_after_wave_advance(self.shield, self.config)
        self.destroyed_this_wave = 0
        self.left_this_wave = 0

    def _resolution(self, score_delta: int, wave_before: int, *, accepted: bool) -> ResolutionResult:
        return ResolutionResult(
            accepted=accepted,
            score_delta=score_delta,
            score=self.score,
            shield=self.shield,
            wave_before=wave_before,
            wave_after=self.wave,
            wave_advanced=self.wave != wave_before,
            outcome=self.outcome,
        )

    def _shield_result(
        self,
        *,
        accepted: bool,
        ignored_as_invincible: bool,
        shield_before: int,
    ) -> ShieldHitResult:
        return ShieldHitResult(
            accepted=accepted,
            ignored_as_invincible=ignored_as_invincible,
            shield_before=shield_before,
            shield_after=self.shield,
            invincible_until_ms=self.invincible_until_ms,
            score=self.score,
            wave=self.wave,
            outcome=self.outcome,
        )

    def _target_result(
        self,
        *,
        accepted: bool,
        destroyed: bool,
        target_hp: int,
        score_delta: int,
        wave_before: int,
        wave_advanced: bool,
    ) -> TargetHitResult:
        return TargetHitResult(
            accepted=accepted,
            destroyed=destroyed,
            target_hp=target_hp,
            score_delta=score_delta,
            score=self.score,
            shield=self.shield,
            wave_before=wave_before,
            wave_after=self.wave,
            wave_advanced=wave_advanced,
            outcome=self.outcome,
        )


def _require_wave(wave: int) -> int:
    if isinstance(wave, bool) or not isinstance(wave, int):
        raise TypeError("wave must be an int")
    if wave < 1:
        raise ValueError("wave must be >= 1")
    return wave


def _require_non_negative(value: int, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{label} must be an int")
    if value < 0:
        raise ValueError(f"{label} must be >= 0")
    return value


def _require_positive(value: int, label: str) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise TypeError(f"{label} must be an int")
    if value < 1:
        raise ValueError(f"{label} must be >= 1")
    return value


def _ceil_div(numerator: int, denominator: int) -> int:
    if denominator < 1:
        raise ValueError("denominator must be >= 1")
    if numerator <= 0:
        return 0
    return (numerator + denominator - 1) // denominator


def _exact_keys(data: dict, keys: set[str], path: str) -> None:
    missing = sorted(keys - data.keys())
    extra = sorted(data.keys() - keys)
    if missing or extra:
        raise BalanceConfigError(f"{path} keys mismatch; missing={missing} extra={extra}")


def _object(data: dict, key: str) -> dict:
    value = data[key]
    if not isinstance(value, dict):
        raise BalanceConfigError(f"{key} must be an object")
    return value


def _require_int(data: dict, key: str, path: str) -> int:
    if key not in data:
        raise BalanceConfigError(f"missing {path}")
    value = data[key]
    if isinstance(value, bool) or not isinstance(value, int):
        raise BalanceConfigError(f"{path} must be an integer")
    return value


def _int_at_least(data: dict, key: str, minimum: int, path: str) -> int:
    value = _require_int(data, key, path)
    if value < minimum:
        raise BalanceConfigError(f"{path} must be >= {minimum}")
    return value


def _bool_key(data: dict, key: str, path: str) -> bool:
    if key not in data:
        raise BalanceConfigError(f"missing {path}")
    value = data[key]
    if not isinstance(value, bool):
        raise BalanceConfigError(f"{path} must be a boolean")
    return value


def _validate_weapon(weapons: dict, name: str, keys: set[str]) -> None:
    block = weapons[name]
    path = f"weapons.{name}"
    if not isinstance(block, dict):
        raise BalanceConfigError(f"{path} must be an object")
    _exact_keys(block, keys, path)
    _int_at_least(block, "damagePerProjectile", 1, f"{path}.damagePerProjectile")
    _int_at_least(block, "projectileCount", 1, f"{path}.projectileCount")
    _int_at_least(block, "fireIntervalMs", 1, f"{path}.fireIntervalMs")
    _require_token(block, "trajectory", f"{path}.trajectory")


def _require_token(data: dict, key: str, path: str) -> str:
    if key not in data:
        raise BalanceConfigError(f"missing {path}")
    value = data[key]
    if not isinstance(value, str) or value == "" or value != value.strip():
        raise BalanceConfigError(f"{path} must be a non-empty string")
    return value
