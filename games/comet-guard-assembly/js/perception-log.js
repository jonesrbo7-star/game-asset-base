/**
 * Assembly perception hook for player-behavior JSONL.
 * Observes level events. Does not change the run, the score, or the frame rules.
 * Browser: in-memory buffer and a .jsonl download. Node: async append under logs/sessions/.
 */

import { getHudState } from '../../../modules/levels/index.js';
import {
  ASSEMBLY_LOG_DIR,
  buildRecord,
  toJsonl,
} from '../../../perception/player-behavior.js';

const MAX_OPERATION_TOKENS = 200;

function newSessionId() {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj != null && typeof cryptoObj.randomUUID === 'function') return cryptoObj.randomUUID();
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function defer(fn) {
  if (typeof setImmediate === 'function') setImmediate(fn);
  else setTimeout(fn, 0);
}

function safeSessionFile(sessionId) {
  const cleaned = String(sessionId).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  return `${cleaned || 'session'}.jsonl`;
}

export async function defaultAssemblyLogDir() {
  const { fileURLToPath } = await import('node:url');
  return fileURLToPath(new URL('../logs/', import.meta.url));
}

function createFileSink(logDir) {
  let resolved = logDir ?? null;
  return async (sessionId, line) => {
    const fs = await import('node:fs/promises');
    const path = await import('node:path');
    if (resolved == null) resolved = await defaultAssemblyLogDir();
    const dir = path.join(resolved, 'sessions');
    await fs.mkdir(dir, { recursive: true });
    await fs.appendFile(path.join(dir, safeSessionFile(sessionId)), `${line}\n`, 'utf8');
  };
}

/**
 * @param {{
 *   getWorld?: () => { run: object },
 *   now?: () => number,
 *   mode?: 'browser' | 'node',
 *   sink?: ((sessionId: string, line: string) => Promise<void> | void) | null,
 *   logDir?: string | null,
 * }} [options]
 */
