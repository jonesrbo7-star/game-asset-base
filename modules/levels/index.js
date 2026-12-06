/**
 * 关卡流程：开始、第 1 波到第 10 波、暂停、继续、胜利、失败、重新开始。
 * 布局、节奏和挑战设计仍在 content/levels/，这里不重写那些图。
 * 生成数量和生命值只向数值模块查询。入场和位移只调用 AI。
 * 不导入碰撞、渲染、镜头或音频。
 */

import {
  ALIGN as numbersAlign,
  SPEC,
  applyWaveEnter,
  canFire,
  commitFire,
  createProjectileDescriptors,
  createSession,
  getState,
  getWeapon,
  isDefeat,
  isWaveTenVictory,
  resetSession,
  setTimeFrozen,
  spawnCount,
  targetHp,
  tickTimers,
} from '../numbers/index.js';
import { planLavaCometEntry, stepLavaComet } from '../ai/index.js';

export const ALIGN = Object.freeze({
  spawnIntervalSec: 0.8,
  protectedObjectRadius: 36,
});

/** @type {((record: object) => void) | null} */
let logger = null;

/** @type {() => number} */
let clock = defaultClock;

const projectileSerial = new WeakMap();

function defaultClock() {
  const perf = globalThis.performance;
  if (perf != null && typeof perf.now === 'function') return perf.now();
  return Date.now();
}

function emit(event, input, output) {
  if (typeof logger !== 'function') return;
  logger({
    timestampMs: clock(),
    module: 'levels',
    event,
    input,
    output,
  });
}

function assertRunPhase(run, allowed, name) {
  if (!allowed.includes(run.phase)) {
    throw new Error(`${name} cannot run while phase is ${run.phase}`);
  }
}

/**
 * §9.4 要求帧增量落在 0 到 0.1。§11.4 又要求直接 tick(run, 0.8)。
 * 因此正好等于生成间隔的增量也放行，更大的值仍然抛出 RangeError。
 * @param {number} dtSec
 */
function assertDt(dtSec) {
  if (typeof dtSec !== 'number' || !Number.isFinite(dtSec) || dtSec < 0) {
    throw new RangeError('dtSec must be a finite number >= 0');
  }
  if (dtSec > 0.1 && dtSec !== ALIGN.spawnIntervalSec) {
    throw new RangeError('dtSec must be <= 0.1, or exactly the spawn interval');
  }
}

function makeProtectedObject(width, height) {
  const x = width / 2;
  const y = (height * 11) / 20;
  const r = ALIGN.protectedObjectRadius;
  return {
    id: 'protected-object',
    role: 'protected',
    x,
    y,
    bounds: { shape: 'circle', x, y, r },
    collidable: true,
    visible: true,
  };
}

function circlesTouch(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const reach = a.r + b.r;
  return dx * dx + dy * dy <= reach * reach;
}

function fullyOutside(target, playfield) {
  const r = target.radius;
  return (
    target.x + r <= 0 ||
    target.x - r >= playfield.width ||
    target.y + r <= 0 ||
    target.y - r >= playfield.height
  );
}

function outcomeOf(run) {
  const state = getState(run.session);
  return {
    phase: run.phase,
    score: state.score,
    wave: state.wave,
    shield: state.shield,
  };
}

function spawnOne(run) {
  const spawnIndex = run.spawnedThisWave;
  const motion = planLavaCometEntry({
    playfield: { width: run.playfield.width, height: run.playfield.height },
    protectedObject: { x: run.protectedObject.x, y: run.protectedObject.y },
    spawnIndex,
  });
  const wave = getState(run.session).wave;
  const hp = targetHp(wave);
  const target = {
    id: `lava-comet-${wave}-${spawnIndex}`,
    kind: 'lava-comet',
    x: motion.x,
    y: motion.y,
    vx: motion.vx,
    vy: motion.vy,
    radius: motion.radius,
    entrySide: motion.entrySide,
    policy: motion.policy,
    hp,
    alive: true,
    collidable: true,
    destroyed: false,
    exitReason: null,
    bounds: { shape: 'circle', x: motion.x, y: motion.y, r: motion.radius },
    bornThisFrame: true,
  };
  run.targets.push(target);
  run.spawnedThisWave += 1;
  emit('spawn', { wave, spawnIndex }, {
    spawnIndex,
    entrySide: motion.entrySide,
    hp,
    wave,
  });
}

/**
 * @param {{ width?: number, height?: number }} [options]
 * @returns {import('./index.js').Run}
 */
