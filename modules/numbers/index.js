/**
 * Numeric rules for score, waves, shield, fire cooldown, and weapon descriptors.
 * This file does not import gameplay, rendering, camera, or audio modules.
 *
 * @typedef {Object} Aabb
 * @property {'aabb'} shape
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} h
 */

/**
 * @typedef {Object} Circle
 * @property {'circle'} shape
 * @property {number} x
 * @property {number} y
 * @property {number} r
 */

/**
 * @typedef {Aabb | Circle} Bounds
 */

/**
 * @typedef {Object} NumbersSession
 * @property {number} score
 * @property {number} wave
 * @property {number} shield
 * @property {number} fireCooldownRemainingSec
 * @property {number} invulnerableRemainingSec
 * @property {boolean} timeFrozen
 */

/**
 * @typedef {'start' | 'wave' | 'paused' | 'victory' | 'defeat'} Phase
 * @typedef {'primary' | 'secondary'} WeaponId
 * @typedef {'straight' | 'spread'} TrajectoryId
 */

/**
 * @typedef {Object} WeaponDef
 * @property {WeaponId} id
 * @property {number} projectilesPerShot
 * @property {TrajectoryId} trajectory
 * @property {number} fireIntervalSec
 * @property {readonly number[]} spreadAnglesRad
 * @property {number} projectileSpeedPxPerSec
 * @property {false} pierce
 */

/**
 * @callback NumbersLogger
 * @param {{
 *   timestampMs: number,
 *   module: 'numbers',
 *   event: 'reset' | 'score' | 'shield-hit' | 'shield-ignored' | 'wave-enter' | 'fire-commit' | 'invulnerability-start' | 'timer-frozen',
 *   formulaId: string,
 *   input: Record<string, unknown>,
 *   output: Record<string, unknown>
 * }} record
 * @returns {void}
 */

export const SPEC = Object.freeze({
  initialScore: 0,
  initialWave: 1,
  initialShield: 5,
  shieldMax: 5,
  primaryFireIntervalSec: 0.12,
  primaryFireIntervalToleranceSec: 0.02,
  invulnerableSec: 0.8,
  scorePerWaveFactor: 25,
  firstWaveSpawnCount: 7,
  requiredLastWave: 10,
});

export const ALIGN = Object.freeze({
  secondaryProjectilesPerShot: 3,
  secondarySpreadAnglesRad: Object.freeze([-0.22, 0, 0.22]),
  projectileSpeedPxPerSec: 760,
  projectileHitRadius: 4,
});

const PRIMARY = Object.freeze({
  id: 'primary',
  projectilesPerShot: 1,
  trajectory: 'straight',
  fireIntervalSec: SPEC.primaryFireIntervalSec,
  spreadAnglesRad: Object.freeze([0]),
  projectileSpeedPxPerSec: ALIGN.projectileSpeedPxPerSec,
  pierce: false,
});

const SECONDARY = Object.freeze({
  id: 'secondary',
  projectilesPerShot: ALIGN.secondaryProjectilesPerShot,
  trajectory: 'spread',
  fireIntervalSec: SPEC.primaryFireIntervalSec,
  spreadAnglesRad: ALIGN.secondarySpreadAnglesRad,
  projectileSpeedPxPerSec: ALIGN.projectileSpeedPxPerSec,
  pierce: false,
});

const WEAPONS = Object.freeze({
  primary: PRIMARY,
  secondary: SECONDARY,
});

/** @type {NumbersLogger | null} */
let logger = null;

/** @type {() => number} */
let clock = defaultClock;

function defaultClock() {
  const perf = globalThis.performance;
  if (perf != null && typeof perf.now === 'function') {
    return perf.now();
  }
  return Date.now();
}

/**
 * State is already written by the caller. A throwing listener must not undo it.
 * @param {string} event
 * @param {string} formulaId
 * @param {Record<string, unknown>} input
 * @param {Record<string, unknown>} output
 */
function emit(event, formulaId, input, output) {
  if (typeof logger !== 'function') {
    return;
  }
  logger({
    timestampMs: clock(),
    module: 'numbers',
    event,
    formulaId,
    input,
    output,
  });
}

/**
 * @param {number} wave
 */
function assertWave(wave) {
  if (!Number.isInteger(wave) || wave < 1) {
    throw new RangeError('wave must be an integer >= 1');
  }
}

/**
 * @param {typeof PRIMARY} def
 * @returns {WeaponDef}
 */
function copyWeapon(def) {
  return Object.freeze({
    id: def.id,
    projectilesPerShot: def.projectilesPerShot,
    trajectory: def.trajectory,
    fireIntervalSec: def.fireIntervalSec,
    spreadAnglesRad: Object.freeze(def.spreadAnglesRad.slice()),
    projectileSpeedPxPerSec: def.projectileSpeedPxPerSec,
    pierce: false,
  });
}

/**
 * @param {string} id
 * @returns {typeof PRIMARY}
 */
