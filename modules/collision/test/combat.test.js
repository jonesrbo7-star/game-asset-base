import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addPlayer,
  addProjectile,
  addProtected,
  addSolid,
  addTarget,
  createWorld,
  step,
} from "../src/index.js";

function pinned() {
  const world = createWorld();
  world.tuning.gravity = 0;
  addPlayer(world, { x: 0, y: 0 });
  return world;
}

test("projectile hit outputs appear in the same frame the hitboxes meet", () => {
  const world = pinned();
  addTarget(world, { id: "comet", x: 200, y: 0, r: 20, hp: 2 });
  addProjectile(world, { id: "shot", x: 160, y: 0, vx: 760, vy: 0, r: 5 });
  const before = Math.hypot(160 - 200, 0);
  assert.ok(before > 20 + 5);
  const result = step(world, 0.05, {});
  const hit = result.events.find((event) => event.type === "projectile-hit");
  assert.ok(hit);
  assert.equal(hit.frame, result.frame);
  assert.equal(hit.hpBefore, 2);
  assert.equal(hit.hpAfter, 1);
  assert.equal(hit.hitNumber, 1);
  assert.equal(hit.flash, true);
  assert.equal(hit.removed, false);
  assert.ok(hit.outputs.includes("hp"));
  assert.ok(result.targets[0].hp === 1);
  assert.equal(result.projectiles.length, 0);
});

test("a fast projectile cannot skip through a lava comet", () => {
  const world = pinned();
  addTarget(world, { id: "comet", x: 400, y: 0, r: 20, hp: 2, vx: 0, vy: 0 });
  addProjectile(world, { id: "shot", x: 0, y: 0, vx: 20000, vy: 0, r: 5 });
  const dt = 0.05;
  const naiveX = 20000 * dt;
  const naiveGap = Math.abs(naiveX - 400);
  assert.ok(naiveGap > 25, "end-position test would miss");
  const result = step(world, dt, {});
  const hit = result.events.find((event) => event.type === "projectile-hit");
  assert.ok(hit);
  assert.equal(hit.frame, result.frame);
  assert.ok(hit.outputs.some((name) => ["hp", "flash", "hit-number", "removed"].includes(name)));
  assert.equal(result.targets[0].hp, 1);
  assert.ok(hit.x < 400);
});

test("a projectile stops on terrain and does not damage a target behind the wall", () => {
  const world = pinned();
  addSolid(world, { id: "wall", x: 100, y: -40, w: 4, h: 80 });
  addTarget(world, { id: "comet", x: 300, y: 0, r: 20, hp: 2 });
  addProjectile(world, { id: "shot", x: 0, y: 0, vx: 20000, vy: 0, r: 5 });
  const result = step(world, 0.05, {});
  assert.equal(result.events.some((event) => event.type === "projectile-hit"), false);
  assert.equal(result.targets[0].hp, 2);
  const blocked = result.events.find((event) => event.type === "projectile-blocked");
  assert.ok(blocked);
  assert.ok(blocked.x + 5 <= 100 + 0.05);
  assert.equal(result.projectiles.length, 0);
});

test("destroying a comet removes it and still counts as a same-frame hit output", () => {
  const world = pinned();
  addTarget(world, { id: "comet", x: 40, y: 0, r: 20, hp: 1 });
  addProjectile(world, { id: "shot", x: 10, y: 0, vx: 760, vy: 0, r: 5 });
  const result = step(world, 1 / 60, {});
  const hit = result.events.find((event) => event.type === "projectile-hit");
  assert.ok(hit);
  assert.equal(hit.removed, true);
  assert.ok(hit.outputs.includes("removed"));
  assert.equal(result.targets.length, 0);
});

test("player contact reduces shield by 1 and starts 0.8s i-frames in that frame", () => {
  const world = pinned();
  addTarget(world, { id: "comet", x: 0, y: 0, r: 22, vx: 0, vy: 0 });
  const result = step(world, 1 / 60, {});
  const hit = result.events.find((event) => event.type === "shield-hit");
  assert.ok(hit);
  assert.equal(hit.frame, result.frame);
  assert.equal(hit.victim, "player");
  assert.equal(hit.shieldDelta, -1);
  assert.equal(result.shield, 4);
  assert.ok(Math.abs(result.iframes - 0.8) < 1e-9);
  assert.equal(hit.flash, true);
});

