import assert from "node:assert/strict";
import { test } from "node:test";
import { runScenarios } from "../evidence/run.mjs";

test("evidence scenarios pass without writing logs", async () => {
  const summary = await runScenarios({
    writeLogs: false,
    now: () => "2026-12-06T00:00:00.000Z",
  });
  assert.equal(summary.ok, true, JSON.stringify(summary));
  assert.equal(summary.failed, 0);
  assert.equal(summary.caseCount, 9);
});
