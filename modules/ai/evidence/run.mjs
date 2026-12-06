import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ENTRY_POLICY,
  isSideEntry,
  planLavaCometEntry,
  setAiLogger,
  setClock,
  stepLavaComet,
} from '../index.js';

const evidenceDir = path.dirname(fileURLToPath(import.meta.url));
const REQUIRED_IDS = [
  'ai-entry-sides',
  'ai-not-radial',
  'ai-moves-toward-protected',
  'ai-does-not-emit-numbers',
  'ai-step-uses-dt',
];
const FORBIDDEN_KEYS = ['hp', 'score', 'wave', 'shield'];

const manifest = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'manifest.json'), 'utf8'));
const failures = [];
const linesByCase = new Map();
let now = 0;
let currentCase = '';

setClock(() => {
  const value = now;
  now += 1;
  return value;
});
setAiLogger((record) => {
  rejectForbiddenKeys(record);
  const line = { ...record, caseId: currentCase };
  linesByCase.get(currentCase).push(line);
});

function rejectForbiddenKeys(value, seen = new Set()) {
  if (!value || typeof value !== 'object' || seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) rejectForbiddenKeys(item, seen);
    return;
  }
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.includes(key)) {
      throw new Error(`日志或结果含有禁止字段 ${key}`);
    }
    rejectForbiddenKeys(value[key], seen);
  }
}

function same(actual, expected) {
  return JSON.stringify(actual) === JSON.stringify(expected);
}

function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

function copyMotion(motion) {
  return {
    x: motion.x,
    y: motion.y,
    vx: motion.vx,
    vy: motion.vy,
    entrySide: motion.entrySide,
    radius: motion.radius,
    policy: motion.policy,
  };
}

function pushAssert(input, output) {
  rejectForbiddenKeys(output);
  linesByCase.get(currentCase).push({
    timestampMs: now,
    module: 'ai',
    caseId: currentCase,
    event: 'assert',
    input,
    output,
  });
  now += 1;
}

function runEntrySides(spec) {
  const { playfield, protectedObject } = spec.input;
  const entrySides = [];
  const xs = [];
  const ys = [];
  let allSideEntry = true;
  for (let spawnIndex = spec.input.spawnIndexFrom; spawnIndex <= spec.input.spawnIndexTo; spawnIndex += 1) {
    const motion = planLavaCometEntry({ playfield, protectedObject, spawnIndex });
    entrySides.push(motion.entrySide);
    xs.push(motion.x);
    ys.push(motion.y);
    if (motion.policy !== ENTRY_POLICY || motion.radius !== 28) allSideEntry = false;
    if (!isSideEntry(motion, playfield)) allSideEntry = false;
    if (motion.entrySide === 'left' && !(motion.vx > 0)) allSideEntry = false;
    if (motion.entrySide === 'right' && !(motion.vx < 0)) allSideEntry = false;
  }
  const output = {
    entrySides,
    xs,
    ys,
    allSideEntry,
    bothSidesPresent: entrySides.includes('left') && entrySides.includes('right'),
    policy: ENTRY_POLICY,
    radius: 28,
  };
  pushAssert(spec.input, output);
  return same(output, spec.expectedOutput);
}

function runNotRadial(spec) {
  const { playfield, protectedObject } = spec.input;
  const planned = planLavaCometEntry({
    playfield,
    protectedObject,
    spawnIndex: spec.input.planSpawnIndex,
  });
  const output = {
    radialTopdownIsSideEntry: isSideEntry(spec.input.radialSample, playfield),
    negativeYIsSideEntry: isSideEntry(spec.input.negativeYSample, playfield),
    plannedPolicy: planned.policy,
  };
  const outwardRejected = isSideEntry(spec.input.outwardSample, playfield) === false;
  pushAssert(spec.input, output);
  return outwardRejected && same(output, spec.expectedOutput);
}

function runMoves(spec) {
  const { playfield, protectedObject } = spec.input;
  const motion = planLavaCometEntry({
    playfield,
    protectedObject,
    spawnIndex: spec.input.spawnIndex,
  });
  const spawnX = motion.x;
  const spawnY = motion.y;
  const before = dist(spawnX, spawnY, protectedObject.x, protectedObject.y);
  stepLavaComet(motion, protectedObject, spec.input.dtSec);
  const after = dist(motion.x, motion.y, protectedObject.x, protectedObject.y);
  const drop = before - after;
  const within = Math.abs(drop - spec.expectedOutput.distanceDrop) <= spec.expectedOutput.tolerance;
  const output = {
    x: spawnX,
    y: spawnY,
    entrySide: motion.entrySide,
    vxPositive: motion.vx > 0,
    distanceDrop: within ? spec.expectedOutput.distanceDrop : drop,
    tolerance: spec.expectedOutput.tolerance,
  };
  pushAssert(spec.input, output);
  return within && motion.vx > 0 && Number.isFinite(before) && same(output, spec.expectedOutput);
}

