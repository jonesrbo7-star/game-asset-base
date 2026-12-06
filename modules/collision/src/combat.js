import { circlesOverlap } from "./hitbox.js";
import { earliestAabbHit, sweepCircleCircle } from "./sweep.js";

/**
 * Projectile vs lava-comet targets. A hit is reported in this same step
 * (one frame). Fast shots are swept, so a segment that passes through a
 * target still counts when the end positions do not overlap.
 * Terrain that is reached first blocks the shot.
 */
export function resolveProjectiles(world, dt, events) {
  const solids = solidsBlocking(world, "projectile");
  for (const projectile of world.projectiles) {
    if (projectile.removed) continue;
    const dx = projectile.vx * dt;
    const dy = projectile.vy * dt;
    const start = { x: projectile.x, y: projectile.y, r: projectile.r };

    let bestHit = null;
    let bestTarget = null;
    for (const target of world.targets) {
      if (target.removed) continue;
      const relDx = (projectile.vx - target.vx) * dt;
      const relDy = (projectile.vy - target.vy) * dt;
      const hit = sweepCircleCircle(start, relDx, relDy, target);
      if (!hit) continue;
      if (!bestHit || hit.t < bestHit.t) {
        bestHit = hit;
        bestTarget = target;
      }
    }

    const solidHit = earliestAabbHit(start, dx, dy, solids);
    const targetWins = bestHit && (!solidHit || bestHit.t <= solidHit.t + 1e-8);
    if (targetWins) {
      projectile.x += dx * bestHit.t;
      projectile.y += dy * bestHit.t;
      applyProjectileHit(world, projectile, bestTarget, events);
    } else if (solidHit) {
      const t = Math.max(0, solidHit.t - 1e-4);
      projectile.x += dx * t;
      projectile.y += dy * t;
      projectile.removed = true;
      events.push({
        type: "projectile-blocked",
        frame: world.frame,
        time: world.time,
        projectileId: projectile.id,
        solidId: solidHit.box.id ?? null,
        x: projectile.x,
        y: projectile.y,
        outputs: ["removed"],
      });
    } else {
      projectile.x += dx;
      projectile.y += dy;
      const endedInside = world.targets.find(
        (target) => !target.removed && circlesOverlap(projectile, target),
      );
      if (endedInside) applyProjectileHit(world, projectile, endedInside, events);
    }

    if (!projectile.removed) {
      projectile.life -= dt;
      if (projectile.life <= 0) projectile.removed = true;
    }
  }
}

function applyProjectileHit(world, projectile, target, events) {
  const hpBefore = target.hp;
  target.hp -= 1;
  target.flash = true;
  const removed = target.hp <= 0;
  if (removed) target.removed = true;
  projectile.removed = true;
  const outputs = ["hp", "flash", "hit-number"];
  if (removed) outputs.push("removed");
  events.push({
    type: "projectile-hit",
    frame: world.frame,
    time: world.time,
    projectileId: projectile.id,
    targetId: target.id,
    x: projectile.x,
    y: projectile.y,
    hpBefore,
    hpAfter: target.hp,
    hitNumber: 1,
    flash: true,
    removed,
    outputs,
  });
}

/**
 * Lava comets vs the player and the protected object.
 * Spec row 9: if not in i-frames, shield decreases by 1 and 0.8s of
 * invincibility starts in this same step. During i-frames, shield does
 * not decrease. The first contact in a step starts i-frames, so a second
 * contact in that same step cannot also reduce shield.
 */
export function resolveTargets(world, dt, events) {
  const solids = solidsBlocking(world, "target");
  const player = world.player;
  const station = world.protected;

  for (const target of world.targets) {
    if (target.removed) continue;
    const x0 = target.x;
    const y0 = target.y;
    const dx = target.vx * dt;
    const dy = target.vy * dt;
    const solidHit = earliestAabbHit({ x: x0, y: y0, r: target.r }, dx, dy, solids);
    let moveT = 1;
    if (solidHit) {
      moveT = Math.max(0, solidHit.t - 1e-4);
      if (Math.abs(solidHit.nx) > 0.5) target.vx = 0;
      if (solidHit.ny < -0.5 && target.vy > 0) target.vy = 0;
      if (solidHit.ny > 0.5 && target.vy < 0) target.vy = 0;
    }
    target.x = x0 + dx * moveT;
    target.y = y0 + dy * moveT;

    const contacts = [];
    if (player) {
      const when = contactTime(target, x0, y0, dx, dy, moveT, player);
      if (when !== null) contacts.push({ t: when, victim: "player" });
    }
    if (station) {
      const when = contactTime(target, x0, y0, dx, dy, moveT, station);
      if (when !== null) contacts.push({ t: when, victim: "protected" });
    }
    contacts.sort((a, b) => a.t - b.t);
    for (const contact of contacts) {
      applyShieldContact(world, target, contact.victim, events);
    }
  }
}

function contactTime(target, x0, y0, dx, dy, moveT, victim) {
  const start = { x: x0, y: y0, r: target.r };
  const limitedDx = dx * moveT;
  const limitedDy = dy * moveT;
  const vdx = victim.dx || 0;
  const vdy = victim.dy || 0;
  const victimStart = {
    x: victim.x0 ?? victim.x,
    y: victim.y0 ?? victim.y,
    r: victim.r,
  };
  const swept = sweepCircleCircle(start, limitedDx - vdx, limitedDy - vdy, victimStart);
  if (swept && swept.t <= 1) return swept.t;
  const endTarget = { x: x0 + limitedDx, y: y0 + limitedDy, r: target.r };
  const endVictim = { x: victimStart.x + vdx, y: victimStart.y + vdy, r: victim.r };
  if (circlesOverlap(endTarget, endVictim) || circlesOverlap(start, victimStart)) return 1;
  return null;
}

function applyShieldContact(world, target, victim, events) {
  if (world.iframes > 0) {
    events.push({
      type: "shield-blocked",
      frame: world.frame,
      time: world.time,
      targetId: target.id,
      victim,
      shieldBefore: world.shield,
      shieldAfter: world.shield,
      shieldDelta: 0,
      iframes: world.iframes,
      outputs: ["iframes"],
    });
    return;
  }
  const shieldBefore = world.shield;
  world.shield = shieldBefore - 1;
  world.iframes = world.tuning.iframeDuration;
  events.push({
    type: "shield-hit",
    frame: world.frame,
    time: world.time,
    targetId: target.id,
    victim,
    shieldBefore,
    shieldAfter: world.shield,
    shieldDelta: -1,
    iframes: world.iframes,
    flash: true,
    outputs: ["shield", "iframes", "flash"],
  });
}

export function solidsBlocking(world, role) {
  return world.solids.filter((solid) => !solid.blocks || solid.blocks.includes(role));
}