function weaponById(id) {
  if (!Object.prototype.hasOwnProperty.call(WEAPONS, id)) {
    throw new RangeError(`unknown weaponId: ${String(id)}`);
  }
  return WEAPONS[id];
}

/**
 * @param {number} wave
 * @returns {number}
 */
export function spawnCount(wave) {
  assertWave(wave);
  if (wave === SPEC.initialWave) {
    return SPEC.firstWaveSpawnCount;
  }
  return 5 + wave * 2;
}

/**
 * @param {number} wave
 * @returns {number}
 */
export function targetHp(wave) {
  assertWave(wave);
  return 2 + Math.floor(wave / 3);
}

/**
 * @param {number} wave
 * @returns {number}
 */
export function scoreDeltaOnDestroy(wave) {
  assertWave(wave);
  return SPEC.scorePerWaveFactor * wave;
}

/**
 * @param {number} shield
 * @returns {number}
 */
export function nextShieldOnWaveEnter(shield) {
  return Math.min(SPEC.shieldMax, shield + 1);
}

/**
 * @param {{ wave: number, shield: number }} sessionLike
 * @param {Array<{ destroyed: boolean }>} targets
 * @param {number} spawnedThisWave
 * @returns {boolean}
 */
export function isWaveTenVictory(sessionLike, targets, spawnedThisWave) {
  if (sessionLike.wave !== SPEC.requiredLastWave) {
    return false;
  }
  if (!(sessionLike.shield >= 1)) {
    return false;
  }
  const required = spawnCount(SPEC.requiredLastWave);
  if (spawnedThisWave !== required) {
    return false;
  }
  if (!Array.isArray(targets) || targets.length !== spawnedThisWave) {
    return false;
  }
  return targets.every((target) => target.destroyed === true);
}

/**
 * @param {{ shield: number }} sessionLike
 * @returns {boolean}
 */
export function isDefeat(sessionLike) {
  return sessionLike.shield === 0;
}

/**
 * @param {number} hp
 * @returns {{ hp: number, destroyed: boolean }}
 */
export function reduceHp(hp) {
  if (typeof hp !== 'number' || !Number.isFinite(hp) || !(hp > 0)) {
    throw new RangeError('hp must be a finite number > 0');
  }
  const next = hp - 1;
  return { hp: next, destroyed: next <= 0 };
}

/**
 * @returns {NumbersSession}
 */
export function createSession() {
  return {
    score: SPEC.initialScore,
    wave: SPEC.initialWave,
    shield: SPEC.initialShield,
    fireCooldownRemainingSec: 0,
    invulnerableRemainingSec: 0,
    timeFrozen: false,
  };
}

/**
 * @param {NumbersSession} session
 * @returns {NumbersSession}
 */
export function resetSession(session) {
  session.score = SPEC.initialScore;
  session.wave = SPEC.initialWave;
  session.shield = SPEC.initialShield;
  session.fireCooldownRemainingSec = 0;
  session.invulnerableRemainingSec = 0;
  session.timeFrozen = false;
  emit('reset', 'initial-0-1-5', {}, {
    score: session.score,
    wave: session.wave,
    shield: session.shield,
    fireCooldownRemainingSec: session.fireCooldownRemainingSec,
    invulnerableRemainingSec: session.invulnerableRemainingSec,
    timeFrozen: session.timeFrozen,
  });
  return session;
}

/**
 * @param {NumbersSession} session
 * @returns {{
 *   score: number,
 *   wave: number,
 *   shield: number,
 *   shieldMax: 5,
 *   fireCooldownRemainingSec: number,
 *   invulnerableRemainingSec: number,
 *   timeFrozen: boolean
 * }}
 */
export function getState(session) {
  return {
    score: session.score,
    wave: session.wave,
    shield: session.shield,
    shieldMax: SPEC.shieldMax,
    fireCooldownRemainingSec: session.fireCooldownRemainingSec,
    invulnerableRemainingSec: session.invulnerableRemainingSec,
    timeFrozen: session.timeFrozen,
  };
}

/**
 * @param {NumbersSession} session
 * @param {boolean} frozen
 * @returns {void}
 */
export function setTimeFrozen(session, frozen) {
  session.timeFrozen = frozen;
  emit('timer-frozen', 'timer-frozen', { frozen }, { timeFrozen: session.timeFrozen });
}

/**
 * @param {NumbersSession} session
 * @param {number} dtSec
 * @returns {void}
 */
export function tickTimers(session, dtSec) {
  if (session.timeFrozen) {
    return;
  }
  session.fireCooldownRemainingSec = Math.max(0, session.fireCooldownRemainingSec - dtSec);
  session.invulnerableRemainingSec = Math.max(0, session.invulnerableRemainingSec - dtSec);
}

/**
 * @param {NumbersSession} session
 * @returns {boolean}
 */
export function isInvulnerable(session) {
  return session.invulnerableRemainingSec > 0;
}

/**
 * @param {NumbersSession} session
 * @returns {boolean}
 */
