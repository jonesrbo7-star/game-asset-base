import { TUNING } from "./constants.js";
import { normalize } from "./hitbox.js";
import { resolveProjectiles, resolveTargets, solidsBlocking } from "./combat.js";
import { moveCircle, probeGround } from "./physics.js";

const MAX_SUBSTEP = 1 / 30;

/**
 * One call is one rendered frame. `dt` is real seconds and is integrated
 * in full (substeps do not drop leftover time). Position changes are
 * velocity × dt, so horizontal travel matches across frame rates.
 *
 * `input.jump` is an optional landing impulse. It is not a core feature.
 * It does not clear `left` / `right`, `aim`, or `fire`.
 */
export function createWorld(options = {}) {
  const tuning = { ...TUNING, ...options.tuning };
  return {
    tuning,
    time: 0,
    frame: 0,
    shield: options.shield ?? tuning.shieldMax,
    iframes: options.iframes ?? 0,
    fireCooldown: 0,
    player: null,
    protected: null,
    solids: [],
    targets: [],
    projectiles: [],
    seq: 1,
  };
}

export function addSolid(world, solid) {
  const body = {
    id: solid.id ?? `terrain-${world.seq++}`,
    role: "terrain",
    x: solid.x,
    y: solid.y,
    w: solid.w,
    h: solid.h,
    blocks: solid.blocks ?? ["player", "target", "projectile"],
  };
  world.solids.push(body);
  return body;
}

export function addPlayer(world, body = {}) {
  world.player = {
    id: body.id ?? "player",
    role: "player",
    x: body.x ?? 0,
    y: body.y ?? 0,
    x0: body.x ?? 0,
    y0: body.y ?? 0,
    vx: body.vx ?? 0,
    vy: body.vy ?? 0,
    r: body.r ?? world.tuning.playerRadius,
    grounded: false,
    dx: 0,
    dy: 0,
  };
  return world.player;
}

export function addProtected(world, body = {}) {
  const r = body.r ?? world.tuning.stationRadius;
  const x = body.x ?? 0;
  const y = body.y ?? 0;
  world.protected = {
    id: body.id ?? "protected",
    role: "protected",
    x,
    y,
    x0: x,
    y0: y,
    vx: 0,
    vy: 0,
    r,
    dx: 0,
    dy: 0,
  };
  if (body.solid !== false) {
    addSolid(world, {
      id: `${world.protected.id}:footprint`,
      x: x - r,
      y: y - r,
      w: r * 2,
      h: r * 2,
      blocks: ["player"],
    });
  }
  return world.protected;
}

export function addTarget(world, body = {}) {
  const target = {
    id: body.id ?? `target-${world.seq++}`,
    role: "target",
    x: body.x ?? 0,
    y: body.y ?? 0,
    vx: body.vx ?? 0,
    vy: body.vy ?? 0,
    r: body.r ?? world.tuning.cometRadius,
    hp: body.hp ?? world.tuning.cometHp,
    flash: false,
    removed: false,
  };
  world.targets.push(target);
  return target;
}

export function addProjectile(world, body = {}) {
  const projectile = {
    id: body.id ?? `projectile-${world.seq++}`,
    role: "projectile",
    x: body.x ?? 0,
    y: body.y ?? 0,
    vx: body.vx ?? 0,
    vy: body.vy ?? 0,
    r: body.r ?? world.tuning.bulletRadius,
    life: body.life ?? world.tuning.bulletLife,
    removed: false,
  };
  world.projectiles.push(projectile);
  return projectile;
}

