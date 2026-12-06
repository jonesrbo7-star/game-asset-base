import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  KIND_COUNT,
  applyDirective,
  clearClock,
  clearLogger,
  createEnemy,
  decidePose,
  getKind,
  kindSignature,
  listAbilities,
  listBossMechanics,
  listKinds,
  markDefeated,
  readBestiaryEntry,
  readTelegraph,
  setClock,
  setLogger,
  updateEnemy,
} from "../index.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const paths = JSON.parse(readFileSync(join(here, "fixtures", "paths.json"), "utf8"));
const laneA = paths.laneA;
const laneB = paths.laneB;
const shortExit = paths.shortExit;

const checks = [];

function check(name, fn) {
  try {
    fn();
    checks.push(name);
    console.error(`ok ${name}`);
  } catch (err) {
    console.error(`FAIL ${name}`);
    console.error(err && err.stack ? err.stack : err);
    console.log(JSON.stringify({
      ok: false,
      failed: name,
      message: err && err.message ? err.message : String(err),
      checks: checks.length,
      specTableAccepted: false,
    }));
    process.exit(1);
  }
}

let spawnSerial = 0;

function spawn(kindId, path, extra = {}) {
  const config = {
    id: extra.id ?? `spawn-${spawnSerial += 1}`,
    kindId,
    path,
    speed: extra.speed ?? 10,
  };
  if (extra.startDistance != null) config.startDistance = extra.startDistance;
  return createEnemy(config);
}

function xy(enemy) {
  return { x: enemy.position.x, y: enemy.position.y, distance: enemy.distance, state: enemy.state };
}

function samePlace(enemy, before) {
  assert.equal(enemy.position.x, before.x);
  assert.equal(enemy.position.y, before.y);
  assert.equal(enemy.distance, before.distance);
  assert.equal(enemy.state, before.state);
}

function types(step) {
  return step.events.map((event) => event.type);
}

const FORBIDDEN_KEYS = new Set([
  "hp",
  "health",
  "gold",
  "damage",
  "cooldown",
  "shield",
  "wave",
  "score",
  "hitpoint",
  "hitpoints",
]);

function walkKeys(value, found) {
  if (value === null || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const item of value) walkKeys(item, found);
    return;
  }
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_KEYS.has(key.toLowerCase())) found.push(key);
    walkKeys(value[key], found);
  }
}

check("catalog has at least 49 distinct behavior signatures", () => {
  const kinds = listKinds();
  assert.ok(kinds.length >= 49);
  assert.equal(kinds.length, KIND_COUNT);
  assert.equal(KIND_COUNT, 54);
  const ids = new Set();
  const names = new Set();
  const signatures = new Set();
  const armors = new Set();
  const locomotors = new Set();
  for (const kind of kinds) {
    assert.equal(ids.has(kind.id), false);
    assert.equal(names.has(kind.name), false);
    const signature = kindSignature(kind.id);
    assert.equal(signatures.has(signature), false);
    ids.add(kind.id);
    names.add(kind.name);
    signatures.add(signature);
    armors.add(kind.armorClass);
    locomotors.add(kind.locomotion);
    const copy = getKind(kind.id);
    copy.name = "mutated";
    assert.notEqual(getKind(kind.id).name, "mutated");
  }
  assert.deepEqual([...armors].sort(), ["high-magic-resist", "high-physical-armor", "none"]);
  assert.deepEqual([...locomotors].sort(), ["flying", "ground"]);
  const abilities = listAbilities().map((ability) => ability.id);
  const bosses = listBossMechanics().map((mechanic) => mechanic.id);
  assert.ok(abilities.length >= 3);
  assert.ok(bosses.length >= 3);
  assert.deepEqual(abilities, ["briar-call", "thorn-net", "ash-burst", "kin-banner", "quill-heckle", "spire-static"]);
  assert.deepEqual(bosses, ["segment-rewind", "banner-directive", "channeled-hex"]);
  for (const ability of abilities) assert.ok(kinds.some((kind) => kind.abilityId === ability));
  for (const boss of bosses) assert.ok(kinds.some((kind) => kind.bossMechanicId === boss));
});

