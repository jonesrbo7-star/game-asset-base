/**
 * Per-enemy behavior step.
 * The caller supplies the path, the speed, dt, blocker reports, and orders.
 * This module reports poses, cues, and intents. It does not build a world.
 */

import { getKind, hasKind } from "./catalog.js";
import { getAbility } from "./definitions.js";
import { decidePose } from "./decide.js";
import { parseInputs, blockerHoldRequested } from "./inputs.js";
import { emitLog } from "./log.js";
import {
  buildPath,
  pointAt,
  rewindFloorAt,
  firstIntermediateWaypoint,
  clampBurst,
  isInsideOddSegment,
} from "./path.js";
import { readTelegraph } from "./telegraph.js";

const BRAND = Symbol("td-origins-enemy");
const CONFIG_KEYS = new Set(["id", "kindId", "path", "speed", "startDistance"]);

let nextSerial = 0;

function assertDt(dt) {
  if (typeof dt !== "number" || !Number.isFinite(dt) || dt < 0) {
    throw new RangeError("dt must be a finite number >= 0 (seconds)");
  }
}

function assertEnemy(enemy) {
  if (!enemy || enemy[BRAND] !== true) {
    throw new TypeError("enemy was not created by createEnemy");
  }
}

function hide(enemy, key, value) {
  Object.defineProperty(enemy, key, {
    value,
    writable: true,
    enumerable: false,
    configurable: false,
  });
}

function anchorOf(enemy) {
  return { x: enemy.position.x, y: enemy.position.y };
}

function syncPosition(enemy) {
  const point = pointAt(enemy._path, enemy.distance);
  enemy.position = { x: point.x, y: point.y };
  enemy.segmentIndex = point.segmentIndex;
}

function publicCast(cast) {
  if (!cast) return null;
  return {
    cueId: cast.cueId,
    phase: cast.phase,
    pausesToCast: cast.pausesToCast === true,
    source: cast.source,
    sourceId: cast.sourceId,
  };
}

function snapshot(enemy) {
  return {
    id: enemy.id,
    kindId: enemy.kindId,
    name: enemy.name,
    pathId: enemy.pathId,
    pathLength: enemy.pathLength,
    locomotion: enemy.locomotion,
    movement: enemy.movement,
    armorClass: enemy.armorClass,
    holdStyle: enemy.holdStyle,
    abilityId: enemy.abilityId,
    boss: enemy.boss,
    bossMechanicId: enemy.bossMechanicId,
    pausesToCast: enemy.pausesToCast,
    summonKindId: enemy.summonKindId,
    tags: enemy.tags.slice(),
    speed: enemy.speed,
    distance: enemy.distance,
    direction: enemy.direction,
    position: { x: enemy.position.x, y: enemy.position.y },
    segmentIndex: enemy.segmentIndex,
    state: enemy.state,
    blockerResponse: enemy.blockerResponse,
    blockerRole: enemy.blockerRole,
    directive: enemy.directive,
    removed: enemy.removed,
    arrived: enemy.arrived,
    defeatPending: enemy.defeatPending,
    rewindActive: enemy.rewindActive,
    channelActive: enemy.channelActive,
    dwellActive: enemy.dwellActive,
    mechanicMemory: { rewindConsumed: enemy.rewindConsumed === true },
    cast: publicCast(enemy.cast),
  };
}

function pack(enemy, events) {
  return {
    state: snapshot(enemy),
    events,
    telegraph: readTelegraph(enemy),
  };
}

function pushEvent(enemy, events, event) {
  const full = { ...event, enemyId: enemy.id, kindId: enemy.kindId };
  events.push(full);
  emitLog({
    enemyId: enemy.id,
    kindId: enemy.kindId,
    type: full.type,
    event: full,
  });
  return full;
}

function poseContext(enemy, signals) {
  const burstHolding = enemy.movement === "burst-step"
    && enemy.directive !== "surge"
    && signals.burstRelease !== true
    && isInsideOddSegment(enemy._path, enemy.distance);
  return {
    blocked: enemy.blockerResponse === "blocked",
    reverseLane: signals.reverseLane === true,
    phaseOpen: signals.phaseOpen === true,
    releaseDwell: signals.releaseDwell === true,
    burstHolding,
  };
}

