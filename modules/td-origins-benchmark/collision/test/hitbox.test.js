import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addBody,
  createWorld,
  hitTest,
  queryHitbox,
  queryOverlaps,
} from "../index.js";
import { assertNoBalanceFields } from "./helpers.js";

test("hit queries cover hero, tower, projectile, barracks, reinforcement, and enemy", () => {
  const world = createWorld();
  addBody(world, { id: "warden", kind: "hero", x: 0, y: 0, radius: 5 });
  addBody(world, {
    id: "watch-post",
    kind: "tower",
    shape: "aabb",
    x: 0,
    y: 0,
    halfWidth: 4,
    halfHeight: 4,
  });
  addBody(world, {
    id: "bolt",
    kind: "projectile",
    x: 30,
    y: 0,
    radius: 3,
    hitKinds: ["enemy"],
  });
  addBody(world, { id: "marcher", kind: "enemy", x: 34, y: 0, radius: 3 });
  addBody(world, { id: "pike", kind: "barracksUnit", x: 0, y: 30, radius: 4 });
  addBody(world, { id: "banner", kind: "reinforcement", x: 0, y: 36, radius: 4 });
  addBody(world, { id: "distant", kind: "enemy", x: 200, y: 200, radius: 2 });

  const kinds = new Set(["hero", "tower", "projectile", "barracksUnit", "reinforcement", "enemy"]);
  for (const body of [queryHitbox(world, "warden"), queryHitbox(world, "watch-post"), queryHitbox(world, "bolt"), queryHitbox(world, "pike"), queryHitbox(world, "banner"), queryHitbox(world, "marcher")]) {
    assert.equal(kinds.has(body.kind), true);
    assert.equal(body.alive, true);
    assert.ok(body.shape.type === "circle" || body.shape.type === "aabb");
  }

  assert.deepEqual(queryOverlaps(world, "warden").map((hit) => hit.id), ["watch-post"]);
  assert.deepEqual(queryOverlaps(world, "bolt").map((hit) => hit.id), ["marcher"]);
  assert.deepEqual(queryOverlaps(world, "pike").map((hit) => hit.id), ["banner"]);
  assert.deepEqual(queryOverlaps(world, "distant"), []);

  const empty = hitTest(world, { type: "circle", x: 80, y: 80, radius: 1 });
  assert.deepEqual(empty, []);

  const towers = hitTest(world, {
    type: "aabb",
    cx: 0,
    cy: 0,
    halfWidth: 1,
    halfHeight: 1,
  }, { kinds: ["tower"] });
  assert.deepEqual(towers, [{ id: "watch-post", kind: "tower" }]);

  const heroBox = queryHitbox(world, "warden");
  assert.equal(heroBox.shape.type, "circle");
  assert.equal(heroBox.shape.radius, 5);
  const towerBox = queryHitbox(world, "watch-post");
  assert.equal(towerBox.shape.type, "aabb");
  assert.equal(towerBox.shape.halfWidth, 4);
  assertNoBalanceFields(queryOverlaps(world, "warden"));
});
