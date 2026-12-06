import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as numbers from '../index.js';

const root = dirname(fileURLToPath(import.meta.url));
const REQUIRED_IDS = [
  'numbers-initial-state',
  'numbers-spawn-count-waves-1-to-10',
  'numbers-target-hp-waves-1-to-10',
  'numbers-score-delta-waves-1-to-10',
  'numbers-shield-on-wave-enter',
  'numbers-primary-interval',
  'numbers-fire-gate-ignores-tolerance',
  'numbers-invulnerability',
  'numbers-victory-predicate',
  'numbers-defeat-predicate',
  'numbers-restart',
  'numbers-weapons-differ',
  'numbers-frozen-timers',
];

const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));

let stamp = 0;
function now() {
  stamp += 1;
  return stamp;
}
numbers.setClock(now);

/**
 * @param {unknown} a
 * @param {unknown} b
 * @returns {boolean}
 */
function deepEqual(a, b) {
  if (a === b) {
    return true;
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) {
      return false;
    }
    return a.every((item, index) => deepEqual(item, b[index]));
  }
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) {
    return false;
  }
  return aKeys.every((key) => Object.prototype.hasOwnProperty.call(b, key) && deepEqual(a[key], b[key]));
}

/**
 * @param {number} count
 * @param {number} destroyedCount
 */
function makeTargets(count, destroyedCount) {
  return Array.from({ length: count }, (_, index) => ({ destroyed: index < destroyedCount }));
}

/**
 * @param {import('../index.js').WeaponDef} weapon
 * @param {Array<{ weaponId: string, trajectory: string, pierce: false, x: number, y: number, vx: number, vy: number }>} descriptors
 * @param {{ x: number, y: number }} origin
 * @param {number} aimAngleRad
 */
function descriptorsFollowWeapon(weapon, descriptors, origin, aimAngleRad) {
  if (descriptors.length !== weapon.projectilesPerShot) {
    return false;
  }
  return descriptors.every((descriptor, index) => {
    const angle = aimAngleRad + weapon.spreadAnglesRad[index];
    const speed = weapon.projectileSpeedPxPerSec;
    return descriptor.weaponId === weapon.id
      && descriptor.trajectory === weapon.trajectory
      && descriptor.pierce === false
      && descriptor.x === origin.x
      && descriptor.y === origin.y
      && descriptor.vx === Math.cos(angle) * speed
      && descriptor.vy === Math.sin(angle) * speed;
  });
}

