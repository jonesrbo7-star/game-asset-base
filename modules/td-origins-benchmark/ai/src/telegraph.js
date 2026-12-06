/**
 * Read-only wind-up / channel cue.
 * Reading it does not write position, direction, or any other field.
 * The cue carries no potency, price, or timing quantity.
 */

const TELEGRAPH_KEYS = ["cueId", "phase", "source", "sourceId", "pausesMovement"];

export function readTelegraph(enemy) {
  const cast = enemy && enemy.cast;
  if (!cast) return null;
  return {
    cueId: cast.cueId,
    phase: cast.phase,
    source: cast.source,
    sourceId: cast.sourceId,
    pausesMovement: cast.pausesToCast === true,
  };
}

export function telegraphKeys() {
  return TELEGRAPH_KEYS.slice();
}
