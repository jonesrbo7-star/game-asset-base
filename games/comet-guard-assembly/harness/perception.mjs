/**
 * Perception hook check. Fires player-behavior events and checks JSONL shape.
 * This does not change smoke assertions and does not mark the spec table accepted.
 */

import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, stat, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

import {
  clearLevelsLogger,
  resolveAfterCollision,
  setLevelsLogger,
} from '../../../modules/levels/index.js';
import {
  ASSEMBLY_LOG_DIR,
  COMET_GUARD_INDEX_TAGS,
  EVENT_TYPES,
  REQUIRED_FIELDS,
  parseJsonl,
  validateRecord,
} from '../../../perception/player-behavior.js';
import { createPerceptionLog, defaultAssemblyLogDir } from '../js/perception-log.js';
import { createWorld, pauseRun, restartRun, resumeRun, startRun, stepWorld, toggleWeapon } from '../js/sim.js';

const rootUrl = new URL('../../..', import.meta.url);
const idle = {
  left: false,
  right: false,
  up: false,
  down: false,
  mouseDown: false,
  spaceDown: false,
  pointer: { x: 900, y: 360 },
};

function text(url) {
  return readFile(url, 'utf8');
}

function fingerprint(world) {
  return JSON.stringify({
    phase: world.run.phase,
    score: world.hud.score,
    wave: world.hud.wave,
    shield: world.hud.shield,
    weaponId: world.run.weaponId,
    spawned: world.run.spawnedThisWave,
    targets: world.run.targets.map((target) => ({
      id: target.id,
      x: target.x,
      y: target.y,
      hp: target.hp,
      alive: target.alive,
      destroyed: target.destroyed,
    })),
    shots: world.run.projectiles.map((shot) => ({
      x: shot.bounds.x,
      y: shot.bounds.y,
      alive: shot.alive,
    })),
  });
}

function playSlice(world, steps, firing) {
  startRun(world);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, 0.1, {
      ...idle,
      mouseDown: firing,
      pointer: { x: 1000, y: 400 },
    });
  }
  return fingerprint(world);
}

function types(log) {
  return log.records().map((record) => record.eventType);
}

