/**
 * Public entry for the tower-defense collision and physics module.
 * Named exports only. Assembly should import from this file.
 */

export {
  EPSILON,
  SEPARATION_ITERATIONS,
  BODY_KINDS,
  EVENT_TYPES,
  createWorld,
  addPath,
  addBody,
  registerBarracks,
  setRally,
  setMoveTarget,
  killBody,
  placeRespawnedBarracksUnit,
  step,
  queryHitbox,
  queryOverlaps,
  hitTest,
  queryPathPose,
  queryBlockStations,
  drainEvents,
  peekEvents,
  getBody,
  listBodies,
  snapshot,
  shapesOverlap,
  sweepCircleAgainstShape,
} from "./src/world.js";
