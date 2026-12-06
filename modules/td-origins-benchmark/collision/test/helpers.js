import assert from "node:assert/strict";

export function near(actual, expected, digits = 6) {
  assert.ok(Number.isFinite(actual), `expected finite number, got ${actual}`);
  assert.ok(Math.abs(actual - expected) <= 10 ** -digits, `${actual} ≉ ${expected}`);
}

export function eventTypes(events) {
  return events.map((event) => event.type);
}

const BALANCE_KEYS = new Set([
  "lives",
  "stars",
  "gold",
  "damage",
  "hp",
  "cooldown",
  "armor",
  "magicResist",
  "cost",
]);

export function assertNoBalanceFields(value, path = "$") {
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertNoBalanceFields(item, `${path}[${index}]`));
    return;
  }
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    assert.equal(BALANCE_KEYS.has(key), false, `${path}.${key} is a balance field`);
    assertNoBalanceFields(child, `${path}.${key}`);
  }
}

export function straightPath(id, length, entranceId, exitId) {
  return {
    id,
    entranceId,
    exitId,
    waypoints: [
      { x: 0, y: 0 },
      { x: length, y: 0 },
    ],
  };
}
