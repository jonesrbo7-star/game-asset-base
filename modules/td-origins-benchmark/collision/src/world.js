/**
 * Query and step API for tower-defense collision and physics feedback.
 *
 * Step order:
 * 1. Kinematic movers (hero, barracks units, reinforcements) advance toward
 *    their move targets and cannot overshoot them.
 * 2. Solid circles that still overlap are separated.
 * 3. Blocker engagement against each path is refreshed.
 * 4. Enemies advance along their polyline. Flying enemies ignore blockers
 *    and other ground bodies. Ground enemies stop at the first free blocker
 *    station they would reach and cannot pass the body ahead.
 * 5. Projectiles sweep to the first contact and stop there by default.
 *
 * Speeds, radii, rally limits, and dt are caller inputs. This module does
 * not apply damage, lives, gold, armor, or respawn cooldowns.
 */

import {
  EPSILON,
  SEPARATION_ITERATIONS,
  shapesOverlap,
  sweepCircleAgainstShape,
} from "./geometry.js";
import { buildPath, pointAt, projectOntoPath } from "./path.js";

export const BODY_KINDS = Object.freeze([
  "hero",
  "tower",
  "projectile",
  "barracksUnit",
  "reinforcement",
  "enemy",
]);

export const EVENT_TYPES = Object.freeze([
  "exit-reached",
  "enemy-blocked",
  "enemy-unblocked",
  "blocker-died",
  "path-cleared",
  "rally-reset",
  "rally-rejected",
  "barracks-unit-placed",
  "projectile-contact",
]);

const BLOCKING_KINDS = new Set(["barracksUnit", "reinforcement"]);
const SOLID_KINDS = new Set(["barracksUnit", "reinforcement"]);

