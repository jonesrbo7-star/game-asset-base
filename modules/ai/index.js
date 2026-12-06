/**
 * 熔岩彗星入场与直线步进。
 * 不导入数值、碰撞、关卡、渲染、镜头或音频。
 * 不读写分数、波次、护盾、生命值或应生成数量。
 */

export const ENTRY_POLICY = 'horizontal-sides';

export const ALIGN = Object.freeze({
  lavaCometSpeedPxPerSec: 90,
  lavaCometRadius: 28,
});

/**
 * 呈现用观察距离，不是对齐参数，也不是规格公式。
 * 只给渲染读前摇相位。步进不使用它，因此不会改变速度。
 */
export const CUE_DISTANCE_PX = 180;

/** @type {((record: object) => void) | null} */
let logger = null;

/** @type {() => number} */
let clock = () => Date.now();

/**
 * @param {number} spawnIndex 本波内从 0 开始
 * @returns {'left' | 'right'} 偶数 left，奇数 right
 */
export function chooseEntrySide(spawnIndex) {
  return spawnIndex % 2 === 0 ? 'left' : 'right';
}

/**
 * @typedef {Object} CometMotion
 * @property {number} x
 * @property {number} y
 * @property {number} vx
 * @property {number} vy
 * @property {'left' | 'right'} entrySide
 * @property {number} radius
 * @property {'horizontal-sides'} policy
 */

/**
 * @param {{
 *   playfield: { width: number, height: number },
 *   protectedObject: { x: number, y: number },
 *   spawnIndex: number
 * }} args
 * @returns {CometMotion}
 */
export function planLavaCometEntry(args) {
  const { playfield, protectedObject, spawnIndex } = args;
  const radius = ALIGN.lavaCometRadius;
  const entrySide = chooseEntrySide(spawnIndex);
  const x = entrySide === 'left' ? -radius : playfield.width + radius;
  const y = playfield.height * (2 + (spawnIndex % 4)) / 8;
  const dx = protectedObject.x - x;
  const dy = protectedObject.y - y;
  const len = Math.hypot(dx, dy);
  if (!(len > 0)) {
    throw new RangeError('被保护对象与生成点重合，无法确定入场方向');
  }
  const speed = ALIGN.lavaCometSpeedPxPerSec;
  const vx = (dx / len) * speed;
  const vy = (dy / len) * speed;
  /** @type {CometMotion} */
  const motion = {
    x,
    y,
    vx,
    vy,
    entrySide,
    radius,
    policy: ENTRY_POLICY,
  };
  emit({
    event: 'entry',
    entrySide,
    input: {
      playfield: { width: playfield.width, height: playfield.height },
      protectedObject: { x: protectedObject.x, y: protectedObject.y },
      spawnIndex,
    },
    output: {
      x: motion.x,
      y: motion.y,
      vx: motion.vx,
      vy: motion.vy,
      entrySide: motion.entrySide,
      radius: motion.radius,
      policy: motion.policy,
    },
  });
  return motion;
}

/**
 * 按当前速度积分。不改 vx、vy，不重新瞄准。
 * @param {{ x: number, y: number, vx: number, vy: number, entrySide?: string }} comet
 * @param {{ x: number, y: number }} protectedObject 只写入日志
 * @param {number} dtSec
 * @returns {void}
 */
export function stepLavaComet(comet, protectedObject, dtSec) {
  if (typeof dtSec !== 'number' || !Number.isFinite(dtSec) || dtSec < 0) {
    throw new RangeError('dtSec 必须是大于等于 0 的有限数');
  }
  const before = { x: comet.x, y: comet.y, vx: comet.vx, vy: comet.vy };
  if (dtSec !== 0) {
    comet.x += comet.vx * dtSec;
    comet.y += comet.vy * dtSec;
  }
  const entrySide = comet.entrySide === 'left' || comet.entrySide === 'right'
    ? comet.entrySide
    : null;
  emit({
    event: 'step',
    entrySide,
    input: {
      comet: before,
      protectedObject: { x: protectedObject.x, y: protectedObject.y },
      dtSec,
    },
    output: { x: comet.x, y: comet.y, vx: comet.vx, vy: comet.vy },
  });
}

/**
 * @param {{
 *   x: number,
 *   y: number,
 *   vx: number,
 *   vy: number,
 *   entrySide: string,
 *   radius: number,
 *   policy: string
 * }} motion
 * @param {{ width: number, height: number }} playfield
 * @returns {boolean}
 */
export function isSideEntry(motion, playfield) {
  if (motion.policy !== ENTRY_POLICY) return false;
  if (!(motion.y >= 0 && motion.y <= playfield.height)) return false;
  if (motion.entrySide === 'left') {
    return motion.x + motion.radius <= 0 && motion.vx > 0;
  }
  if (motion.entrySide === 'right') {
    return motion.x - motion.radius >= playfield.width && motion.vx < 0;
  }
  return false;
}

/**
 * 沿已经规划的直线读前摇。不修改彗星，不表示命中或伤害。
 * 相位 0 表示刚进入观察距离，相位 1 表示中心重合。速度保持生成时的值。
 * @param {{ x: number, y: number }} comet
 * @param {{ x: number, y: number }} protectedObject
 * @returns {{ active: boolean, cue: 'lava-charge' | 'none', phase: number, distance: number }}
 */
export function deriveLavaCometCue(comet, protectedObject) {
  const distance = Math.hypot(protectedObject.x - comet.x, protectedObject.y - comet.y);
  const active = distance <= CUE_DISTANCE_PX;
  const phase = active ? 1 - distance / CUE_DISTANCE_PX : 0;
  return {
    active,
    cue: active ? 'lava-charge' : 'none',
    phase,
    distance,
  };
}

/**
 * @param {((record: object) => void) | null} listener
 * @returns {void}
 */
export function setAiLogger(listener) {
  logger = typeof listener === 'function' ? listener : null;
}

/** @returns {void} */
export function clearAiLogger() {
  logger = null;
}

/**
 * @param {() => number} clockMs
 * @returns {void}
 */
export function setClock(clockMs) {
  if (typeof clockMs !== 'function') {
    throw new TypeError('clockMs 必须是函数');
  }
  clock = clockMs;
}

/**
 * @param {{
 *   event: 'entry' | 'step',
 *   entrySide: 'left' | 'right' | null,
 *   input: Record<string, unknown>,
 *   output: Record<string, unknown>
 * }} fields
 */
function emit(fields) {
  if (!logger) return;
  logger({
    timestampMs: clock(),
    module: 'ai',
    event: fields.event,
    policy: ENTRY_POLICY,
    entrySide: fields.entrySide,
    input: fields.input,
    output: fields.output,
  });
}