export function step(world, dt, input = {}) {
  if (!Number.isFinite(dt) || dt < 0) {
    throw new TypeError("dt must be a finite number >= 0");
  }
  world.frame += 1;
  const events = [];
  if (dt === 0) return snapshot(world, events, dt);

  const substeps = Math.max(1, Math.ceil(dt / MAX_SUBSTEP));
  const sub = dt / substeps;
  const jumpArmed = !!input.jump;
  let fireArmed = !!input.fire;
  for (const target of world.targets) target.flash = false;

  for (let i = 0; i < substeps; i++) {
    world.time += sub;
    if (world.iframes > 0) world.iframes = Math.max(0, world.iframes - sub);
    if (world.fireCooldown > 0) world.fireCooldown = Math.max(0, world.fireCooldown - sub);
    integratePlayer(world, sub, input, i === 0 && jumpArmed);
    if (fireArmed && world.player && world.fireCooldown <= 0) {
      spawnShot(world, input.aim);
      world.fireCooldown = world.tuning.fireCooldown;
      fireArmed = false;
    }
    resolveProjectiles(world, sub, events);
    resolveTargets(world, sub, events);
    world.targets = world.targets.filter((target) => !target.removed);
    world.projectiles = world.projectiles.filter((projectile) => !projectile.removed);
  }

  return snapshot(world, events, dt);
}

function integratePlayer(world, dt, input, allowJump) {
  const player = world.player;
  if (!player) return;
  player.x0 = player.x;
  player.y0 = player.y;
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  player.vx = dir * world.tuning.moveSpeed;
  if (allowJump && player.grounded) {
    player.vy = -world.tuning.jumpSpeed;
    player.grounded = false;
  }
  if (!player.grounded) player.vy += world.tuning.gravity * dt;
  else if (player.vy > 0) player.vy = 0;

  const solids = solidsBlocking(world, "player");
  const moved = moveCircle(player, player.vx * dt, player.vy * dt, solids);
  player.x = moved.x;
  player.y = moved.y;

  const probeDistance = 1;
  const probe = probeGround(player, solids, probeDistance);
  if (probe && player.vy >= 0) {
    player.y += probeDistance * Math.max(0, probe.t - 1e-4);
    player.grounded = true;
    player.vy = 0;
  } else {
    player.grounded = moved.grounded && player.vy >= 0;
  }
  if (moved.hitWall && probe && player.grounded) player.grounded = true;

  player.dx = player.x - player.x0;
  player.dy = player.y - player.y0;

  if (world.protected) {
    world.protected.x0 = world.protected.x;
    world.protected.y0 = world.protected.y;
    world.protected.dx = 0;
    world.protected.dy = 0;
  }
}

function spawnShot(world, aim) {
  const player = world.player;
  const dir = normalize(aim?.x ?? 1, aim?.y ?? 0);
  const dist = player.r + world.tuning.bulletRadius + 1;
  addProjectile(world, {
    x: player.x + dir.x * dist,
    y: player.y + dir.y * dist,
    vx: dir.x * world.tuning.bulletSpeed,
    vy: dir.y * world.tuning.bulletSpeed,
    r: world.tuning.bulletRadius,
  });
}

export function collectHitboxes(world) {
  const boxes = [];
  if (world.player) boxes.push(circleBox(world.player));
  if (world.protected) boxes.push(circleBox(world.protected));
  for (const target of world.targets) boxes.push(circleBox(target));
  for (const projectile of world.projectiles) boxes.push(circleBox(projectile));
  for (const solid of world.solids) {
    boxes.push({
      id: solid.id,
      role: solid.id.endsWith(":footprint") ? "protected-solid" : "terrain",
      type: "aabb",
      x: solid.x,
      y: solid.y,
      w: solid.w,
      h: solid.h,
    });
  }
  return boxes;
}

function circleBox(body) {
  return {
    id: body.id,
    role: body.role,
    type: "circle",
    x: body.x,
    y: body.y,
    r: body.r,
    hp: body.hp,
    flash: body.flash ?? false,
  };
}

function snapshot(world, events, dt) {
  return {
    frame: world.frame,
    time: world.time,
    dt,
    shield: world.shield,
    iframes: world.iframes,
    fireCooldown: world.fireCooldown,
    player: world.player ? publish(world.player) : null,
    protected: world.protected ? publish(world.protected) : null,
    targets: world.targets.map(publish),
    projectiles: world.projectiles.map(publish),
    events,
  };
}

function publish(body) {
  return {
    id: body.id,
    role: body.role,
    x: body.x,
    y: body.y,
    vx: body.vx,
    vy: body.vy,
    r: body.r,
    hp: body.hp,
    grounded: body.grounded ?? false,
    flash: !!body.flash,
    life: body.life,
  };
}

/** Template name for the per-frame update. */
export const update = step;
