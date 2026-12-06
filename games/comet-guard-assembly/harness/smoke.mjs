/**
 * Node check that the assembly calls the official modules.
 * This is not a spec-table pass and not T-Chrome / T-Edge evidence.
 */

import { getHudState, getWeaponId } from '../../../modules/levels/index.js';
import {
  createWorld,
  pauseRun,
  placePlayer,
  restartRun,
  resumeRun,
  startRun,
  stepWorld,
  toggleWeapon,
} from '../js/sim.js';

const idle = {
  left: false,
  right: false,
  up: false,
  down: false,
  mouseDown: false,
  spaceDown: false,
  pointer: { x: 640, y: 360 },
};

function assert(condition, message) {
  if (!condition) {
    console.error('FAIL', message);
    process.exit(1);
  }
}

const split = createWorld();
startRun(split);
const splitResult = stepWorld(split, 0.25, idle);
assert(splitResult.slices === 3, `expected 3 slices for 0.25s, got ${splitResult.slices}`);
assert(split.run.phase === 'wave', 'split world left the wave');

const world = createWorld();
const before = getHudState(world.run);
assert(before.score === 0 && before.wave === 1 && before.shield === 5, 'initial hud');
assert(world.run.phase === 'start', 'starts on the start phase');
startRun(world);
assert(getHudState(world.run).phase === 'wave', 'start enters wave 1');

let guard = 0;
while (world.run.spawnedThisWave < 1 && guard < 30) {
  stepWorld(world, 0.1, idle);
  guard += 1;
}
assert(world.run.spawnedThisWave === 1, `expected one spawn, got ${world.run.spawnedThisWave}`);
assert(world.run.targets[0].kind === 'lava-comet', 'spawn is not a lava comet');
assert(world.run.targets[0].hp === 2, `wave 1 hp ${world.run.targets[0].hp}`);

const frozenX = world.run.targets[0].x;
const frozenShield = world.run.session.shield;
pauseRun(world);
stepWorld(world, 0.5, { ...idle, mouseDown: true, right: true });
assert(world.run.targets[0].x === frozenX, 'paused comet moved');
assert(world.run.session.shield === frozenShield, 'paused shield changed');
assert(world.run.projectiles.length === 0, 'paused fire created a shot');
resumeRun(world);

const comet = world.run.targets[0];
const speed = Math.hypot(comet.vx, comet.vy) || 1;
placePlayer(world, comet.x + (-comet.vy / speed) * 120, comet.y + (comet.vx / speed) * 120);

let destroyed = false;
for (let i = 0; i < 80 && !destroyed; i += 1) {
  const live = world.run.targets.find((target) => target.alive && target.collidable);
  if (!live) break;
  stepWorld(world, 0.1, {
    ...idle,
    mouseDown: true,
    pointer: { x: live.x, y: live.y },
  });
  destroyed = world.run.targets.some((target) => target.destroyed);
}
const hud = getHudState(world.run);
assert(destroyed, 'primary shots did not destroy the comet');
assert(hud.score === 25, `expected score 25, got ${hud.score}`);
assert(hud.shield === 5, `shield changed during the shot test: ${hud.shield}`);

const weapons = createWorld();
startRun(weapons);
const switched = toggleWeapon(weapons);
assert(switched && switched.projectilesPerShot === 3, 'secondary weapon descriptor');
assert(getWeaponId(weapons.run) === 'secondary', 'weapon id did not switch');
const fired = stepWorld(weapons, 0.1, {
  ...idle,
  mouseDown: true,
  pointer: { x: 900, y: 360 },
});
assert(fired.fired === 3, `secondary shot count ${fired.fired}`);
assert(weapons.run.projectiles.length === 3, 'secondary projectiles were not stored');

restartRun(world);
const reset = getHudState(world.run);
assert(reset.score === 0 && reset.wave === 1 && reset.shield === 5, 'restart hud');
assert(world.run.targets.length === 0, 'restart did not clear targets');
assert(world.run.phase === 'wave', 'restart should enter a wave, not the start screen');

console.log(JSON.stringify({
  ok: true,
  spawnSteps: guard,
  score: 25,
  secondaryProjectiles: 3,
  splitSlices: splitResult.slices,
}));