export function canFire(session) {
  return session.fireCooldownRemainingSec <= 0 && session.timeFrozen !== true;
}

/**
 * @param {NumbersSession} session
 * @returns {boolean}
 */
export function commitFire(session) {
  if (!canFire(session)) {
    return false;
  }
  session.fireCooldownRemainingSec = SPEC.primaryFireIntervalSec;
  emit('fire-commit', 'primary-fire-interval-0.12', {}, {
    fireCooldownRemainingSec: session.fireCooldownRemainingSec,
  });
  return true;
}

/**
 * @param {NumbersSession} session
 * @returns {{ score: number, delta: number, wave: number }}
 */
export function applyDestroyScore(session) {
  const wave = session.wave;
  const delta = scoreDeltaOnDestroy(wave);
  session.score += delta;
  const output = { score: session.score, delta, wave };
  emit('score', 'score-25-times-wave', { wave }, output);
  return output;
}

/**
 * @param {NumbersSession} session
 * @returns {{
 *   applied: boolean,
 *   shield: number,
 *   previousShield: number,
 *   invulnerableRemainingSec: number,
 *   defeat: boolean
 * }}
 */
export function applyShieldHit(session) {
  if (session.timeFrozen === true) {
    throw new Error('cannot apply a shield hit while time is frozen');
  }
  if (session.shield === 0) {
    throw new Error('shield is already 0');
  }
  if (session.invulnerableRemainingSec > 0) {
    const output = {
      applied: false,
      shield: session.shield,
      previousShield: session.shield,
      invulnerableRemainingSec: session.invulnerableRemainingSec,
      defeat: false,
    };
    emit('shield-ignored', 'shield-ignored-while-invulnerable', {
      shield: session.shield,
      invulnerableRemainingSec: session.invulnerableRemainingSec,
    }, output);
    return output;
  }
  if (!(session.shield >= 1)) {
    throw new Error('shield is already 0');
  }
  const previousShield = session.shield;
  session.shield = previousShield - 1;
  session.invulnerableRemainingSec = SPEC.invulnerableSec;
  const output = {
    applied: true,
    shield: session.shield,
    previousShield,
    invulnerableRemainingSec: session.invulnerableRemainingSec,
    defeat: session.shield === 0,
  };
  emit('shield-hit', 'shield-minus-one', { shield: previousShield }, output);
  emit('invulnerability-start', 'invulnerable-0.8', { shield: previousShield }, {
    invulnerableRemainingSec: session.invulnerableRemainingSec,
  });
  return output;
}

/**
 * @param {NumbersSession} session
 * @returns {{ wave: number, shield: number }}
 */
export function applyWaveEnter(session) {
  const wave = session.wave;
  const shield = session.shield;
  const waveOk = Number.isInteger(wave) && wave >= 1 && wave <= 9;
  if (!waveOk || !(shield >= 1)) {
    throw new Error('applyWaveEnter requires an integer wave from 1 to 9 and shield >= 1');
  }
  session.wave = wave + 1;
  session.shield = nextShieldOnWaveEnter(shield);
  const output = { wave: session.wave, shield: session.shield };
  emit('wave-enter', 'shield-min-5-plus-one', { wave, shield }, output);
  return output;
}

/**
 * @param {WeaponId} id
 * @returns {WeaponDef}
 */
export function getWeapon(id) {
  return copyWeapon(weaponById(id));
}

/**
 * @returns {[WeaponDef, WeaponDef]}
 */
export function listWeapons() {
  return [copyWeapon(PRIMARY), copyWeapon(SECONDARY)];
}

/**
 * @param {WeaponDef} a
 * @param {WeaponDef} b
 * @returns {boolean}
 */
export function weaponsDiffer(a, b) {
  return a.projectilesPerShot !== b.projectilesPerShot || a.trajectory !== b.trajectory;
}

/**
 * @param {WeaponId} weaponId
 * @param {{ x: number, y: number }} origin
 * @param {number} aimAngleRad
 * @returns {Array<{
 *   weaponId: WeaponId,
 *   trajectory: TrajectoryId,
 *   pierce: false,
 *   x: number,
 *   y: number,
 *   vx: number,
 *   vy: number
 * }>}
 */
export function createProjectileDescriptors(weaponId, origin, aimAngleRad) {
  const weapon = weaponById(weaponId);
  const speed = weapon.projectileSpeedPxPerSec;
  return weapon.spreadAnglesRad.map((offset) => {
    const angle = aimAngleRad + offset;
    return {
      weaponId: weapon.id,
      trajectory: weapon.trajectory,
      pierce: false,
      x: origin.x,
      y: origin.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
    };
  });
}

/**
 * @param {NumbersLogger | null} listener
 * @returns {void}
 */
export function setNumbersLogger(listener) {
  logger = listener;
}

/** @returns {void} */
export function clearNumbersLogger() {
  logger = null;
}

/**
 * @param {() => number} clockMs
 * @returns {void}
 */
export function setClock(clockMs) {
  clock = clockMs;
}