export function createRun(options) {
  const opts = options == null ? {} : options;
  const width = opts.width === undefined ? 1280 : opts.width;
  const height = opts.height === undefined ? 720 : opts.height;
  if (!Number.isFinite(width) || !(width > 0) || !Number.isFinite(height) || !(height > 0)) {
    throw new RangeError('width and height must be finite numbers > 0');
  }
  return {
    phase: 'start',
    session: createSession(),
    playfield: { width, height },
    protectedObject: makeProtectedObject(width, height),
    targets: [],
    projectiles: [],
    weaponId: 'primary',
    spawnedThisWave: 0,
    spawnCooldownSec: ALIGN.spawnIntervalSec,
  };
}

/** @param {ReturnType<typeof createRun>} run */
export function start(run) {
  assertRunPhase(run, ['start'], 'start');
  resetSession(run.session);
  run.phase = 'wave';
  run.weaponId = 'primary';
  run.targets = [];
  run.projectiles = [];
  run.spawnedThisWave = 0;
  run.spawnCooldownSec = ALIGN.spawnIntervalSec;
  emit('phase', { action: 'start' }, { phase: run.phase, weaponId: run.weaponId });
}

/** @param {ReturnType<typeof createRun>} run */
export function pause(run) {
  assertRunPhase(run, ['wave'], 'pause');
  run.phase = 'paused';
  setTimeFrozen(run.session, true);
  const state = getState(run.session);
  emit('phase', { action: 'pause' }, {
    phase: run.phase,
    score: state.score,
    wave: state.wave,
    shield: state.shield,
  });
}

/** @param {ReturnType<typeof createRun>} run */
export function resume(run) {
  assertRunPhase(run, ['paused'], 'resume');
  setTimeFrozen(run.session, false);
  run.phase = 'wave';
  emit('phase', { action: 'resume' }, { phase: run.phase });
}

/** @param {ReturnType<typeof createRun>} run */
export function restart(run) {
  resetSession(run.session);
  run.phase = 'wave';
  run.weaponId = 'primary';
  run.targets = [];
  run.projectiles = [];
  run.spawnedThisWave = 0;
  run.spawnCooldownSec = ALIGN.spawnIntervalSec;
  const state = getState(run.session);
  emit('restart', {}, {
    phase: run.phase,
    score: state.score,
    wave: state.wave,
    shield: state.shield,
    weaponId: run.weaponId,
    targetsLength: run.targets.length,
  });
}

/** @param {ReturnType<typeof createRun>} run */
export function switchWeapon(run) {
  assertRunPhase(run, ['wave', 'paused'], 'switchWeapon');
  const from = run.weaponId;
  run.weaponId = from === 'primary' ? 'secondary' : 'primary';
  const weapon = getWeapon(run.weaponId);
  emit('weapon-switch', { from }, { weaponId: run.weaponId });
  return weapon;
}

/** @param {ReturnType<typeof createRun>} run */
export function getWeaponId(run) {
  return run.weaponId;
}

/** @param {ReturnType<typeof createRun>} run */
export function getHudState(run) {
  const state = getState(run.session);
  return {
    score: state.score,
    wave: state.wave,
    shield: state.shield,
    shieldMax: state.shieldMax,
    phase: run.phase,
    weaponId: run.weaponId,
    fireCooldownRemainingSec: state.fireCooldownRemainingSec,
    invulnerableRemainingSec: state.invulnerableRemainingSec,
  };
}

/** @param {ReturnType<typeof createRun>} run */
export function getOutcome(run) {
  return outcomeOf(run);
}

/** @param {ReturnType<typeof createRun>} run */
export function getProtectedObject(run) {
  return run.protectedObject;
}

/** @param {number} wave */
export function getSpawnSchedule(wave) {
  return {
    count: spawnCount(wave),
    intervalSec: ALIGN.spawnIntervalSec,
  };
}

/** @param {ReturnType<typeof createRun>} run @param {number} dtSec */
export function tick(run, dtSec) {
  if (run.phase !== 'wave') {
    throw new Error('tick cannot run while phase is not wave');
  }
  assertDt(dtSec);
  tickTimers(run.session, dtSec);
  for (const target of run.targets) target.bornThisFrame = false;
  for (const projectile of run.projectiles) projectile.bornThisFrame = false;

  run.spawnCooldownSec -= dtSec;
  const schedule = getSpawnSchedule(getState(run.session).wave);
  while (run.spawnedThisWave < schedule.count && run.spawnCooldownSec <= 0) {
    spawnOne(run);
    run.spawnCooldownSec += ALIGN.spawnIntervalSec;
  }

  const protectedCircle = run.protectedObject.bounds;
  for (const target of run.targets) {
    if (!(target.alive && target.collidable)) continue;
    const beforeX = target.x;
    const beforeY = target.y;
    const beforeTouch = circlesTouch(
      { x: beforeX, y: beforeY, r: target.radius },
      protectedCircle,
    );
    stepLavaComet(target, { x: run.protectedObject.x, y: run.protectedObject.y }, dtSec);
    const afterTouch = circlesTouch(
      { x: target.x, y: target.y, r: target.radius },
      protectedCircle,
    );
    if (beforeTouch && !afterTouch) {
      target.x = beforeX;
      target.y = beforeY;
    }
    target.bounds.x = target.x;
    target.bounds.y = target.y;
    if (fullyOutside(target, run.playfield)) {
      target.collidable = false;
      target.exitReason = 'exit';
    }
  }
}

