/**
 * Unattended play of the official loop. Reports how far it got.
 * A victory or defeat here is a wiring observation, not a spec-table pass.
 */

import { getHudState } from '../../../modules/levels/index.js';
import { createWorld, startRun, stepWorld, toggleWeapon } from '../js/sim.js';

const world = createWorld();
startRun(world);
const idle = {
  left: false,
  right: false,
  up: false,
  down: false,
  mouseDown: false,
  spaceDown: false,
  pointer: { x: 640, y: 360 },
};

let steps = 0;
const maxSteps = 25000;
let peakWave = 1;
while (world.run.phase === 'wave' && steps < maxSteps) {
  const hud = getHudState(world.run);
  if (hud.wave > peakWave) peakWave = hud.wave;
  const station = world.protectedObject;
  const live = world.run.targets.filter((target) => target.alive && target.collidable);
  let pointer = { x: world.player.x + 200, y: world.player.y };
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  const anchorX = station ? station.x : 640;
  const anchorY = 120;
  if (live.length > 0) {
    let threat = live[0];
    let threatRank = Infinity;
    let nearest = live[0];
    let nearestDist = Infinity;
    for (const target of live) {
      const dx = target.x - world.player.x;
      const dy = target.y - world.player.y;
      const dist = dx * dx + dy * dy;
      if (dist < nearestDist) {
        nearest = target;
        nearestDist = dist;
      }
      const toStation = station
        ? Math.hypot(target.x - station.x, target.y - station.y)
        : dist;
      if (toStation < threatRank) {
        threat = target;
        threatRank = toStation;
      }
    }
    const aimTarget = Math.sqrt(nearestDist) < 180 ? nearest : threat;
    const dist = Math.hypot(aimTarget.x - world.player.x, aimTarget.y - world.player.y);
    const lead = dist / 760;
    pointer = {
      x: aimTarget.x + aimTarget.vx * lead,
      y: aimTarget.y + aimTarget.vy * lead,
    };
    const flee = Math.sqrt(nearestDist) < 160;
    const goalX = flee ? world.player.x + (world.player.x - nearest.x) : anchorX + Math.sin(steps / 12) * 220;
    const goalY = flee ? world.player.y + (world.player.y - nearest.y) : anchorY;
    right = goalX > world.player.x + 8;
    left = goalX < world.player.x - 8;
    down = goalY > world.player.y + 8;
    up = goalY < world.player.y - 8;
  } else {
    right = anchorX > world.player.x + 8;
    left = anchorX < world.player.x - 8;
    down = anchorY > world.player.y + 8;
    up = anchorY < world.player.y - 8;
  }
  if (hud.wave >= 3 && hud.weaponId === 'primary') toggleWeapon(world);
  stepWorld(world, 0.1, { ...idle, left, right, up, down, mouseDown: live.length > 0, pointer });
  steps += 1;
}

const hud = getHudState(world.run);
console.log(JSON.stringify({
  phase: world.run.phase,
  score: hud.score,
  wave: hud.wave,
  shield: hud.shield,
  peakWave,
  steps,
  simulatedSec: steps * 0.1,
}));