function publish(enemy, signals, events) {
  const ctx = poseContext(enemy, signals);
  enemy._ctx = ctx;
  const next = decidePose(enemy, ctx);
  if (next === "braced" && enemy.lastPose !== "braced") {
    pushEvent(enemy, events, { type: "brace" });
  } else if (next === "anchored" && enemy.lastPose !== "anchored") {
    pushEvent(enemy, events, { type: "anchor" });
  }
  enemy.state = next;
  enemy.lastPose = next;
  emitLog({
    enemyId: enemy.id,
    kindId: enemy.kindId,
    type: "pose",
    state: enemy.state,
    blockerResponse: enemy.blockerResponse,
    distance: enemy.distance,
  });
}

function assignDirective(enemy, directive) {
  if (directive !== "surge") throw new RangeError('directive must be "surge"');
  if (enemy.removed || enemy.arrived || enemy.defeatPending) return [];
  enemy.directive = "surge";
  enemy.dwellActive = false;
  const ctx = enemy._ctx ?? {
    blocked: enemy.blockerResponse === "blocked",
    reverseLane: false,
    phaseOpen: false,
    releaseDwell: false,
    burstHolding: false,
  };
  enemy.state = decidePose(enemy, ctx);
  const event = {
    type: "directive-applied",
    directive: "surge",
    enemyId: enemy.id,
    kindId: enemy.kindId,
  };
  emitLog({
    enemyId: enemy.id,
    kindId: enemy.kindId,
    type: event.type,
    event,
  });
  return [event];
}

function classifyBlocker(enemy, blocker) {
  const requested = blockerHoldRequested(blocker);
  if (enemy.locomotion === "flying") {
    enemy.blockerResponse = requested ? "passing-through" : "clear";
  } else if (requested) {
    enemy.blockerResponse = "blocked";
  } else {
    enemy.blockerResponse = "clear";
  }
  enemy.blockerRole = requested && blocker ? blocker.role : null;
}

function armCast(enemy, cast) {
  enemy.cast = cast;
}

function tryArm(enemy, signals, events) {
  if (enemy.bossMechanicId === "segment-rewind") {
    if (!signals.orderRewind) {
      enemy.rewindSpentLatched = false;
      return false;
    }
    if (enemy.rewindConsumed) {
      if (!enemy.rewindSpentLatched) {
        enemy.rewindSpentLatched = true;
        pushEvent(enemy, events, {
          type: "boss-mechanic",
          mechanicId: "segment-rewind",
          phase: "spent",
          pathId: enemy.pathId,
          distance: enemy.distance,
        });
      }
      return false;
    }
    armCast(enemy, {
      cueId: "rewind-omen",
      phase: "windup",
      pausesToCast: true,
      source: "boss",
      sourceId: "segment-rewind",
      payload: {},
    });
    return true;
  }

  if (enemy.bossMechanicId === "banner-directive") {
    if (!signals.orderBanner) return false;
    armCast(enemy, {
      cueId: "banner-windup",
      phase: "windup",
      pausesToCast: true,
      source: "boss",
      sourceId: "banner-directive",
      payload: { allyIds: signals.alliesInAura.slice() },
    });
    return true;
  }

  if (enemy.bossMechanicId === "channeled-hex") {
    if (!signals.orderHex) return false;
    if (!signals.hexTarget) {
      pushEvent(enemy, events, {
        type: "ability-ignored",
        abilityId: "channeled-hex",
        reason: "missing-target",
      });
      return false;
    }
    armCast(enemy, {
      cueId: "hex-windup",
      phase: "windup",
      pausesToCast: true,
      source: "boss",
      sourceId: "channeled-hex",
      payload: { targetId: signals.hexTarget.id },
    });
    return true;
  }

  const abilityId = enemy.abilityId;
  if (!abilityId || abilityId === "ash-burst") return false;
  const ability = getAbility(abilityId);
  if (!ability.orderSignal || signals[ability.orderSignal] !== true) return false;

  if (abilityId === "quill-heckle" && !signals.harassTarget) {
    pushEvent(enemy, events, { type: "ability-ignored", abilityId, reason: "missing-target" });
    return false;
  }
  if (abilityId === "spire-static" && !signals.interferenceTarget) {
    pushEvent(enemy, events, { type: "ability-ignored", abilityId, reason: "missing-target" });
    return false;
  }
  if (abilityId === "briar-call" && !enemy.summonKindId) {
    pushEvent(enemy, events, { type: "ability-ignored", abilityId, reason: "missing-summon-kind" });
    return false;
  }

  const payload = {};
  if (abilityId === "briar-call") payload.summonKindId = enemy.summonKindId;
  if (abilityId === "kin-banner") payload.allyIds = signals.alliesInAura.slice();
  if (abilityId === "quill-heckle") payload.targetId = signals.harassTarget.id;
  if (abilityId === "spire-static") payload.targetId = signals.interferenceTarget.id;

  armCast(enemy, {
    cueId: ability.cueId,
    phase: "windup",
    pausesToCast: enemy.pausesToCast === true,
    source: "ability",
    sourceId: abilityId,
    payload,
  });
  return true;
}

