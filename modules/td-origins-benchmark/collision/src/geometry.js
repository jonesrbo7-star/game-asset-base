/**
 * Hit shapes and swept tests for the tower-defense collision module.
 * Tolerances here are geometric solver epsilons, not combat balance.
 */

export const EPSILON = 1e-9;

/** Fixed passes for resting overlap resolution. Not a gameplay cooldown. */
export const SEPARATION_ITERATIONS = 4;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function circleIntersectsCircle(ax, ay, ar, bx, by, br) {
  const limit = ar + br;
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy <= limit * limit + EPSILON;
}

export function circleIntersectsAabb(cx, cy, radius, bx, by, halfWidth, halfHeight) {
  const px = clamp(cx, bx - halfWidth, bx + halfWidth);
  const py = clamp(cy, by - halfHeight, by + halfHeight);
  const dx = cx - px;
  const dy = cy - py;
  return dx * dx + dy * dy <= radius * radius + EPSILON;
}

export function aabbIntersectsAabb(a, b) {
  return Math.abs(a.cx - b.cx) <= a.halfWidth + b.halfWidth + EPSILON
    && Math.abs(a.cy - b.cy) <= a.halfHeight + b.halfHeight + EPSILON;
}

export function shapesOverlap(a, b) {
  if (a.type === "circle" && b.type === "circle") {
    return circleIntersectsCircle(a.x, a.y, a.radius, b.x, b.y, b.radius);
  }
  if (a.type === "aabb" && b.type === "aabb") {
    return aabbIntersectsAabb(a, b);
  }
  if (a.type === "circle" && b.type === "aabb") {
    return circleIntersectsAabb(a.x, a.y, a.radius, b.cx, b.cy, b.halfWidth, b.halfHeight);
  }
  if (a.type === "aabb" && b.type === "circle") {
    return circleIntersectsAabb(b.x, b.y, b.radius, a.cx, a.cy, a.halfWidth, a.halfHeight);
  }
  throw new Error(`unsupported shape pair ${a.type}/${b.type}`);
}

/**
 * Earliest time t in [0, 1] when a moving circle meets a static circle.
 * Already overlapping returns 0. A miss returns null.
 */
export function sweepCircleCircle(x0, y0, x1, y1, radius, cx, cy, cr) {
  const rad = radius + cr;
  const fx = x0 - cx;
  const fy = y0 - cy;
  const c = fx * fx + fy * fy - rad * rad;
  if (c <= EPSILON) return 0;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const a = dx * dx + dy * dy;
  if (a <= EPSILON) return null;
  const b = 2 * (fx * dx + fy * dy);
  const disc = b * b - 4 * a * c;
  if (disc < -1e-8) return null;
  const sqrt = Math.sqrt(Math.max(0, disc));
  const t = (-b - sqrt) / (2 * a);
  if (t >= -EPSILON && t <= 1 + EPSILON) return clamp(t, 0, 1);
  return null;
}

export function sweepCirclePoint(x0, y0, x1, y1, radius, px, py) {
  return sweepCircleCircle(x0, y0, x1, y1, radius, px, py, 0);
}

/**
 * Moving circle against a static center-based AABB.
 * Side hits use the slab of the rounded rectangle; corners use point sweeps.
 */
export function sweepCircleAabb(x0, y0, x1, y1, radius, cx, cy, halfWidth, halfHeight) {
  if (circleIntersectsAabb(x0, y0, radius, cx, cy, halfWidth, halfHeight)) return 0;
  const dx = x1 - x0;
  const dy = y1 - y0;
  let best = null;
  const consider = (t) => {
    if (t === null || Number.isNaN(t)) return;
    if (t < -EPSILON || t > 1 + EPSILON) return;
    const clamped = clamp(t, 0, 1);
    if (best === null || clamped < best) best = clamped;
  };

  const sides = [
    { axis: "x", value: cx - halfWidth - radius, min: cy - halfHeight, max: cy + halfHeight },
    { axis: "x", value: cx + halfWidth + radius, min: cy - halfHeight, max: cy + halfHeight },
    { axis: "y", value: cy - halfHeight - radius, min: cx - halfWidth, max: cx + halfWidth },
    { axis: "y", value: cy + halfHeight + radius, min: cx - halfWidth, max: cx + halfWidth },
  ];
  for (const side of sides) {
    const origin = side.axis === "x" ? x0 : y0;
    const dir = side.axis === "x" ? dx : dy;
    const other0 = side.axis === "x" ? y0 : x0;
    const otherDir = side.axis === "x" ? dy : dx;
    if (Math.abs(dir) <= EPSILON) continue;
    const t = (side.value - origin) / dir;
    const other = other0 + otherDir * t;
    if (other < side.min - EPSILON || other > side.max + EPSILON) continue;
    consider(t);
  }

  const corners = [
    [cx - halfWidth, cy - halfHeight],
    [cx + halfWidth, cy - halfHeight],
    [cx - halfWidth, cy + halfHeight],
    [cx + halfWidth, cy + halfHeight],
  ];
  for (const [qx, qy] of corners) {
    consider(sweepCirclePoint(x0, y0, x1, y1, radius, qx, qy));
  }
  return best;
}

export function sweepCircleAgainstShape(x0, y0, x1, y1, radius, shape) {
  if (shape.type === "circle") {
    return sweepCircleCircle(x0, y0, x1, y1, radius, shape.x, shape.y, shape.radius);
  }
  if (shape.type === "aabb") {
    return sweepCircleAabb(
      x0,
      y0,
      x1,
      y1,
      radius,
      shape.cx,
      shape.cy,
      shape.halfWidth,
      shape.halfHeight,
    );
  }
  throw new Error(`unsupported sweep shape ${shape.type}`);
}
