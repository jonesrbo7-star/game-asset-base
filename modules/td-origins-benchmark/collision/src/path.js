/**
 * Polyline paths. Distance is arc length from the first waypoint.
 * Entrances and exits are labels supplied by the caller; this file does not
 * score lives or pick a campaign route.
 */

import { EPSILON } from "./geometry.js";

export function buildPath(spec) {
  if (!spec || typeof spec.id !== "string" || spec.id.length === 0) {
    throw new Error("path.id is required");
  }
  if (spec.entranceId != null && typeof spec.entranceId !== "string") {
    throw new Error(`path ${spec.id} entranceId must be a string`);
  }
  if (spec.exitId != null && typeof spec.exitId !== "string") {
    throw new Error(`path ${spec.id} exitId must be a string`);
  }
  if (!Array.isArray(spec.waypoints) || spec.waypoints.length < 2) {
    throw new Error(`path ${spec.id} needs at least two waypoints`);
  }

  const points = spec.waypoints.map((point, index) => {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      throw new Error(`path ${spec.id} waypoint ${index} is not finite`);
    }
    return { x: point.x, y: point.y };
  });

  const segments = [];
  let length = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen <= EPSILON) continue;
    segments.push({
      index: i,
      length: segLen,
      start: length,
      ax: a.x,
      ay: a.y,
      bx: b.x,
      by: b.y,
    });
    length += segLen;
  }
  if (segments.length === 0) {
    throw new Error(`path ${spec.id} has zero length`);
  }

  return {
    id: spec.id,
    entranceId: spec.entranceId ?? null,
    exitId: spec.exitId ?? null,
    points,
    segments,
    length,
  };
}

export function pointAt(path, distance) {
  if (!Number.isFinite(distance)) throw new Error("path distance must be finite");
  const s = distance <= 0 ? 0 : Math.min(distance, path.length);
  if (s <= 0) {
    const first = path.points[0];
    return { x: first.x, y: first.y, distance: 0, segment: path.segments[0].index };
  }
  for (let i = 0; i < path.segments.length; i += 1) {
    const seg = path.segments[i];
    const end = seg.start + seg.length;
    if (s <= end + EPSILON || i === path.segments.length - 1) {
      const t = seg.length <= EPSILON ? 0 : Math.min(1, Math.max(0, (s - seg.start) / seg.length));
      return {
        x: seg.ax + (seg.bx - seg.ax) * t,
        y: seg.ay + (seg.by - seg.ay) * t,
        distance: Math.min(s, path.length),
        segment: seg.index,
      };
    }
  }
  const last = path.points[path.points.length - 1];
  return { x: last.x, y: last.y, distance: path.length, segment: path.segments.at(-1).index };
}

/** Closest point on the polyline. `lateral` is the Euclidean distance off the centerline. */
export function projectOntoPath(path, x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error("projectOntoPath point must be finite");
  }
  let best = null;
  for (const seg of path.segments) {
    const abx = seg.bx - seg.ax;
    const aby = seg.by - seg.ay;
    const len2 = abx * abx + aby * aby;
    let t = 0;
    if (len2 > EPSILON) {
      t = ((x - seg.ax) * abx + (y - seg.ay) * aby) / len2;
      t = Math.min(1, Math.max(0, t));
    }
    const px = seg.ax + abx * t;
    const py = seg.ay + aby * t;
    const lateral = Math.hypot(x - px, y - py);
    const distance = seg.start + seg.length * t;
    const closer = !best
      || lateral < best.lateral - EPSILON
      || (Math.abs(lateral - best.lateral) <= EPSILON && distance < best.distance);
    if (closer) {
      best = { distance, x: px, y: py, lateral, segment: seg.index };
    }
  }
  return best;
}