function resolveWindup(enemy, signals, events) {
  const cast = enemy.cast;
  if (!cast) return;
  const sourceId = cast.sourceId;
  const anchor = anchorOf(enemy);

  if (sourceId === "briar-call") {
    pushEvent(enemy, events, {
      type: "summon",
      abilityId: "briar-call",
      summonKindId: cast.payload.summonKindId,
      anchor,
      pathId: enemy.pathId,
      distance: enemy.distance,
    });
    enemy.cast = null;
    return;
  }
  if (sourceId === "thorn-net") {
    pushEvent(enemy, events, {
      type: "snare",
      abilityId: "thorn-net",
      anchor,
      pathId: enemy.pathId,
      distance: enemy.distance,
    });
    enemy.cast = null;
    return;
  }
  if (sourceId === "kin-banner") {
    pushEvent(enemy, events, {
      type: "aura",
      abilityId: "kin-banner",
      allyIds: cast.payload.allyIds.slice(),
      effectTag: "kindred-presence",
    });
    enemy.cast = null;
    return;
  }
  if (sourceId === "quill-heckle") {
    pushEvent(enemy, events, {
      type: "ranged-harass",
      abilityId: "quill-heckle",
      targetId: cast.payload.targetId,
      cueId: "heckle-windup",
    });
    enemy.cast = null;
    return;
  }
  if (sourceId === "spire-static") {
    pushEvent(enemy, events, {
      type: "tower-interference",
      abilityId: "spire-static",
      targetId: cast.payload.targetId,
      effectTag: "scramble",
      mode: "pulse",
    });
    enemy.cast = null;
    return;
  }
  if (sourceId === "segment-rewind") {
    enemy.rewindActive = true;
    enemy.rewindConsumed = true;
    enemy.rewindFloor = rewindFloorAt(enemy._path, enemy.distance);
    enemy.direction = -1;
    enemy.cast = null;
    pushEvent(enemy, events, {
      type: "boss-mechanic",
      mechanicId: "segment-rewind",
      phase: "begin",
      pathId: enemy.pathId,
      distance: enemy.distance,
      floorDistance: enemy.rewindFloor,
    });
    return;
  }
  if (sourceId === "banner-directive") {
    pushEvent(enemy, events, {
      type: "boss-mechanic",
      mechanicId: "banner-directive",
      phase: "issued",
      directive: "surge",
      allyIds: cast.payload.allyIds.slice(),
    });
    enemy.cast = null;
    return;
  }
  if (sourceId === "channeled-hex") {
    if (signals.interruptChannel) {
      enemy.cast = null;
      pushEvent(enemy, events, {
        type: "boss-mechanic",
        mechanicId: "channeled-hex",
        phase: "fizzle",
        targetId: cast.payload.targetId,
        mode: "fizzle",
      });
      return;
    }
    enemy.channelActive = true;
    enemy.cast = {
      cueId: "hex-channel",
      phase: "channel",
      pausesToCast: true,
      source: "boss",
      sourceId: "channeled-hex",
      payload: cast.payload,
    };
    pushEvent(enemy, events, {
      type: "boss-mechanic",
      mechanicId: "channeled-hex",
      phase: "tick",
      targetId: cast.payload.targetId,
      effectTag: "scramble",
      mode: "channel",
    });
  }
}

function advanceChannel(enemy, signals, events) {
  const targetId = enemy.cast && enemy.cast.payload ? enemy.cast.payload.targetId : null;
  if (signals.interruptChannel) {
    enemy.channelActive = false;
    enemy.cast = null;
    pushEvent(enemy, events, {
      type: "boss-mechanic",
      mechanicId: "channeled-hex",
      phase: "fizzle",
      targetId,
      mode: "fizzle",
    });
    return;
  }
  if (signals.sealHex) {
    enemy.channelActive = false;
    enemy.cast = null;
    pushEvent(enemy, events, {
      type: "boss-mechanic",
      mechanicId: "channeled-hex",
      phase: "seal",
      targetId,
      effectTag: "hex-seal",
      mode: "seal",
    });
    return;
  }
  pushEvent(enemy, events, {
    type: "boss-mechanic",
    mechanicId: "channeled-hex",
    phase: "tick",
    targetId,
    effectTag: "scramble",
    mode: "channel",
  });
}

