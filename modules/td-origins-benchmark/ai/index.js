/**
 * Enemy behavior entry for the tower-defense benchmark.
 * Named exports only. Relative imports only.
 */

export { setLogger, clearLogger, setClock, clearClock } from "./src/log.js";
export { decidePose, MOVING_POSES } from "./src/decide.js";
export { readTelegraph } from "./src/telegraph.js";
export { SIGNAL_NAMES } from "./src/inputs.js";
export { listAbilities, listBossMechanics } from "./src/definitions.js";
export {
  listKinds,
  getKind,
  kindSignature,
  readBestiaryEntry,
  KIND_COUNT,
  ARMOR_CLASSES,
  LOCOMOTIONS,
  MOVEMENTS,
} from "./src/catalog.js";
export { createEnemy, updateEnemy, markDefeated, applyDirective } from "./src/enemy.js";
