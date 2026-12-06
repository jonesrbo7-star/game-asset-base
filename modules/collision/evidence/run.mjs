/**
 * Contract evidence runner. Imports the assembly entry and overwrites logs
 * from this process. Exit 0 only when every actual output matches expectedOutput.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createSession } from "../../numbers/index.js";
import {
  clearCollisionLogger,
  intersectAabbAabb,
  intersectAabbCircle,
  intersectCircleCircle,
  intersects,
  setCollisionLogger,
  step,
} from "../index.js";

const evidenceDir = dirname(fileURLToPath(import.meta.url));
const manifest = JSON.parse(readFileSync(join(evidenceDir, "manifest.json"), "utf8"));
const required = [
  "collision-query-aabb",
  "collision-query-circle",
  "collision-query-aabb-circle",
  "collision-projectile-hit-same-frame",
  "collision-destroy-and-score",
  "collision-shield-player",
  "collision-shield-protected",
  "collision-invulnerable-ignores",
  "collision-miss",
  "collision-logger",
];

mkdirSync(join(evidenceDir, "cases"), { recursive: true });
mkdirSync(join(evidenceDir, "logs"), { recursive: true });

const failures = [];
const ran = [];

for (const caseId of required) {
  const entry = manifest.cases.find((item) => item.caseId === caseId);
  writeFileSync(join(evidenceDir, "cases", `${caseId}.json`), `${JSON.stringify(entry, null, 2)}\n`);
  clearCollisionLogger();
  let actual;
  let thrown = null;
  try {
    actual = execute(entry);
  } catch (error) {
    thrown = error;
    actual = { threw: String(error && error.message ? error.message : error) };
  }
  const pass = thrown === null && equal(actual, entry.expectedOutput);
  if (!pass) failures.push(caseId);
  ran.push(caseId);
  const lines = [];
  lines.push(logLine(caseId, "assert", entry.input, actual));
  writeFileSync(join(evidenceDir, "logs", `${caseId}.jsonl`), `${lines.join("\n")}\n`);
}

let extrasOk = true;
let extrasError = null;
try {
  extraChecks();
} catch (error) {
  extrasOk = false;
  extrasError = String(error && error.message ? error.message : error);
}

const ok = failures.length === 0 && extrasOk && manifestCasesMatch();
console.log(JSON.stringify({ module: "collision", ok, cases: ran }));
if (!ok) {
  console.error(JSON.stringify({ failures, extrasError }));
  process.exit(1);
}

function execute(entry) {
  switch (entry.caseId) {
    case "collision-query-aabb":
      return {
        overlap: intersectAabbAabb(entry.input.overlapA, entry.input.overlapB),
        separatedByOnePixel: intersectAabbAabb(entry.input.separatedA, entry.input.separatedB),
      };
    case "collision-query-circle":
      return {
        distanceEqualsSumOfRadii: intersectCircleCircle(entry.input.touchA, entry.input.touchB),
        distanceGreaterThanSumOfRadii: intersectCircleCircle(entry.input.touchA, entry.input.apartB),
      };
    case "collision-query-aabb-circle":
      return {
        centerInsideAabb: intersectAabbCircle(entry.input.box, entry.input.inside),
        distanceGreaterThanRadius: intersectAabbCircle(entry.input.box, entry.input.outside),
      };
    case "collision-projectile-hit-same-frame":
      return projectileHit(entry.input);
    case "collision-destroy-and-score":
      return destroyScore(entry.input);
    case "collision-shield-player":
    case "collision-shield-protected":
      return shieldHit(entry.input);
    case "collision-invulnerable-ignores":
      return invulnerable(entry.input);
    case "collision-miss":
      return miss(entry.input);
    case "collision-logger":
      return loggerCase(entry.input);
    default:
      throw new Error(`unknown case ${entry.caseId}`);
  }
}

function projectileHit(input) {
  const fixture = loadStep(input);
  let calledBeforeReturn = false;
  const result = step({
    ...fixture,
    onProjectileHit() {
      calledBeforeReturn = true;
    },
    onShieldHit() {},
  });
  const hit = result.events.find((event) => event.reason === "hit");
  return {
    hp: fixture.targets[0].hp,
    projectileAlive: fixture.projectiles[0].alive,
    score: fixture.session.score,
    reason: hit ? hit.reason : null,
    frameIndex: hit ? hit.frameIndex : null,
    onProjectileHitCalledBeforeReturn: calledBeforeReturn,
  };
}

function destroyScore(input) {
  const fixture = loadStep(input);
  step({
    ...fixture,
    onProjectileHit() {},
    onShieldHit() {},
  });
  const target = fixture.targets[0];
  return {
    hp: target.hp,
    destroyed: target.destroyed,
    collidable: target.collidable,
    score: fixture.session.score,
  };
}

function shieldHit(input) {
  const fixture = loadStep(input);
  let calledBeforeReturn = false;
  const result = step({
    ...fixture,
    onProjectileHit() {},
    onShieldHit() {
      calledBeforeReturn = true;
    },
  });
  const hit = result.events.find((event) => event.kind === "target-actor");
  return {
    shield: fixture.session.shield,
    invulnerableRemainingSec: fixture.session.invulnerableRemainingSec,
    onShieldHitCalledBeforeReturn: calledBeforeReturn,
    destroyed: fixture.targets[0].destroyed,
    roles: hit ? hit.roles : [],
  };
}

function invulnerable(input) {
  const fixture = loadStep(input);
  let shieldCalls = 0;
  const result = step({
    ...fixture,
    onProjectileHit() {},
    onShieldHit() {
      shieldCalls += 1;
    },
  });
  const event = result.events[0];
  return {
    applied: event ? event.applied : null,
    reason: event ? event.reason : null,
    eventCount: result.events.length,
    shield: fixture.session.shield,
    invulnerableRemainingSec: fixture.session.invulnerableRemainingSec,
    onShieldHitCalled: shieldCalls > 0,
  };
}

function miss(input) {
  const fixture = loadStep(input);
  let projectileCalls = 0;
  let shieldCalls = 0;
  const result = step({
    ...fixture,
    onProjectileHit() {
      projectileCalls += 1;
    },
    onShieldHit() {
      shieldCalls += 1;
    },
  });
  return {
    events: result.events,
    onProjectileHitCalled: projectileCalls > 0,
    onShieldHitCalled: shieldCalls > 0,
    shield: fixture.session.shield,
    hp: fixture.targets[0].hp,
  };
}

function loggerCase(input) {
  const fixture = loadStep(input);
  /** @type {object[]} */
  const records = [];
  let calledBeforeReturn = false;
  setCollisionLogger((record) => {
    calledBeforeReturn = true;
    records.push(record);
  });
  let result;
  try {
    result = step({
      ...fixture,
      onProjectileHit() {},
      onShieldHit() {},
    });
  } finally {
    clearCollisionLogger();
  }
  const recordMatchesEvent = result.events.length > 0 && result.events.every((event, index) => {
    const record = records[index];
    if (!record || record.module !== "collision") return false;
    return Object.keys(event).every((key) => equal(event[key], record[key]));
  }) && records.length === result.events.length;
  return {
    loggerCalledBeforeReturn: calledBeforeReturn,
    recordMatchesEvent,
  };
}