test("protected-object contact reduces the same shield and starts i-frames", () => {
  const world = pinned();
  world.player.x = -800;
  world.player.x0 = -800;
  addProtected(world, { x: 0, y: 0, r: 55, solid: false });
  addTarget(world, { id: "comet", x: 0, y: 0, r: 22 });
  const result = step(world, 1 / 60, {});
  const hit = result.events.find((event) => event.type === "shield-hit");
  assert.ok(hit);
  assert.equal(hit.victim, "protected");
  assert.equal(result.shield, 4);
  assert.ok(Math.abs(result.iframes - 0.8) < 1e-9);
});

test("overlap never leaves both shield and i-frames unchanged, and i-frames block further hits", () => {
  const world = pinned();
  addTarget(world, { id: "comet", x: 0, y: 0, r: 22 });
  const first = step(world, 1 / 60, {});
  assert.equal(first.shield, 4);
  assert.ok(first.iframes > 0);

  let immuneTime = 0;
  for (let i = 0; i < 78; i++) {
    const before = world.shield;
    const result = step(world, 0.01, {});
    immuneTime += 0.01;
    assert.equal(result.shield, before, `shield changed at ${immuneTime}s`);
    assert.ok(result.iframes > 0);
    assert.ok(result.events.some((event) => event.type === "shield-blocked"));
  }
  assert.ok(immuneTime >= 0.78);

  addTarget(world, { id: "second", x: 0, y: 0, r: 22 });
  const during = step(world, 0.01, {});
  assert.equal(during.shield, 4);

  while (world.iframes > 0.02 && immuneTime < 2) {
    step(world, 0.01, {});
    immuneTime += 0.01;
  }
  const again = step(world, 0.05, {});
  assert.equal(again.shield, 3);
  assert.ok(again.iframes > 0.7);
  assert.ok(again.events.some((event) => event.type === "shield-hit" && event.frame === again.frame));
});

test("two comets in one frame reduce shield only once", () => {
  const world = pinned();
  addTarget(world, { id: "a", x: 0, y: 0, r: 22 });
  addTarget(world, { id: "b", x: 4, y: 0, r: 22 });
  const result = step(world, 1 / 60, {});
  const hits = result.events.filter((event) => event.type === "shield-hit");
  assert.equal(hits.length, 1);
  assert.equal(result.shield, 4);
  assert.ok(result.events.some((event) => event.type === "shield-blocked"));
});

test("a comet that sweeps through the player still spends shield in that frame", () => {
  const world = pinned();
  world.player.x = 300;
  world.player.x0 = 300;
  addTarget(world, { id: "comet", x: 0, y: 0, r: 28, vx: 20000, vy: 0 });
  const dt = 0.05;
  const naiveX = 20000 * dt;
  assert.ok(Math.abs(naiveX - 300) > 28 + 18);
  const result = step(world, dt, {});
  const hit = result.events.find((event) => event.type === "shield-hit");
  assert.ok(hit);
  assert.equal(hit.frame, result.frame);
  assert.equal(result.shield, 4);
  assert.ok(result.iframes > 0.7);
});

test("a comet cannot pass a wall to hit the player on the other side", () => {
  const world = pinned();
  world.player.x = 400;
  world.player.x0 = 400;
  addSolid(world, { id: "wall", x: 120, y: -80, w: 6, h: 160 });
  addTarget(world, { id: "comet", x: 0, y: 0, r: 22, vx: 20000, vy: 0 });
  const result = step(world, 0.05, {});
  assert.equal(result.events.some((event) => event.type === "shield-hit"), false);
  assert.equal(result.shield, 5);
  assert.equal(result.iframes, 0);
  assert.ok(result.targets[0].x + result.targets[0].r <= 120 + 0.05);
});
