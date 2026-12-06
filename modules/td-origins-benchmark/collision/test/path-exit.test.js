import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addBody,
  addPath,
  createWorld,
  drainEvents,
  getBody,
  queryPathPose,
  step,
} from "../index.js";
import { assertNoBalanceFields, eventTypes, near } from "./helpers.js";

test("enemies follow a polyline and a second path stays independent", () => {
  const world = createWorld();
  addPath(world, {
    id: "lane-west",
    entranceId: "west-gate",
    exitId: "inner-ward",
    waypoints: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 50 },
    ],
  });
  addPath(world, {
    id: "lane-east",
    entranceId: "east-gate",
    exitId: "postern",
    waypoints: [
      { x: 0, y: 20 },
      { x: 80, y: 20 },
    ],
  });

  addBody(world, {
    id: "west-marcher",
    kind: "enemy",
    pathId: "lane-west",
    radius: 4,
    speed: 50,
  });
  addBody(world, {
    id: "east-marcher",
    kind: "enemy",
    pathId: "lane-east",
    radius: 4,
    speed: 10,
  });

  step(world, 1);
  near(getBody(world, "west-marcher").x, 50);
  near(getBody(world, "west-marcher").y, 0);
  near(getBody(world, "west-marcher").pathDistance, 50);
  near(getBody(world, "east-marcher").x, 10);
  near(getBody(world, "east-marcher").y, 20);

  step(world, 1);
  near(getBody(world, "west-marcher").x, 100);
  near(getBody(world, "west-marcher").y, 0);
  assert.equal(getBody(world, "west-marcher").exited, false);

  const corner = queryPathPose(world, "lane-west", 100);
  near(corner.x, 100);
  near(corner.y, 0);
  const bend = queryPathPose(world, "lane-west", 125);
  near(bend.x, 100);
  near(bend.y, 25);
});

test("reaching a protected exit emits one event and does not score lives", () => {
  const world = createWorld();
  addPath(world, {
    id: "lane-east",
    entranceId: "east-gate",
    exitId: "postern",
    waypoints: [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
    ],
  });
  addPath(world, {
    id: "lane-west",
    entranceId: "west-gate",
    exitId: "inner-ward",
    waypoints: [
      { x: 0, y: 10 },
      { x: 200, y: 10 },
    ],
  });
  addBody(world, {
    id: "slip-marcher",
    kind: "enemy",
    pathId: "lane-east",
    radius: 3,
    speed: 25,
  });
  addBody(world, {
    id: "slow-marcher",
    kind: "enemy",
    pathId: "lane-west",
    radius: 3,
    speed: 10,
  });

  step(world, 1);
  assert.equal(getBody(world, "slip-marcher").exited, false);
  const done = step(world, 1);
  const exits = done.filter((event) => event.type === "exit-reached");
  assert.equal(exits.length, 1);
  assert.equal(exits[0].enemyId, "slip-marcher");
  assert.equal(exits[0].pathId, "lane-east");
  assert.equal(exits[0].entranceId, "east-gate");
  assert.equal(exits[0].exitId, "postern");
  assert.equal(getBody(world, "slip-marcher").pathDistance, 40);
  assert.equal(getBody(world, "slow-marcher").exited, false);

  const again = step(world, 18);
  assert.equal(again.some((event) => event.type === "exit-reached" && event.enemyId === "slip-marcher"), false);
  assert.equal(getBody(world, "slip-marcher").x, 40);
  assertNoBalanceFields(drainEvents(world));
  assert.equal(eventTypes(again).includes("exit-reached"), true);
  assert.equal(again.find((event) => event.type === "exit-reached").exitId, "inner-ward");
});