function loadStep(input) {
  const session = createSession();
  Object.assign(session, structuredClone(input.session));
  return {
    frameIndex: input.frameIndex,
    timestampMs: input.timestampMs,
    session,
    projectiles: structuredClone(input.projectiles),
    targets: structuredClone(input.targets),
    player: structuredClone(input.player),
    protectedObject: structuredClone(input.protectedObject),
  };
}

function extraChecks() {
  let threw = false;
  try {
    intersects({ shape: "poly", x: 0, y: 0 }, { shape: "aabb", x: 0, y: 0, w: 1, h: 1 });
  } catch (error) {
    threw = error instanceof TypeError;
  }
  if (!threw) throw new Error("unknown shape must throw TypeError");

  const logged = [];
  setCollisionLogger(() => logged.push(1));
  intersects(
    { shape: "circle", x: 0, y: 0, r: 1 },
    { shape: "circle", x: 3, y: 0, r: 1 },
  );
  clearCollisionLogger();
  if (logged.length !== 0) throw new Error("query functions must not log");

  threw = false;
  try {
    step({
      frameIndex: 0,
      timestampMs: 0,
      session: createSession(),
      projectiles: [],
      targets: [],
      player: { id: "player", bounds: { shape: "circle", x: 0, y: 0, r: 1 } },
      protectedObject: { id: "station", bounds: { shape: "circle", x: 20, y: 0, r: 1 } },
    });
  } catch (error) {
    threw = error instanceof TypeError;
  }
  if (!threw) throw new Error("missing callbacks must throw TypeError");

  const frozen = createSession();
  frozen.timeFrozen = true;
  const frozenTarget = {
    id: "comet",
    alive: true,
    collidable: true,
    destroyed: false,
    hp: 2,
    bounds: { shape: "circle", x: 0, y: 0, r: 10 },
  };
  threw = false;
  try {
    step({
      frameIndex: 1,
      timestampMs: 1,
      session: frozen,
      projectiles: [],
      targets: [frozenTarget],
      player: { id: "player", bounds: { shape: "circle", x: 0, y: 0, r: 10 } },
      protectedObject: { id: "station", bounds: { shape: "circle", x: 80, y: 0, r: 10 } },
      onProjectileHit() {},
      onShieldHit() {},
    });
  } catch (error) {
    threw = error instanceof Error && !(error instanceof TypeError);
  }
  if (!threw || frozen.shield !== 5 || frozenTarget.hp !== 2) {
    throw new Error("timeFrozen must throw Error and must not settle damage");
  }

  const both = createSession();
  const bothTarget = {
    id: "comet",
    alive: true,
    collidable: true,
    destroyed: false,
    hp: 2,
    bounds: { shape: "circle", x: 0, y: 0, r: 12 },
  };
  let shieldCalls = 0;
  const bothResult = step({
    frameIndex: 2,
    timestampMs: 2,
    session: both,
    projectiles: [],
    targets: [bothTarget],
    player: { id: "player", bounds: { shape: "circle", x: 0, y: 0, r: 12 } },
    protectedObject: { id: "station", bounds: { shape: "circle", x: 0, y: 0, r: 12 } },
    onProjectileHit() {},
    onShieldHit() {
      shieldCalls += 1;
    },
  });
  if (both.shield !== 4 || shieldCalls !== 1 || bothResult.events.length !== 1) {
    throw new Error("one target overlapping both actors must spend one shield");
  }
  if (bothResult.events[0].roles.join(",") !== "player,protected" || bothTarget.destroyed !== false) {
    throw new Error("shield contact must not destroy the target");
  }

  const defeated = createSession();
  defeated.shield = 0;
  const live = {
    id: "comet",
    alive: true,
    collidable: true,
    destroyed: false,
    hp: 2,
    bounds: { shape: "circle", x: 0, y: 0, r: 8 },
  };
  const shot = { id: "shot", alive: true, bounds: { shape: "circle", x: 0, y: 0, r: 4 } };
  const early = step({
    frameIndex: 1,
    timestampMs: 1,
    session: defeated,
    projectiles: [shot],
    targets: [live],
    player: { id: "player", bounds: { shape: "circle", x: 0, y: 0, r: 8 } },
    protectedObject: { id: "station", bounds: { shape: "circle", x: 0, y: 0, r: 8 } },
    onProjectileHit() {
      throw new Error("defeat must not call onProjectileHit");
    },
    onShieldHit() {
      throw new Error("defeat must not call onShieldHit");
    },
  });
  if (early.events.length !== 0 || early.defeat !== true || live.hp !== 2 || shot.alive !== true) {
    throw new Error("an existing defeat must return no events and settle nothing");
  }
}

function manifestCasesMatch() {
  const ids = manifest.cases.map((item) => item.caseId);
  if (ids.length !== required.length || required.some((id, index) => ids[index] !== id)) return false;
  return manifest.cases.every((item) => {
    if (item.logRequired !== true || item.recordingRequired !== false || item.recordingPath !== null) return false;
    if (item.logPath !== `evidence/logs/${item.caseId}.jsonl`) return false;
    const file = JSON.parse(readFileSync(join(evidenceDir, "cases", `${item.caseId}.json`), "utf8"));
    return equal(file, item);
  });
}

function logLine(caseId, event, input, output) {
  return JSON.stringify({
    timestampMs: Date.now(),
    module: "collision",
    caseId,
    event,
    input,
    output,
  });
}

function equal(a, b) {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((value, index) => equal(value, b[index]));
  }
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every((key) => Object.hasOwn(b, key) && equal(a[key], b[key]));
}
