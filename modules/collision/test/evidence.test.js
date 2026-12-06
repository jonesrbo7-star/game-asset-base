import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  TEMPLATE,
  addPlayer,
  addProjectile,
  addProtected,
  addSolid,
  addTarget,
  createWorld,
  step,
} from "../src/index.js";
import { floorWorld, run, settle } from "./helpers.js";

const evidenceDir = join(dirname(fileURLToPath(import.meta.url)), "..", "evidence");

test("write timestamped collision evidence from this run", () => {
  const startedAt = new Date().toISOString();
  const cases = [];

  cases.push(stamp(projectileSameFrame()));
  cases.push(stamp(projectileNoTunnel()));
  cases.push(stamp(shieldPlayer()));
  cases.push(stamp(shieldProtected()));
  cases.push(stamp(iframes()));
  cases.push(stamp(noFloorClip()));
  cases.push(stamp(noWallClip()));
  cases.push(stamp(landingAndJump()));
  cases.push(stamp(frameRateDisplacement()));

  const finishedAt = new Date().toISOString();
  const failed = cases.filter((entry) => !entry.pass);
  const payload = {
    startedAt,
    finishedAt,
    node: process.version,
    template: TEMPLATE,
    spec: {
      pr: 2,
      sha: TEMPLATE.specSha,
      rows: [8, 9],
      sections: ["2.5 collision", "2.9 real time delta (module property only)"],
      jump: "optional landing impulse, not a C1–C22 core feature",
    },
    cases,
    pass: failed.length === 0,
  };

  mkdirSync(evidenceDir, { recursive: true });
  const jsonPath = join(evidenceDir, "collision-physics.json");
  const logPath = join(evidenceDir, "collision-physics.log");
  writeFileSync(jsonPath, `${JSON.stringify(payload, null, 2)}\n`);
  writeFileSync(logPath, renderLog(payload));

  assert.equal(failed.length, 0, failed.map((entry) => entry.name).join(", "));
});

function stamp(entry) {
  return { ...entry, at: new Date().toISOString() };
}

function projectileSameFrame() {
  const world = createWorld();
  world.tuning.gravity = 0;
  addPlayer(world, { x: -400, y: 0 });
  addTarget(world, { id: "comet", x: 200, y: 0, r: 20, hp: 2 });
  addProjectile(world, { id: "shot", x: 160, y: 0, vx: 760, vy: 0, r: 5 });
  const separated = Math.hypot(160 - 200, 0) > 25;
  const result = step(world, 0.05, {});
  const hit = result.events.find((event) => event.type === "projectile-hit");
  const pass = Boolean(
    separated &&
      hit &&
      hit.frame === result.frame &&
      hit.hpBefore === 2 &&
      hit.hpAfter === 1 &&
      hit.flash === true &&
      hit.hitNumber === 1 &&
      hit.outputs.includes("hp"),
  );
  return {
    name: "a-projectile-vs-target-within-1-frame",
    specRow: 8,
    pass,
    detail: {
      separatedBeforeStep: separated,
      frame: result.frame,
      eventFrame: hit?.frame ?? null,
      hpBefore: hit?.hpBefore ?? null,
      hpAfter: hit?.hpAfter ?? null,
      flash: hit?.flash ?? false,
      hitNumber: hit?.hitNumber ?? null,
      removed: hit?.removed ?? false,
      outputs: hit?.outputs ?? [],
    },
  };
}

function projectileNoTunnel() {
  const world = createWorld();
  world.tuning.gravity = 0;
  addPlayer(world, { x: -800, y: 0 });
  addTarget(world, { id: "comet", x: 400, y: 0, r: 20, hp: 3 });
  addProjectile(world, { id: "shot", x: 0, y: 0, vx: 20000, vy: 0, r: 5 });
  const dt = 0.05;
  const naiveGap = Math.abs(20000 * dt - 400);
  const result = step(world, dt, {});
  const hit = result.events.find((event) => event.type === "projectile-hit");
  const pass = Boolean(naiveGap > 25 && hit && hit.frame === result.frame && result.targets[0].hp === 2);
  return {
    name: "a-fast-projectile-swept-through-target",
    specRow: 8,
    pass,
    detail: {
      naiveEndGap: naiveGap,
      discreteEndWouldMiss: naiveGap > 25,
      frame: result.frame,
      eventFrame: hit?.frame ?? null,
      hpAfter: result.targets[0]?.hp ?? null,
      outputs: hit?.outputs ?? [],
      impactX: hit?.x ?? null,
    },
  };
}

