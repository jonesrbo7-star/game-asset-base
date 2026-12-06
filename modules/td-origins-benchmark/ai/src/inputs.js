/**
 * Closed input contract. Unknown keys are rejected so a caller cannot
 * smuggle combat quantities into the behavior step.
 */

const INPUT_KEYS = new Set(["blocker", "signals", "directive"]);
const BLOCKER_KEYS = new Set(["shouldHold", "occupancy", "role"]);
const BLOCKER_ROLES = new Set(["barracks", "reinforcement"]);
const SIGNAL_BOOLS = [
  "orderSummon",
  "orderSnare",
  "orderAura",
  "orderHarass",
  "orderInterference",
  "orderRewind",
  "orderBanner",
  "orderHex",
  "resolveCast",
  "releaseDwell",
  "burstRelease",
  "phaseOpen",
  "reverseLane",
  "sealHex",
  "interruptChannel",
  "clearDirective",
];
const SIGNAL_KEYS = new Set([
  ...SIGNAL_BOOLS,
  "alliesInAura",
  "harassTarget",
  "interferenceTarget",
  "hexTarget",
]);

function isPlain(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseTarget(value, label) {
  if (value == null) return null;
  if (!isPlain(value)) throw new TypeError(`${label} must be an object`);
  const keys = Object.keys(value);
  if (keys.length !== 1 || keys[0] !== "id") {
    throw new TypeError(`${label} must be { id }`);
  }
  if (typeof value.id !== "string" || value.id.length === 0) {
    throw new TypeError(`${label}.id must be a non-empty string`);
  }
  return { id: value.id };
}

function parseAllies(value) {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new TypeError("signals.alliesInAura must be an array of strings");
  return value.map((id, index) => {
    if (typeof id !== "string" || id.length === 0) {
      throw new TypeError(`signals.alliesInAura[${index}] must be a non-empty string`);
    }
    return id;
  });
}

export function parseInputs(inputs) {
  if (inputs == null) inputs = {};
  if (!isPlain(inputs)) throw new TypeError("inputs must be an object");
  for (const key of Object.keys(inputs)) {
    if (!INPUT_KEYS.has(key)) throw new TypeError(`unknown input: ${key}`);
  }

  let directive = null;
  if (Object.prototype.hasOwnProperty.call(inputs, "directive")) {
    if (inputs.directive !== "surge") {
      throw new RangeError('directive must be "surge"');
    }
    directive = "surge";
  }

  let blocker = null;
  if (Object.prototype.hasOwnProperty.call(inputs, "blocker")) {
    if (!isPlain(inputs.blocker)) throw new TypeError("blocker must be an object");
    for (const key of Object.keys(inputs.blocker)) {
      if (!BLOCKER_KEYS.has(key)) throw new TypeError(`unknown blocker field: ${key}`);
    }
    const raw = inputs.blocker;
    let shouldHold = null;
    if (Object.prototype.hasOwnProperty.call(raw, "shouldHold")) {
      if (typeof raw.shouldHold !== "boolean") {
        throw new TypeError("blocker.shouldHold must be a boolean");
      }
      shouldHold = raw.shouldHold;
    }
    let occupancy = null;
    if (Object.prototype.hasOwnProperty.call(raw, "occupancy")) {
      if (typeof raw.occupancy !== "number" || !Number.isFinite(raw.occupancy) || raw.occupancy < 0) {
        throw new RangeError("blocker.occupancy must be a finite number >= 0");
      }
      occupancy = raw.occupancy;
    }
    let role = null;
    if (Object.prototype.hasOwnProperty.call(raw, "role")) {
      if (!BLOCKER_ROLES.has(raw.role)) {
        throw new TypeError('blocker.role must be "barracks" or "reinforcement"');
      }
      role = raw.role;
    }
    blocker = { shouldHold, occupancy, role };
  }

  const signalsIn = Object.prototype.hasOwnProperty.call(inputs, "signals") ? inputs.signals : {};
  if (!isPlain(signalsIn)) throw new TypeError("signals must be an object");
  for (const key of Object.keys(signalsIn)) {
    if (!SIGNAL_KEYS.has(key)) throw new TypeError(`unknown signal: ${key}`);
  }

  const signals = {};
  for (const name of SIGNAL_BOOLS) {
    if (!Object.prototype.hasOwnProperty.call(signalsIn, name)) {
      signals[name] = false;
      continue;
    }
    if (typeof signalsIn[name] !== "boolean") {
      throw new TypeError(`signals.${name} must be a boolean`);
    }
    signals[name] = signalsIn[name];
  }
  signals.alliesInAura = parseAllies(signalsIn.alliesInAura);
  signals.harassTarget = parseTarget(signalsIn.harassTarget, "signals.harassTarget");
  signals.interferenceTarget = parseTarget(signalsIn.interferenceTarget, "signals.interferenceTarget");
  signals.hexTarget = parseTarget(signalsIn.hexTarget, "signals.hexTarget");

  return { directive, blocker, signals };
}

export function blockerHoldRequested(blocker) {
  if (!blocker) return false;
  if (blocker.shouldHold === true) return true;
  if (typeof blocker.occupancy === "number" && blocker.occupancy > 0) return true;
  return false;
}

export const SIGNAL_NAMES = Object.freeze([...SIGNAL_BOOLS, "alliesInAura", "harassTarget", "interferenceTarget", "hexTarget"]);
