/** Overlap tests. Touching counts as intersection (distance <= radii). */

export function circlesOverlap(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const r = a.r + b.r;
  return dx * dx + dy * dy <= r * r + 1e-8;
}

export function aabbOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function circleIntersectsAabb(circle, box) {
  const closestX = clamp(circle.x, box.x, box.x + box.w);
  const closestY = clamp(circle.y, box.y, box.y + box.h);
  const dx = circle.x - closestX;
  const dy = circle.y - closestY;
  return dx * dx + dy * dy <= circle.r * circle.r + 1e-8;
}

/**
 * Outward normal from the box toward the circle, and how far the circle
 * is embedded (0 when merely touching).
 */
export function circleAabbNormal(circle, box) {
  const closestX = clamp(circle.x, box.x, box.x + box.w);
  const closestY = clamp(circle.y, box.y, box.y + box.h);
  let dx = circle.x - closestX;
  let dy = circle.y - closestY;
  const distSq = dx * dx + dy * dy;
  if (distSq > 1e-12) {
    const dist = Math.sqrt(distSq);
    return { nx: dx / dist, ny: dy / dist, depth: circle.r - dist };
  }
  const left = circle.x - box.x;
  const right = box.x + box.w - circle.x;
  const top = circle.y - box.y;
  const bottom = box.y + box.h - circle.y;
  const min = Math.min(left, right, top, bottom);
  if (min === left) return { nx: -1, ny: 0, depth: circle.r + left };
  if (min === right) return { nx: 1, ny: 0, depth: circle.r + right };
  if (min === top) return { nx: 0, ny: -1, depth: circle.r + top };
  return { nx: 0, ny: 1, depth: circle.r + bottom };
}

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function normalize(x, y) {
  const len = Math.hypot(x, y);
  if (len < 1e-8) return { x: 1, y: 0 };
  return { x: x / len, y: y / len };
}