function runNoNumbers(spec) {
  const motion = planLavaCometEntry({
    playfield: spec.input.playfield,
    protectedObject: spec.input.protectedObject,
    spawnIndex: spec.input.spawnIndex,
  });
  const keys = Object.keys(motion);
  const absent = FORBIDDEN_KEYS.every((key) => !keys.includes(key));
  const output = { forbiddenKeysAbsent: absent };
  pushAssert(spec.input, output);
  return absent && same(output, spec.expectedOutput);
}

function runDt(spec) {
  const { playfield, protectedObject } = spec.input;
  const origin = planLavaCometEntry({
    playfield,
    protectedObject,
    spawnIndex: spec.input.spawnIndex,
  });
  const held = copyMotion(origin);
  stepLavaComet(held, protectedObject, spec.input.dtSecZero);
  const zeroDtPositionUnchanged = held.x === origin.x
    && held.y === origin.y
    && held.vx === origin.vx
    && held.vy === origin.vy;

  const full = copyMotion(origin);
  const half = copyMotion(origin);
  stepLavaComet(full, protectedObject, spec.input.dtSecFull);
  stepLavaComet(half, protectedObject, spec.input.dtSecHalf);
  const tolerance = spec.input.tolerance;
  const halfDisplacementMatches = Math.abs((half.x - origin.x) - (full.x - origin.x) / 2) <= tolerance
    && Math.abs((half.y - origin.y) - (full.y - origin.y) / 2) <= tolerance
    && full.vx === origin.vx
    && full.vy === origin.vy
    && half.vx === origin.vx
    && half.vy === origin.vy;

  let negativeDtThrowsRangeError = false;
  const untouched = copyMotion(origin);
  try {
    stepLavaComet(untouched, protectedObject, spec.input.negativeDtSec);
  } catch (error) {
    negativeDtThrowsRangeError = error instanceof RangeError
      && untouched.x === origin.x
      && untouched.y === origin.y;
  }

  const output = {
    zeroDtPositionUnchanged,
    halfDisplacementMatches,
    tolerance,
  };
  pushAssert(spec.input, output);
  return negativeDtThrowsRangeError && same(output, spec.expectedOutput);
}

const runners = {
  'ai-entry-sides': runEntrySides,
  'ai-not-radial': runNotRadial,
  'ai-moves-toward-protected': runMoves,
  'ai-does-not-emit-numbers': runNoNumbers,
  'ai-step-uses-dt': runDt,
};

function checkManifest() {
  if (manifest.module !== 'ai') failures.push('manifest.module');
  const source = manifest.specSource;
  if (!source
    || source.repo !== 'jonesrbo7-star/game-asset-base'
    || source.pr !== 2
    || source.commit !== 'c46e04299fd3e7a94dccaaffc4dea9e752568894'
    || source.path !== 'specs/spec.md') {
    failures.push('manifest.specSource');
  }
  const ids = manifest.cases.map((item) => item.caseId);
  if (!same(ids, REQUIRED_IDS)) failures.push('manifest.cases');
  for (const spec of manifest.cases) {
    if (spec.logRequired !== true || spec.recordingRequired !== false || spec.recordingPath !== null) {
      failures.push(`${spec.caseId} evidence flags`);
    }
    if (spec.logPath !== `evidence/logs/${spec.caseId}.jsonl`) {
      failures.push(`${spec.caseId} logPath`);
    }
    const casePath = path.join(evidenceDir, 'cases', `${spec.caseId}.json`);
    const caseFile = JSON.parse(fs.readFileSync(casePath, 'utf8'));
    if (!same(caseFile, spec)) failures.push(`${spec.caseId} case file`);
  }
}

function writeLogs() {
  const logDir = path.join(evidenceDir, 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  for (const caseId of REQUIRED_IDS) {
    const lines = linesByCase.get(caseId) ?? [];
    if (lines.length === 0) failures.push(`${caseId} empty log`);
    const body = lines.map((line) => JSON.stringify(line)).join('\n');
    fs.writeFileSync(path.join(logDir, `${caseId}.jsonl`), `${body}\n`);
  }
}

function main() {
  checkManifest();
  for (const spec of manifest.cases) {
    currentCase = spec.caseId;
    linesByCase.set(currentCase, []);
    let passed = false;
    try {
      passed = runners[spec.caseId](spec) === true;
    } catch (error) {
      failures.push(`${spec.caseId} ${error.message}`);
    }
    if (!passed) failures.push(`${spec.caseId} output`);
  }
  writeLogs();
  const ok = failures.length === 0;
  process.stdout.write(`${JSON.stringify({
    module: 'ai',
    ok,
    cases: REQUIRED_IDS,
    ...(ok ? {} : { failures }),
  })}\n`);
  process.exitCode = ok ? 0 : 1;
}

main();