function shieldPlayer() {
  const world = createWorld();
  world.tuning.gravity = 0;
  addPlayer(world, { x: 0, y: 0 });
  addTarget(world, { id: "comet", x: 0, y: 0, r: 22 });
  const result = step(world, 1 / 60, {});
  const hit = result.events.find((event) => event.type === "shield-hit");
  const pass = Boolean(
    hit &&
      hit.victim === "player" &&
      hit.frame === result.frame &&
      result.shield === 4 &&
      Math.abs(result.iframes - 0.8) < 1e-9,
  );
  return {
    name: "b-player-shield-minus-1-and-iframes",
    specRow: 9,
    pass,
    detail: {
      frame: result.frame,
      victim: hit?.victim ?? null,
      shieldBefore: hit?.shieldBefore ?? null,
      shieldAfter: result.shield,
      iframes: result.iframes,
      flash: hit?.flash ?? false,
    },
  };
}

function shieldProtected() {
  const world = createWorld();
  world.tuning.gravity = 0;
  addPlayer(world, { x: -900, y: 0 });
  addProtected(world, { x: 0, y: 0, r: 55, solid: false });
  addTarget(world, { id: "comet", x: 0, y: 0, r: 22 });
  const result = step(world, 1 / 60, {});
  const hit = result.events.find((event) => event.type === "shield-hit");
  const pass = Boolean(
    hit && hit.victim === "protected" && result.shield === 4 && Math.abs(result.iframes - 0.8) < 1e-9,
  );
  return {
    name: "b-protected-object-shield-minus-1-and-iframes",
    specRow: 9,
    pass,
    detail: {
      victim: hit?.victim ?? null,
      shieldAfter: result.shield,
      iframes: result.iframes,
      frame: result.frame,
    },
  };
}

function iframes() {
  const world = createWorld();
  world.tuning.gravity = 0;
  addPlayer(world, { x: 0, y: 0 });
  addTarget(world, { id: "comet", x: 0, y: 0, r: 22 });
  const first = step(world, 1 / 60, {});
  let immuneSteps = 0;
  let shieldHeld = first.shield === 4;
  while (world.iframes > 0.02 && immuneSteps < 200) {
    const before = world.shield;
    const result = step(world, 0.01, {});
    if (result.shield !== before || result.iframes <= 0) shieldHeld = false;
    immuneSteps += 1;
  }
  addTarget(world, { id: "extra", x: 1, y: 0, r: 22 });
  const extra = step(world, 0.01, {});
  const extraBlocked = extra.shield === 4 && extra.events.some((event) => event.type === "shield-blocked");
  while (world.iframes > 0.02 && immuneSteps < 200) {
    step(world, 0.01, {});
    immuneSteps += 1;
  }
  const again = step(world, 0.05, {});
  const pass = Boolean(
    Math.abs(first.iframes - 0.8) < 1e-9 &&
      shieldHeld &&
      immuneSteps >= 70 &&
      extraBlocked &&
      again.shield === 3 &&
      again.iframes > 0.7,
  );
  return {
    name: "b-iframes-block-further-shield-loss",
    specRow: 9,
    pass,
    detail: {
      iframesAfterHit: first.iframes,
      immuneStepsAtLeast: immuneSteps,
      shieldHeldDuringIframes: shieldHeld,
      secondCometBlocked: extraBlocked,
      shieldAfterWindow: again.shield,
      iframesRestarted: again.iframes,
    },
  };
}

function noFloorClip() {
  const world = createWorld();
  addSolid(world, { id: "floor", x: -500, y: 100, w: 1000, h: 8 });
  addPlayer(world, { x: 0, y: 0 });
  world.player.vy = 8000;
  const dt = 0.5;
  const naiveY = 0 + 8000 * dt;
  const result = step(world, dt, {});
  const bottom = result.player.y + result.player.r;
  const pass = naiveY > 108 && bottom <= 100 + 0.05 && bottom >= 100 - 0.05 && result.player.grounded;
  return {
    name: "c-no-clip-through-thin-floor",
    specRow: "2.5 anti-tunnel",
    pass,
    detail: {
      naiveY,
      naiveWouldBeBelowFloor: naiveY > 108,
      resolvedBottom: bottom,
      floorTop: 100,
      grounded: result.player.grounded,
    },
  };
}