const runners = {
  'numbers-initial-state'() {
    const session = numbers.createSession();
    const copy = numbers.getState(session);
    copy.score = 1;
    return {
      score: session.score,
      wave: session.wave,
      shield: session.shield,
      fireCooldownRemainingSec: session.fireCooldownRemainingSec,
      invulnerableRemainingSec: session.invulnerableRemainingSec,
      timeFrozen: session.timeFrozen,
    };
  },
  'numbers-spawn-count-waves-1-to-10'(input) {
    return { spawnCount: input.waves.map((wave) => numbers.spawnCount(wave)) };
  },
  'numbers-target-hp-waves-1-to-10'(input) {
    return { targetHp: input.waves.map((wave) => numbers.targetHp(wave)) };
  },
  'numbers-score-delta-waves-1-to-10'(input) {
    return { scoreDeltaOnDestroy: input.waves.map((wave) => numbers.scoreDeltaOnDestroy(wave)) };
  },
  'numbers-shield-on-wave-enter'(input) {
    const nextShieldOnWaveEnter = {};
    for (const shield of input.nextShield) {
      nextShieldOnWaveEnter[String(shield)] = numbers.nextShieldOnWaveEnter(shield);
    }
    const entering = numbers.createSession();
    entering.wave = input.enter.wave;
    entering.shield = input.enter.shield;
    const entered = numbers.applyWaveEnter(entering);

    const atTen = numbers.createSession();
    atTen.wave = input.rejectWave10.wave;
    atTen.shield = input.rejectWave10.shield;
    const beforeTen = numbers.getState(atTen);
    let wave10Throws = false;
    try {
      numbers.applyWaveEnter(atTen);
    } catch (error) {
      wave10Throws = error instanceof Error;
    }
    const atZero = numbers.createSession();
    atZero.wave = input.rejectShield0.wave;
    atZero.shield = input.rejectShield0.shield;
    const beforeZero = numbers.getState(atZero);
    let shield0Throws = false;
    try {
      numbers.applyWaveEnter(atZero);
    } catch (error) {
      shield0Throws = error instanceof Error;
    }
    return {
      nextShieldOnWaveEnter,
      applyWaveEnter: entered,
      wave10Throws,
      wave10Session: numbers.getState(atTen),
      wave10Unchanged: deepEqual(numbers.getState(atTen), beforeTen),
      shield0Throws,
      shield0Session: numbers.getState(atZero),
      shield0Unchanged: deepEqual(numbers.getState(atZero), beforeZero),
    };
  },
  'numbers-primary-interval'(input) {
    const session = numbers.createSession();
    const committed = numbers.commitFire(session);
    const cooldownAfterCommit = session.fireCooldownRemainingSec;
    const canFireImmediatelyAfterCommit = numbers.canFire(session);
    numbers.tickTimers(session, input.tickSec);
    return {
      fireIntervalSec: numbers.getWeapon('primary').fireIntervalSec,
      committed,
      cooldownAfterCommit,
      canFireImmediatelyAfterCommit,
      canFireAfterTick012: numbers.canFire(session),
    };
  },
  'numbers-fire-gate-ignores-tolerance'(input) {
    const session = numbers.createSession();
    numbers.commitFire(session);
    numbers.tickTimers(session, input.tickSec);
    return { canFireAfterTick010: numbers.canFire(session) };
  },
  'numbers-invulnerability'() {
    const session = numbers.createSession();
    const first = numbers.applyShieldHit(session);
    const shieldAfterFirst = session.shield;
    const invulnerableAfterFirst = session.invulnerableRemainingSec;
    const second = numbers.applyShieldHit(session);
    return {
      firstApplied: first.applied,
      shieldAfterFirst,
      invulnerableAfterFirst,
      secondApplied: second.applied,
      shieldAfterSecond: session.shield,
      invulnerableAfterSecond: session.invulnerableRemainingSec,
    };
  },
  'numbers-victory-predicate'(input) {
    const check = (spec) => numbers.isWaveTenVictory(
      { wave: spec.wave, shield: spec.shield },
      makeTargets(spec.spawnedThisWave, spec.destroyed),
      spec.spawnedThisWave,
    );
    return {
      allDestroyedShield1: check(input.fullShield1),
      allDestroyedShield5: check(input.fullShield5),
      oneNotDestroyed: check(input.missingOne),
      shield0: check(input.noShield),
      waveNot10: check(input.otherWave),
    };
  },
  'numbers-defeat-predicate'(input) {
    return {
      shield0: numbers.isDefeat({ shield: input.shield0 }),
      shield1: numbers.isDefeat({ shield: input.shield1 }),
    };
  },
  'numbers-restart'(input) {
    const session = numbers.createSession();
    session.score = input.score;
    session.wave = input.wave;
    session.shield = input.shield;
    numbers.commitFire(session);
    numbers.applyShieldHit(session);
    numbers.setTimeFrozen(session, true);
    numbers.resetSession(session);
    return {
      score: session.score,
      wave: session.wave,
      shield: session.shield,
      fireCooldownRemainingSec: session.fireCooldownRemainingSec,
      invulnerableRemainingSec: session.invulnerableRemainingSec,
      timeFrozen: session.timeFrozen,
    };
  },
  'numbers-weapons-differ'(input) {
    const primary = numbers.getWeapon('primary');
    const secondary = numbers.getWeapon('secondary');
    const primaryDesc = numbers.createProjectileDescriptors('primary', input.origin, input.aimAngleRad);
    const secondaryDesc = numbers.createProjectileDescriptors('secondary', input.origin, input.aimAngleRad);
    return {
      primaryProjectilesPerShot: primary.projectilesPerShot,
      primaryTrajectory: primary.trajectory,
      primaryFireIntervalSec: primary.fireIntervalSec,
      secondaryProjectilesPerShot: secondary.projectilesPerShot,
      secondaryTrajectory: secondary.trajectory,
      secondaryFireIntervalSec: secondary.fireIntervalSec,
      secondarySpreadAnglesRad: [...secondary.spreadAnglesRad],
      weaponsDiffer: numbers.weaponsDiffer(primary, secondary),
      primarySpeed: primary.projectileSpeedPxPerSec,
      secondarySpeed: secondary.projectileSpeedPxPerSec,
      sameSpeed: primary.projectileSpeedPxPerSec === secondary.projectileSpeedPxPerSec,
      primaryDescriptorCount: primaryDesc.length,
      secondaryDescriptorCount: secondaryDesc.length,
      descriptorsFollowWeapon: descriptorsFollowWeapon(primary, primaryDesc, input.origin, input.aimAngleRad)
        && descriptorsFollowWeapon(secondary, secondaryDesc, input.origin, input.aimAngleRad),
    };
  },
  'numbers-frozen-timers'(input) {
    const session = numbers.createSession();
    numbers.commitFire(session);
    numbers.applyShieldHit(session);
    const beforeFire = session.fireCooldownRemainingSec;
    const beforeInv = session.invulnerableRemainingSec;
    numbers.setTimeFrozen(session, true);
    numbers.tickTimers(session, input.dtSec);
    return {
      fireCooldownRemainingSec: session.fireCooldownRemainingSec,
      invulnerableRemainingSec: session.invulnerableRemainingSec,
      unchanged: session.fireCooldownRemainingSec === beforeFire
        && session.invulnerableRemainingSec === beforeInv,
    };
  },
};