check("docs name every kind, ability, and boss mechanic", () => {
  const bestiary = readFileSync(join(root, "docs", "bestiary.md"), "utf8");
  const notes = readFileSync(join(root, "docs", "test-notes.md"), "utf8");
  const machine = readFileSync(join(root, "docs", "behavior-machine.md"), "utf8");
  const readme = readFileSync(join(root, "README.md"), "utf8");
  for (const kind of listKinds()) assert.ok(bestiary.includes(kind.id), kind.id);
  for (const ability of listAbilities()) {
    assert.ok(bestiary.includes(ability.id), ability.id);
    assert.ok(notes.includes(ability.id), ability.id);
  }
  for (const mechanic of listBossMechanics()) {
    assert.ok(bestiary.includes(mechanic.id), mechanic.id);
    assert.ok(notes.includes(mechanic.id), mechanic.id);
  }
  assert.ok(notes.includes("测试说明"));
  assert.ok(notes.includes("飞行"));
  assert.ok(notes.includes("阻挡"));
  assert.ok(machine.includes("```mermaid"));
  assert.ok(machine.includes("stateDiagram-v2"));
  assert.ok(machine.includes("flowchart TD"));
  assert.ok(readme.includes("This project did not use 2e3d1489 / PR #9 / comet-guard-assembly / comet-guard / jingyang-ridge as a gameplay or spec base."));
  assert.ok(readme.includes("not a full spec-table pass"));
  assert.ok(readme.includes("## Module purpose"));
  assert.ok(readme.includes("## Entry and exports"));
  assert.ok(readme.includes("## Dependencies"));
  assert.ok(readme.includes("## How to call"));
  assert.ok(readme.includes("## State fields"));
  assert.ok(readme.includes("## Logging hooks"));
  assert.ok(readme.includes("## Evidence index"));
  assert.ok(readme.includes("## Isolation declaration"));
});

check("library sources stay inside this module", () => {
  const files = [];
  function walk(dir) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".js")) files.push(full);
    }
  }
  walk(join(root, "src"));
  files.push(join(root, "index.js"));
  const banned = /\b(hp|health|gold|damage|cooldown|shield|wave|score|hitpoints?)\b|comet-guard|jingyang|modules\/ai|2e3d1489|from\s+["'](?!\.)/i;
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    assert.equal(banned.test(text), false, file);
    assert.equal(text.includes("lane-a"), false, file);
  }
});

check("zero dt does not move and bad dt throws before a write", () => {
  const enemy = spawn("fen-drifter", laneA, { id: "dt-fen" });
  const zero = updateEnemy(enemy, 0, {});
  assert.equal(zero.state.distance, 0);
  assert.deepEqual(zero.state.position, { x: 0, y: 0 });
  const step = updateEnemy(enemy, 1, {});
  assert.equal(step.state.distance, 10);
  assert.deepEqual(step.state.position, { x: 10, y: 0 });
  for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    const before = xy(enemy);
    assert.throws(() => updateEnemy(enemy, bad, { signals: { orderSummon: true } }), RangeError);
    samePlace(enemy, before);
  }
  const before = xy(enemy);
  assert.throws(() => updateEnemy(enemy, 1, { blocker: { occupancy: -1 } }), RangeError);
  samePlace(enemy, before);
  assert.throws(() => createEnemy({ kindId: "fen-drifter", path: laneA, speed: 10, hp: 1 }), TypeError);
});

