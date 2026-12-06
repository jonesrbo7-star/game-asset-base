/**
 * Polyline marching for a caller-supplied path.
 * This file does not know about levels, build sites, or maps.
 */

export function buildPath(input) {
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("path must be an object");
  }
  if (typeof input.id !== "string" || input.id.length === 0) {
    throw new TypeError("path.id must be a non-empty string");
  }
  if (!Array.isArray(input.waypoints) || input.waypoints.length < 2) {
    throw new TypeError("path.waypoints must contain at least two points");
  }

  const waypoints = input.waypoints.map((point, index) => {
    if (point === null || typeof point !== "object" || Array.isArray(point)) {
      throw new TypeError(`path.waypoints[${index}] must be an object`);
    }
    if (typeof point.x !== "number" || typeof point.y !== "number" || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      throw new TypeError(`path.waypoints[${index}] must have finite x and y`);
    }
    return { x: point.x, y: point.y };
  });

  const segments = [];
  const waypointDistances = [0];
  let cursor = 0;
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (!(length > 0)) {
      throw new RangeError("path waypoints must be separated by a positive distance");
    }
    segments.push({ a, b, start: cursor, length, index: i });
    cursor += length;
    waypointDistances.push(cursor);
  }

  return {
    id: input.id,
    waypoints,
    segments,
    waypointDistances,
    length: cursor,
  };
}

export function pointAt(path, distance) {
  const d = Math.min(path.length, Math.max(0, distance));
  const segments = path.segments;
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const end = seg.start + seg.length;
    if (d < end || i === segments.length - 1) {
      const t = Math.min(1, Math.max(0, (d - seg.start) / seg.length));
      return {
        x: seg.a.x + (seg.b.x - seg.a.x) * t,
        y: seg.a.y + (seg.b.y - seg.a.y) * t,
        segmentIndex: i,
      };
    }
  }
  throw new RangeError("path has no segments");
}

/**
 * Distance of the waypoint a rewind walks back to.
 * Inside a segment, that is the segment start.
 * Exactly on a later waypoint, that is the previous waypoint, so the rewind has somewhere to go.
 */
export function rewindFloorAt(path, distance) {
  const segments = path.segments;
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    const end = seg.start + seg.length;
    const contains = distance < end || i === segments.length - 1;
    if (!contains) continue;
    if (distance === seg.start && i > 0) return segments[i - 1].start;
    return seg.start;
  }
  return 0;
}

export function firstIntermediateWaypoint(path, satisfied, prev, proposed) {
  const marks = path.waypointDistances;
  for (let i = 1; i < marks.length - 1; i += 1) {
    if (satisfied.has(i)) continue;
    if (prev < marks[i] && proposed >= marks[i]) {
      return { index: i, distance: marks[i] };
    }
  }
  return null;
}

export function clampBurst(path, prev, proposed) {
  const segments = path.segments;
  for (let i = 0; i < segments.length; i += 1) {
    if (i % 2 === 0) continue;
    const start = segments[i].start;
    const end = start + segments[i].length;
    if (prev < start && proposed > start) return start;
    if (prev >= start && prev < end && proposed > prev) return prev;
  }
  return proposed;
}

export function isInsideOddSegment(path, distance) {
  const segments = path.segments;
  for (let i = 0; i < segments.length; i += 1) {
    if (i % 2 === 0) continue;
    const start = segments[i].start;
    const end = start + segments[i].length;
    if (distance >= start && distance < end) return true;
  }
  return false;
}
