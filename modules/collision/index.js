/**
 * Assembly entry for collision. Settlement writes HP, score, shield, and
 * invulnerability only through the numbers module.
 *
 * @typedef {Object} Aabb
 * @property {'aabb'} shape
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} h
 */

/**
 * @typedef {Object} Circle
 * @property {'circle'} shape
 * @property {number} x
 * @property {number} y
 * @property {number} r
 */

/**
 * @typedef {Aabb | Circle} Bounds
 */

/**
 * @typedef {Object} CollisionEvent
 * @property {number} frameIndex
 * @property {number} timestampMs
 * @property {'projectile-target' | 'target-actor'} kind
 * @property {string} sourceId
 * @property {string} targetId
 * @property {Array<'player' | 'protected' | 'comet' | 'projectile'>} roles
 * @property {boolean} intersected
 * @property {boolean} applied
 * @property {'hit' | 'destroyed' | 'invulnerable' | 'shield'} reason
 * @property {number | null} hpAfter
 * @property {number | null} shieldAfter
 */

import {
  applyDestroyScore,
  applyShieldHit,
  isDefeat,
  isInvulnerable,
  reduceHp,
} from "../numbers/index.js";

/** @type {((record: CollisionEvent & { module: 'collision', caseId?: string }) => void) | null} */
let collisionLogger = null;

/**
 * @param {Bounds} a
 * @param {Bounds} b
 * @returns {boolean}
 */
export function intersects(a, b) {
  const left = shapeOf(a);
  const right = shapeOf(b);
  if (left === "aabb" && right === "aabb") return intersectAabbAabb(a, b);
  if (left === "circle" && right === "circle") return intersectCircleCircle(a, b);
  if (left === "aabb" && right === "circle") return intersectAabbCircle(a, b);
  return intersectAabbCircle(b, a);
}

/** @param {Aabb} a @param {Aabb} b @returns {boolean} */
export function intersectAabbAabb(a, b) {
  return a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
}

/** @param {Circle} a @param {Circle} b @returns {boolean} */
export function intersectCircleCircle(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const radius = a.r + b.r;
  return dx * dx + dy * dy <= radius * radius;
}

/** @param {Aabb} box @param {Circle} circle @returns {boolean} */
export function intersectAabbCircle(box, circle) {
  const closestX = Math.max(box.x, Math.min(circle.x, box.x + box.w));
  const closestY = Math.max(box.y, Math.min(circle.y, box.y + box.h));
  const dx = circle.x - closestX;
  const dy = circle.y - closestY;
  return dx * dx + dy * dy <= circle.r * circle.r;
}

/**
 * @param {CollisionEvent & { module?: 'collision' }} event
 * @returns {CollisionEvent}
 */
function record(event) {
  if (collisionLogger) {
    collisionLogger({ ...event, module: "collision" });
  }
  return event;
}

/**
 * @param {{
 *   frameIndex: number,
 *   timestampMs: number,
 *   session: { score: number, wave: number, shield: number, fireCooldownRemainingSec: number, invulnerableRemainingSec: number, timeFrozen: boolean },
 *   projectiles: Array<{ id: string, alive: boolean, bounds: Bounds }>,
 *   targets: Array<{ id: string, alive: boolean, collidable: boolean, destroyed: boolean, hp: number, bounds: Bounds }>,
 *   player: { id: string, bounds: Bounds },
 *   protectedObject: { id: string, bounds: Bounds },
 *   onProjectileHit: (event: CollisionEvent) => void,
 *   onShieldHit: (event: CollisionEvent) => void
 * }} input
 * @returns {{ events: CollisionEvent[], defeat: boolean }}
 */
export function step(input) {
  if (!input || typeof input.onProjectileHit !== "function" || typeof input.onShieldHit !== "function") {
    throw new TypeError("onProjectileHit and onShieldHit are required");
  }
  const session = input.session;
  if (session?.timeFrozen === true) {
    throw new Error("timeFrozen");
  }
  if (isDefeat(session)) {
    return { events: [], defeat: true };
  }

  /** @type {CollisionEvent[]} */
  const events = [];
  const projectiles = input.projectiles ?? [];
  const targets = input.targets ?? [];

  for (const target of targets) {
    if (!target.alive || !target.collidable) continue;
    for (const projectile of projectiles) {
      if (!projectile.alive) continue;
      if (!intersects(projectile.bounds, target.bounds)) continue;
      const reduced = reduceHp(target.hp);
      target.hp = reduced.hp;
      projectile.alive = false;
      if (reduced.destroyed) {
        target.alive = false;
        target.collidable = false;
        target.destroyed = true;
        applyDestroyScore(session);
      }
      const event = record({
        frameIndex: input.frameIndex,
        timestampMs: input.timestampMs,
        kind: "projectile-target",
        sourceId: projectile.id,
        targetId: target.id,
        roles: ["projectile", "comet"],
        intersected: true,
        applied: true,
        reason: reduced.destroyed ? "destroyed" : "hit",
        hpAfter: target.hp,
        shieldAfter: session.shield,
      });
      events.push(event);
      input.onProjectileHit(event);
      if (reduced.destroyed) break;
    }
  }

  for (const target of targets) {
    if (!target.alive || !target.collidable) continue;
    const hitPlayer = intersects(target.bounds, input.player.bounds);
    const hitProtected = intersects(target.bounds, input.protectedObject.bounds);
    if (!hitPlayer && !hitProtected) continue;
    /** @type {Array<'player' | 'protected'>} */
    const roles = [];
    if (hitPlayer) roles.push("player");
    if (hitProtected) roles.push("protected");
    const targetId = hitPlayer ? input.player.id : input.protectedObject.id;
    if (isInvulnerable(session)) {
      const event = record({
        frameIndex: input.frameIndex,
        timestampMs: input.timestampMs,
        kind: "target-actor",
        sourceId: target.id,
        targetId,
        roles,
        intersected: true,
        applied: false,
        reason: "invulnerable",
        hpAfter: target.hp,
        shieldAfter: session.shield,
      });
      events.push(event);
      continue;
    }
    const shield = applyShieldHit(session);
    const event = record({
      frameIndex: input.frameIndex,
      timestampMs: input.timestampMs,
      kind: "target-actor",
      sourceId: target.id,
      targetId,
      roles,
      intersected: true,
      applied: true,
      reason: "shield",
      hpAfter: target.hp,
      shieldAfter: shield.shield,
    });
    events.push(event);
    input.onShieldHit(event);
  }

  return { events, defeat: isDefeat(session) };
}

/** @param {((record: CollisionEvent & { module: 'collision', caseId?: string }) => void) | null} listener @returns {void} */
export function setCollisionLogger(listener) {
  if (listener !== null && typeof listener !== "function") {
    throw new TypeError("collision logger must be a function or null");
  }
  collisionLogger = listener;
}

/** @returns {void} */
export function clearCollisionLogger() {
  collisionLogger = null;
}

/** @param {Bounds} bounds @returns {'aabb' | 'circle'} */
function shapeOf(bounds) {
  if (!bounds || (bounds.shape !== "aabb" && bounds.shape !== "circle")) {
    throw new TypeError("unknown shape");
  }
  return bounds.shape;
}
