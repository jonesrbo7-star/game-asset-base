/**
 * Optional evidence hooks. The simulation does not read them back.
 * `at` comes from the clock installed by setClock, or null when none is set.
 */

let logger = null;
let clock = () => null;

export function setLogger(fn) {
  if (typeof fn !== "function") {
    throw new TypeError("logger must be a function");
  }
  logger = fn;
}

export function clearLogger() {
  logger = null;
}

export function setClock(fn) {
  if (typeof fn !== "function") {
    throw new TypeError("clock must be a function");
  }
  clock = fn;
}

export function clearClock() {
  clock = () => null;
}

export function emitLog(entry) {
  if (typeof logger !== "function") return;
  logger({ at: clock(), ...entry });
}
