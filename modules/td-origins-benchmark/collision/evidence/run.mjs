/**
 * Self-test evidence for the tower-defense collision module.
 * Prints one JSON summary line. Writes timestamped JSONL logs when run as a CLI.
 *
 *   node evidence/run.mjs
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  addBody,
  addPath,
  createWorld,
  getBody,
  hitTest,
  killBody,
  placeRespawnedBarracksUnit,
  queryBlockStations,
  queryHitbox,
  queryOverlaps,
  queryPathPose,
  registerBarracks,
  setRally,
  step,
} from "../index.js";

const moduleRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const defaultLogDir = path.join(moduleRoot, "evidence", "logs");

const BALANCE_KEYS = new Set([
  "lives",
  "stars",
  "gold",
  "damage",
  "hp",
  "cooldown",
  "armor",
  "magicResist",
  "cost",
]);

function assertNoBalanceFields(value) {
  if (Array.isArray(value)) {
    for (const item of value) assertNoBalanceFields(item);
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    assert.equal(BALANCE_KEYS.has(key), false, `unexpected balance field ${key}`);
    assertNoBalanceFields(child);
  }
}

function near(actual, expected, digits = 5) {
  assert.ok(Math.abs(actual - expected) <= 10 ** -digits, `${actual} ≉ ${expected}`);
}

function causeway(world, length = 400) {
  addPath(world, {
    id: "causeway",
    entranceId: "outer-arch",
    exitId: "keep-door",
    waypoints: [
      { x: 0, y: 0 },
      { x: length, y: 0 },
    ],
  });
}

const cases = [
  {
    id: "hitboxes",
    title: "受击盒查询覆盖英雄、塔、弹体、兵营单位、援军与敌人",
    run(log) {
      const world = createWorld();
      addBody(world, { id: "warden", kind: "hero", x: 0, y: 0, radius: 5 });
      addBody(world, { id: "watch-post", kind: "tower", shape: "aabb", x: 0, y: 0, halfWidth: 4, halfHeight: 4 });
      addBody(world, { id: "bolt", kind: "projectile", x: 30, y: 0, radius: 3, hitKinds: ["enemy"] });
      addBody(world, { id: "marcher", kind: "enemy", x: 34, y: 0, radius: 3 });
      addBody(world, { id: "pike", kind: "barracksUnit", x: 0, y: 30, radius: 4 });
      addBody(world, { id: "banner", kind: "reinforcement", x: 0, y: 36, radius: 4 });
      addBody(world, { id: "distant", kind: "enemy", x: 200, y: 200, radius: 2 });

      const boxes = ["warden", "watch-post", "bolt", "pike", "banner", "marcher"].map((id) => queryHitbox(world, id));
      log({ note: "hitboxes", boxes });
      assert.deepEqual(boxes.map((box) => box.kind), ["hero", "tower", "projectile", "barracksUnit", "reinforcement", "enemy"]);
      const heroHits = queryOverlaps(world, "warden");
      const boltHits = queryOverlaps(world, "bolt");
      const pikeHits = queryOverlaps(world, "pike");
      const empty = hitTest(world, { type: "circle", x: 80, y: 80, radius: 1 });
      log({ note: "overlap-results", heroHits, boltHits, pikeHits, empty });
      assert.deepEqual(heroHits.map((hit) => hit.id), ["watch-post"]);
      assert.deepEqual(boltHits.map((hit) => hit.id), ["marcher"]);
      assert.deepEqual(pikeHits.map((hit) => hit.id), ["banner"]);
      assert.deepEqual(empty, []);
      assert.equal(queryOverlaps(world, "distant").length, 0);
    },
  },
  {
    id: "path-follow",
    title: "敌人沿折线路径前进，第二条路径互不干扰",
    run(log) {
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
      addBody(world, { id: "west-marcher", kind: "enemy", pathId: "lane-west", radius: 4, speed: 50 });
      addBody(world, { id: "east-marcher", kind: "enemy", pathId: "lane-east", radius: 4, speed: 10 });
      step(world, 1);
      step(world, 1);
      const west = getBody(world, "west-marcher");
      const east = getBody(world, "east-marcher");
      const pose = queryPathPose(world, "lane-west", 125);
      log({ note: "poses", west, east, poseAt125: pose });
      near(west.x, 100);
      near(west.y, 0);
      near(west.pathDistance, 100);
      near(east.x, 20);
      near(east.y, 20);
      near(pose.x, 100);
      near(pose.y, 25);
      assert.equal(west.pathId, "lane-west");
      assert.equal(east.pathId, "lane-east");
    },
  },
  {
    id: "exit-reached",
    title: "到达受保护出口时发出一次事件，事件不含生命或星级",
    run(log) {
      const world = createWorld({ logger: (event) => log({ note: "event", event }) });
      addPath(world, {
        id: "lane-east",
        entranceId: "east-gate",
        exitId: "postern",
        waypoints: [
          { x: 0, y: 0 },
          { x: 40, y: 0 },
        ],
      });
      addBody(world, { id: "slip-marcher", kind: "enemy", pathId: "lane-east", radius: 3, speed: 25 });
      step(world, 1);
      assert.equal(getBody(world, "slip-marcher").exited, false);
      const done = step(world, 1);
      const exits = done.filter((event) => event.type === "exit-reached");
      log({ note: "exit", body: getBody(world, "slip-marcher"), exits });
      assert.equal(exits.length, 1);
      assert.equal(exits[0].exitId, "postern");
      assert.equal(exits[0].entranceId, "east-gate");
      assert.equal(exits[0].pathId, "lane-east");
      assertNoBalanceFields(exits);
      const again = step(world, 1);
      assert.equal(again.some((event) => event.type === "exit-reached"), false);
    },
  },
  {
    id: "barracks-blocks",
    title: "兵营单位阻挡非飞行敌人",
    run(log) {
      const world = createWorld({ logger: (event) => log({ note: "event", event }) });
      causeway(world);
      addBody(world, { id: "pike-a", kind: "barracksUnit", x: 80, y: 0, radius: 10, speed: 0 });
      addBody(world, { id: "ground", kind: "enemy", pathId: "causeway", radius: 10, speed: 1000 });
      step(world, 1);
      const body = getBody(world, "ground");
      log({ note: "held", body, stations: queryBlockStations(world, "causeway") });
      near(body.pathDistance, 60);
      assert.equal(body.exited, false);
      step(world, 1);
      near(getBody(world, "ground").pathDistance, 60);
    },
  },
  {
    id: "reinforcement-blocks",
    title: "援军单位阻挡非飞行敌人",
    run(log) {
      const world = createWorld({ logger: (event) => log({ note: "event", event }) });
      causeway(world);
      addBody(world, { id: "banner-call", kind: "reinforcement", x: 80, y: 0, radius: 10, speed: 0 });
      addBody(world, { id: "ground", kind: "enemy", pathId: "causeway", radius: 10, speed: 50 });
      step(world, 1);
      step(world, 1);
      const body = getBody(world, "ground");
      log({ note: "held", body, stations: queryBlockStations(world, "causeway") });
      near(body.pathDistance, 60);
      assert.equal(body.exited, false);
      assert.equal(queryBlockStations(world, "causeway")[0].kind, "reinforcement");
    },
  },
  {
    id: "flying-ignores-blockers",
    title: "飞行敌人不被兵营或援军阻挡，并可被弹体接触",
    run(log) {
      const world = createWorld({ logger: (event) => log({ note: "event", event }) });
      causeway(world, 200);
      addBody(world, { id: "pike-a", kind: "barracksUnit", x: 60, y: 0, radius: 8, speed: 0 });
      addBody(world, { id: "banner-call", kind: "reinforcement", x: 120, y: 0, radius: 8, speed: 0 });
      addBody(world, { id: "sky-mote", kind: "enemy", pathId: "causeway", flying: true, radius: 6, speed: 80 });
      const first = step(world, 1);
      const mid = getBody(world, "sky-mote");
      log({ note: "mid-path", body: mid });
      assert.ok(mid.pathDistance > 70);
      assert.equal(mid.exited, false);
      assert.equal(first.some((event) => event.type === "enemy-blocked"), false);
      const second = step(world, 2);
      const done = getBody(world, "sky-mote");
      log({ note: "exited", body: done });
      assert.equal(done.exited, true);
      assert.equal(second.some((event) => event.type === "exit-reached" && event.enemyId === "sky-mote"), true);
      assert.equal(second.some((event) => event.type === "enemy-blocked"), false);

      addBody(world, {
        id: "bolt",
        kind: "projectile",
        x: 0,
        y: 0,
        radius: 2,
        vx: 400,
        vy: 0,
        hitKinds: ["enemy"],
      });
      const shot = step(world, 1);
      const contact = shot.find((event) => event.type === "projectile-contact");
      log({ note: "anti-air-contact", contact });
      assert.ok(contact);
      assert.equal(contact.targetId, "sky-mote");
    },
  },
  {
    id: "rally-reset",
    title: "允许半径内重设集结点后，兵营单位向新点移动",
    run(log) {
      const world = createWorld({ logger: (event) => log({ note: "event", event }) });
      registerBarracks(world, { id: "pike-yard", anchor: { x: 0, y: 0 }, maxRadius: 10 });
      addBody(world, { id: "pike-a", kind: "barracksUnit", barracksId: "pike-yard", x: 0, y: 0, radius: 3, speed: 5 });
      const rejected = setRally(world, "pike-yard", { x: 10, y: 10 });
      assert.equal(rejected.ok, false);
      const accepted = setRally(world, "pike-yard", { x: 6, y: 8 });
      assert.equal(accepted.ok, true);
      log({ note: "retarget", slots: accepted.slots, before: getBody(world, "pike-a") });
      step(world, 1);
      const mid = getBody(world, "pike-a");
      log({ note: "after-one-step", body: mid });
      near(Math.hypot(mid.x, mid.y), 5);
      assert.ok(Math.hypot(mid.moveTarget.x - mid.x, mid.moveTarget.y - mid.y) < Math.hypot(6, 8));
      step(world, 1);
      const arrived = getBody(world, "pike-a");
      log({ note: "arrived", body: arrived });
      near(arrived.x, arrived.moveTarget.x);
      near(arrived.y, arrived.moveTarget.y);
      near(arrived.x, 6);
      near(arrived.y, 8);
    },
  },
  {
    id: "anti-tunnel",
    title: "大步长不能让地面敌人穿过阻挡，也不能让弹体跳过薄目标",
    run(log) {
      const world = createWorld({ logger: (event) => log({ note: "event", event }) });
      causeway(world);
      addBody(world, { id: "pike-a", kind: "barracksUnit", x: 80, y: 0, radius: 10, speed: 0 });
      addBody(world, { id: "ground", kind: "enemy", pathId: "causeway", radius: 10, speed: 10000 });
      addBody(world, {
        id: "thin-mark",
        kind: "enemy",
        shape: "aabb",
        x: 50,
        y: 40,
        halfWidth: 1,
        halfHeight: 6,
      });
      addBody(world, {
        id: "bolt",
        kind: "projectile",
        x: 0,
        y: 40,
        radius: 2,
        vx: 10000,
        vy: 0,
        hitKinds: ["enemy"],
      });
      const events = step(world, 1);
      const ground = getBody(world, "ground");
      const bolt = getBody(world, "bolt");
      const contact = events.find((event) => event.type === "projectile-contact");
      log({ note: "after-large-step", ground, bolt, contact });
      near(ground.pathDistance, 60);
      assert.equal(ground.exited, false);
      assert.equal(events.some((event) => event.type === "exit-reached"), false);
      assert.ok(contact);
      near(contact.x, 47);
      assert.ok(bolt.x < 50);
      assert.equal(bolt.alive, false);

      addBody(world, { id: "banner-a", kind: "reinforcement", x: 10, y: 80, radius: 4, speed: 0 });
      addBody(world, { id: "banner-b", kind: "reinforcement", x: 10, y: 80, radius: 4, speed: 0 });
      step(world, 0);
      const a = getBody(world, "banner-a");
      const b = getBody(world, "banner-b");
      const apart = Math.hypot(a.x - b.x, a.y - b.y);
      log({ note: "separated-blockers", a, b, apart });
      assert.ok(apart >= 8 - 1e-6);
    },
  },
  {
    id: "blocker-death-respawn",
    title: "阻挡单位阵亡后路径恢复可通行，补员钩子可再次占位",
    run(log) {
      const world = createWorld({ logger: (event) => log({ note: "event", event }) });
      causeway(world);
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
      addBody(world, { id: "ground", kind: "enemy", pathId: "causeway", radius: 10, speed: 40 });
      step(world, 1);
      step(world, 1);
      near(getBody(world, "ground").pathDistance, 60);
      killBody(world, "pike-a");
      step(world, 1);
      const opened = getBody(world, "ground");
      log({ note: "path-open", body: opened, stations: queryBlockStations(world, "causeway") });
      near(opened.pathDistance, 100);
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
      log({ note: "placed", placed });
      assert.equal(placed.body.alive, true);
      assert.equal(Object.hasOwn(placed.body, "cooldown"), false);
      step(world, 1);
      step(world, 1);
      const held = getBody(world, "ground");
      log({ note: "held-again", body: held, stations: queryBlockStations(world, "causeway") });
      near(held.pathDistance, 180);
      assert.equal(held.exited, false);
      step(world, 1);
      near(getBody(world, "ground").pathDistance, 180);
    },
  },
];

export async function runScenarios(options = {}) {
  const writeLogs = options.writeLogs !== false;
  const now = options.now ?? (() => new Date().toISOString());
  const logDir = options.logDir ?? defaultLogDir;
  if (writeLogs) fs.mkdirSync(logDir, { recursive: true });

  const results = [];
  for (const scenario of cases) {
    const records = [];
    const log = (record) => {
      records.push({ wallTime: now(), ...record });
    };
    let ok = true;
    let error = null;
    try {
      log({ note: "start", id: scenario.id, title: scenario.title });
      scenario.run(log);
      log({ note: "pass", id: scenario.id });
    } catch (err) {
      ok = false;
      error = err instanceof Error ? err.message : String(err);
      log({ note: "fail", id: scenario.id, error });
    }
    if (writeLogs) {
      const file = path.join(logDir, `${scenario.id}.jsonl`);
      fs.writeFileSync(file, `${records.map((record) => JSON.stringify(record)).join("\n")}\n`);
    }
    results.push({
      id: scenario.id,
      ok,
      error,
      log: `evidence/logs/${scenario.id}.jsonl`,
    });
  }

  const passed = results.filter((item) => item.ok).length;
  return {
    ok: passed === results.length,
    module: "modules/td-origins-benchmark/collision",
    caseCount: results.length,
    passed,
    failed: results.length - passed,
    cases: results,
    generatedAt: now(),
  };
}

const isDirect = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirect) {
  const summary = await runScenarios();
  fs.writeFileSync(path.join(moduleRoot, "evidence", "summary.json"), `${JSON.stringify(summary, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(summary)}\n`);
  process.exitCode = summary.ok ? 0 : 1;
}