/**
 * @param {ReturnType<typeof createRun>} run
 * @param {{ x: number, y: number }} origin
 */
export function aimAngleToNearestTarget(run, origin) {
  let best = null;
  let bestDistance = Infinity;
  for (const target of run.targets) {
    if (!target.collidable) continue;
    const dx = target.x - origin.x;
    const dy = target.y - origin.y;
    const distance = dx * dx + dy * dy;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = target;
    }
  }
  if (!best) return 0;
  return Math.atan2(best.y - origin.y, best.x - origin.x);
}

/**
 * @param {ReturnType<typeof createRun>} run
 * @param {{ origin: { x: number, y: number }, aimAngleRad: number, aimMode: 'pointer' | 'auto-nearest' }} shot
 */
export function tryFire(run, shot) {
  if (run.phase !== 'wave' || !canFire(run.session)) return [];
  if (!commitFire(run.session)) return [];
  const aimAngleRad = shot.aimMode === 'auto-nearest'
    ? aimAngleToNearestTarget(run, shot.origin)
    : shot.aimAngleRad;
  const descriptors = createProjectileDescriptors(run.weaponId, shot.origin, aimAngleRad);
  const serial = projectileSerial.get(run) ?? 0;
  const created = descriptors.map((descriptor, index) => {
    const projectile = {
      id: `projectile-${serial + index}`,
      weaponId: descriptor.weaponId,
      trajectory: descriptor.trajectory,
      alive: true,
      vx: descriptor.vx,
      vy: descriptor.vy,
      bounds: {
        shape: 'circle',
        x: descriptor.x,
        y: descriptor.y,
        r: numbersAlign.projectileHitRadius,
      },
      bornThisFrame: true,
    };
    run.projectiles.push(projectile);
    return projectile;
  });
  projectileSerial.set(run, serial + created.length);
  emit('fire', { aimMode: shot.aimMode, weaponId: run.weaponId }, {
    count: created.length,
    weaponId: run.weaponId,
  });
  return created;
}

/** @param {ReturnType<typeof createRun>} run */
export function resolveAfterCollision(run) {
  if (run.phase !== 'wave') {
    throw new Error('resolveAfterCollision cannot run while phase is not wave');
  }
  if (isDefeat(run.session)) {
    run.phase = 'defeat';
    const outcome = outcomeOf(run);
    emit('defeat', {}, outcome);
    return outcome;
  }
  if (isWaveTenVictory(run.session, run.targets, run.spawnedThisWave)) {
    run.phase = 'victory';
    const outcome = outcomeOf(run);
    emit('victory', {}, outcome);
    return outcome;
  }
  const state = getState(run.session);
  if (state.wave < SPEC.requiredLastWave) {
    const count = spawnCount(state.wave);
    const cleared = run.spawnedThisWave === count
      && run.targets.length === count
      && run.targets.every((target) => target.destroyed || !target.collidable);
    if (cleared) {
      applyWaveEnter(run.session);
      run.targets = [];
      run.projectiles = [];
      run.spawnedThisWave = 0;
      run.spawnCooldownSec = ALIGN.spawnIntervalSec;
      run.phase = 'wave';
      const outcome = outcomeOf(run);
      emit('wave-advance', { fromWave: state.wave }, outcome);
      return outcome;
    }
  }
  if (state.wave === SPEC.requiredLastWave && run.spawnedThisWave === spawnCount(state.wave)) {
    emit('blocked-victory', { spawnedThisWave: run.spawnedThisWave }, {
      reason: 'not-all-destroyed',
      phase: run.phase,
      wave: state.wave,
      shield: state.shield,
    });
  }
  return outcomeOf(run);
}

/** @param {((record: object) => void) | null} listener */
export function setLevelsLogger(listener) {
  logger = listener;
}

export function clearLevelsLogger() {
  logger = null;
}

/** @param {() => number} clockMs */
export function setClock(clockMs) {
  clock = clockMs;
}
