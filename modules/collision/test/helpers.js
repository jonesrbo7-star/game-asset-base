import { addPlayer, addSolid, createWorld, step } from "../src/index.js";

export function floorWorld(playerX = 0, playerY = 400 - 18) {
  const world = createWorld();
  addSolid(world, { id: "floor", x: -8000, y: 400, w: 20000, h: 120 });
  addPlayer(world, { x: playerX, y: playerY });
  return world;
}

export function settle(world, frames = 8) {
  let last;
  for (let i = 0; i < frames; i++) last = step(world, 1 / 60, {});
  return last;
}

export function run(world, seconds, dt, input) {
  const steps = Math.round(seconds / dt);
  let last;
  for (let i = 0; i < steps; i++) last = step(world, dt, input);
  return { last, steps, elapsed: steps * dt };
}
