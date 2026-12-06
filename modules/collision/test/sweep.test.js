import assert from "node:assert/strict";
import { test } from "node:test";
import { moveCircle, sweepCircleAabb, sweepCircleCircle } from "../src/index.js";

test("swept circle hits a target the segment passes through", () => {
  const start = { x: 0, y: 0, r: 5 };
  const target = { x: 400, y: 0, r: 20 };
  const dx = 1000;
  const hit = sweepCircleCircle(start, dx, 0, target);
  assert.ok(hit);
  assert.ok(hit.t > 0 && hit.t < 1);
  const endGap = Math.abs(start.x + dx - target.x);
  assert.ok(endGap > start.r + target.r, "end positions do not overlap; only the sweep can hit");
});

test("swept circle misses a target beside the segment", () => {
  const hit = sweepCircleCircle({ x: 0, y: 0, r: 5 }, 500, 0, { x: 250, y: 80, r: 20 });
  assert.equal(hit, null);
});

test("a fast circle cannot tunnel through a thin floor", () => {
  const floor = { x: -500, y: 100, w: 1000, h: 8 };
  const start = { x: 0, y: 0, r: 18 };
  const dy = 10000;
  const naiveY = start.y + dy;
  assert.ok(naiveY > floor.y + floor.h, "discrete end is on the far side of the floor");
  const moved = moveCircle(start, 0, dy, [floor]);
  assert.ok(moved.y + start.r <= floor.y + 0.05);
  assert.ok(moved.y + start.r >= floor.y - 0.05);
  assert.equal(moved.grounded, true);
});

test("a fast circle cannot tunnel through a thin wall", () => {
  const wall = { x: 100, y: -500, w: 2, h: 1000 };
  const start = { x: 0, y: 0, r: 18 };
  const dx = 5000;
  assert.ok(start.x + dx > wall.x + wall.w);
  const moved = moveCircle(start, dx, 0, [wall]);
  assert.ok(moved.x + start.r <= wall.x + 0.05);
  assert.equal(moved.hitWall, true);
});

test("a circle sliding above a platform does not snag on it", () => {
  const platform = { x: 0, y: 100, w: 80, h: 20 };
  const hit = sweepCircleAabb({ x: -40, y: 100 - 18 - 6, r: 18 }, 160, 0, platform);
  assert.equal(hit, null);
});

test("already overlapping circles report contact at t = 0", () => {
  const hit = sweepCircleCircle({ x: 0, y: 0, r: 18 }, 100, 0, { x: 10, y: 0, r: 22 });
  assert.ok(hit);
  assert.equal(hit.t, 0);
});