check("path marching follows caller waypoints and a second entrance", () => {
  const east = spawn("fen-drifter", laneA, { id: "east" });
  const west = spawn("fen-drifter", laneB, { id: "west" });
  assert.deepEqual(updateEnemy(east, 1, {}).state.position, { x: 10, y: 0 });
  assert.deepEqual(updateEnemy(west, 1, {}).state.position, { x: 100, y: 10 });
  assert.deepEqual(updateEnemy(east, 2, {}).state.position, { x: 30, y: 0 });
  assert.deepEqual(updateEnemy(east, 1, {}).state.position, { x: 30, y: 10 });
  assert.equal(west.distance, 10);

  const mutable = structuredClone(laneA);
  const copied = spawn("fen-drifter", mutable, { id: "copied" });
  mutable.waypoints[1].x = 1;
  assert.deepEqual(updateEnemy(copied, 1, {}).state.position, { x: 10, y: 0 });

  const exiting = spawn("gale-mote", shortExit, { id: "exit" });
  const arrived = updateEnemy(exiting, 3, {});
  assert.equal(arrived.state.state, "arrived");
  assert.equal(arrived.state.distance, 30);
  assert.deepEqual(arrived.state.position, { x: 30, y: 0 });
  assert.deepEqual(types(arrived), ["reached-end"]);
  const stayed = updateEnemy(exiting, 1, {});
  assert.equal(stayed.state.distance, 30);
  assert.deepEqual(types(stayed), []);

  const dweller = spawn("moss-dweller", laneA, { id: "dwell-big" });
  const dwell = updateEnemy(dweller, 100, {});
  assert.equal(dwell.state.distance, 30);
  assert.equal(dwell.state.state, "dwelling");
  assert.equal(updateEnemy(dweller, 1, {}).state.distance, 30);
  const released = updateEnemy(dweller, 1, { signals: { releaseDwell: true } });
  assert.equal(released.state.distance, 40);
  assert.equal(released.state.state, "march");
});

check("ground blockers stop translation and flying blockers do not", () => {
  const roles = ["barracks", "reinforcement"];
  for (const role of roles) {
    const ground = spawn("fen-drifter", laneA, { id: `ground-${role}` });
    const flying = spawn("gale-mote", laneA, { id: `fly-${role}` });
    const held = updateEnemy(ground, 1, { blocker: { shouldHold: true, role } });
    const passed = updateEnemy(flying, 1, { blocker: { shouldHold: true, occupancy: 2, role } });
    assert.equal(held.state.blockerResponse, "blocked");
    assert.equal(held.state.blockerRole, role);
    assert.equal(held.state.state, "held");
    assert.equal(held.state.distance, 0);
    assert.equal(passed.state.blockerResponse, "passing-through");
    assert.equal(passed.state.blockerRole, role);
    assert.equal(passed.state.state, "march");
    assert.equal(passed.state.distance, 10);
  }
  const occupancy = spawn("fen-drifter", laneA, { id: "occupancy" });
  const blocked = updateEnemy(occupancy, 1, { blocker: { occupancy: 1, role: "reinforcement" } });
  assert.equal(blocked.state.blockerResponse, "blocked");
  assert.equal(blocked.state.distance, 0);
  const open = spawn("fen-drifter", laneA, { id: "open" });
  const walking = updateEnemy(open, 1, { blocker: { shouldHold: false, occupancy: 0, role: "barracks" } });
  assert.equal(walking.state.blockerResponse, "clear");
  assert.equal(walking.state.blockerRole, null);
  assert.equal(walking.state.distance, 10);

  const plate = spawn("fen-plateback", laneA, { id: "plate" });
  const braced = updateEnemy(plate, 1, { blocker: { shouldHold: true, role: "barracks" } });
  assert.equal(braced.state.state, "braced");
  assert.deepEqual(types(braced), ["brace"]);
  const again = updateEnemy(plate, 1, { blocker: { shouldHold: true, role: "barracks" } });
  assert.deepEqual(types(again), []);
  assert.equal(updateEnemy(plate, 1, {}).state.state, "march");
  const rebrace = updateEnemy(plate, 1, { blocker: { occupancy: 3, role: "reinforcement" } });
  assert.deepEqual(types(rebrace), ["brace"]);
  assert.equal(rebrace.state.blockerRole, "reinforcement");

  const ward = spawn("fen-wardshell", laneA, { id: "ward" });
  const anchored = updateEnemy(ward, 0, { blocker: { shouldHold: true, role: "reinforcement" } });
  assert.equal(anchored.state.state, "anchored");
  assert.equal(anchored.state.distance, 0);
  assert.deepEqual(types(anchored), ["anchor"]);
});

