import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addPlayer,
  addProtected,
  addSolid,
  createWorld,
  step,
} from "../src/index.js";
import { floorWorld, run, settle } from "./helpers.js";

test("the player lands on the floor and does not fall through it", () => {
  const world = floorWorld(0, 400 - 18 - 180);
  let landed = null;
  for (let i = 0; i < 240; i++) {
    const result = step(world, 1 / 60, {});
    if (result.player.grounded) {
      landed = result;
      break;
    }
  }
  assert.ok(landed);
  assert.equal(landed.player.grounded, true);
  assert.ok(Math.abs(landed.player.vy) < 1e-6);
  assert.ok(Math.abs(landed.player.y + landed.player.r - 400) < 0.05);

  for (let i = 0; i < 120; i++) {
    const result = step(world, 1 / 60, {});
    assert.equal(result.player.grounded, true);
    assert.ok(result.player.y + result.player.r <= 400 + 0.05);
    assert.ok(Math.abs(result.player.y + result.player.r - 400) < 0.05);
  }
});

test("a long fall still stops on a thin floor", () => {
  const world = createWorld();
  addSolid(world, { id: "floor", x: -500, y: 100, w: 1000, h: 8 });
  addPlayer(world, { x: 0, y: 0 });
  world.player.vy = 8000;
  const result = step(world, 0.5, {});
  assert.ok(result.player.y + result.player.r <= 100 + 0.05);
  assert.equal(result.player.grounded, true);
  assert.ok(result.player.y + result.player.r >= 100 - 0.05);
});

test("horizontal movement cannot tunnel through a thin wall", () => {
  const world = floorWorld(0);
  addSolid(world, { id: "wall", x: 80, y: 300, w: 3, h: 120 });
  world.tuning.moveSpeed = 8000;
  settle(world);
  const result = step(world, 0.05, { right: true });
  assert.ok(result.player.x + result.player.r <= 80 + 0.05);
  const later = step(world, 0.05, { right: true });
  assert.ok(later.player.x + later.player.r <= 80 + 0.05);
});

test("the player cannot walk through the protected object's solid footprint", () => {
  const world = floorWorld(0);
  addProtected(world, { x: 220, y: 400 - 55, r: 55, solid: true });
  settle(world);
  const result = run(world, 2, 1 / 60, { right: true });
  const footprintLeft = 220 - 55;
  assert.ok(result.last.player.x + result.last.player.r <= footprintLeft + 0.2);
});

test("jump launches from the ground, lands again, and does not block horizontal move, aim, or fire", () => {
  const world = floorWorld(0);
  settle(world);
  const originX = world.player.x;
  const groundY = world.player.y;
  const t0 = world.time;
  assert.equal(world.player.grounded, true);

  const takeoff = step(world, 1 / 60, {
    right: true,
    jump: true,
    fire: true,
    aim: { x: 0, y: -1 },
  });
  assert.equal(takeoff.player.grounded, false);
  assert.ok(takeoff.player.vy < 0);
  assert.ok(takeoff.player.vx > 0);
  assert.equal(takeoff.projectiles.length, 1);
  assert.ok(takeoff.projectiles[0].vy < 0);
  assert.ok(Math.abs(takeoff.projectiles[0].vx) < 1);

  let apex = takeoff.player.y;
  let guard = 0;
  while (!world.player.grounded && guard < 300) {
    const result = step(world, 1 / 60, {
      right: true,
      fire: true,
      aim: { x: 1, y: 0 },
    });
    apex = Math.min(apex, result.player.y);
    assert.ok(result.player.vx > 0);
    guard += 1;
  }
  assert.ok(world.player.grounded);
  assert.ok(apex < groundY - 40, "jump leaves the ground");
  assert.ok(Math.abs(world.player.y - groundY) < 0.2);
  const elapsed = world.time - t0;
  const dx = world.player.x - originX;
  const expected = world.tuning.moveSpeed * elapsed;
  assert.ok(Math.abs(dx - expected) / expected < 0.02);
});

test("up and down do not replace horizontal movement or act as jump", () => {
  const world = floorWorld(0);
  settle(world);
  const y = world.player.y;
  const x = world.player.x;
  const result = step(world, 1 / 60, { right: true, up: true, down: true });
  assert.equal(result.player.grounded, true);
  assert.ok(Math.abs(result.player.y - y) < 0.05);
  assert.ok(result.player.x > x);
  const left = step(world, 1 / 60, { left: true, up: true });
  assert.ok(left.player.vx < 0);
  assert.ok(left.player.x < result.player.x);
  assert.equal(left.player.grounded, true);
});

test("horizontal displacement stays within 10% across 60fps and 35fps", () => {
  const seconds = 2;
  const fast = measure(1 / 60, seconds);
  const slow = measure(1 / 35, seconds);
  const longer = Math.max(fast.dx, slow.dx);
  const ratio = Math.abs(fast.dx - slow.dx) / longer;
  assert.ok(ratio <= 0.1, `ratio ${ratio}`);
  assert.ok(Math.abs(fast.dx - fast.expected) / fast.expected < 0.01);
  assert.ok(Math.abs(slow.dx - slow.expected) / slow.expected < 0.01);
});

function measure(dt, seconds) {
  const world = floorWorld(0);
  settle(world);
  const x0 = world.player.x;
  const { elapsed } = run(world, seconds, dt, { right: true });
  const dx = world.player.x - x0;
  return { dx, elapsed, expected: world.tuning.moveSpeed * elapsed };
}
