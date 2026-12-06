import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addBody,
  createWorld,
  getBody,
  registerBarracks,
  setRally,
  step,
} from "../index.js";
import { near } from "./helpers.js";

test("rally reset inside the radius retargets units, and outside the radius is rejected", () => {
  const world = createWorld();
  registerBarracks(world, {
    id: "pike-yard",
    anchor: { x: 0, y: 0 },
    maxRadius: 10,
  });
  addBody(world, {
    id: "pike-a",
    kind: "barracksUnit",
    barracksId: "pike-yard",
    x: 0,
    y: 0,
    radius: 3,
    speed: 5,
  });
  addBody(world, {
    id: "pike-b",
    kind: "barracksUnit",
    barracksId: "pike-yard",
    x: 0,
    y: 0,
    radius: 3,
    speed: 40,
  });

  const rejected = setRally(world, "pike-yard", { x: 10, y: 10 });
  assert.equal(rejected.ok, false);
  assert.equal(rejected.reason, "out-of-radius");
  assert.equal(getBody(world, "pike-a").moveTarget, null);

  const accepted = setRally(world, "pike-yard", { x: 6, y: 8 });
  assert.equal(accepted.ok, true);
  near(accepted.rally.x, 6);
  near(accepted.rally.y, 8);
  const slotA = accepted.slots.find((slot) => slot.bodyId === "pike-a");
  const slotB = accepted.slots.find((slot) => slot.bodyId === "pike-b");
  assert.ok(Math.hypot(slotA.x - slotB.x, slotA.y - slotB.y) > 6);

  step(world, 1);
  const mid = getBody(world, "pike-a");
  const target = mid.moveTarget;
  const slotDistance = Math.hypot(target.x, target.y);
  near(Math.hypot(mid.x, mid.y), 5);
  near(Math.hypot(target.x - mid.x, target.y - mid.y), slotDistance - 5);

  step(world, 1);
  const arrivedA = getBody(world, "pike-a");
  near(arrivedA.x, arrivedA.moveTarget.x);
  near(arrivedA.y, arrivedA.moveTarget.y);
  const arrivedB = getBody(world, "pike-b");
  near(arrivedB.x, arrivedB.moveTarget.x);
  near(arrivedB.y, arrivedB.moveTarget.y);
  const apart = Math.hypot(arrivedA.x - arrivedB.x, arrivedA.y - arrivedB.y);
  assert.ok(apart >= 6 - 1e-6);
});