function resolveDefeat(enemy, events) {
  if (enemy.abilityId === "ash-burst") {
    pushEvent(enemy, events, {
      type: "death-burst",
      abilityId: "ash-burst",
      anchor: anchorOf(enemy),
      pathId: enemy.pathId,
      distance: enemy.distance,
    });
  }
  enemy.defeatPending = false;
  enemy.cast = null;
  enemy.channelActive = false;
  enemy.rewindActive = false;
  enemy.removed = true;
  pushEvent(enemy, events, { type: "removed" });
}

function updateDirection(enemy, signals) {
  if (enemy.rewindActive) {
    enemy.direction = -1;
    return;
  }
  if (enemy.movement === "signal-reverse" && signals.reverseLane === true) {
    enemy.direction = -1;
    return;
  }
  enemy.direction = 1;
}

function patternBlocks(enemy, signals) {
  if (enemy.removed || enemy.arrived || enemy.defeatPending) return true;
  if (enemy.channelActive) return true;
  if (enemy.cast && enemy.cast.phase === "windup" && enemy.cast.pausesToCast === true) return true;
  if (enemy.blockerResponse === "blocked") return true;
  if (enemy.movement === "self-gate" && signals.phaseOpen !== true && enemy.directive !== "surge") return true;
  if (enemy.dwellActive && signals.releaseDwell !== true && enemy.directive !== "surge") return true;
  return false;
}

function translate(enemy, dt, signals, events) {
  const path = enemy._path;
  const prev = enemy.distance;
  let proposed = prev + enemy.direction * enemy.speed * dt;
  let armDwell = null;
  let finishRewind = false;

  if (enemy.rewindActive) {
    if (proposed <= enemy.rewindFloor) {
      proposed = enemy.rewindFloor;
      enemy.rewindActive = false;
      enemy.direction = 1;
      finishRewind = true;
    }
  } else if (enemy.direction > 0) {
    if (enemy.movement === "burst-step" && enemy.directive !== "surge" && signals.burstRelease !== true) {
      proposed = clampBurst(path, prev, proposed);
    }
    if (enemy.movement === "waypoint-dwell" && enemy.directive !== "surge" && signals.releaseDwell !== true) {
      const hit = firstIntermediateWaypoint(path, enemy._dwellSatisfied, prev, proposed);
      if (hit) {
        proposed = hit.distance;
        armDwell = hit.index;
      }
    }
  }

  if (proposed < 0) proposed = 0;
  if (proposed > path.length) proposed = path.length;
  enemy.distance = proposed;
  syncPosition(enemy);

  if (armDwell != null) {
    enemy.dwellActive = true;
    enemy._dwellSatisfied.add(armDwell);
  }

  if (finishRewind) {
    pushEvent(enemy, events, {
      type: "boss-mechanic",
      mechanicId: "segment-rewind",
      phase: "complete",
      pathId: enemy.pathId,
      distance: enemy.distance,
    });
  }

  if (!enemy.rewindActive && !enemy.removed && !enemy.defeatPending && enemy.distance >= path.length && !enemy.endAnnounced) {
    enemy.arrived = true;
    enemy.endAnnounced = true;
    pushEvent(enemy, events, {
      type: "reached-end",
      pathId: enemy.pathId,
      distance: enemy.distance,
    });
  }
}