export function createPerceptionLog(options = {}) {
  const getWorld = typeof options.getWorld === 'function' ? options.getWorld : () => null;
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const mode = options.mode === 'node' ? 'node' : 'browser';
  const sink = mode === 'node'
    ? (options.sink ?? createFileSink(options.logDir ?? null))
    : null;

  /** @type {object[]} */
  const records = [];
  /** @type {string[]} */
  let operations = [];
  let sessionId = newSessionId();
  let sessionStartedAt = new Date(now()).toISOString();
  let sessionResult = null;
  let sessionChurn = null;
  let pauseCause = null;
  let restartPoint = null;
  let dropped = 0;
  let chain = Promise.resolve();

  function readWorld() {
    try {
      const world = getWorld();
      if (world == null || world.run == null) return null;
      const hud = getHudState(world.run);
      return {
        phase: world.run.phase,
        wave: hud.wave,
        score: hud.score,
        shield: hud.shield,
        weaponId: world.run.weaponId,
      };
    } catch {
      return null;
    }
  }

  function openSession() {
    sessionId = newSessionId();
    sessionStartedAt = new Date(now()).toISOString();
    operations = [];
    sessionResult = null;
    sessionChurn = null;
  }

  function pushToken(token) {
    operations.push(token);
    if (operations.length > MAX_OPERATION_TOKENS) {
      operations.splice(0, operations.length - MAX_OPERATION_TOKENS);
    }
  }

  function enqueueWrite(record) {
    if (sink == null) return;
    const session = record.session.sessionId;
    const line = JSON.stringify(record);
    chain = chain.then(() => new Promise((resolve) => {
      defer(() => {
        Promise.resolve()
          .then(() => sink(session, line))
          .then(resolve, resolve);
      });
    })).catch(() => {});
  }

  function commit(fields) {
    try {
      pushToken(fields.eventType);
      const record = buildRecord({
        nowMs: now(),
        eventType: fields.eventType,
        wave: fields.wave,
        score: fields.score,
        operationSequence: operations,
        result: fields.result,
        churnPoint: fields.churnPoint,
        session: { sessionId, startedAt: sessionStartedAt },
        context: fields.context,
      });
      records.push(record);
      enqueueWrite(record);
    } catch {
      dropped += 1;
    }
  }

  function contextFrom(snap, extra = {}) {
    return {
      phase: extra.phase ?? snap?.phase ?? null,
      shield: extra.shield ?? snap?.shield ?? null,
      weaponId: extra.weaponId ?? snap?.weaponId ?? null,
      pauseCause: extra.pauseCause ?? null,
      weaponFrom: extra.weaponFrom ?? null,
      weaponTo: extra.weaponTo ?? null,
    };
  }

  function routeStart() {
    const snap = readWorld();
    if (snap == null || !Number.isInteger(snap.wave) || !Number.isInteger(snap.score)) {
      dropped += 1;
      return;
    }
    commit({
      eventType: 'wave-start',
      wave: snap.wave,
      score: snap.score,
      result: null,
      churnPoint: null,
      context: contextFrom(snap),
    });
  }

  function routePause(record) {
    const output = record.output ?? {};
    const snap = readWorld();
    const wave = Number.isInteger(output.wave) ? output.wave : snap?.wave;
    const score = Number.isInteger(output.score) ? output.score : snap?.score;
    if (!Number.isInteger(wave) || !Number.isInteger(score)) {
      dropped += 1;
      return;
    }
    const cause = pauseCause === 'focus' || pauseCause === 'user' ? pauseCause : null;
    pauseCause = null;
    commit({
      eventType: 'pause',
      wave,
      score,
      result: sessionResult,
      churnPoint: sessionChurn,
      context: contextFrom(snap, {
        phase: output.phase ?? 'paused',
        shield: Number.isInteger(output.shield) ? output.shield : snap?.shield,
        pauseCause: cause,
      }),
    });
  }

  function routeWeapon(record) {
    const snap = readWorld();
    if (snap == null) {
      dropped += 1;
      return;
    }
    const weaponTo = typeof record.output?.weaponId === 'string' ? record.output.weaponId : snap.weaponId;
    const weaponFrom = typeof record.input?.from === 'string' ? record.input.from : null;
    commit({
      eventType: 'weapon-switch',
      wave: snap.wave,
      score: snap.score,
      result: sessionResult,
      churnPoint: sessionChurn,
      context: contextFrom(snap, { weaponId: weaponTo, weaponFrom, weaponTo }),
    });
  }

  function routeAdvance(record) {
    const fromWave = record.input?.fromWave;
    const outcome = record.output ?? {};
    if (!Number.isInteger(fromWave) || !Number.isInteger(outcome.wave) || !Number.isInteger(outcome.score)) {
      dropped += 1;
      return;
    }
    const snap = readWorld();
    const context = contextFrom(snap, {
      phase: outcome.phase ?? 'wave',
      shield: Number.isInteger(outcome.shield) ? outcome.shield : snap?.shield,
    });
    commit({
      eventType: 'wave-end',
      wave: fromWave,
      score: outcome.score,
      result: null,
      churnPoint: null,
      context,
    });
    commit({
      eventType: 'wave-start',
      wave: outcome.wave,
      score: outcome.score,
      result: null,
      churnPoint: null,
      context,
    });
  }

  function routeTerminal(record, eventType, result) {
    const outcome = record.output ?? {};
    if (!Number.isInteger(outcome.wave) || !Number.isInteger(outcome.score)) {
      dropped += 1;
      return;
    }
    const snap = readWorld();
    const context = contextFrom(snap, {
      phase: outcome.phase ?? (eventType === 'death' ? 'defeat' : 'victory'),
      shield: Number.isInteger(outcome.shield) ? outcome.shield : snap?.shield,
    });
    const churnPoint = eventType === 'death'
      ? { kind: 'defeat', wave: outcome.wave, score: outcome.score, phase: 'defeat' }
      : null;
    commit({
      eventType: 'wave-end',
      wave: outcome.wave,
      score: outcome.score,
      result: null,
      churnPoint: null,
      context,
    });
    commit({
      eventType,
      wave: outcome.wave,
      score: outcome.score,
      result,
      churnPoint,
      context,
    });
    sessionResult = result;
    sessionChurn = churnPoint;
  }

  function routeRestart(record) {
    const before = restartPoint ?? readWorld();
    restartPoint = null;
    const output = record.output ?? {};
    const wave = before != null && Number.isInteger(before.wave) ? before.wave : output.wave;
    const score = before != null && Number.isInteger(before.score) ? before.score : output.score;
    const phase = before?.phase ?? output.phase ?? 'wave';
    if (!Number.isInteger(wave) || !Number.isInteger(score)) {
      dropped += 1;
      return;
    }
    let result = null;
    let churnPoint = null;
    if (phase === 'victory' || sessionResult === 'win') {
      result = 'win';
      churnPoint = null;
    } else if (phase === 'defeat' || sessionResult === 'loss') {
      result = 'loss';
      churnPoint = sessionChurn ?? { kind: 'defeat', wave, score, phase: 'defeat' };
    } else {
      result = null;
      churnPoint = { kind: 'restart', wave, score, phase };
    }
    commit({
      eventType: 'restart',
      wave,
      score,
      result,
      churnPoint,
      context: contextFrom(before, { phase, shield: before?.shield ?? null, weaponId: before?.weaponId ?? null }),
    });
    openSession();
    const after = readWorld();
    const nextWave = after != null && Number.isInteger(after.wave) ? after.wave : 1;
    const nextScore = after != null && Number.isInteger(after.score) ? after.score : 0;
    commit({
      eventType: 'wave-start',
      wave: nextWave,
      score: nextScore,
      result: null,
      churnPoint: null,
      context: contextFrom(after),
    });
  }

  function ingest(record) {
    try {
      if (record == null || typeof record !== 'object') return;
      switch (record.event) {
        case 'phase': {
          const action = record.input?.action;
          if (action === 'start') routeStart();
          else if (action === 'pause') routePause(record);
          else if (action === 'resume') {
            pauseCause = null;
            pushToken('resume');
          }
          break;
        }
        case 'restart':
          routeRestart(record);
          break;
        case 'weapon-switch':
          routeWeapon(record);
          break;
        case 'wave-advance':
          routeAdvance(record);
          break;
        case 'defeat':
          routeTerminal(record, 'death', 'loss');
          break;
        case 'victory':
          routeTerminal(record, 'victory', 'win');
          break;
        default:
          break;
      }
    } catch {
      dropped += 1;
    }
  }

  return {
    ingest,
    noteOperation(token) {
      try {
        const text = String(token ?? '').trim();
        if (text.length < 1 || text.length > 64) return;
        pushToken(text);
      } catch {
        dropped += 1;
      }
    },
    notePauseCause(cause) {
      pauseCause = cause === 'focus' ? 'focus' : 'user';
    },
    noteRestartPoint() {
      restartPoint = readWorld();
    },
    records() {
      return records.slice();
    },
    recordCount() {
      return records.length;
    },
    droppedCount() {
      return dropped;
    },
    toJsonl() {
      return toJsonl(records);
    },
    flush() {
      return chain;
    },
    download(filename = 'comet-guard-player-behavior.jsonl') {
      if (typeof document === 'undefined') return false;
      const blob = new Blob([toJsonl(records)], { type: 'application/x-ndjson' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      return true;
    },
    statusText() {
      const where = mode === 'browser'
        ? '内存缓冲，可导出 .jsonl，不上传'
        : `${ASSEMBLY_LOG_DIR}/sessions/`;
      return `行为日志 ${records.length} 条 · ${where}`;
    },
  };
}