/**
 * @param {object} record
 * @param {string} caseId
 */
function logLine(record, caseId) {
  const line = {
    timestampMs: record.timestampMs,
    module: 'numbers',
    caseId,
    event: record.event,
    input: record.input,
    output: record.output,
  };
  if (Object.prototype.hasOwnProperty.call(record, 'formulaId')) {
    line.formulaId = record.formulaId;
  }
  return line;
}

const failures = [];
const source = manifest.specSource ?? {};
if (manifest.module !== 'numbers'
  || source.repo !== 'jonesrbo7-star/game-asset-base'
  || source.pr !== 2
  || source.commit !== 'c46e04299fd3e7a94dccaaffc4dea9e752568894'
  || source.path !== 'specs/spec.md') {
  failures.push({ caseId: null, reason: 'specSource' });
}
const manifestIds = Array.isArray(manifest.cases) ? manifest.cases.map((item) => item.caseId) : [];
if (!deepEqual(manifestIds, REQUIRED_IDS)) {
  failures.push({ caseId: null, reason: 'case-list', actual: manifestIds });
}

mkdirSync(join(root, 'logs'), { recursive: true });

for (const specCase of manifest.cases ?? []) {
  const caseId = specCase.caseId;
  const runner = runners[caseId];
  if (typeof runner !== 'function') {
    failures.push({ caseId, reason: 'missing-runner' });
    continue;
  }
  const casePath = join(root, 'cases', `${caseId}.json`);
  let fileCase;
  try {
    fileCase = JSON.parse(readFileSync(casePath, 'utf8'));
  } catch (error) {
    failures.push({ caseId, reason: 'case-file', message: String(error) });
    continue;
  }
  if (!deepEqual(fileCase, specCase)) {
    failures.push({ caseId, reason: 'case-file-mismatch' });
  }
  if (specCase.logRequired !== true || specCase.recordingRequired !== false || specCase.recordingPath !== null) {
    failures.push({ caseId, reason: 'evidence-flags' });
  }
  if (specCase.logPath !== `evidence/logs/${caseId}.jsonl`) {
    failures.push({ caseId, reason: 'log-path' });
  }

  stamp = 0;
  const lines = [];
  numbers.setNumbersLogger((record) => {
    lines.push(logLine(record, caseId));
  });
  let actual;
  try {
    actual = runner(specCase.input);
  } catch (error) {
    failures.push({ caseId, reason: 'threw', message: error instanceof Error ? error.message : String(error) });
    numbers.clearNumbersLogger();
    continue;
  }
  lines.push(logLine({
    timestampMs: now(),
    module: 'numbers',
    event: 'assert',
    input: specCase.input,
    output: actual,
  }, caseId));
  const text = `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`;
  writeFileSync(join(root, 'logs', `${caseId}.jsonl`), text);
  if (!deepEqual(actual, specCase.expectedOutput)) {
    failures.push({ caseId, reason: 'output', actual, expected: specCase.expectedOutput });
  }
}
numbers.clearNumbersLogger();

const ok = failures.length === 0;
const summary = {
  module: 'numbers',
  ok,
  cases: REQUIRED_IDS,
};
if (!ok) {
  summary.failures = failures;
}
console.log(JSON.stringify(summary));
process.exit(ok ? 0 : 1);
