import { circleAabbNormal, circleIntersectsAabb, circlesOverlap } from "./hitbox.js";

/**
 * Continuous circle-vs-circle. `a` moves by (dx, dy); `b` is static.
 * Returns the earliest contact in t ∈ [0, 1], or null.
 * y grows downward, matching the Comet Guard canvas.
 */
export function sweepCircleCircle(a, dx, dy, b) {
  const radius = a.r + b.r;
  const ox = a.x - b.x;
  const oy = a.y - b.y;
  const distSq = ox * ox + oy * oy;
  if (distSq <= radius * radius + 1e-8) {
    const dist = Math.sqrt(distSq) || 1;
    return { t: 0, nx: ox / dist, ny: oy / dist };
  }

  const aCoeff = dx * dx + dy * dy;
  if (aCoeff < 1e-12) return null;
  const bCoeff = 2 * (ox * dx + oy * dy);
  const cCoeff = distSq - radius * radius;
  const disc = bCoeff * bCoeff - 4 * aCoeff * cCoeff;
  if (disc < 0) return null;
  const sqrt = Math.sqrt(disc);
  const t0 = (-bCoeff - sqrt) / (2 * aCoeff);
  const t1 = (-bCoeff + sqrt) / (2 * aCoeff);
  let t = null;
  if (t0 >= -1e-8 && t0 <= 1) t = Math.max(0, t0);
  else if (t1 >= -1e-8 && t1 <= 1) t = Math.max(0, t1);
  if (t === null) return null;

  const hx = ox + dx * t;
  const hy = oy + dy * t;
  const len = Math.hypot(hx, hy) || 1;
  return { t, nx: hx / len, ny: hy / len };
}

/**
 * Continuous circle-vs-AABB. The Minkowski sum is a rounded rectangle:
 * flat faces are planes inset by the radius, corners are point-circles.
 */
export function sweepCircleAabb(circle, dx, dy, box) {
  if (circleIntersectsAabb(circle, box)) {
    const info = circleAabbNormal(circle, box);
    const into = dx * info.nx + dy * info.ny;
    if (into < -1e-8) {
      return { t: 0, nx: info.nx, ny: info.ny, depth: info.depth };
    }
  }

  const hits = [];
  const r = circle.r;
  const planes = [
    {
      coord: box.x - r,
      origin: circle.x,
      delta: dx,
      min: box.y,
      max: box.y + box.h,
      along0: circle.y,
      alongD: dy,
      nx: -1,
      ny: 0,
    },
    {
      coord: box.x + box.w + r,
      origin: circle.x,
      delta: dx,
      min: box.y,
      max: box.y + box.h,
      along0: circle.y,
      alongD: dy,
      nx: 1,
      ny: 0,
    },
    {
      coord: box.y - r,
      origin: circle.y,
      delta: dy,
      min: box.x,
      max: box.x + box.w,
      along0: circle.x,
      alongD: dx,
      nx: 0,
      ny: -1,
    },
    {
      coord: box.y + box.h + r,
      origin: circle.y,
      delta: dy,
      min: box.x,
      max: box.x + box.w,
      along0: circle.x,
      alongD: dx,
      nx: 0,
      ny: 1,
    },
  ];

  for (const plane of planes) {
    if (plane.delta === 0) continue;
    const t = (plane.coord - plane.origin) / plane.delta;
    if (t < -1e-8 || t > 1) continue;
    const along = plane.along0 + plane.alongD * t;
    if (along < plane.min - 1e-6 || along > plane.max + 1e-6) continue;
    const hitT = Math.max(0, t);
    if (movingInto(dx, dy, plane.nx, plane.ny, hitT)) {
      hits.push({ t: hitT, nx: plane.nx, ny: plane.ny });
    }
  }

  const corners = [
    { x: box.x, y: box.y },
    { x: box.x + box.w, y: box.y },
    { x: box.x, y: box.y + box.h },
    { x: box.x + box.w, y: box.y + box.h },
  ];
  for (const corner of corners) {
    const hit = sweepCircleCircle(circle, dx, dy, { x: corner.x, y: corner.y, r: 0 });
    if (hit && movingInto(dx, dy, hit.nx, hit.ny, hit.t)) hits.push(hit);
  }

  if (hits.length === 0) return null;
  hits.sort((a, b) => a.t - b.t);
  return hits[0];
}

/** A t≈0 contact counts only when motion still points into the surface. */
function movingInto(dx, dy, nx, ny, t) {
  if (t > 1e-6) return true;
  return dx * nx + dy * ny < -1e-8;
}

/** Earliest contact of a moving circle against a list of AABBs. */
export function earliestAabbHit(circle, dx, dy, boxes) {
  let best = null;
  let box = null;
  for (const solid of boxes) {
    const hit = sweepCircleAabb(circle, dx, dy, solid);
    if (!hit || hit.t > 1) continue;
    if (!best || hit.t < best.t) {
      best = hit;
      box = solid;
    }
  }
  return best ? { ...best, box } : null;
}

/**
 * True when the relative segment from `a` to `a+(dx,dy)` comes within
 * the combined radius of static `b`, or the two circles already overlap.
 */
export function segmentHitsCircle(a, dx, dy, b) {
  return sweepCircleCircle(a, dx, dy, b) !== null || circlesOverlap(
    { x: a.x + dx, y: a.y + dy, r: a.r },
    b,
  );
}
