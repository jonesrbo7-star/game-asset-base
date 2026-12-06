import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addBody,
  addPath,
  createWorld,
  getBody,
  setMoveTarget,
  step,
  sweepCircleAgainstShape,
} from "../index.js";
import { near } from "./helpers.js";

test("a large step cannot tunnel a ground enemy through a blocker", () => {
  const world = createWorld();
  addPath(world, {
    id: "causeway",
    entranceId: "outer-arch",
    exitId: "keep-door",
    waypoints: [
      { x: 0, y: 0 },
      { x: 400, y: 0 },
    ],
  });
  addBody(world, { id: "pike-a", kind: "barracksUnit", x: 80, y: 0, radius: 10, speed: 0 });
  addBody(world, {
    id: "ground",
    kind: "enemy",
    pathId: "causeway",
    radius: 10,
    speed: 10000,
  });
  const events = step(world, 1);
  near(getBody(world, "ground").pathDistance, 60);
  near(getBody(world, "ground").x, 60);
  assert.equal(getBody(world, "ground").exited, false);
  assert.equal(events.some((event) => event.type === "exit-reached"), false);
});

test("a fast projectile records contact with a thin target instead of skipping it", () => {
  const direct = sweepCircleAgainstShape(
    0,
    0,
    10000,
    0,
    2,
    { type: "aabb", cx: 50, cy: 0, halfWidth: 1, halfHeight: 6 },
  );
  assert.ok(direct !== null && direct < 0.01);

  const world = createWorld();
  addBody(world, {
    id: "thin-mark",
    kind: "enemy",
    shape: "aabb",
    x: 50,
    y: 0,
    halfWidth: 1,
    halfHeight: 6,
  });
  addBody(world, {
    id: "bolt",
    kind: "projectile",
    x: 0,
    y: 0,
    radius: 2,
    vx: 10000,
    vy: 0,
    hitKinds: ["enemy"],
  });
  const events = step(world, 1);
  const hit = events.find((event) => event.type === "projectile-contact");
  assert.ok(hit);
  assert.equal(hit.targetId, "thin-mark");
  near(hit.x, 47);
  assert.ok(hit.x < 50);
  assert.equal(getBody(world, "bolt").alive, false);
  near(getBody(world, "bolt").x, 47);
  assert.equal(events.some((event) => event.damage != null), false);
});

test("overlapping solid blockers are separated, and movers do not pass their target", () => {
  const world = createWorld();
  addBody(world, { id: "banner-a", kind: "reinforcement", x: 10, y: 0, radius: 4, speed: 0 });
  addBody(world, { id: "banner-b", kind: "reinforcement", x: 10, y: 0, radius: 4, speed: 0 });
  addBody(world, { id: "warden", kind: "hero", x: 0, y: 0, radius: 3, speed: 100 });
  setMoveTarget(world, "warden", { x: 30, y: 0 });

  step(world, 1);
  const a = getBody(world, "banner-a");
  const b = getBody(world, "banner-b");
  const apart = Math.hypot(a.x - b.x, a.y - b.y);
  assert.ok(apart >= 8 - 1e-6);
  near(getBody(world, "warden").x, 30);
  near(getBody(world, "warden").y, 0);
});

test("a projectile misses when the swept segment stays clear", () => {
  const miss = sweepCircleAgainstShape(
    0,
    0,
    40,
    0,
    2,
    { type: "circle", x: 20, y: 30, radius: 2 },
  );
  assert.equal(miss, null);
});
