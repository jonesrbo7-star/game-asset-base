import assert from "node:assert/strict";
import { test } from "node:test";
import {
  HITBOX_ROLES,
  addPlayer,
  addProjectile,
  addProtected,
  addSolid,
  addTarget,
  circleIntersectsAabb,
  circlesOverlap,
  collectHitboxes,
  createWorld,
} from "../src/index.js";

test("hitbox roles cover player, lava comet, projectile, protected object, and terrain", () => {
  const world = createWorld();
  addPlayer(world, { x: 0, y: 0 });
  addTarget(world, { id: "comet", x: 80, y: 0, r: 28 });
  addProjectile(world, { id: "shot", x: 40, y: 0, vx: 760 });
  addProtected(world, { x: 400, y: 0, solid: false });
  addSolid(world, { id: "ground", x: -100, y: 40, w: 800, h: 40 });

  const boxes = collectHitboxes(world);
  const roles = new Set(boxes.map((box) => box.role));
  for (const role of HITBOX_ROLES) assert.ok(roles.has(role), role);
  assert.equal(boxes.find((box) => box.role === "player").r, 18);
  assert.equal(boxes.find((box) => box.role === "projectile").r, 5);
  assert.equal(boxes.find((box) => box.role === "protected").r, 55);
  assert.equal(boxes.find((box) => box.role === "target").r, 28);
  assert.equal(boxes.find((box) => box.role === "terrain").type, "aabb");
});

test("player, comet, projectile, protected, and terrain overlap only when their hitboxes meet", () => {
  const player = { x: 0, y: 0, r: 18 };
  const comet = { x: 30, y: 0, r: 22 };
  const shot = { x: 0, y: 0, r: 5 };
  const station = { x: 200, y: 0, r: 55 };
  const floor = { x: -50, y: 10, w: 100, h: 20 };

  assert.equal(circlesOverlap(player, comet), true);
  assert.equal(circlesOverlap(player, { x: 80, y: 0, r: 22 }), false);
  assert.equal(circlesOverlap(shot, comet), false);
  assert.equal(circlesOverlap({ x: 30, y: 0, r: 5 }, comet), true);
  assert.equal(circlesOverlap(station, { x: 240, y: 0, r: 22 }), true);
  assert.equal(circlesOverlap(station, { x: 400, y: 0, r: 22 }), false);
  assert.equal(circleIntersectsAabb(player, floor), true);
  assert.equal(circleIntersectsAabb({ x: 0, y: -40, r: 18 }, floor), false);
  assert.equal(circleIntersectsAabb(shot, floor), false);
  assert.equal(circleIntersectsAabb({ x: 0, y: 20, r: 5 }, floor), true);
  assert.equal(circleIntersectsAabb(station, { x: 180, y: 120, w: 40, h: 40 }), false);
});