check("briar-call summons once the wind-up resolves", () => {
  const caller = spawn("briar-caller", laneA, { id: "caller" });
  const armed = updateEnemy(caller, 1, { signals: { orderSummon: true, resolveCast: true } });
  assert.equal(armed.state.state, "windup");
  assert.equal(armed.state.distance, 0);
  assert.equal(armed.telegraph.cueId, "briar-windup");
  assert.equal(armed.telegraph.pausesMovement, true);
  assert.deepEqual(types(armed), []);
  const waiting = updateEnemy(caller, 0, { signals: { resolveCast: true } });
  assert.deepEqual(types(waiting), []);
  assert.equal(waiting.state.distance, 0);
  const fired = updateEnemy(caller, 1, { signals: { resolveCast: true } });
  assert.equal(fired.events[0].type, "summon");
  assert.equal(fired.events[0].summonKindId, "fen-drifter");
  assert.deepEqual(fired.events[0].anchor, { x: 0, y: 0 });
  assert.equal(fired.state.distance, 0);
  assert.equal(fired.telegraph, null);
  const moved = updateEnemy(caller, 1, {});
  assert.equal(moved.state.distance, 10);

  const flyer = spawn("gale-caller", laneA, { id: "gale-caller" });
  const flyArm = updateEnemy(flyer, 1, {
    blocker: { shouldHold: true, role: "barracks" },
    signals: { orderSummon: true },
  });
  assert.equal(flyArm.state.distance, 0);
  assert.equal(flyArm.state.blockerResponse, "passing-through");
  assert.equal(flyArm.state.state, "windup");
  const flyFire = updateEnemy(flyer, 1, {
    blocker: { shouldHold: true, role: "reinforcement" },
    signals: { resolveCast: true },
  });
  assert.equal(flyFire.events[0].summonKindId, "gale-mote");
  assert.equal(flyFire.state.distance, 0);
  assert.equal(flyFire.state.blockerResponse, "passing-through");
});

check("thorn-net emits a snare marker", () => {
  const netter = spawn("thorn-netter", laneA, { id: "netter" });
  updateEnemy(netter, 1, {});
  updateEnemy(netter, 0, { signals: { orderSnare: true } });
  const fired = updateEnemy(netter, 1, { signals: { resolveCast: true } });
  assert.equal(fired.events[0].type, "snare");
  assert.equal(fired.events[0].abilityId, "thorn-net");
  assert.deepEqual(fired.events[0].anchor, { x: 10, y: 0 });
  assert.equal(fired.events[0].pathId, "lane-a");
  assert.equal(fired.state.distance, 10);
});

check("ash-burst fires on defeat and other defeats do not", () => {
  const urn = spawn("ash-urn", laneA, { id: "urn" });
  updateEnemy(urn, 1, {});
  const marked = markDefeated(urn);
  assert.equal(marked.state.state, "defeated-windup");
  assert.equal(marked.telegraph.cueId, "ash-windup");
  assert.deepEqual(marked.events, []);
  assert.deepEqual(marked.state.position, { x: 10, y: 0 });
  const held = updateEnemy(urn, 0, {});
  assert.deepEqual(held.events, []);
  assert.equal(held.state.distance, 10);
  const burst = updateEnemy(urn, 5, {});
  assert.deepEqual(burst.events.map((event) => event.type), ["death-burst", "removed"]);
  assert.deepEqual(burst.events[0].anchor, { x: 10, y: 0 });
  assert.equal(burst.state.state, "removed");
  assert.equal(burst.state.distance, 10);

  const plain = spawn("fen-drifter", laneA, { id: "plain-defeat" });
  updateEnemy(plain, 1, {});
  const gone = markDefeated(plain);
  assert.equal(gone.state.state, "removed");
  assert.equal(gone.telegraph, null);
  assert.deepEqual(types(gone), ["removed"]);
  assert.equal(updateEnemy(plain, 4, {}).state.distance, 10);

  const calling = spawn("briar-caller", laneA, { id: "cancel-summon" });
  updateEnemy(calling, 1, { signals: { orderSummon: true } });
  const removed = markDefeated(calling);
  assert.equal(removed.state.state, "removed");
  assert.equal(types(removed).includes("summon"), false);
});

