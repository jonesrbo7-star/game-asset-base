/**
 * Assembly simulation. Formulas, spawns, comet motion, shots, hits, and
 * win/lose all come from the official module entries. This file only
 * orders those calls, moves the player, and moves shots the modules already
 * created.
 *
 * Playing loop for one slice (docs/interface-contract.md §10):
 * levels.tick → integrate player and older shots → tryFire → collision.step
 * → levels.resolveAfterCollision.
 * The assembler does not call stepLavaComet, commitFire, applyShieldHit,
 * applyDestroyScore, or applyWaveEnter.
 */

import { deriveLavaCometCue } from '../../../modules/ai/index.js';
import { step as collide } from '../../../modules/collision/index.js';
import {
  createRun,
  getHudState,
  getOutcome,
  getProtectedObject,
  pause,
  resolveAfterCollision,
  restart,
  resume,
  start,
  switchWeapon,
  tick,
  tryFire,
} from '../../../modules/levels/index.js';

export const LOGICAL_WIDTH = 1280;
export const LOGICAL_HEIGHT = 720;
/** Assembly motion constant. Not a sealed spec formula. */
export const PLAYER_SPEED_PX_PER_SEC = 340;
export const PLAYER_RADIUS = 18;
export const HUD_BAND = 74;
export const MAX_SLICE_SEC = 0.1;
/** Stall guard while the page is still in the wave phase. Hidden time is not added. */
export const MAX_FRAME_SEC = 1;
const CULL_MARGIN = 240;

const START_X = LOGICAL_WIDTH * 0.36;
const START_Y = LOGICAL_HEIGHT * 0.56;

