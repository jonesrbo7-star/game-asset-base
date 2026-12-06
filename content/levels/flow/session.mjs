/**
 * 开始、暂停、继续、失焦、胜利、失败和重新开始。
 * 本模块推进流程时钟和波次，不结算碰撞，不读取伤害、生命、护盾点数或分数。
 * 护盾是否归零、护盾是否仍满足胜利条件、本波是否清场，都由调用方的查询回答。
 */

import { validateContent } from './validate.mjs';

export const Phase = Object.freeze({
  TITLE: 'title',
  PLAYING: 'playing',
  PAUSED: 'paused',
  UNFOCUSED: 'unfocused',
  VICTORY: 'victory',
  DEFEAT: 'defeat',
});

function clone(value) {
  if (value === null || value === undefined) return value;
  return structuredClone(value);
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const key of Object.keys(value)) deepFreeze(value[key]);
  return value;
}

function reject(code, message) {
  return { ok: false, code, message };
}

export function createSession(content, hooks = {}) {
  if (!hooks || typeof hooks !== 'object') throw new Error('流程回调必须是对象。');
  let stored;
  try {
    stored = structuredClone(content);
  } catch {
    throw new Error('关卡内容无法结构化克隆。');
  }
  const checked = validateContent(stored);
  if (!checked.ok) throw new Error(checked.errors.join('\n'));
  deepFreeze(stored);

  let phase = Phase.TITLE;
  let waveNumber = null;
  let runClock = 0;
  let waveClock = 0;
  let clockRunning = false;
  let pauseReason = null;
  let focused = true;
  let outcome = null;
  let held = null;
  const log = [];

  const playerAnchorId = stored.arena.anchors.playerStart.id;

  function writeLog(type, extra = {}) {
    log.push({ runClock, waveNumber, type, ...extra });
  }

  function call(name, payload) {
    const hook = hooks[name];
    if (typeof hook === 'function') hook(payload);
  }

  function waveAt(number) {
    return stored.waves[number - 1];
  }

  function enterFresh(reason) {
    phase = Phase.PLAYING;
    waveNumber = 1;
    runClock = 0;
    waveClock = 0;
    clockRunning = true;
    pauseReason = null;
    outcome = null;
    held = null;
    writeLog(reason, { playerAnchorId });
    const payload = { waveNumber: 1, playerAnchorId };
    if (reason === 'start') call('onStart', payload);
    else call('onRestart', payload);
    call('onEnterWave', { wave: clone(waveAt(1)), reason, waveNumber: 1 });
    return { ok: true, phase, waveNumber, playerAnchorId, restored: false };
  }

  function keep(snapshot) {
    if (snapshot === undefined) {
      return reject('bad-snapshot', '暂停或失焦必须传入可克隆的局面快照，没有额外数据时传 null。');
    }
    try {
      held = structuredClone(snapshot);
    } catch {
      return reject('bad-snapshot', '局面快照无法结构化克隆。请只放入纯数据，流程时钟未冻结。');
    }
    return { ok: true };
  }

  function freezePlaying(reason) {
    phase = reason === 'user' ? Phase.PAUSED : Phase.UNFOCUSED;
    pauseReason = reason;
    clockRunning = false;
    focused = reason === 'blur' ? false : focused;
    writeLog('pause', { reason });
    call('onPause', { reason, world: clone(held) });
    return { ok: true, phase };
  }

  function start() {
    if (phase !== Phase.TITLE) return reject('bad-phase', '只有开始界面可以开始。');
    return enterFresh('start');
  }

  function restart() {
    const allowed = [Phase.PLAYING, Phase.PAUSED, Phase.UNFOCUSED, Phase.VICTORY, Phase.DEFEAT];
    if (!allowed.includes(phase)) return reject('use-start', '开始界面请使用开始，而不是重新开始。');
    return enterFresh('restart');
  }

  function pause(snapshot) {
    if (phase !== Phase.PLAYING) return reject('bad-phase', '只有进行中可以暂停。');
    const saved = keep(snapshot);
    if (!saved.ok) return saved;
    return freezePlaying('user');
  }

  function notifyBlur(snapshot) {
    if (phase !== Phase.PLAYING) {
      focused = false;
      writeLog('blur', { applied: false });
      return { ok: true, phase, unchanged: true };
    }
    const saved = keep(snapshot);
    if (!saved.ok) return saved;
    writeLog('blur', { applied: true });
    return freezePlaying('blur');
  }

  function notifyFocus() {
    focused = true;
    writeLog('focus', { resumed: false });
    return { ok: true, phase, resumed: false };
  }

  function resume() {
    if (phase !== Phase.PAUSED && phase !== Phase.UNFOCUSED) return reject('bad-phase', '只有暂停或失焦可以继续。');
    const from = phase;
    const world = clone(held);
    held = null;
    phase = Phase.PLAYING;
    pauseReason = null;
    clockRunning = true;
    focused = true;
    writeLog('resume', { from });
    call('onResume', { from, world: clone(world) });
    return { ok: true, phase, from, world };
  }

  function readQueries(queries) {
    if (!queries || typeof queries.isWaveResolved !== 'function' || typeof queries.isShieldDepleted !== 'function' || typeof queries.isShieldIntact !== 'function') {
      return reject('bad-queries', '缺少波次清场或护盾状态查询。本包不计算这些数值。');
    }
    let depleted;
    let intact;
    let resolved;
    let scoreText = '';
    try {
      depleted = queries.isShieldDepleted();
      intact = queries.isShieldIntact();
      resolved = queries.isWaveResolved(waveNumber);
      if (typeof queries.readScoreText === 'function') scoreText = queries.readScoreText();
    } catch {
      return reject('bad-queries', '胜负查询抛出错误，流程时钟未推进。');
    }
    if (typeof depleted !== 'boolean' || typeof intact !== 'boolean' || typeof resolved !== 'boolean') {
      return reject('bad-queries', '护盾与清场查询必须返回布尔值。');
    }
    if (typeof scoreText !== 'string') return reject('bad-queries', '分数文本必须是字符串。本包不计算分数。');
    return { ok: true, depleted, intact, resolved, scoreText };
  }

  function finish(kind, scoreText) {
    clockRunning = false;
    phase = kind === 'victory' ? Phase.VICTORY : Phase.DEFEAT;
    outcome = { kind, waveNumber, scoreText, scoreTextMissing: scoreText === '' };
    writeLog(kind, { scoreTextMissing: outcome.scoreTextMissing });
    const payload = { ...outcome };
    if (kind === 'victory') call('onVictory', payload);
    else call('onDefeat', payload);
    return { ok: true, advanced: false, phase, waveNumber, runClock, waveClock, outcome: payload };
  }

  function clearWave(number) {
    writeLog('clear-wave');
    call('onWaveCleared', { waveNumber: number });
  }

  function tick(dt, queries) {
    if (phase !== Phase.PLAYING) {
      return { ok: true, advanced: false, phase, waveNumber, runClock, waveClock };
    }
    if (typeof dt !== 'number' || !Number.isFinite(dt) || dt < 0) {
      return reject('bad-dt', '进行中的时间增量必须是非负有限数。流程时钟未推进。');
    }
    const read = readQueries(queries);
    if (!read.ok) return read;

    runClock += dt;
    waveClock += dt;

    // 查询描述的是调用 tick 之前已经结算的局面。两个护盾查询矛盾时，归零优先，进入失败。
    if (read.depleted) return finish('defeat', read.scoreText);
    if (!read.resolved) {
      return { ok: true, advanced: false, phase, waveNumber, runClock, waveClock };
    }
    if (waveNumber === stored.finalWaveNumber) {
      if (!read.intact) {
        return { ok: true, advanced: false, hold: 'shield-not-intact', phase, waveNumber, runClock, waveClock };
      }
      clearWave(waveNumber);
      return finish('victory', read.scoreText);
    }
    const from = waveNumber;
    clearWave(from);
    waveNumber = from + 1;
    waveClock = 0;
    writeLog('enter-wave', { reason: 'advance' });
    call('onEnterWave', { wave: clone(waveAt(waveNumber)), reason: 'advance', waveNumber });
    return { ok: true, advanced: true, from, to: waveNumber, phase, runClock, waveClock };
  }

  function getLog() {
    return log.map((entry) => ({ ...entry }));
  }

  function getState() {
    return {
      phase,
      waveNumber,
      runClock,
      waveClock,
      clockRunning,
      pauseReason,
      focused,
      outcome: outcome ? { ...outcome } : null,
      heldWorld: held === null ? null : clone(held),
      playerAnchorId,
      finalWaveNumber: stored.finalWaveNumber,
      log: getLog(),
    };
  }

  function getPresentation() {
    const wave = waveNumber ? waveAt(waveNumber) : null;
    if (phase === Phase.TITLE) return clone({ phase, modal: true, ...stored.copy.titleScreen });
    if (phase === Phase.PAUSED) return clone({ phase, modal: true, waveNumber, ...stored.copy.paused });
    if (phase === Phase.UNFOCUSED) return clone({ phase, modal: true, waveNumber, ...stored.copy.unfocused });
    if (phase === Phase.VICTORY || phase === Phase.DEFEAT) {
      const screen = phase === Phase.VICTORY ? stored.copy.victory : stored.copy.defeat;
      return clone({ phase, modal: true, ...screen, waveNumber: outcome.waveNumber, scoreText: outcome.scoreText });
    }
    return { phase, modal: false, waveNumber, waveTitle: wave.title };
  }

  function getWave() {
    return waveNumber ? clone(waveAt(waveNumber)) : null;
  }

  function getArena() {
    return clone(stored.arena);
  }

  function getClocks() {
    return { runClock, waveClock, running: clockRunning };
  }

  return {
    start,
    restart,
    pause,
    resume,
    notifyBlur,
    notifyFocus,
    tick,
    getState,
    getPresentation,
    getWave,
    getArena,
    getClocks,
    getLog,
  };
}