check("kin-banner echoes allies and does not issue surge", () => {
  const ally = spawn("moss-dweller", laneA, { id: "banner-ally" });
  assert.equal(updateEnemy(ally, 3, {}).state.state, "dwelling");
  const chanter = spawn("kin-chanter", laneA, { id: "chanter" });
  updateEnemy(chanter, 1, { signals: { orderAura: true, alliesInAura: ["banner-ally"] } });
  const aura = updateEnemy(chanter, 1, { signals: { resolveCast: true } });
  assert.equal(aura.events[0].type, "aura");
  assert.equal(aura.events[0].effectTag, "kindred-presence");
  assert.deepEqual(aura.events[0].allyIds, ["banner-ally"]);
  assert.equal(Object.hasOwn(aura.events[0], "directive"), false);
  const still = updateEnemy(ally, 1, {});
  assert.equal(still.state.state, "dwelling");
  assert.equal(still.state.distance, 30);
});

check("quill-heckle pauses on the ground and keeps flying in the air", () => {
  const ground = spawn("quill-heckler", laneA, { id: "quill" });
  const ignored = updateEnemy(ground, 1, { signals: { orderHarass: true } });
  assert.equal(ignored.events[0].type, "ability-ignored");
  assert.equal(ignored.state.distance, 10);
  assert.equal(ignored.telegraph, null);
  const armed = updateEnemy(ground, 1, { signals: { orderHarass: true, harassTarget: { id: "north-tower" } } });
  assert.equal(armed.state.state, "windup");
  assert.equal(armed.state.distance, 10);
  assert.equal(armed.telegraph.cueId, "heckle-windup");
  assert.equal(armed.telegraph.pausesMovement, true);
  const fired = updateEnemy(ground, 1, { signals: { resolveCast: true } });
  assert.equal(fired.events[0].type, "ranged-harass");
  assert.equal(fired.events[0].targetId, "north-tower");
  assert.equal(fired.state.distance, 10);
  assert.equal(updateEnemy(ground, 1, {}).state.distance, 20);

  const bolt = spawn("bolt-heckler", laneA, { id: "bolt" });
  const flyArm = updateEnemy(bolt, 1, {
    blocker: { shouldHold: true, role: "barracks" },
    signals: { orderHarass: true, harassTarget: { id: "north-tower" } },
  });
  assert.equal(flyArm.state.distance, 10);
  assert.equal(flyArm.state.state, "march");
  assert.equal(flyArm.state.blockerResponse, "passing-through");
  assert.equal(flyArm.telegraph.pausesMovement, false);
  const beforeRead = bolt.distance;
  assert.equal(readTelegraph(bolt).cueId, "heckle-windup");
  assert.equal(readTelegraph(bolt).cueId, "heckle-windup");
  assert.equal(bolt.distance, beforeRead);
  const flyFire = updateEnemy(bolt, 1, {
    blocker: { shouldHold: true, role: "reinforcement" },
    signals: { resolveCast: true },
  });
  assert.equal(flyFire.events[0].type, "ranged-harass");
  assert.equal(flyFire.state.distance, 20);
  assert.equal(flyFire.telegraph, null);
});

check("spire-static emits one pulse and does not channel", () => {
  const veil = spawn("static-veil", laneA, { id: "veil" });
  updateEnemy(veil, 1, { signals: { orderInterference: true, interferenceTarget: { id: "west-tower" } } });
  const pulse = updateEnemy(veil, 1, { signals: { resolveCast: true } });
  assert.equal(pulse.events[0].type, "tower-interference");
  assert.equal(pulse.events[0].mode, "pulse");
  assert.equal(pulse.events[0].effectTag, "scramble");
  assert.equal(pulse.events[0].targetId, "west-tower");
  assert.equal(pulse.state.distance, 0);
  const ignored = updateEnemy(veil, 1, { signals: { interruptChannel: true } });
  assert.equal(ignored.events.some((event) => event.phase === "fizzle"), false);
  assert.equal(ignored.state.distance, 10);
});