function nowMs() {
  const perf = globalThis.performance;
  if (perf != null && typeof perf.now === 'function') return perf.now();
  return Date.now();
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function pushTrace(world, entry) {
  world.trace.push({ t: nowMs(), ...entry });
  if (world.trace.length > 500) world.trace.splice(0, world.trace.length - 500);
}

export function createWorld() {
  const run = createRun({ width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT });
  const world = {
    run,
    player: {
      id: 'player',
      x: START_X,
      y: START_Y,
      r: PLAYER_RADIUS,
      bounds: { shape: 'circle', x: START_X, y: START_Y, r: PLAYER_RADIUS },
    },
    aim: 0,
    clock: 0,
    frameIndex: 0,
    cues: new Map(),
    effects: { flashes: new Map(), bursts: [], floaters: [] },
    trace: [],
    hud: null,
    outcome: null,
    protectedObject: null,
  };
  resetPlayer(world);
  refreshReadouts(world);
  return world;
}

export function resetPlayer(world) {
  world.player.x = START_X;
  world.player.y = START_Y;
  world.player.r = PLAYER_RADIUS;
  world.player.bounds.shape = 'circle';
  world.player.bounds.x = START_X;
  world.player.bounds.y = START_Y;
  world.player.bounds.r = PLAYER_RADIUS;
  world.aim = 0;
  world.effects.flashes.clear();
  world.effects.bursts.length = 0;
  world.effects.floaters.length = 0;
  world.cues.clear();
}

export function placePlayer(world, x, y) {
  world.player.x = x;
  world.player.y = y;
  clampPlayer(world);
}

export function refreshReadouts(world) {
  world.hud = getHudState(world.run);
  world.outcome = getOutcome(world.run);
  world.protectedObject = getProtectedObject(world.run);
  return world.hud;
}

export function startRun(world) {
  start(world.run);
  resetPlayer(world);
  world.clock = 0;
  refreshReadouts(world);
  pushTrace(world, { kind: 'phase', phase: world.run.phase });
}

export function pauseRun(world) {
  if (world.run.phase !== 'wave') return false;
  pause(world.run);
  refreshReadouts(world);
  pushTrace(world, { kind: 'phase', phase: 'paused' });
  return true;
}

export function resumeRun(world) {
  if (world.run.phase !== 'paused') return false;
  resume(world.run);
  refreshReadouts(world);
  pushTrace(world, { kind: 'phase', phase: 'wave' });
  return true;
}

export function restartRun(world) {
  restart(world.run);
  resetPlayer(world);
  world.clock = 0;
  refreshReadouts(world);
  pushTrace(world, { kind: 'phase', phase: 'wave', via: 'restart' });
}

export function toggleWeapon(world) {
  if (world.run.phase !== 'wave' && world.run.phase !== 'paused') return null;
  const weapon = switchWeapon(world.run);
  refreshReadouts(world);
  pushTrace(world, { kind: 'weapon', weaponId: world.run.weaponId });
  return weapon;
}

function axes(input) {
  let x = 0;
  let y = 0;
  if (input.left) x -= 1;
  if (input.right) x += 1;
  if (input.up) y -= 1;
  if (input.down) y += 1;
  return { x, y };
}

function clampPlayer(world) {
  const r = PLAYER_RADIUS;
  const width = world.run.playfield.width;
  const height = world.run.playfield.height;
  world.player.x = clamp(world.player.x, r + 2, width - r - 2);
  world.player.y = clamp(world.player.y, HUD_BAND + r, height - r - 6);
  world.player.bounds.x = world.player.x;
  world.player.bounds.y = world.player.y;
  world.player.bounds.r = r;
}

function integratePlayer(world, dt, input) {
  const { x: ax, y: ay } = axes(input);
  const beforeX = world.player.x;
  const beforeY = world.player.y;
  if (ax !== 0 || ay !== 0) {
    const len = Math.hypot(ax, ay);
    world.player.x += (ax / len) * PLAYER_SPEED_PX_PER_SEC * dt;
    world.player.y += (ay / len) * PLAYER_SPEED_PX_PER_SEC * dt;
  }
  clampPlayer(world);
  return Math.hypot(world.player.x - beforeX, world.player.y - beforeY);
}

function integrateProjectiles(run, dt) {
  for (const projectile of run.projectiles) {
    if (!projectile.alive || projectile.bornThisFrame) continue;
    projectile.bounds.x += projectile.vx * dt;
    projectile.bounds.y += projectile.vy * dt;
  }
}

function noseOf(world) {
  const reach = PLAYER_RADIUS + 10;
  return {
    x: world.player.x + Math.cos(world.aim) * reach,
    y: world.player.y + Math.sin(world.aim) * reach,
  };
}

function fire(world, input) {
  const origin = noseOf(world);
  let created = 0;
  if (input.mouseDown) {
    created += tryFire(world.run, {
      origin,
      aimAngleRad: world.aim,
      aimMode: 'pointer',
    }).length;
  }
  if (input.spaceDown) {
    created += tryFire(world.run, {
      origin,
      aimAngleRad: 0,
      aimMode: 'auto-nearest',
    }).length;
  }
  if (created > 0) {
    pushTrace(world, { kind: 'fire-visible', count: created, weaponId: world.run.weaponId });
  }
  return created;
}

function ageEffects(world, dt) {
  for (const [id, remaining] of world.effects.flashes) {
    const next = remaining - dt;
    if (next <= 0) world.effects.flashes.delete(id);
    else world.effects.flashes.set(id, next);
  }
  for (const burst of world.effects.bursts) burst.age += dt;
  world.effects.bursts = world.effects.bursts.filter((burst) => burst.age < burst.life);
  for (const floater of world.effects.floaters) floater.age += dt;
  world.effects.floaters = world.effects.floaters.filter((floater) => floater.age < floater.life);
}

function noteProjectile(world, event, hooks) {
  world.effects.flashes.set(event.targetId, 0.14);
  const target = world.run.targets.find((item) => item.id === event.targetId);
  const x = target ? target.x : world.player.x;
  const y = target ? target.y : world.player.y;
  if (event.reason === 'destroyed' && target) {
    world.effects.bursts.push({ x, y, age: 0, life: 0.5, hue: 'lava' });
  }
  world.effects.floaters.push({
    x,
    y: y - 24,
    age: 0,
    life: 0.45,
    text: event.reason === 'destroyed' ? '击毁' : `-${1}`,
  });
  pushTrace(world, {
    kind: 'projectile-hit',
    reason: event.reason,
    targetId: event.targetId,
    hpAfter: event.hpAfter,
    frameIndex: event.frameIndex,
  });
  hooks.onProjectileHit?.(event);
}

function noteShield(world, event, hooks) {
  world.effects.flashes.set('player', 0.16);
  world.effects.flashes.set(world.protectedObject.id, 0.16);
  const atPlayer = Array.isArray(event.roles) && event.roles.includes('player');
  world.effects.floaters.push({
    x: atPlayer ? world.player.x : world.protectedObject.x,
    y: (atPlayer ? world.player.y : world.protectedObject.y) - 30,
    age: 0,
    life: 0.5,
    text: '护盾 -1',
  });
  pushTrace(world, {
    kind: 'shield-hit',
    shieldAfter: event.shieldAfter,
    sourceId: event.sourceId,
    frameIndex: event.frameIndex,
  });
  hooks.onShieldHit?.(event);
}

function cullProjectiles(run) {
  const width = run.playfield.width;
  const height = run.playfield.height;
  const list = run.projectiles;
  let write = 0;
  for (let i = 0; i < list.length; i += 1) {
    const projectile = list[i];
    const x = projectile.bounds.x;
    const y = projectile.bounds.y;
    const outside = x < -CULL_MARGIN || y < -CULL_MARGIN || x > width + CULL_MARGIN || y > height + CULL_MARGIN;
    if (projectile.alive && !outside) list[write++] = projectile;
  }
  list.length = write;
}

function refreshCues(world) {
  world.cues.clear();
  const station = world.protectedObject;
  if (!station) return;
  for (const target of world.run.targets) {
    if (!target.alive) continue;
    world.cues.set(target.id, deriveLavaCometCue(target, { x: station.x, y: station.y }));
  }
}

function simulateSlice(world, dt, input, hooks) {
  const run = world.run;
  tick(run, dt);
  world.clock += dt;
  ageEffects(world, dt);
  const moved = integratePlayer(world, dt, input);
  if (moved >= 1) pushTrace(world, { kind: 'move-visible', px: moved });
  integrateProjectiles(run, dt);
  const pointer = input.pointer ?? { x: world.player.x + 80, y: world.player.y };
  world.aim = Math.atan2(pointer.y - world.player.y, pointer.x - world.player.x);
  const fired = fire(world, input);
  const protectedObject = getProtectedObject(run);
  world.protectedObject = protectedObject;
  const collision = collide({
    frameIndex: world.frameIndex,
    timestampMs: nowMs(),
    session: run.session,
    projectiles: run.projectiles.filter((projectile) => projectile.bornThisFrame !== true),
    targets: run.targets,
    player: { id: world.player.id, bounds: world.player.bounds },
    protectedObject: { id: protectedObject.id, bounds: protectedObject.bounds },
    onProjectileHit(event) {
      noteProjectile(world, event, hooks);
    },
    onShieldHit(event) {
      noteShield(world, event, hooks);
    },
  });
  cullProjectiles(run);
  const outcome = resolveAfterCollision(run);
  return { fired, collision, outcome };
}

/**
 * @param {ReturnType<typeof createWorld>} world
 * @param {number} dtSec real frame delta, before splitting
 * @param {{
 *   left?: boolean, right?: boolean, up?: boolean, down?: boolean,
 *   mouseDown?: boolean, spaceDown?: boolean,
 *   pointer?: { x: number, y: number }
 * }} input
 * @param {{ onProjectileHit?: Function, onShieldHit?: Function }} [hooks]
 */
export function stepWorld(world, dtSec, input, hooks = {}) {
  if (world.run.phase !== 'wave') {
    refreshReadouts(world);
    return { simulatedSec: 0, slices: 0, fired: 0, events: [], hud: world.hud, outcome: world.outcome };
  }
  let budget = dtSec;
  if (!(budget > 0)) budget = 0;
  if (budget > MAX_FRAME_SEC) budget = MAX_FRAME_SEC;
  let simulatedSec = 0;
  let slices = 0;
  let fired = 0;
  /** @type {object[]} */
  const events = [];
  while (budget > 1e-8 && world.run.phase === 'wave') {
    const slice = Math.min(MAX_SLICE_SEC, budget);
    const piece = simulateSlice(world, slice, input, hooks);
    fired += piece.fired;
    if (piece.collision?.events) events.push(...piece.collision.events);
    budget -= slice;
    simulatedSec += slice;
    slices += 1;
  }
  world.frameIndex += 1;
  refreshCues(world);
  refreshReadouts(world);
  if (world.outcome.phase === 'victory' || world.outcome.phase === 'defeat') {
    pushTrace(world, { kind: 'phase', phase: world.outcome.phase, score: world.outcome.score, wave: world.outcome.wave });
  }
  return { simulatedSec, slices, fired, events, hud: world.hud, outcome: world.outcome };
}
