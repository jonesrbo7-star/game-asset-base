/**
 * 重跑关卡证据。导入入口，执行第 11.4 节的十个用例，覆盖日志。
 * 本文件在导入入口时就会加载数值模块和 AI 模块。两者不在本分支时进程以 1 退出。
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getWeapon, weaponsDiffer } from '../../numbers/index.js';
import {
  clearLevelsLogger,
  createRun,
  getHudState,
  getOutcome,
  getProtectedObject,
  getWeaponId,
  pause,
  resolveAfterCollision,
  restart,
  resume,
  setClock,
  setLevelsLogger,
  start,
  switchWeapon,
  tick,
} from '../index.js';

const root = dirname(fileURLToPath(import.meta.url));
const specSource = {
  repo: 'jonesrbo7-star/game-asset-base',
  pr: 2,
  commit: 'c46e04299fd3e7a94dccaaffc4dea9e752568894',
  path: 'specs/spec.md',
};

const caseDefs = [
  {
    caseId: 'levels-start-initial-hud',
    title: '开始前后 HUD 为 0、1、5，开始后进入 wave',
    specSections: ['2.7.1', '2.7.2'],
    specRows: [10, 11],
    coreFunctions: ['C2'],
    input: { action: 'createRun then start' },
    expectedOutput: {
      phaseBeforeStart: 'start',
      scoreBeforeStart: 0,
      waveBeforeStart: 1,
      shieldBeforeStart: 5,
      phaseAfterStart: 'wave',
      scoreAfterStart: 0,
      waveAfterStart: 1,
      shieldAfterStart: 5,
    },
  },
  {
    caseId: 'levels-spawn-count-and-hp',
    title: '第 1 波按数值模块的数量生成熔岩彗星，左右都有入口',
    specSections: ['2.7.1', '2.7.5'],
    specRows: [11],
    coreFunctions: ['C13'],
    input: { ticks: 7, dtSec: 0.8, extraTickDtSec: 0.8 },
    expectedOutput: {
      spawnedThisWave: 7,
      targetCount: 7,
      allLavaComet: true,
      allHp: 2,
      hasLeft: true,
      hasRight: true,
      spawnedAfterEighthTick: 7,
    },
  },
  {
    caseId: 'levels-protected-object-hittable',
    title: '被保护对象可见、可碰撞，圆心在战场内',
    specSections: ['2.4', '2.7.5'],
    specRows: [2],
    coreFunctions: ['C12'],
    input: { width: 1280, height: 720 },
    expectedOutput: {
      id: 'protected-object',
      visible: true,
      collidable: true,
      shape: 'circle',
      radius: 36,
      centerInside: true,
    },
  },
  {
    caseId: 'levels-weapon-switch',
    title: '默认主炮，切换到副武器再切回，冷却不清零',
    specSections: ['2.7.4'],
    specRows: [12],
    coreFunctions: ['C8'],
    input: { cooldownBeforeSwitch: 0.05 },
    expectedOutput: {
      weaponBeforeSwitch: 'primary',
      weaponAfterSwitch: 'secondary',
      weaponsDiffer: true,
      weaponAfterSecondSwitch: 'primary',
      cooldownBefore: 0.05,
      cooldownAfterSwitch: 0.05,
    },
  },
  {
    caseId: 'levels-advance-shield',
    title: '第 1 波清完后进入第 2 波，护盾按数值模块恢复',
    specSections: ['2.7.1'],
    specRows: [11],
    coreFunctions: ['C13'],
    input: { wave: 1, shield: 4, spawnedThisWave: 7, destroyedTargets: 7 },
    expectedOutput: { phase: 'wave', wave: 2, shield: 5 },
  },
  {
    caseId: 'levels-victory-wave-10',
    title: '第 10 波全部击毁且护盾仍在时胜利，不进入第 11 波',
    specSections: ['2.7.3'],
    specRows: [11],
    coreFunctions: ['C14'],
    input: { wave: 10, shield: 5, spawnedThisWave: 25, destroyedTargets: 25 },
    expectedOutput: { phase: 'victory', wave: 10, shield: 5 },
  },
  {
    caseId: 'levels-defeat-shows-wave-score',
    title: '护盾归零后失败，仍能读到当时的波次和分数',
    specSections: ['2.7.3'],
    specRows: [11],
    coreFunctions: ['C15'],
    input: { wave: 4, score: 100, shield: 0 },
    expectedOutput: {
      phase: 'defeat',
      wave: 4,
      score: 100,
      waveMatchesBefore: true,
      scoreMatchesBefore: true,
    },
  },
  {
    caseId: 'levels-restart',
    title: '从胜利和失败重新开始都回到初始对局',
    specSections: ['2.7.1'],
    specRows: [10, 11],
    coreFunctions: ['C16'],
    input: { from: ['victory', 'defeat'] },
    expectedOutput: {
      fromVictory: {
        phase: 'wave',
        score: 0,
        wave: 1,
        shield: 5,
        weaponId: 'primary',
        targetsLength: 0,
      },
      fromDefeat: {
        phase: 'wave',
        score: 0,
        wave: 1,
        shield: 5,
        weaponId: 'primary',
        targetsLength: 0,
      },
    },
  },
  {
    caseId: 'levels-pause-freezes',
    title: '暂停冻结进度和计时，继续后从冻结值恢复',
    specSections: ['2.11'],
    specRows: [19],
    coreFunctions: ['C3', 'C4'],
    input: {
      score: 25,
      wave: 3,
      shield: 4,
      fireCooldownRemainingSec: 0.05,
      spawnCooldownSec: 0.3,
      target: { x: 10, y: 20, hp: 2 },
    },
    expectedOutput: {
      pausedPhase: 'paused',
      unchangedWhilePaused: true,
      tickThrew: true,
      phaseAfterResume: 'wave',
      score: 25,
      wave: 3,
      shield: 4,
      fireCooldownAfterResume: 0.05,
      spawnCooldownAfterResume: 0.3,
      targetX: 10,
      targetY: 20,
      targetHp: 2,
    },
  },
  {
    caseId: 'levels-wave10-exit-not-victory',
    title: '第 10 波有目标离场而未全部击毁时不得胜利',
    specSections: ['2.7.3'],
    specRows: [11],
    coreFunctions: ['C14'],
    input: { wave: 10, shield: 4, spawnedThisWave: 25, exitedNotDestroyed: 1, destroyedTargets: 24 },
    expectedOutput: { phase: 'wave', wave: 10, blockedVictory: true },
  },
];

function sortValue(value) {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortValue(value[key])]));
  }
  return value;
}

function same(left, right) {
  return JSON.stringify(sortValue(left)) === JSON.stringify(sortValue(right));
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function freshLines(caseId) {
  const lines = [];
  let stamp = 0;
  setClock(() => {
    stamp += 1;
    return stamp;
  });
  setLevelsLogger((record) => {
    lines.push({ ...record, caseId });
  });
  return lines;
}

function endedRestart(kind) {
  const run = createRun();
  start(run);
  run.weaponId = 'secondary';
  run.targets = [{ destroyed: true }];
  run.session.score = 40;
  run.session.wave = 3;
  run.session.shield = kind === 'defeat' ? 0 : 2;
  run.phase = kind;
  restart(run);
  const hud = getHudState(run);
  return {
    phase: hud.phase,
    score: hud.score,
    wave: hud.wave,
    shield: hud.shield,
    weaponId: hud.weaponId,
    targetsLength: run.targets.length,
  };
}

function freezeView(run) {
  const target = run.targets[0];
  return {
    score: run.session.score,
    wave: run.session.wave,
    shield: run.session.shield,
    fireCooldownRemainingSec: run.session.fireCooldownRemainingSec,
    spawnCooldownSec: run.spawnCooldownSec,
    x: target.x,
    y: target.y,
    hp: target.hp,
  };
}

function runCase(def, lines) {
  switch (def.caseId) {
    case 'levels-start-initial-hud': {
      const run = createRun();
      const before = getHudState(run);
      start(run);
      const after = getHudState(run);
      return {
        phaseBeforeStart: before.phase,
        scoreBeforeStart: before.score,
        waveBeforeStart: before.wave,
        shieldBeforeStart: before.shield,
        phaseAfterStart: after.phase,
        scoreAfterStart: after.score,
        waveAfterStart: after.wave,
        shieldAfterStart: after.shield,
      };
    }
    case 'levels-spawn-count-and-hp': {
      const run = createRun();
      start(run);
      for (let i = 0; i < 7; i += 1) tick(run, 0.8);
      const spawnedThisWave = run.spawnedThisWave;
      const targetCount = run.targets.length;
      const allLavaComet = run.targets.every((target) => target.kind === 'lava-comet');
      const allHp = run.targets.every((target) => target.hp === 2) ? 2 : null;
      const hasLeft = run.targets.some((target) => target.entrySide === 'left');
      const hasRight = run.targets.some((target) => target.entrySide === 'right');
      tick(run, 0.8);
      return {
        spawnedThisWave,
        targetCount,
        allLavaComet,
        allHp,
        hasLeft,
        hasRight,
        spawnedAfterEighthTick: run.spawnedThisWave,
      };
    }
    case 'levels-protected-object-hittable': {
      const run = createRun({ width: 1280, height: 720 });
      const object = getProtectedObject(run);
      return {
        id: object.id,
        visible: object.visible,
        collidable: object.collidable,
        shape: object.bounds.shape,
        radius: object.bounds.r,
        centerInside: object.x > 0 && object.x < run.playfield.width && object.y > 0 && object.y < run.playfield.height,
      };
    }
    case 'levels-weapon-switch': {
      const run = createRun();
      start(run);
      run.session.fireCooldownRemainingSec = 0.05;
      const weaponBeforeSwitch = getWeaponId(run);
      const cooldownBefore = run.session.fireCooldownRemainingSec;
      const switched = switchWeapon(run);
      const weaponAfterSwitch = getWeaponId(run);
      const differ = weaponsDiffer(getWeapon('primary'), switched);
      const cooldownAfterSwitch = run.session.fireCooldownRemainingSec;
      switchWeapon(run);
      return {
        weaponBeforeSwitch,
        weaponAfterSwitch,
        weaponsDiffer: differ,
        weaponAfterSecondSwitch: getWeaponId(run),
        cooldownBefore,
        cooldownAfterSwitch,
      };
    }
    case 'levels-advance-shield': {
      const run = createRun();
      start(run);
      run.session.wave = 1;
      run.session.shield = 4;
      run.spawnedThisWave = 7;
      run.targets = Array.from({ length: 7 }, () => ({ destroyed: true, collidable: true }));
      const result = resolveAfterCollision(run);
      return { phase: result.phase, wave: result.wave, shield: result.shield };
    }
    case 'levels-victory-wave-10': {
      const run = createRun();
      start(run);
      run.session.wave = 10;
      run.session.shield = 5;
      run.spawnedThisWave = 25;
      run.targets = Array.from({ length: 25 }, () => ({ destroyed: true }));
      const result = resolveAfterCollision(run);
      return { phase: result.phase, wave: result.wave, shield: result.shield };
    }
    case 'levels-defeat-shows-wave-score': {
      const run = createRun();
      start(run);
      const beforeWave = 4;
      const beforeScore = 100;
      run.session.wave = beforeWave;
      run.session.score = beforeScore;
      run.session.shield = 0;
      resolveAfterCollision(run);
      const later = getOutcome(run);
      return {
        phase: later.phase,
        wave: later.wave,
        score: later.score,
        waveMatchesBefore: later.wave === beforeWave,
        scoreMatchesBefore: later.score === beforeScore,
      };
    }
    case 'levels-restart':
      return { fromVictory: endedRestart('victory'), fromDefeat: endedRestart('defeat') };
    case 'levels-pause-freezes': {
      const run = createRun();
      start(run);
      run.session.score = 25;
      run.session.wave = 3;
      run.session.shield = 4;
      run.session.fireCooldownRemainingSec = 0.05;
      run.spawnCooldownSec = 0.3;
      run.targets = [{ x: 10, y: 20, hp: 2, alive: true, collidable: true, destroyed: false }];
      const before = freezeView(run);
      pause(run);
      const pausedPhase = run.phase;
      const during = freezeView(run);
      let tickThrew = false;
      try {
        tick(run, 0.1);
      } catch (error) {
        tickThrew = error instanceof Error;
      }
      const afterThrow = freezeView(run);
      resume(run);
      return {
        pausedPhase,
        unchangedWhilePaused: same(before, during) && same(during, afterThrow),
        tickThrew,
        phaseAfterResume: run.phase,
        score: run.session.score,
        wave: run.session.wave,
        shield: run.session.shield,
        fireCooldownAfterResume: run.session.fireCooldownRemainingSec,
        spawnCooldownAfterResume: run.spawnCooldownSec,
        targetX: run.targets[0].x,
        targetY: run.targets[0].y,
        targetHp: run.targets[0].hp,
      };
    }
    case 'levels-wave10-exit-not-victory': {
      const run = createRun();
      start(run);
      run.session.wave = 10;
      run.session.shield = 4;
      run.spawnedThisWave = 25;
      run.targets = [
        { destroyed: false, collidable: false, exitReason: 'exit' },
        ...Array.from({ length: 24 }, () => ({ destroyed: true, collidable: false, exitReason: null })),
      ];
      const result = resolveAfterCollision(run);
      return {
        phase: result.phase,
        wave: result.wave,
        blockedVictory: lines.some((line) => line.event === 'blocked-victory' && line.output.reason === 'not-all-destroyed'),
      };
    }
    default:
      throw new Error(`unknown case ${def.caseId}`);
  }
}

function materializeCases() {
  const cases = caseDefs.map((def) => ({
    caseId: def.caseId,
    title: def.title,
    specSections: def.specSections,
    specRows: def.specRows,
    coreFunctions: def.coreFunctions,
    input: def.input,
    expectedOutput: def.expectedOutput,
    logRequired: true,
    logPath: `evidence/logs/${def.caseId}.jsonl`,
    recordingRequired: false,
    recordingPath: null,
  }));
  const manifest = { module: 'levels', specSource, cases };
  mkdirSync(join(root, 'cases'), { recursive: true });
  mkdirSync(join(root, 'logs'), { recursive: true });
  writeJson(join(root, 'manifest.json'), manifest);
  for (const item of cases) writeJson(join(root, 'cases', `${item.caseId}.json`), item);
  return manifest;
}

function main() {
  const manifest = materializeCases();
  const caseIds = [];
  let ok = true;
  for (const item of manifest.cases) {
    const lines = freshLines(item.caseId);
    let actual;
    let caseOk = false;
    try {
      actual = runCase(item, lines);
      caseOk = same(actual, item.expectedOutput);
    } catch (error) {
      actual = { error: error instanceof Error ? error.message : String(error) };
      caseOk = false;
    }
    lines.push({
      timestampMs: lines.length + 1,
      module: 'levels',
      caseId: item.caseId,
      event: 'assert',
      input: item.input,
      output: actual,
    });
    const logFile = join(root, 'logs', `${item.caseId}.jsonl`);
    writeFileSync(logFile, lines.map((line) => JSON.stringify(line)).join('\n') + '\n');
    const stored = JSON.parse(readFileSync(join(root, 'cases', `${item.caseId}.json`), 'utf8'));
    if (!same(stored, item)) caseOk = false;
    if (!caseOk) ok = false;
    caseIds.push(item.caseId);
  }
  clearLevelsLogger();
  process.stdout.write(`${JSON.stringify({ module: 'levels', ok, cases: caseIds })}\n`);
  process.exit(ok ? 0 : 1);
}

main();