check("segment-rewind walks backward once and a marcher ignores it", () => {
  const warden = spawn("bend-warden", laneA, { id: "warden", startDistance: 20 });
  const armed = updateEnemy(warden, 1, { signals: { orderRewind: true } });
  assert.equal(armed.state.state, "windup");
  assert.equal(armed.state.distance, 20);
  assert.equal(armed.telegraph.cueId, "rewind-omen");
  const begun = updateEnemy(warden, 1, { signals: { resolveCast: true } });
  assert.equal(begun.events[0].phase, "begin");
  assert.equal(begun.events[0].mechanicId, "segment-rewind");
  assert.equal(begun.state.state, "rewinding");
  assert.equal(begun.state.direction, -1);
  assert.equal(begun.state.distance, 20);
  assert.equal(begun.telegraph, null);
  const back = updateEnemy(warden, 1, {});
  assert.equal(back.state.distance, 10);
  assert.equal(back.state.state, "rewinding");
  const blocked = updateEnemy(warden, 1, { blocker: { shouldHold: true, role: "barracks" } });
  assert.equal(blocked.state.distance, 10);
  assert.equal(blocked.state.state, "held");
  assert.equal(blocked.state.rewindActive, true);
  assert.equal(blocked.state.direction, -1);
  const finished = updateEnemy(warden, 1, {});
  assert.equal(finished.state.distance, 0);
  assert.equal(finished.events[0].phase, "complete");
  assert.equal(finished.state.direction, 1);
  assert.equal(finished.state.rewindActive, false);
  const spent = updateEnemy(warden, 1, { signals: { orderRewind: true } });
  assert.equal(spent.events[0].phase, "spent");
  assert.equal(spent.state.distance, 10);
  assert.equal(spent.state.direction, 1);

  const marcher = spawn("fen-drifter", laneA, { id: "not-boss" });
  const ignored = updateEnemy(marcher, 1, { signals: { orderRewind: true } });
  assert.equal(ignored.state.distance, 10);
  assert.equal(ignored.events.some((event) => event.type === "boss-mechanic"), false);
  assert.equal(ignored.state.rewindActive, false);
});

check("banner-directive surge clears voluntary holds and not blockers", () => {
  const dweller = spawn("moss-dweller", laneA, { id: "surge-moss" });
  assert.equal(updateEnemy(dweller, 3, {}).state.state, "dwelling");
  const matron = spawn("choir-matron", laneA, { id: "matron" });
  const arm = updateEnemy(matron, 1, { signals: { orderBanner: true, alliesInAura: ["surge-moss"] } });
  assert.equal(arm.telegraph.cueId, "banner-windup");
  assert.equal(arm.state.distance, 0);
  const issued = updateEnemy(matron, 1, { signals: { resolveCast: true } });
  assert.equal(issued.events[0].type, "boss-mechanic");
  assert.equal(issued.events[0].phase, "issued");
  assert.equal(issued.events[0].directive, "surge");
  assert.deepEqual(issued.events[0].allyIds, ["surge-moss"]);
  assert.equal(dweller.state, "dwelling");
  const applied = applyDirective(dweller, "surge");
  assert.equal(applied.state.state, "march");
  assert.equal(applied.state.distance, 30);
  assert.equal(applied.events[0].type, "directive-applied");
  const walked = updateEnemy(dweller, 1, {});
  assert.equal(walked.state.distance, 40);
  assert.deepEqual(walked.state.position, { x: 30, y: 10 });

  const blocked = spawn("moss-dweller", laneA, { id: "surge-blocked" });
  updateEnemy(blocked, 3, {});
  const held = updateEnemy(blocked, 1, {
    directive: "surge",
    blocker: { shouldHold: true, role: "reinforcement" },
  });
  assert.equal(held.state.distance, 30);
  assert.equal(held.state.state, "held");
  assert.equal(held.state.blockerResponse, "blocked");
  assert.equal(held.events.some((event) => event.type === "directive-applied"), true);

  const odd = spawn("odd-strider", laneA, { id: "surge-odd" });
  assert.equal(updateEnemy(odd, 4, {}).state.state, "burst-hold");
  assert.equal(updateEnemy(odd, 4, {}).state.distance, 30);
  applyDirective(odd, "surge");
  const crossed = updateEnemy(odd, 1, {});
  assert.equal(crossed.state.distance, 40);
  assert.equal(crossed.state.state, "march");

  const gate = spawn("gate-pilgrim", laneA, { id: "surge-gate" });
  assert.equal(updateEnemy(gate, 1, {}).state.state, "self-gated");
  assert.equal(gate.distance, 0);
  applyDirective(gate, "surge");
  const opened = updateEnemy(gate, 1, {});
  assert.equal(opened.state.distance, 10);
  assert.equal(opened.state.state, "march");
});