function noWallClip() {
  const world = floorWorld(0);
  addSolid(world, { id: "wall", x: 70, y: 280, w: 2, h: 140 });
  world.tuning.moveSpeed = 9000;
  settle(world);
  const result = step(world, 0.05, { right: true });
  const rightEdge = result.player.x + result.player.r;
  const pass = rightEdge <= 70 + 0.05;
  return {
    name: "c-no-clip-through-thin-wall",
    specRow: "2.5 anti-tunnel",
    pass,
    detail: {
      playerRight: rightEdge,
      wallX: 70,
      moveSpeed: 9000,
      dt: 0.05,
    },
  };
}

function landingAndJump() {
  const world = floorWorld(0, 400 - 18 - 160);
  let landedFrame = null;
  for (let i = 0; i < 240; i++) {
    const result = step(world, 1 / 60, {});
    if (result.player.grounded) {
      landedFrame = result.frame;
      break;
    }
  }
  const restY = world.player.y;
  const restBottom = restY + world.player.r;
  const t0 = world.time;
  const x0 = world.player.x;
  const takeoff = step(world, 1 / 60, {
    right: true,
    jump: true,
    fire: true,
    aim: { x: 1, y: 0 },
  });
  let apex = takeoff.player.y;
  let guard = 0;
  while (!world.player.grounded && guard < 300) {
    const result = step(world, 1 / 60, { right: true, fire: true, aim: { x: 1, y: 0 } });
    apex = Math.min(apex, result.player.y);
    guard += 1;
  }
  const elapsed = world.time - t0;
  const dx = world.player.x - x0;
  const expected = world.tuning.moveSpeed * elapsed;
  const horizontalError = Math.abs(dx - expected) / expected;
  const pass = Boolean(
    landedFrame &&
      Math.abs(restBottom - 400) < 0.05 &&
      takeoff.player.grounded === false &&
      takeoff.projectiles.length === 1 &&
      takeoff.player.vx > 0 &&
      world.player.grounded &&
      apex < restY - 40 &&
      Math.abs(world.player.y - restY) < 0.2 &&
      horizontalError < 0.02,
  );
  return {
    name: "d-landing-and-optional-jump",
    specRow: "grounded physics; jump is not C1–C22",
    pass,
    detail: {
      landedFrame,
      restBottom,
      floorTop: 400,
      takeoffGrounded: takeoff.player.grounded,
      shotDuringJump: takeoff.projectiles.length,
      shotVx: takeoff.projectiles[0]?.vx ?? null,
      horizontalVx: takeoff.player.vx,
      apexY: apex,
      restY,
      landedAgain: world.player.grounded,
      horizontalError,
    },
  };
}

function frameRateDisplacement() {
  const fast = measure(1 / 60);
  const slow = measure(1 / 35);
  const longer = Math.max(fast.dx, slow.dx);
  const ratio = Math.abs(fast.dx - slow.dx) / longer;
  return {
    name: "dt-horizontal-displacement-60fps-vs-35fps",
    specRow: "2.9 module property (not the two-video suite)",
    pass: ratio <= 0.1,
    detail: {
      seconds: 2,
      fast,
      slow,
      absDiff: Math.abs(fast.dx - slow.dx),
      ratioOfLonger: ratio,
      limit: 0.1,
    },
  };
}

function measure(dt) {
  const world = floorWorld(0);
  settle(world);
  const x0 = world.player.x;
  const { elapsed } = run(world, 2, dt, { right: true });
  return {
    dt,
    elapsed,
    dx: world.player.x - x0,
    expected: world.tuning.moveSpeed * elapsed,
  };
}

function renderLog(payload) {
  const lines = [
    `[${payload.startedAt}] collision evidence start node=${payload.node}`,
    `[${payload.startedAt}] template ${payload.template.repo} ${payload.template.path} sha=${payload.template.sha}`,
    `[${payload.startedAt}] spec PR #${payload.spec.pr} sha=${payload.spec.sha} rows=${payload.spec.rows.join(",")}`,
  ];
  for (const entry of payload.cases) {
    lines.push(
      `[${entry.at}] ${entry.pass ? "PASS" : "FAIL"} ${entry.name} spec=${entry.specRow} ${JSON.stringify(entry.detail)}`,
    );
  }
  lines.push(`[${payload.finishedAt}] collision evidence ${payload.pass ? "PASS" : "FAIL"}`);
  return `${lines.join("\n")}\n`;
}