export function createEnemy(config) {
  if (config === null || typeof config !== "object" || Array.isArray(config)) {
    throw new TypeError("config must be an object");
  }
  for (const key of Object.keys(config)) {
    if (!CONFIG_KEYS.has(key)) throw new TypeError(`unknown createEnemy field: ${key}`);
  }
  if (typeof config.kindId !== "string" || !hasKind(config.kindId)) {
    throw new TypeError(`unknown kindId: ${config.kindId}`);
  }
  if (Object.prototype.hasOwnProperty.call(config, "id")) {
    if (typeof config.id !== "string" || config.id.length === 0) {
      throw new TypeError("id must be a non-empty string");
    }
  }
  if (typeof config.speed !== "number" || !Number.isFinite(config.speed) || config.speed < 0) {
    throw new RangeError("speed must be a finite number >= 0");
  }

  const kind = getKind(config.kindId);
  const path = buildPath(config.path);
  let distance = 0;
  if (Object.prototype.hasOwnProperty.call(config, "startDistance")) {
    const start = config.startDistance;
    if (typeof start !== "number" || !Number.isFinite(start) || start < 0 || start >= path.length) {
      throw new RangeError("startDistance must be a finite number in [0, path length)");
    }
    distance = start;
  }

  const enemy = {
    id: Object.prototype.hasOwnProperty.call(config, "id") ? config.id : `enemy-${nextSerial += 1}`,
    kindId: kind.id,
    name: kind.name,
    pathId: path.id,
    pathLength: path.length,
    locomotion: kind.locomotion,
    movement: kind.movement,
    armorClass: kind.armorClass,
    holdStyle: kind.holdStyle,
    abilityId: kind.abilityId,
    boss: kind.boss,
    bossMechanicId: kind.bossMechanicId,
    pausesToCast: kind.pausesToCast,
    summonKindId: kind.summonKindId,
    tags: kind.tags.slice(),
    speed: config.speed,
    distance,
    direction: 1,
    position: { x: 0, y: 0 },
    segmentIndex: 0,
    state: "march",
    blockerResponse: "clear",
    blockerRole: null,
    directive: null,
    removed: false,
    arrived: false,
    defeatPending: false,
    rewindActive: false,
    channelActive: false,
    dwellActive: false,
    rewindConsumed: false,
    cast: null,
  };
  hide(enemy, BRAND, true);
  hide(enemy, "_path", path);
  hide(enemy, "_dwellSatisfied", new Set());
  hide(enemy, "_ctx", {
    blocked: false,
    reverseLane: false,
    phaseOpen: false,
    releaseDwell: false,
    burstHolding: false,
  });
  hide(enemy, "lastPose", "march");
  hide(enemy, "rewindFloor", 0);
  hide(enemy, "rewindSpentLatched", false);
  hide(enemy, "endAnnounced", false);
  syncPosition(enemy);
  return enemy;
}

export function updateEnemy(enemy, dt, inputs) {
  assertDt(dt);
  assertEnemy(enemy);
  const parsed = parseInputs(inputs);

  const events = [];
  if (parsed.signals.clearDirective) enemy.directive = null;
  if (parsed.directive) events.push(...assignDirective(enemy, parsed.directive));
  if (parsed.signals.releaseDwell) enemy.dwellActive = false;

  classifyBlocker(enemy, parsed.blocker);

  if (enemy.removed || enemy.arrived) {
    publish(enemy, parsed.signals, events);
    return pack(enemy, events);
  }

  let suppressTranslation = false;
  if (enemy.defeatPending) {
    suppressTranslation = true;
    if (dt > 0) resolveDefeat(enemy, events);
  } else if (enemy.channelActive) {
    suppressTranslation = true;
    if (dt > 0) advanceChannel(enemy, parsed.signals, events);
  } else if (enemy.cast && enemy.cast.phase === "windup") {
    if (enemy.cast.pausesToCast) suppressTranslation = true;
    if (dt > 0 && parsed.signals.resolveCast) resolveWindup(enemy, parsed.signals, events);
  } else {
    const armed = tryArm(enemy, parsed.signals, events);
    if (armed && enemy.cast && enemy.cast.pausesToCast) suppressTranslation = true;
  }

  updateDirection(enemy, parsed.signals);
  if (!suppressTranslation && !patternBlocks(enemy, parsed.signals) && dt > 0) {
    translate(enemy, dt, parsed.signals, events);
  }

  publish(enemy, parsed.signals, events);
  return pack(enemy, events);
}

export function markDefeated(enemy) {
  assertEnemy(enemy);
  if (enemy.removed || enemy.defeatPending) return pack(enemy, []);
  enemy.rewindActive = false;
  enemy.channelActive = false;
  if (enemy.abilityId === "ash-burst") {
    enemy.cast = {
      cueId: "ash-windup",
      phase: "windup",
      pausesToCast: true,
      source: "ability",
      sourceId: "ash-burst",
      payload: null,
    };
    enemy.defeatPending = true;
    enemy.state = "defeated-windup";
    enemy.lastPose = "defeated-windup";
    emitLog({
      enemyId: enemy.id,
      kindId: enemy.kindId,
      type: "defeat-windup",
      state: enemy.state,
    });
    return pack(enemy, []);
  }
  enemy.cast = null;
  enemy.removed = true;
  enemy.state = "removed";
  enemy.lastPose = "removed";
  const events = [];
  pushEvent(enemy, events, { type: "removed" });
  return pack(enemy, events);
}

export function applyDirective(enemy, directive) {
  assertEnemy(enemy);
  const events = assignDirective(enemy, directive);
  return pack(enemy, events);
}

export { readTelegraph };