check("channeled-hex ticks, seals, and fizzles", () => {
  const hex = spawn("spire-hexarch", laneA, { id: "hex" });
  const armed = updateEnemy(hex, 1, {
    blocker: { shouldHold: true, role: "barracks" },
    signals: { orderHex: true, hexTarget: { id: "citadel-spire" }, sealHex: true },
  });
  assert.equal(armed.state.state, "windup");
  assert.equal(armed.state.distance, 0);
  assert.equal(armed.state.blockerResponse, "passing-through");
  assert.equal(armed.telegraph.cueId, "hex-windup");
  assert.deepEqual(types(armed), []);
  const opened = updateEnemy(hex, 1, {
    blocker: { shouldHold: true, role: "reinforcement" },
    signals: { resolveCast: true, sealHex: true },
  });
  assert.equal(opened.state.state, "channeling");
  assert.equal(opened.state.channelActive, true);
  assert.equal(opened.telegraph.cueId, "hex-channel");
  assert.equal(opened.telegraph.phase, "channel");
  assert.equal(opened.events[0].phase, "tick");
  assert.equal(opened.events[0].mode, "channel");
  assert.equal(opened.events[0].targetId, "citadel-spire");
  assert.equal(opened.state.distance, 0);
  assert.equal(opened.state.blockerResponse, "passing-through");
  const quiet = updateEnemy(hex, 0, { blocker: { shouldHold: true, role: "barracks" } });
  assert.deepEqual(quiet.events, []);
  assert.equal(quiet.state.distance, 0);
  assert.equal(quiet.telegraph.cueId, "hex-channel");
  const sealed = updateEnemy(hex, 1, { signals: { sealHex: true, interruptChannel: false } });
  assert.equal(sealed.events[0].phase, "seal");
  assert.equal(sealed.events[0].effectTag, "hex-seal");
  assert.equal(sealed.state.state, "march");
  assert.equal(sealed.state.distance, 0);
  const moved = updateEnemy(hex, 1, { blocker: { shouldHold: true, role: "barracks" } });
  assert.equal(moved.state.distance, 10);
  assert.equal(moved.state.blockerResponse, "passing-through");

  const fizz = spawn("spire-hexarch", laneA, { id: "fizz" });
  updateEnemy(fizz, 1, { signals: { orderHex: true, hexTarget: { id: "citadel-spire" } } });
  updateEnemy(fizz, 1, { signals: { resolveCast: true } });
  const both = updateEnemy(fizz, 1, { signals: { interruptChannel: true, sealHex: true } });
  assert.equal(both.events.length, 1);
  assert.equal(both.events[0].phase, "fizzle");
  assert.equal(both.state.channelActive, false);
  assert.equal(both.state.distance, 0);
  assert.equal(updateEnemy(fizz, 1, {}).state.distance, 10);

  const early = spawn("spire-hexarch", laneA, { id: "early-fizz" });
  updateEnemy(early, 1, { signals: { orderHex: true, hexTarget: { id: "citadel-spire" } } });
  const aborted = updateEnemy(early, 1, { signals: { resolveCast: true, interruptChannel: true } });
  assert.equal(aborted.events[0].phase, "fizzle");
  assert.equal(aborted.state.channelActive, false);
  assert.equal(aborted.telegraph, null);
});