async function main() {
  const tagFile = JSON.parse(await text(new URL('perception/tags/comet-guard.json', rootUrl)));
  assert.deepEqual(tagFile, {
    ...COMET_GUARD_INDEX_TAGS,
    citedGameJson: {
      ...COMET_GUARD_INDEX_TAGS.citedGameJson,
      tagIds: [...COMET_GUARD_INDEX_TAGS.citedGameJson.tagIds],
    },
  });

  const schema = JSON.parse(await text(new URL('perception/schema/player-behavior.v1.json', rootUrl)));
  for (const field of REQUIRED_FIELDS) assert.ok(schema.required.includes(field), field);
  assert.ok(schema.required.includes('indexTags'));
  assert.ok(schema.required.includes('session'));
  assert.deepEqual(schema.properties.eventType.enum, [...EVENT_TYPES]);

  const mainSource = await text(new URL('../js/main.js', import.meta.url));
  assert.match(mainSource, /setLevelsLogger\(\(record\) => perception\.ingest\(record\)\)/);
  assert.match(mainSource, /perception\.noteOperation\('confirm'\)/);
  assert.match(mainSource, /perception\.notePauseCause\('user'\)/);
  assert.match(mainSource, /perception\.notePauseCause\('focus'\)/);
  assert.match(mainSource, /perception\.noteRestartPoint\(\)/);
  assert.match(mainSource, /mode: 'browser'/);
  const evidenceSource = await text(new URL('../js/evidence-log.js', import.meta.url));
  assert.equal(evidenceSource.includes('player-behavior'), false);
  assert.equal(evidenceSource.includes('perception'), false);

  clearLevelsLogger();
  const control = createWorld();
  const controlPrint = playSlice(control, 15, true);

  let sinkEnteredDuringPlay = false;
  let playSection = false;
  const logged = createWorld();
  const observedSink = createPerceptionLog({
    mode: 'node',
    getWorld: () => logged,
    sink: async () => {
      if (playSection) sinkEnteredDuringPlay = true;
    },
  });
  setLevelsLogger((record) => observedSink.ingest(record));
  playSection = true;
  const loggedStarted = performance.now();
  const loggedPrint = playSlice(logged, 15, true);
  const loggedMs = performance.now() - loggedStarted;
  playSection = false;
  assert.equal(loggedPrint, controlPrint);
  assert.equal(sinkEnteredDuringPlay, false);
  assert.ok(loggedMs < 250, `logged play took ${loggedMs}ms`);
  assert.equal(observedSink.droppedCount(), 0);
  await observedSink.flush();

  let clock = 1_735_000_000_000;
  let inCall = false;
  let sinkCallsDuringCall = 0;
  /** @type {{ sessionId: string, line: string }[]} */
  const spooled = [];
  const world = createWorld();
  const log = createPerceptionLog({
    mode: 'node',
    getWorld: () => world,
    now: () => clock,
    sink: async (sessionId, line) => {
      if (inCall) sinkCallsDuringCall += 1;
      await new Promise((resolve) => { setTimeout(resolve, 8); });
      spooled.push({ sessionId, line });
    },
  });
  setLevelsLogger((record) => log.ingest(record));

  inCall = true;
  const fireStarted = performance.now();
  for (let i = 0; i < 1000; i += 1) log.ingest({ event: 'fire', input: {}, output: { count: 1 } });
  log.ingest(null);
  log.ingest({ event: 'victory' });
  log.ingest({ event: 'blocked-victory', output: { reason: 'not-all-destroyed' } });
  const fireMs = performance.now() - fireStarted;
  log.noteOperation('confirm');
  clock += 1000;
  startRun(world);
  world.run.session.score = 25;
  world.run.session.wave = 3;
  clock += 1000;
  log.notePauseCause('user');
  pauseRun(world);
  clock += 1000;
  resumeRun(world);
  clock += 1000;
  const switched = toggleWeapon(world);
  clock += 1000;
  log.notePauseCause('focus');
  pauseRun(world);
  clock += 1000;
  log.noteRestartPoint();
  restartRun(world);
  inCall = false;

  assert.equal(switched.projectilesPerShot, 3);
  assert.ok(fireMs < 50, `ignored events took ${fireMs}ms`);
  assert.equal(sinkCallsDuringCall, 0);
  assert.equal(log.download(), false);
  await log.flush();
  assert.ok(spooled.length > 0);
  assert.equal(sinkCallsDuringCall, 0);

  const rows = log.records();
  assert.deepEqual(types(log), ['wave-start', 'pause', 'weapon-switch', 'pause', 'restart', 'wave-start']);
  assert.equal(log.droppedCount(), 1);
  for (const row of rows) assert.deepEqual(validateRecord(row), []);
  const parsed = parseJsonl(log.toJsonl());
  assert.equal(parsed.length, rows.length);
  assert.deepEqual(parsed, rows);
  for (const line of spooled) {
    const row = JSON.parse(line.line);
    assert.equal(line.line.includes('\n'), false);
    assert.deepEqual(validateRecord(row), []);
    assert.equal(row.indexTags.templateId, 'comet-guard');
    assert.equal(row.indexTags.genre, 'shooter');
    assert.equal(row.indexTags.engine, 'HTML5 Canvas 2D');
    assert.equal(row.indexTags.artStyle, 'painted non-pixel 2D, top-down');
    assert.equal(row.indexTags.sourcePath, 'templates/games/comet-guard');
    assert.equal(row.session.indexPath, 'index/templates/comet-guard.json');
    assert.equal(row.session.stream, 'player-behavior');
    assert.equal(row.session.assemblyPath, 'games/comet-guard-assembly');
  }

  const [started, paused, weapon, focusPause, abandoned, restarted] = rows;
  assert.equal(started.wave, 1);
  assert.equal(started.score, 0);
  assert.equal(started.result, null);
  assert.equal(started.churnPoint, null);
  assert.deepEqual(started.operationSequence, ['confirm', 'wave-start']);
  assert.equal(paused.wave, 3);
  assert.equal(paused.score, 25);
  assert.equal(paused.context.pauseCause, 'user');
  assert.equal(paused.context.phase, 'paused');
  assert.deepEqual(paused.operationSequence, ['confirm', 'wave-start', 'pause']);
  assert.equal(weapon.context.weaponFrom, 'primary');
  assert.equal(weapon.context.weaponTo, 'secondary');
  assert.equal(weapon.wave, 3);
  assert.equal(weapon.score, 25);
  assert.ok(weapon.operationSequence.includes('resume'));
  assert.equal(weapon.operationSequence.at(-1), 'weapon-switch');
  assert.equal(focusPause.context.pauseCause, 'focus');
  assert.equal(focusPause.score, 25);
  assert.equal(abandoned.eventType, 'restart');
  assert.equal(abandoned.wave, 3);
  assert.equal(abandoned.score, 25);
  assert.equal(abandoned.result, null);
  assert.deepEqual(abandoned.churnPoint, { kind: 'restart', wave: 3, score: 25, phase: 'paused' });
  assert.equal(abandoned.session.sessionId, started.session.sessionId);
  assert.notEqual(restarted.session.sessionId, abandoned.session.sessionId);
  assert.equal(restarted.eventType, 'wave-start');
  assert.equal(restarted.wave, 1);
  assert.equal(restarted.score, 0);
  assert.equal(restarted.result, null);
  assert.equal(restarted.churnPoint, null);
  assert.deepEqual(restarted.operationSequence, ['wave-start']);
  assert.equal(world.run.phase, 'wave');
  assert.equal(world.hud.score, 0);
  assert.equal(world.hud.wave, 1);

  const advance = createWorld();
  const advanceLog = createPerceptionLog({ mode: 'browser', getWorld: () => advance, sink: () => { throw new Error('browser has no file sink'); } });
  setLevelsLogger((record) => advanceLog.ingest(record));
  startRun(advance);
  advance.run.spawnedThisWave = 7;
  advance.run.targets = Array.from({ length: 7 }, () => ({ destroyed: true, collidable: true }));
  const advanced = resolveAfterCollision(advance.run);
  assert.equal(advanced.wave, 2);
  assert.equal(advanced.phase, 'wave');
  assert.deepEqual(types(advanceLog), ['wave-start', 'wave-end', 'wave-start']);
  const waveEnd = advanceLog.records()[1];
  const nextWave = advanceLog.records()[2];
  assert.equal(waveEnd.wave, 1);
  assert.equal(waveEnd.score, advanced.score);
  assert.equal(waveEnd.result, null);
  assert.equal(nextWave.wave, 2);
  assert.equal(nextWave.score, advanced.score);
  assert.equal(nextWave.context.phase, 'wave');
  assert.equal(advanceLog.droppedCount(), 0);
  for (const row of advanceLog.records()) assert.deepEqual(validateRecord(row), []);

  const deathWorld = createWorld();
  const deathLog = createPerceptionLog({ mode: 'browser', getWorld: () => deathWorld });
  setLevelsLogger((record) => deathLog.ingest(record));
  startRun(deathWorld);
  deathWorld.run.session.wave = 4;
  deathWorld.run.session.score = 100;
  deathWorld.run.session.shield = 0;
  const died = resolveAfterCollision(deathWorld.run);
  assert.equal(died.phase, 'defeat');
  assert.deepEqual(types(deathLog), ['wave-start', 'wave-end', 'death']);
  const death = deathLog.records().at(-1);
  assert.equal(death.wave, 4);
  assert.equal(death.score, 100);
  assert.equal(death.result, 'loss');
  assert.deepEqual(death.churnPoint, { kind: 'defeat', wave: 4, score: 100, phase: 'defeat' });
  assert.equal(deathLog.records()[1].result, null);
  assert.equal(deathLog.records()[1].wave, 4);
  assert.deepEqual(validateRecord(death), []);

  const clearWorld = createWorld();
  const clearLog = createPerceptionLog({ mode: 'browser', getWorld: () => clearWorld });
  setLevelsLogger((record) => clearLog.ingest(record));
  startRun(clearWorld);
  clearWorld.run.session.wave = 10;
  clearWorld.run.session.shield = 5;
  clearWorld.run.session.score = 26125;
  clearWorld.run.spawnedThisWave = 25;
  clearWorld.run.targets = Array.from({ length: 25 }, () => ({ destroyed: true }));
  const cleared = resolveAfterCollision(clearWorld.run);
  assert.equal(cleared.phase, 'victory');
  assert.deepEqual(types(clearLog), ['wave-start', 'wave-end', 'victory']);
  const victory = clearLog.records().at(-1);
  assert.equal(victory.eventType, 'victory');
  assert.equal(victory.wave, 10);
  assert.equal(victory.score, 26125);
  assert.equal(victory.result, 'win');
  assert.equal(victory.churnPoint, null);
  assert.equal(clearLog.records()[1].eventType, 'wave-end');
  assert.equal(clearLog.records()[1].wave, 10);
  assert.deepEqual(validateRecord(victory), []);

  const blockedWorld = createWorld();
  const blockedLog = createPerceptionLog({ mode: 'browser', getWorld: () => blockedWorld });
  setLevelsLogger((record) => blockedLog.ingest(record));
  startRun(blockedWorld);
  blockedWorld.run.session.wave = 10;
  blockedWorld.run.session.shield = 4;
  blockedWorld.run.spawnedThisWave = 25;
  blockedWorld.run.targets = [
    { destroyed: false, collidable: false, exitReason: 'exit' },
    ...Array.from({ length: 24 }, () => ({ destroyed: true, collidable: false })),
  ];
  const blocked = resolveAfterCollision(blockedWorld.run);
  assert.equal(blocked.phase, 'wave');
  assert.deepEqual(types(blockedLog), ['wave-start']);
  assert.equal(blockedLog.records().some((row) => row.eventType === 'victory'), false);

  const logDir = await mkdtemp(join(tmpdir(), 'comet-perception-'));
  const diskWorld = createWorld();
  const diskLog = createPerceptionLog({ mode: 'node', logDir, getWorld: () => diskWorld });
  setLevelsLogger((record) => diskLog.ingest(record));
  diskLog.noteOperation('confirm');
  startRun(diskWorld);
  diskLog.notePauseCause('user');
  pauseRun(diskWorld);
  await diskLog.flush();
  const sessionDir = join(logDir, 'sessions');
  const files = await readdir(sessionDir);
  assert.equal(files.length, 1);
  assert.equal(files[0].endsWith('.jsonl'), true);
  const diskText = await readFile(join(sessionDir, files[0]), 'utf8');
  const diskRows = parseJsonl(diskText);
  assert.deepEqual(diskRows, diskLog.records());
  assert.deepEqual(diskRows.map((row) => row.eventType), ['wave-start', 'pause']);
  await rm(logDir, { recursive: true, force: true });

  const assemblyDir = await defaultAssemblyLogDir();
  assert.equal(join(assemblyDir), join(fileURLToPath(new URL('../logs/', import.meta.url))));
  assert.equal(ASSEMBLY_LOG_DIR, 'games/comet-guard-assembly/logs');
  const liveWorld = createWorld();
  const liveLog = createPerceptionLog({ mode: 'node', logDir: assemblyDir, getWorld: () => liveWorld });
  setLevelsLogger((record) => liveLog.ingest(record));
  startRun(liveWorld);
  await liveLog.flush();
  const liveFile = join(assemblyDir, 'sessions', `${liveLog.records()[0].session.sessionId}.jsonl`);
  const liveStat = await stat(liveFile);
  assert.ok(liveStat.size > 0);
  await unlink(liveFile);

  const throwing = createPerceptionLog({
    mode: 'node',
    getWorld: () => world,
    sink: async () => { throw new Error('disk full'); },
  });
  setLevelsLogger((record) => throwing.ingest(record));
  assert.doesNotThrow(() => startRun(createWorld()));
  await throwing.flush();

  console.log(JSON.stringify({
    ok: true,
    events: types(log),
    records: rows.length,
    loggedPlayMs: Math.round(loggedMs),
    ignoredEventMs: Math.round(fireMs),
    diskLines: diskRows.length,
    tagTemplate: rows[0].indexTags.templateId,
  }));
}

try {
  await main();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  clearLevelsLogger();
}
