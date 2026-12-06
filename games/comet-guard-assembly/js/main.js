/**
 * Page loop: input, fixed camera, render, synthesized audio.
 * Simulation lives in sim.js and calls only the official modules.
 */

import { setLevelsLogger } from '../../../modules/levels/index.js';
import { setNumbersLogger } from '../../../modules/numbers/index.js';
import { createAudio } from './audio.js';
import { clientToLogical, layoutViewport } from './camera.js';
import { createEvidenceLog } from './evidence-log.js';
import { createInput } from './input.js';
import { createPerceptionLog } from './perception-log.js';
import { render } from './render.js';
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  createWorld,
  pauseRun,
  restartRun,
  resumeRun,
  startRun,
  stepWorld,
  toggleWeapon,
} from './sim.js';

const canvas = document.querySelector('#view');
const stage = document.querySelector('#stage');
const dock = document.querySelector('#dock');
const ctx = canvas.getContext('2d', { alpha: false });
if (!ctx) throw new Error('Canvas 2D 不可用');
ctx.imageSmoothingEnabled = true;

const world = createWorld();
const audio = createAudio();
const input = createInput(canvas);
const frameIntervalsMs = [];
const inputFeedbackMs = [];
const evidence = createEvidenceLog();
const perception = createPerceptionLog({ mode: 'browser', getWorld: () => world });
setLevelsLogger((record) => perception.ingest(record));
let lastTs = performance.now();
let pauseCause = null;
/** @type {{ t: number, kind: string } | null} */
let pendingFeedback = null;

setNumbersLogger((record) => {
  if (record.event === 'fire-commit') audio.playFire(world.run.weaponId);
});

const ui = {
  start: document.querySelector('#overlay-start'),
  pause: document.querySelector('#overlay-pause'),
  end: document.querySelector('#overlay-end'),
  pauseTitle: document.querySelector('#pause-title'),
  pauseBody: document.querySelector('#pause-body'),
  endTitle: document.querySelector('#end-title'),
  endBody: document.querySelector('#end-body'),
  endStats: document.querySelector('#end-stats'),
  pauseBtn: document.querySelector('#btn-pause'),
  weaponBtn: document.querySelector('#btn-weapon'),
  restartBtn: document.querySelector('#btn-restart'),
  soundBtn: document.querySelector('#btn-sound'),
  muteBtn: document.querySelector('#btn-mute'),
  volume: document.querySelector('#volume'),
  fullscreenBtn: document.querySelector('#btn-fullscreen'),
  fault: document.querySelector('#fault'),
  evidenceToggle: document.querySelector('#btn-evidence-toggle'),
  evidenceStatus: document.querySelector('#evidence-status'),
  evidenceVersion: document.querySelector('#evidence-version'),
  perceptionExport: document.querySelector('#btn-perception-export'),
  perceptionStatus: document.querySelector('#perception-status'),
};

function markClock() {
  lastTs = performance.now();
}