check("movement patterns and a composed snare still follow the pose order", () => {
  const odd = spawn("odd-strider", laneA, { id: "odd" });
  const held = updateEnemy(odd, 4, {});
  assert.equal(held.state.state, "burst-hold");
  assert.equal(held.state.distance, 30);
  const released = updateEnemy(odd, 1, { signals: { burstRelease: true } });
  assert.equal(released.state.distance, 40);
  assert.equal(released.state.state, "march");

  const netter = spawn("odd-platenetter", laneA, { id: "odd-net" });
  assert.equal(updateEnemy(netter, 4, {}).state.state, "burst-hold");
  const winding = updateEnemy(netter, 1, { signals: { orderSnare: true } });
  assert.equal(winding.state.state, "windup");
  assert.equal(winding.state.distance, 30);
  const snared = updateEnemy(netter, 1, { signals: { resolveCast: true } });
  assert.equal(snared.events[0].type, "snare");
  assert.equal(snared.state.distance, 30);
  assert.equal(updateEnemy(netter, 1, {}).state.state, "burst-hold");

  const gate = spawn("gate-pilgrim", laneA, { id: "gate" });
  assert.equal(updateEnemy(gate, 2, {}).state.state, "self-gated");
  assert.equal(gate.distance, 0);
  const open = updateEnemy(gate, 1, { signals: { phaseOpen: true } });
  assert.equal(open.state.distance, 10);
  assert.equal(open.state.state, "march");

  const reeve = spawn("reeve-plateback", laneA, { id: "reeve", startDistance: 15 });
  const back = updateEnemy(reeve, 1, { signals: { reverseLane: true } });
  assert.equal(back.state.state, "reversing");
  assert.equal(back.state.distance, 5);
  assert.equal(back.state.direction, -1);
  const forward = updateEnemy(reeve, 1, {});
  assert.equal(forward.state.distance, 15);
  assert.equal(forward.state.direction, 1);

  const still = spawn("fen-drifter", laneA, { id: "still", speed: 0 });
  assert.equal(updateEnemy(still, 5, {}).state.distance, 0);
});

check("snapshots, cues, and logs omit combat quantities", () => {
  const enemy = spawn("briar-caller", laneA, { id: "logged" });
  const logs = [];
  setClock(() => 4);
  setLogger((entry) => logs.push(entry));
  const armed = updateEnemy(enemy, 1, { signals: { orderSummon: true } });
  assert.ok(logs.some((entry) => entry.at === 4 && entry.type === "pose" && entry.enemyId === "logged"));
  clearLogger();
  const before = logs.length;
  updateEnemy(enemy, 1, { signals: { resolveCast: true } });
  assert.equal(logs.length, before);
  clearClock();

  const found = [];
  walkKeys(armed, found);
  walkKeys(listKinds(), found);
  walkKeys(listAbilities(), found);
  walkKeys(listBossMechanics(), found);
  walkKeys(readBestiaryEntry("bend-warden"), found);
  assert.deepEqual(found, []);
  assert.equal(readTelegraph(enemy), null);
  const cue = {
    cueId: "briar-windup",
    pausesMovement: true,
    phase: "windup",
    source: "ability",
    sourceId: "briar-call",
  };
  const sample = spawn("briar-caller", laneA, { id: "cue-2" });
  const shown = updateEnemy(sample, 0, { signals: { orderSummon: true } });
  assert.deepEqual(shown.telegraph, cue);
  assert.deepEqual(Object.keys(shown.state).sort(), [
    "abilityId",
    "armorClass",
    "arrived",
    "blockerResponse",
    "blockerRole",
    "boss",
    "bossMechanicId",
    "cast",
    "channelActive",
    "defeatPending",
    "direction",
    "directive",
    "distance",
    "dwellActive",
    "holdStyle",
    "id",
    "kindId",
    "locomotion",
    "mechanicMemory",
    "movement",
    "name",
    "pathId",
    "pathLength",
    "pausesToCast",
    "position",
    "removed",
    "rewindActive",
    "segmentIndex",
    "speed",
    "state",
    "summonKindId",
    "tags",
  ]);

  const flying = { locomotion: "flying", holdStyle: "none", directive: null, cast: null };
  assert.equal(decidePose(flying, { blocked: true }), "march");
  const ground = { locomotion: "ground", holdStyle: "brace", directive: null, cast: null };
  assert.equal(decidePose(ground, { blocked: true }), "braced");
});

const abilities = listAbilities().map((ability) => ability.id);
const bossMechanics = listBossMechanics().map((mechanic) => mechanic.id);
console.log(JSON.stringify({
  ok: true,
  kinds: KIND_COUNT,
  abilities,
  bossMechanics,
  checks: checks.length,
  specTableAccepted: false,
}));
