import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addBody,
  addPath,
  createWorld,
  getBody,
  killBody,
  placeRespawnedBarracksUnit,
  queryBlockStations,
  registerBarracks,
  setRally,
  step,
} from "../index.js";
import { assertNoBalanceFields, near } from "./helpers.js";

function lane(world) {
  addPath(world, {
    id: "causeway",
    entranceId: "outer-arch",
    exitId: "keep-door",
    waypoints: [
      { x: 0, y: 0 },
      { x: 400, y: 0 },
    ],
  });
}

test("a barracks unit stops a ground enemy and does not stop a flying enemy", () => {
  const world = createWorld();
  lane(world);
  addBody(world, {
    id: "pike-a",
    kind: "barracksUnit",
    x: 80,
    y: 0,
    radius: 10,
    speed: 0,
  });
  addBody(world, {
    id: "ground",
    kind: "enemy",
    pathId: "causeway",
    radius: 10,
    speed: 1000,
  });
  addBody(world, {
    id: "sky-mote",
    kind: "enemy",
    pathId: "causeway",
    flying: true,
    radius: 10,
    speed: 1000,
  });

  const events = step(world, 1);
  near(getBody(world, "ground").pathDistance, 60);
  assert.equal(getBody(world, "ground").exited, false);
  assert.equal(getBody(world, "sky-mote").exited, true);
  near(getBody(world, "sky-mote").pathDistance, 400);
  assert.equal(events.some((event) => event.type === "enemy-blocked" && event.enemyId === "ground" && event.blockerId === "pike-a"), true);
  assert.equal(events.some((event) => event.type === "enemy-blocked" && event.enemyId === "sky-mote"), false);
  assert.equal(events.some((event) => event.type === "exit-reached" && event.enemyId === "sky-mote"), true);

  const held = step(world, 1);
  near(getBody(world, "ground").pathDistance, 60);
  assert.equal(held.some((event) => event.type === "exit-reached" && event.enemyId === "ground"), false);
});

test("a reinforcement unit stops a ground enemy", () => {
  const world = createWorld();
  lane(world);
  addBody(world, {
    id: "banner-call",
    kind: "reinforcement",
    x: 80,
    y: 0,
    radius: 10,
    speed: 0,
  });
  addBody(world, {
    id: "ground",
    kind: "enemy",
    pathId: "causeway",
    radius: 10,
    speed: 50,
  });

  step(world, 1);
  near(getBody(world, "ground").pathDistance, 50);
  const blocked = step(world, 1);
  near(getBody(world, "ground").pathDistance, 60);
  assert.equal(blocked.some((event) => event.type === "enemy-blocked" && event.blockerKind === "reinforcement"), true);
  step(world, 1);
  near(getBody(world, "ground").pathDistance, 60);
  assert.equal(queryBlockStations(world, "causeway")[0].blockerId, "banner-call");
});

test("ground enemies queue instead of overlapping along the path", () => {
  const world = createWorld();
  lane(world);
  addBody(world, { id: "pike-a", kind: "barracksUnit", x: 100, y: 0, radius: 5, speed: 0 });
  addBody(world, { id: "marcher-a", kind: "enemy", pathId: "causeway", pathDistance: 20, radius: 6, speed: 0 });
  addBody(world, { id: "marcher-b", kind: "enemy", pathId: "causeway", pathDistance: 20, radius: 6, speed: 0 });

  step(world, 0);
  const front = getBody(world, "marcher-a").pathDistance;
  const rear = getBody(world, "marcher-b").pathDistance;
  near(front - rear, 12);
  assert.ok(rear < front);
});

test("blocker death reopens the path and a placed replacement can hold it again", () => {
  const logs = [];
  const world = createWorld({ logger: (event) => logs.push(event) });
  lane(world);
  registerBarracks(world, {
    id: "pike-yard",
    anchor: { x: 80, y: 0 },
    maxRadius: 200,
    rally: { x: 80, y: 0 },
  });
  addBody(world, {
    id: "pike-a",
    kind: "barracksUnit",
    barracksId: "pike-yard",
    x: 80,
    y: 0,
    radius: 10,
    speed: 0,
  });
  addBody(world, {
    id: "ground",
    kind: "enemy",
    pathId: "causeway",
    radius: 10,
    speed: 40,
  });

  step(world, 1);
  step(world, 1);
  near(getBody(world, "ground").pathDistance, 60);

  const death = killBody(world, "pike-a");
  assert.equal(death.alive, false);
  assert.equal(logs.some((event) => event.type === "blocker-died" && event.bodyId === "pike-a"), true);
  assert.equal(logs.some((event) => event.type === "path-cleared" && event.reason === "blocker-died" && event.pathId === "causeway"), true);
  assert.equal(logs.some((event) => event.type === "enemy-unblocked" && event.reason === "blocker-died"), true);

  step(world, 1);
  near(getBody(world, "ground").pathDistance, 100);
  assert.equal(queryBlockStations(world, "causeway").length, 0);

  setRally(world, "pike-yard", { x: 200, y: 0 });
  const placed = placeRespawnedBarracksUnit(world, {
    id: "pike-b",
    barracksId: "pike-yard",
    x: 200,
    y: 0,
    radius: 10,
    speed: 0,
  });
  assert.equal(placed.body.id, "pike-b");
  assert.equal(placed.body.alive, true);
  assert.equal(logs.some((event) => event.type === "barracks-unit-placed" && event.bodyId === "pike-b"), true);
  assert.equal(Object.hasOwn(placed, "cooldown"), false);
  assertNoBalanceFields(logs);

  step(world, 1);
  step(world, 1);
  near(getBody(world, "ground").pathDistance, 180);
  step(world, 1);
  near(getBody(world, "ground").pathDistance, 180);
  assert.equal(getBody(world, "ground").exited, false);
  const station = queryBlockStations(world, "causeway").find((item) => item.blockerId === "pike-b");
  assert.ok(station);
  near(station.distance, 200);
});
