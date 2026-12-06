import { circleAabbNormal, circleIntersectsAabb } from "./hitbox.js";
import { earliestAabbHit, sweepCircleAabb } from "./sweep.js";

const SKIN = 1e-3;
const ITERS = 4;

/**
 * Move a circle by (dx, dy) without entering solid AABBs.
 * Leftover motion that still points into a surface is discarded, so a
 * single large step cannot tunnel through a thin wall or floor.
 * Returns the resolved center. y grows downward.
 */
export function moveCircle(body, dx, dy, solids) {
  let x = body.x;
  let y = body.y;
  const r = body.r;
  let remX = dx;
  let remY = dy;
  let grounded = false;
  let hitWall = false;

  for (let n = 0; n < ITERS; n++) {
    let pushed = false;
    for (const solid of solids) {
      const circle = { x, y, r };
      if (!circleIntersectsAabb(circle, solid)) continue;
      const info = circleAabbNormal(circle, solid);
      if (info.depth <= SKIN) continue;
      x += info.nx * (info.depth + SKIN);
      y += info.ny * (info.depth + SKIN);
      if (info.ny < -0.5) grounded = true;
      if (Math.abs(info.nx) > 0.5) hitWall = true;
      pushed = true;
    }
    if (!pushed) break;
  }

  for (let iter = 0; iter < ITERS; iter++) {
    if (Math.hypot(remX, remY) < 1e-9) break;
    const hit = earliestAabbHit({ x, y, r }, remX, remY, solids);
    if (!hit) {
      x += remX;
      y += remY;
      remX = 0;
      remY = 0;
      break;
    }

    const travel = Math.hypot(remX, remY) || 1;
    const skinT = Math.min(Math.max(hit.t, 0), SKIN / travel);
    const t = hit.t <= 0 ? 0 : Math.max(0, hit.t - skinT);
    x += remX * t;
    y += remY * t;

    if (hit.t <= 1e-8 && hit.box) {
      const info = circleAabbNormal({ x, y, r }, hit.box);
      if (info.depth > SKIN) {
        x += info.nx * (info.depth + SKIN);
        y += info.ny * (info.depth + SKIN);
      }
    }

    const left = Math.max(0, 1 - Math.max(hit.t, 0));
    let rx = remX * left;
    let ry = remY * left;
    const into = rx * hit.nx + ry * hit.ny;
    if (into < 0) {
      rx -= hit.nx * into;
      ry -= hit.ny * into;
    }
    const same =
      Math.abs(rx - remX) < 1e-9 && Math.abs(ry - remY) < 1e-9 && hit.t <= 1e-8;
    remX = rx;
    remY = ry;
    if (hit.ny < -0.5) grounded = true;
    if (Math.abs(hit.nx) > 0.5) hitWall = true;
    if (same) break;
  }

  return { x, y, grounded, hitWall };
}

/**
 * Short downward probe. A hit with an upward normal (ny < 0 in y-down
 * space) means the body is standing on a floor.
 */
export function probeGround(body, solids, distance = 1) {
  let best = null;
  for (const solid of solids) {
    const hit = sweepCircleAabb(body, 0, distance, solid);
    if (!hit || hit.t > 1 || hit.ny >= -0.5) continue;
    if (!best || hit.t < best.t) best = hit;
  }
  return best;
}