function byId(a, b) {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function sortedBodies(world) {
  return [...world.bodies.values()].sort(byId);
}

function sortedPaths(world) {
  return [...world.paths.values()].sort(byId);
}

function finitePoint(point, label) {
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
    throw new Error(`${label} must be a finite {x, y}`);
  }
  return { x: point.x, y: point.y };
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function pathClearance(body) {
  if (body.shape === "aabb") return Math.max(body.halfWidth, body.halfHeight);
  return body.radius;
}

export function blockReach(body) {
  return body.blockRadius == null ? pathClearance(body) : body.blockRadius;
}

export function bodyShape(body) {
  if (body.shape === "aabb") {
    return {
      type: "aabb",
      cx: body.x,
      cy: body.y,
      halfWidth: body.halfWidth,
      halfHeight: body.halfHeight,
    };
  }
  return { type: "circle", x: body.x, y: body.y, radius: body.radius };
}

function publicBody(body) {
  return {
    id: body.id,
    kind: body.kind,
    alive: body.alive,
    flying: body.flying,
    shape: body.shape,
    x: body.x,
    y: body.y,
    radius: body.radius,
    halfWidth: body.halfWidth,
    halfHeight: body.halfHeight,
    speed: body.speed,
    vx: body.vx,
    vy: body.vy,
    pathId: body.pathId,
    pathDistance: body.pathDistance,
    exited: body.exited,
    blocks: body.blocks,
    blockRadius: blockReach(body),
    slots: body.slots,
    barracksId: body.barracksId,
    solid: body.solid,
    immovable: body.immovable,
    moveTarget: body.moveTarget ? { x: body.moveTarget.x, y: body.moveTarget.y } : null,
    hitKinds: body.hitKinds ? [...body.hitKinds] : null,
    stopOnHit: body.stopOnHit,
    engagingPathIds: [...body.engagingPaths].sort(),
  };
}

function publicBarracks(record) {
  return {
    id: record.id,
    anchor: { x: record.anchor.x, y: record.anchor.y },
    maxRadius: record.maxRadius,
    rally: { x: record.rally.x, y: record.rally.y },
    slotSpacing: record.slotSpacing,
  };
}

function emit(world, event) {
  if (!EVENT_TYPES.includes(event.type)) {
    throw new Error(`unknown event type ${event.type}`);
  }
  const entry = Object.freeze({ ...event, time: world.time, seq: world.seq });
  world.seq += 1;
  world.events.push(entry);
  if (world.logger) world.logger(entry);
  return entry;
}

export function createWorld(options = {}) {
  if (options.logger != null && typeof options.logger !== "function") {
    throw new Error("logger must be a function");
  }
  const world = {
    time: 0,
    seq: 0,
    bodies: new Map(),
    paths: new Map(),
    barracks: new Map(),
    assignments: new Map(),
    events: [],
    logger: options.logger ?? null,
  };
  for (const pathSpec of options.paths ?? []) addPath(world, pathSpec);
  return world;
}

export function addPath(world, spec) {
  const path = buildPath(spec);
  if (world.paths.has(path.id)) throw new Error(`duplicate path ${path.id}`);
  world.paths.set(path.id, path);
  for (const body of sortedBodies(world)) {
    if (!body.alive || !body.blocks) continue;
    const proj = projectOntoPath(path, body.x, body.y);
    if (proj.lateral <= blockReach(body) + EPSILON) body.engagingPaths.add(path.id);
  }
  return {
    id: path.id,
    entranceId: path.entranceId,
    exitId: path.exitId,
    length: path.length,
  };
}

function requireNonNegative(value, label) {
  if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be a finite number >= 0`);
  return value;
}

function seedEngagement(world, body) {
  body.engagingPaths = new Set();
  if (!body.alive || !body.blocks) return;
  for (const path of sortedPaths(world)) {
    const proj = projectOntoPath(path, body.x, body.y);
    if (proj.lateral <= blockReach(body) + EPSILON) body.engagingPaths.add(path.id);
  }
}

export function addBody(world, spec) {
  if (!spec || typeof spec.id !== "string" || spec.id.length === 0) {
    throw new Error("body.id is required");
  }
  if (world.bodies.has(spec.id)) throw new Error(`duplicate body ${spec.id}`);
  if (!BODY_KINDS.includes(spec.kind)) throw new Error(`unknown kind ${spec.kind}`);
  const shape = spec.shape ?? "circle";
  if (shape !== "circle" && shape !== "aabb") throw new Error(`unknown shape ${shape}`);

  const body = {
    id: spec.id,
    kind: spec.kind,
    shape,
    alive: spec.alive !== false,
    flying: spec.flying === true,
    x: spec.x ?? 0,
    y: spec.y ?? 0,
    radius: shape === "circle" ? requireNonNegative(spec.radius, `body ${spec.id} radius`) : 0,
    halfWidth: shape === "aabb" ? requireNonNegative(spec.halfWidth, `body ${spec.id} halfWidth`) : 0,
    halfHeight: shape === "aabb" ? requireNonNegative(spec.halfHeight, `body ${spec.id} halfHeight`) : 0,
    speed: requireNonNegative(spec.speed ?? 0, `body ${spec.id} speed`),
    vx: spec.vx ?? 0,
    vy: spec.vy ?? 0,
    pathId: spec.pathId ?? null,
    pathDistance: spec.pathDistance ?? 0,
    blocks: spec.blocks ?? BLOCKING_KINDS.has(spec.kind),
    blockRadius: spec.blockRadius == null ? null : requireNonNegative(spec.blockRadius, `body ${spec.id} blockRadius`),
    slots: spec.slots ?? 1,
    barracksId: spec.barracksId ?? null,
    solid: spec.solid ?? SOLID_KINDS.has(spec.kind),
    immovable: spec.immovable ?? spec.kind === "tower",
    moveTarget: spec.moveTarget ? finitePoint(spec.moveTarget, "moveTarget") : null,
    hitKinds: null,
    stopOnHit: spec.stopOnHit !== false,
    exited: false,
    engagingPaths: new Set(),
  };

  if (!Number.isFinite(body.x) || !Number.isFinite(body.y)) throw new Error(`body ${body.id} position must be finite`);
  if (!Number.isFinite(body.vx) || !Number.isFinite(body.vy)) throw new Error(`body ${body.id} velocity must be finite`);
  if (!Number.isInteger(body.slots) || body.slots < 1) throw new Error(`body ${body.id} slots must be an integer >= 1`);
  if (spec.hitKinds != null) {
    if (!Array.isArray(spec.hitKinds) || spec.hitKinds.some((kind) => !BODY_KINDS.includes(kind))) {
      throw new Error(`body ${body.id} hitKinds must be an array of body kinds`);
    }
    body.hitKinds = [...spec.hitKinds];
  }
  if (body.kind === "barracksUnit" && body.barracksId != null && !world.barracks.has(body.barracksId)) {
    throw new Error(`unknown barracks ${body.barracksId}`);
  }
  if (body.kind === "enemy" && body.pathId != null) {
    const path = world.paths.get(body.pathId);
    if (!path) throw new Error(`unknown path ${body.pathId}`);
    if (!Number.isFinite(body.pathDistance)) throw new Error(`body ${body.id} pathDistance must be finite`);
    body.pathDistance = Math.min(path.length, Math.max(0, body.pathDistance));
    const pose = pointAt(path, body.pathDistance);
    body.x = pose.x;
    body.y = pose.y;
  }

  seedEngagement(world, body);
  world.bodies.set(body.id, body);
  return publicBody(body);
}

export function registerBarracks(world, spec) {
  if (!spec || typeof spec.id !== "string" || spec.id.length === 0) {
    throw new Error("barracks.id is required");
  }
  if (world.barracks.has(spec.id)) throw new Error(`duplicate barracks ${spec.id}`);
  const anchor = finitePoint(spec.anchor, "anchor");
  const maxRadius = requireNonNegative(spec.maxRadius, "barracks.maxRadius");
  const rally = spec.rally ? finitePoint(spec.rally, "rally") : { x: anchor.x, y: anchor.y };
  if (distance(anchor, rally) > maxRadius + EPSILON) {
    throw new Error(`initial rally for ${spec.id} is outside maxRadius`);
  }
  const slotSpacing = spec.slotSpacing == null
    ? null
    : requireNonNegative(spec.slotSpacing, "barracks.slotSpacing");
  const record = { id: spec.id, anchor, maxRadius, rally, slotSpacing };
  world.barracks.set(record.id, record);
  return publicBarracks(record);
}

function slotPoint(rally, index, count, spacing) {
  if (count <= 1 || spacing <= 0) return { x: rally.x, y: rally.y };
  const angle = -Math.PI / 2 + (2 * Math.PI * index) / count;
  return {
    x: rally.x + Math.cos(angle) * spacing,
    y: rally.y + Math.sin(angle) * spacing,
  };
}

function assignRallySlots(world, barracks) {
  const units = sortedBodies(world)
    .filter((body) => body.alive && body.kind === "barracksUnit" && body.barracksId === barracks.id);
  const spacing = barracks.slotSpacing
    ?? units.reduce((max, unit) => Math.max(max, pathClearance(unit)), 0) * 2;
  return units.map((unit, index) => {
    const point = slotPoint(barracks.rally, index, units.length, spacing);
    unit.moveTarget = point;
    return { bodyId: unit.id, x: point.x, y: point.y };
  });
}

export function setRally(world, barracksId, point) {
  const barracks = world.barracks.get(barracksId);
  if (!barracks) throw new Error(`unknown barracks ${barracksId}`);
  const target = finitePoint(point, "rally");
  const dist = distance(barracks.anchor, target);
  if (dist > barracks.maxRadius + EPSILON) {
    const rejected = emit(world, {
      type: "rally-rejected",
      barracksId,
      x: target.x,
      y: target.y,
      distance: dist,
      maxRadius: barracks.maxRadius,
    });
    return {
      ok: false,
      reason: "out-of-radius",
      distance: dist,
      maxRadius: barracks.maxRadius,
      event: rejected,
    };
  }
  barracks.rally = target;
  const slots = assignRallySlots(world, barracks);
  const event = emit(world, {
    type: "rally-reset",
    barracksId,
    x: target.x,
    y: target.y,
    slots,
  });
  return { ok: true, rally: { x: target.x, y: target.y }, slots, event };
}

export function setMoveTarget(world, id, point) {
  const body = world.bodies.get(id);
  if (!body) throw new Error(`unknown body ${id}`);
  if (body.kind === "enemy") throw new Error(`enemy ${id} follows its path`);
  if (body.kind === "projectile") throw new Error(`projectile ${id} uses vx/vy`);
  if (point == null) {
    body.moveTarget = null;
    return null;
  }
  body.moveTarget = finitePoint(point, "moveTarget");
  return { x: body.moveTarget.x, y: body.moveTarget.y };
}

function releaseAssignments(world, blockerId, reason) {
  const enemyIds = [...world.assignments.entries()]
    .filter(([, holder]) => holder === blockerId)
    .map(([enemyId]) => enemyId)
    .sort();
  for (const enemyId of enemyIds) {
    world.assignments.delete(enemyId);
    emit(world, {
      type: "enemy-unblocked",
      enemyId,
      blockerId,
      reason,
      pathId: world.bodies.get(enemyId)?.pathId ?? null,
    });
  }
  return enemyIds;
}

function engagedStations(world, body) {
  const stations = [];
  for (const path of sortedPaths(world)) {
    const proj = projectOntoPath(path, body.x, body.y);
    if (proj.lateral <= blockReach(body) + EPSILON) {
      stations.push({ pathId: path.id, stationDistance: proj.distance });
    }
  }
  return stations;
}

export function killBody(world, id) {
  const body = world.bodies.get(id);
  if (!body) throw new Error(`unknown body ${id}`);
  if (!body.alive) return publicBody(body);
  const wasBlocker = body.blocks;
  const stations = wasBlocker ? engagedStations(world, body) : [];
  body.alive = false;
  body.blocks = false;
  if (wasBlocker) {
    releaseAssignments(world, body.id, "blocker-died");
    emit(world, {
      type: "blocker-died",
      bodyId: body.id,
      kind: body.kind,
      barracksId: body.barracksId,
    });
    for (const station of stations) {
      emit(world, {
        type: "path-cleared",
        pathId: station.pathId,
        blockerId: body.id,
        blockerKind: body.kind,
        stationDistance: station.stationDistance,
        reason: "blocker-died",
      });
    }
  }
  body.engagingPaths = new Set();
  if (body.kind === "enemy" && world.assignments.has(body.id)) {
    const blockerId = world.assignments.get(body.id);
    world.assignments.delete(body.id);
    emit(world, {
      type: "enemy-unblocked",
      enemyId: body.id,
      blockerId,
      reason: "enemy-died",
      pathId: body.pathId,
    });
  }
  return publicBody(body);
}

export function placeRespawnedBarracksUnit(world, spec) {
  if (!spec || typeof spec.barracksId !== "string" || spec.barracksId.length === 0) {
    throw new Error("barracksId is required");
  }
  const barracks = world.barracks.get(spec.barracksId);
  if (!barracks) throw new Error(`unknown barracks ${spec.barracksId}`);
  const created = addBody(world, {
    ...spec,
    kind: "barracksUnit",
    blocks: spec.blocks ?? true,
    alive: true,
  });
  const slots = assignRallySlots(world, barracks);
  const placed = world.bodies.get(created.id);
  const event = emit(world, {
    type: "barracks-unit-placed",
    bodyId: placed.id,
    barracksId: spec.barracksId,
    x: placed.x,
    y: placed.y,
  });
  return { body: publicBody(placed), slots, event };
}

function integrateToward(body, dt) {
  if (!body.moveTarget) return;
  const dx = body.moveTarget.x - body.x;
  const dy = body.moveTarget.y - body.y;
  const dist = Math.hypot(dx, dy);
  if (dist <= EPSILON) {
    body.x = body.moveTarget.x;
    body.y = body.moveTarget.y;
    return;
  }
  const travel = body.speed * dt;
  if (travel >= dist) {
    body.x = body.moveTarget.x;
    body.y = body.moveTarget.y;
    return;
  }
  body.x += (dx / dist) * travel;
  body.y += (dy / dist) * travel;
}

function separatePair(a, b) {
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  let dist = Math.hypot(dx, dy);
  const need = a.radius + b.radius;
  if (dist >= need - EPSILON) return;
  if (dist <= EPSILON) {
    dx = 1;
    dy = 0;
    dist = 1;
  }
  const overlap = need - dist;
  const nx = dx / dist;
  const ny = dy / dist;
  if (a.immovable && b.immovable) return;
  if (a.immovable) {
    b.x += nx * overlap;
    b.y += ny * overlap;
    return;
  }
  if (b.immovable) {
    a.x -= nx * overlap;
    a.y -= ny * overlap;
    return;
  }
  a.x -= nx * overlap * 0.5;
  a.y -= ny * overlap * 0.5;
  b.x += nx * overlap * 0.5;
  b.y += ny * overlap * 0.5;
}

function separateSolids(world) {
  const solids = sortedBodies(world).filter((body) => body.alive && body.solid && body.shape === "circle");
  for (let iter = 0; iter < SEPARATION_ITERATIONS; iter += 1) {
    for (let i = 0; i < solids.length; i += 1) {
      for (let j = i + 1; j < solids.length; j += 1) {
        separatePair(solids[i], solids[j]);
      }
    }
  }
}

function refreshEngagement(world) {
  for (const body of sortedBodies(world)) {
    if (!body.alive || !body.blocks) continue;
    const now = new Set();
    const stations = engagedStations(world, body);
    for (const station of stations) now.add(station.pathId);
    const left = [...body.engagingPaths].filter((pathId) => !now.has(pathId)).sort();
    for (const pathId of left) {
      const path = world.paths.get(pathId);
      const proj = path ? projectOntoPath(path, body.x, body.y) : { distance: 0 };
      emit(world, {
        type: "path-cleared",
        pathId,
        blockerId: body.id,
        blockerKind: body.kind,
        stationDistance: proj.distance,
        reason: "out-of-range",
      });
    }
    body.engagingPaths = now;
  }
}

function syncEnemyPose(enemy, path) {
  const pose = pointAt(path, enemy.pathDistance);
  enemy.x = pose.x;
  enemy.y = pose.y;
}

function maybeExit(world, enemy, path) {
  if (enemy.exited) return;
  if (enemy.pathDistance < path.length - EPSILON) return;
  enemy.pathDistance = path.length;
  enemy.exited = true;
  syncEnemyPose(enemy, path);
  if (world.assignments.has(enemy.id)) {
    const blockerId = world.assignments.get(enemy.id);
    world.assignments.delete(enemy.id);
    emit(world, {
      type: "enemy-unblocked",
      enemyId: enemy.id,
      blockerId,
      reason: "exit",
      pathId: path.id,
    });
  }
  emit(world, {
    type: "exit-reached",
    enemyId: enemy.id,
    pathId: path.id,
    entranceId: path.entranceId,
    exitId: path.exitId,
  });
}

function collectStations(world, path) {
  const stations = [];
  for (const body of sortedBodies(world)) {
    if (!body.alive || !body.blocks) continue;
    const proj = projectOntoPath(path, body.x, body.y);
    const reach = blockReach(body);
    if (proj.lateral > reach + EPSILON) continue;
    stations.push({
      blockerId: body.id,
      kind: body.kind,
      distance: proj.distance,
      lateral: proj.lateral,
      x: proj.x,
      y: proj.y,
      blockRadius: reach,
      clearance: pathClearance(body),
      slots: body.slots,
    });
  }
  return stations;
}

function holdDistance(station, enemy) {
  const reach = pathClearance(enemy) + station.clearance;
  const along = station.lateral < reach
    ? Math.sqrt(Math.max(0, reach * reach - station.lateral * station.lateral))
    : 0;
  return station.distance - along;
}

function syncAssignment(world, enemy, blockerId, station) {
  const prev = world.assignments.get(enemy.id) ?? null;
  if (prev === blockerId) return;
  if (prev) {
    const prevBody = world.bodies.get(prev);
    let reason = "retarget";
    if (!blockerId) reason = prevBody?.alive ? "out-of-range" : "blocker-died";
    world.assignments.delete(enemy.id);
    emit(world, {
      type: "enemy-unblocked",
      enemyId: enemy.id,
      blockerId: prev,
      reason,
      pathId: enemy.pathId,
    });
  }
  if (blockerId) {
    world.assignments.set(enemy.id, blockerId);
    emit(world, {
      type: "enemy-blocked",
      enemyId: enemy.id,
      blockerId,
      blockerKind: station.kind,
      pathId: enemy.pathId,
      pathDistance: enemy.pathDistance,
    });
  }
}

function advanceFree(world, enemy, path, dt) {
  const desired = Math.min(path.length, enemy.pathDistance + enemy.speed * dt);
  enemy.pathDistance = desired;
  syncEnemyPose(enemy, path);
  syncAssignment(world, enemy, null, null);
  maybeExit(world, enemy, path);
}

function advanceGround(world, ground, path, stations, dt) {
  const slotUse = new Map();
  let ahead = null;
  for (const enemy of ground) {
    const clearance = pathClearance(enemy);
    const desired = Math.min(path.length, enemy.pathDistance + enemy.speed * dt);
    const candidates = [];
    for (const station of stations) {
      if (enemy.pathDistance > station.distance + EPSILON) continue;
      candidates.push({ station, stop: holdDistance(station, enemy) });
    }
    candidates.sort((a, b) => a.stop - b.stop || (a.station.blockerId < b.station.blockerId ? -1 : 1));

    let holder = null;
    for (const candidate of candidates) {
      const used = slotUse.get(candidate.station.blockerId) ?? 0;
      if (used >= candidate.station.slots) continue;
      holder = candidate;
      break;
    }

    let limit = desired;
    let binding = "motion";
    if (holder && holder.stop <= desired + EPSILON) {
      limit = holder.stop;
      binding = "blocker";
    }
    if (ahead) {
      const gap = ahead.pathDistance - (ahead.clearance + clearance);
      if (gap < limit - EPSILON) {
        limit = gap;
        binding = "queue";
        holder = null;
      }
    }
    let next = Math.min(path.length, limit);
    if (next < 0) next = 0;

    if (binding === "blocker" && holder) {
      slotUse.set(holder.station.blockerId, (slotUse.get(holder.station.blockerId) ?? 0) + 1);
    }

    enemy.pathDistance = next;
    syncEnemyPose(enemy, path);
    if (binding === "blocker" && holder) {
      syncAssignment(world, enemy, holder.station.blockerId, holder.station);
    } else {
      syncAssignment(world, enemy, null, null);
    }
    maybeExit(world, enemy, path);
    ahead = { pathDistance: enemy.pathDistance, clearance };
  }
}

function advanceEnemies(world, dt) {
  const groups = new Map();
  for (const body of sortedBodies(world)) {
    if (body.kind !== "enemy" || !body.alive || body.exited || !body.pathId) continue;
    if (!groups.has(body.pathId)) groups.set(body.pathId, []);
    groups.get(body.pathId).push(body);
  }
  for (const pathId of [...groups.keys()].sort()) {
    const path = world.paths.get(pathId);
    if (!path) throw new Error(`unknown path ${pathId}`);
    const enemies = groups.get(pathId);
    const stations = collectStations(world, path);
    const flying = enemies.filter((enemy) => enemy.flying).sort(byId);
    const ground = enemies.filter((enemy) => !enemy.flying).sort((a, b) => {
      if (a.pathDistance !== b.pathDistance) return b.pathDistance - a.pathDistance;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
    for (const enemy of flying) advanceFree(world, enemy, path, dt);
    advanceGround(world, ground, path, stations, dt);
  }
}

function advanceProjectiles(world, dt) {
  if (dt === 0) return;
  for (const proj of sortedBodies(world)) {
    if (proj.kind !== "projectile" || !proj.alive) continue;
    const x0 = proj.x;
    const y0 = proj.y;
    const x1 = x0 + proj.vx * dt;
    const y1 = y0 + proj.vy * dt;
    let best = null;
    for (const target of sortedBodies(world)) {
      if (target.id === proj.id || !target.alive) continue;
      if (proj.hitKinds && !proj.hitKinds.includes(target.kind)) continue;
      const t = sweepCircleAgainstShape(x0, y0, x1, y1, pathClearance(proj), bodyShape(target));
      if (t === null) continue;
      const better = !best
        || t < best.t - EPSILON
        || (Math.abs(t - best.t) <= EPSILON && target.id < best.id);
      if (better) best = { t, id: target.id, kind: target.kind };
    }
    if (!best) {
      proj.x = x1;
      proj.y = y1;
      continue;
    }
    proj.x = x0 + (x1 - x0) * best.t;
    proj.y = y0 + (y1 - y0) * best.t;
    emit(world, {
      type: "projectile-contact",
      projectileId: proj.id,
      targetId: best.id,
      targetKind: best.kind,
      x: proj.x,
      y: proj.y,
      sweepT: best.t,
    });
    if (proj.stopOnHit) proj.alive = false;
  }
}

export function step(world, dt) {
  if (!Number.isFinite(dt) || dt < 0) throw new Error("dt must be a finite number >= 0");
  world.time += dt;
  const from = world.events.length;
  for (const body of sortedBodies(world)) {
    if (!body.alive) continue;
    if (body.kind === "enemy" || body.kind === "projectile") continue;
    if (dt > 0) integrateToward(body, dt);
  }
  separateSolids(world);
  refreshEngagement(world);
  advanceEnemies(world, dt);
  advanceProjectiles(world, dt);
  return world.events.slice(from);
}

function normalizeShape(shape) {
  if (!shape || (shape.type !== "circle" && shape.type !== "aabb")) {
    throw new Error("shape.type must be circle or aabb");
  }
  if (shape.type === "circle") {
    if (!Number.isFinite(shape.x) || !Number.isFinite(shape.y) || !Number.isFinite(shape.radius) || shape.radius < 0) {
      throw new Error("circle shape needs finite x, y and radius >= 0");
    }
    return shape;
  }
  if (![shape.cx, shape.cy, shape.halfWidth, shape.halfHeight].every(Number.isFinite)) {
    throw new Error("aabb shape needs finite cx, cy, halfWidth, halfHeight");
  }
  if (shape.halfWidth < 0 || shape.halfHeight < 0) throw new Error("aabb extents must be >= 0");
  return shape;
}

export function hitTest(world, shape, filter = {}) {
  const probe = normalizeShape(shape);
  const ignore = new Set(filter.ignoreIds ?? []);
  const kinds = filter.kinds ? new Set(filter.kinds) : null;
  if (filter.kinds && [...kinds].some((kind) => !BODY_KINDS.includes(kind))) {
    throw new Error("hitTest kinds must be body kinds");
  }
  const hits = [];
  for (const body of sortedBodies(world)) {
    if (!body.alive) continue;
    if (ignore.has(body.id)) continue;
    if (kinds && !kinds.has(body.kind)) continue;
    if (filter.predicate && !filter.predicate(publicBody(body))) continue;
    if (!shapesOverlap(probe, bodyShape(body))) continue;
    hits.push({ id: body.id, kind: body.kind });
  }
  return hits;
}

export function queryHitbox(world, id) {
  const body = world.bodies.get(id);
  if (!body) throw new Error(`unknown body ${id}`);
  return { id: body.id, kind: body.kind, alive: body.alive, shape: bodyShape(body) };
}

export function queryOverlaps(world, id, filter = {}) {
  const body = world.bodies.get(id);
  if (!body) throw new Error(`unknown body ${id}`);
  return hitTest(world, bodyShape(body), {
    ...filter,
    ignoreIds: [id, ...(filter.ignoreIds ?? [])],
  });
}

export function queryPathPose(world, pathId, distance) {
  const path = world.paths.get(pathId);
  if (!path) throw new Error(`unknown path ${pathId}`);
  return pointAt(path, distance);
}

export function queryBlockStations(world, pathId) {
  const path = world.paths.get(pathId);
  if (!path) throw new Error(`unknown path ${pathId}`);
  return collectStations(world, path).map((station) => ({
    blockerId: station.blockerId,
    kind: station.kind,
    pathId,
    distance: station.distance,
    lateral: station.lateral,
    x: station.x,
    y: station.y,
    blockRadius: station.blockRadius,
    slots: station.slots,
  }));
}

export function drainEvents(world) {
  const events = world.events.slice();
  world.events = [];
  return events;
}

export function peekEvents(world) {
  return world.events.slice();
}

export function getBody(world, id) {
  const body = world.bodies.get(id);
  return body ? publicBody(body) : null;
}

export function listBodies(world, filter = {}) {
  return sortedBodies(world)
    .filter((body) => {
      if (filter.kind && body.kind !== filter.kind) return false;
      if (filter.alive === true && !body.alive) return false;
      if (filter.alive === false && body.alive) return false;
      if (filter.barracksId && body.barracksId !== filter.barracksId) return false;
      return true;
    })
    .map(publicBody);
}

export function snapshot(world) {
  return {
    time: world.time,
    bodies: sortedBodies(world).map(publicBody),
    paths: sortedPaths(world).map((path) => ({
      id: path.id,
      entranceId: path.entranceId,
      exitId: path.exitId,
      length: path.length,
      waypoints: path.points.map((point) => ({ x: point.x, y: point.y })),
    })),
    barracks: [...world.barracks.values()].sort(byId).map(publicBarracks),
    assignments: Object.fromEntries([...world.assignments.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))),
  };
}

export { EPSILON, SEPARATION_ITERATIONS, shapesOverlap, sweepCircleAgainstShape, pointAt, projectOntoPath };