function layout() {
  const dockHeight = dock.getBoundingClientRect().height;
  const box = layoutViewport(window.innerWidth, window.innerHeight, dockHeight);
  canvas.style.width = `${box.cssWidth}px`;
  canvas.style.height = `${box.cssHeight}px`;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const bufferW = Math.round(LOGICAL_WIDTH * dpr);
  const bufferH = Math.round(LOGICAL_HEIGHT * dpr);
  if (canvas.width !== bufferW || canvas.height !== bufferH) {
    canvas.width = bufferW;
    canvas.height = bufferH;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingEnabled = true;
  world.camera = { x: box.cameraX, y: box.cameraY, scale: box.scale };
}

function pointFrom(event) {
  input.setPointer(clientToLogical(event, canvas), performance.now());
}

async function unlockFromGesture() {
  try {
    await audio.unlock();
  } catch (error) {
    console.warn(error);
  }
  syncChrome();
}

function begin() {
  if (world.run.phase !== 'start') return;
  perception.noteOperation('confirm');
  startRun(world);
  pauseCause = null;
  audio.restore();
  markClock();
  syncChrome();
}

function doRestart() {
  if (world.run.phase === 'start') return;
  perception.noteRestartPoint();
  restartRun(world);
  pauseCause = null;
  audio.restore();
  markClock();
  syncChrome();
}

function doPauseToggle() {
  if (world.run.phase === 'wave') {
    perception.notePauseCause('user');
    pauseRun(world);
    pauseCause = 'user';
    audio.suppress();
    markClock();
    syncChrome();
    return;
  }
  if (world.run.phase === 'paused') {
    resumeRun(world);
    pauseCause = null;
    audio.restore();
    markClock();
    syncChrome();
  }
}

function onHidden() {
  if (world.run.phase !== 'wave') return;
  perception.notePauseCause('focus');
  pauseRun(world);
  pauseCause = 'focus';
  audio.suppress();
  markClock();
}

function onShown() {
  if (document.hidden) return;
  if (pauseCause !== 'focus' || world.run.phase !== 'paused') return;
  resumeRun(world);
  pauseCause = null;
  audio.restore();
  markClock();
}

function rememberFeedback(edges, snapshot) {
  for (const edge of edges) {
    if ((edge.name === 'move' || edge.name === 'fire') && !pendingFeedback) {
      pendingFeedback = { t: edge.t, kind: edge.name };
    }
  }
  if (snapshot.spaceDown && !pendingFeedback) {
    pendingFeedback = { t: performance.now(), kind: 'fire' };
  }
}

function settleFeedback(step) {
  if (!pendingFeedback) return;
  const moved = world.trace.some((entry) => entry.kind === 'move-visible' && entry.t >= pendingFeedback.t);
  const fired = step.fired > 0 || world.trace.some((entry) => entry.kind === 'fire-visible' && entry.t >= pendingFeedback.t);
  const matched = (pendingFeedback.kind === 'move' && moved) || (pendingFeedback.kind === 'fire' && fired);
  if (!matched) return;
  inputFeedbackMs.push(performance.now() - pendingFeedback.t);
  if (inputFeedbackMs.length > 120) inputFeedbackMs.shift();
  pendingFeedback = null;
}

function syncChrome() {
  const phase = world.run.phase;
  ui.start.hidden = phase !== 'start';
  ui.pause.hidden = phase !== 'paused';
  ui.end.hidden = phase !== 'victory' && phase !== 'defeat';
  if (phase === 'paused') {
    const focusLoss = pauseCause === 'focus';
    ui.pauseTitle.textContent = focusLoss ? '已离开' : '暂停';
    ui.pauseBody.textContent = focusLoss
      ? '窗口失去焦点，进度和计时已冻结。回到游戏后会继续。若仍停在这里，按继续。'
      : '暂停期间不结算新的伤害、不推进波次、不改分数。射击冷却、生成和无敌计时都冻结。';
  }
  if (phase === 'victory' || phase === 'defeat') {
    ui.endTitle.textContent = phase === 'victory' ? '轨道守住了' : '轨道静默了';
    ui.endBody.textContent = phase === 'victory'
      ? '第 10 波的来袭目标已经全部清除，护盾仍在。'
      : '护盾已归零。';
    ui.endStats.textContent = `第 ${world.outcome.wave} 波 · 分数 ${world.outcome.score}`;
  }
  ui.pauseBtn.textContent = phase === 'paused' ? '继续' : '暂停';
  ui.pauseBtn.disabled = phase === 'start' || phase === 'victory' || phase === 'defeat';
  ui.weaponBtn.disabled = phase !== 'wave' && phase !== 'paused';
  ui.weaponBtn.textContent = world.hud.weaponId === 'secondary' ? '主炮' : '副武器';
  ui.restartBtn.disabled = phase === 'start';
  ui.soundBtn.textContent = audio.unlocked ? '声音已开启' : '开启声音';
  ui.muteBtn.textContent = audio.muted ? '取消静音' : '静音';
  ui.fullscreenBtn.textContent = document.fullscreenElement ? '退出全屏' : '全屏';
  ui.evidenceToggle.textContent = evidence.isRecording() ? '停止记录' : '开始记录';
  ui.evidenceStatus.textContent = evidence.statusText();
  ui.perceptionExport.disabled = perception.recordCount() === 0;
  ui.perceptionStatus.textContent = perception.statusText();
  audio.sync(phase);
}

function applyEdges(edges) {
  for (const edge of edges) {
    if (edge.name === 'confirm' && world.run.phase === 'start') begin();
    if (edge.name === 'pause') doPauseToggle();
    if (edge.name === 'restart') doRestart();
    if (edge.name === 'weapon') toggleWeapon(world);
  }
}

function frame(now) {
  const raw = (now - lastTs) / 1000;
  lastTs = now;
  if (frameIntervalsMs.length === 600) frameIntervalsMs.shift();
  if (raw > 0) frameIntervalsMs.push(raw * 1000);
  evidence.noteFrame(now);

  const snapshot = input.snapshot();
  rememberFeedback(snapshot.edges, snapshot);
  applyEdges(snapshot.edges);
  let step = { fired: 0, simulatedSec: 0 };
  if (world.run.phase === 'wave') {
    const dt = Number.isFinite(raw) && raw > 0 ? raw : 0;
    step = stepWorld(world, dt, snapshot, {
      onProjectileHit(event) {
        audio.playHit(event.reason === 'destroyed');
      },
      onShieldHit() {
        audio.playShield();
      },
    });
  }
  settleFeedback(step);
  render(ctx, world);
  syncChrome();
  requestAnimationFrame(frame);
}

window.addEventListener('keydown', () => { unlockFromGesture(); });
canvas.addEventListener('pointermove', pointFrom);
canvas.addEventListener('pointerdown', (event) => {
  pointFrom(event);
  unlockFromGesture();
});
ui.volume.addEventListener('input', () => {
  audio.setVolume(Number(ui.volume.value));
  unlockFromGesture();
});
ui.muteBtn.addEventListener('click', () => {
  audio.setMuted(!audio.muted);
  unlockFromGesture();
});
ui.soundBtn.addEventListener('click', () => unlockFromGesture());
ui.fullscreenBtn.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (error) {
    console.warn(error);
  }
});
document.querySelector('#btn-start').addEventListener('click', () => {
  unlockFromGesture();
  begin();
});
document.querySelector('#btn-resume').addEventListener('click', () => doPauseToggle());
document.querySelector('#btn-restart-pause').addEventListener('click', () => {
  unlockFromGesture();
  doRestart();
});
document.querySelector('#btn-restart-end').addEventListener('click', () => {
  unlockFromGesture();
  doRestart();
});
ui.pauseBtn.addEventListener('click', () => doPauseToggle());
ui.weaponBtn.addEventListener('click', () => {
  toggleWeapon(world);
  syncChrome();
});
ui.restartBtn.addEventListener('click', () => {
  unlockFromGesture();
  doRestart();
});
ui.evidenceToggle.addEventListener('click', () => {
  evidence.toggle();
  syncChrome();
});
ui.perceptionExport.addEventListener('click', () => {
  perception.download();
});
document.querySelector('#btn-evidence-fps').addEventListener('click', () => evidence.downloadFps());
document.querySelector('#btn-evidence-mem').addEventListener('click', () => evidence.downloadMemory());
ui.evidenceVersion.addEventListener('input', () => {
  evidence.setUserTypedVersion(ui.evidenceVersion.value);
  ui.evidenceStatus.textContent = evidence.statusText();
});

window.addEventListener('resize', layout);
document.addEventListener('fullscreenchange', () => {
  layout();
  syncChrome();
});
window.addEventListener('blur', onHidden);
window.addEventListener('focus', onShown);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) onHidden();
  else onShown();
});
window.addEventListener('error', (event) => {
  ui.fault.hidden = false;
  ui.fault.textContent = event.message || '运行错误';
});

window.__cometGuard = {
  world,
  frameIntervalsMs,
  inputFeedbackMs,
  evidence,
  perception,
  getHud: () => world.hud,
  getPhase: () => world.run.phase,
};

layout();
syncChrome();
requestAnimationFrame(frame);
