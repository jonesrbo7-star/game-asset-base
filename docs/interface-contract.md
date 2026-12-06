# 子模块交件接口契约

本文件是数值、碰撞、AI、关卡四个子 bot 的正式交件契约，供调度官转交各子 bot 遵守，并供总装 Bot 做交件符合性检查。它不是玩法规格的修改，也不代替验收官对规格表的判定。

## 1. 依据与地位

| 项 | 值 |
| --- | --- |
| 规格仓库 | `jonesrbo7-star/game-asset-base` |
| 规格 PR | [#2](https://github.com/jonesrbo7-star/game-asset-base/pull/2)（本契约撰写时该 PR 仍可能未合入 `main`） |
| 规格 commit | `c46e04299fd3e7a94dccaaffc4dea9e752568894` |
| 规格路径 | `specs/spec.md` |
| 派生基线 | `https://github.com/jonesrbo7-star/opengame` 的 `templates/games/comet-guard` |
| 派生冻结 SHA | `ea55c73cc96c466b317fcfa50458babc8d68f9dd` |
| 运行形态 | 可运行的 2D 横版射击网页游戏。画布为 HTML5 Canvas 2D，音频为 Web Audio。二者只属于总装 |
| 模块格式 | ES module，具名导出，JavaScript。入口文件扩展名为 `.js` |

下列条文分三层，冲突时按这个顺序取舍：

1. 上述 commit 上的 `specs/spec.md` 原文。
2. 本契约里标为「规格写死」的转录与查询接口。转录若与规格原文不一致，以规格原文为准。交件若与规格原文冲突，按第 13 节拒绝。
3. 本契约里标为「对齐参数」的常数。它们只为了四份交件能够拼装。它们不是规格第 2.7 节的公式，不得写进会冒充规格公式的位置，也不得用来改写写死公式。

总装 Bot 负责渲染、镜头、音频同步、输入采集、整体架构与主循环集成。总装不得改四个子系统的核心逻辑和写死公式，不得在缺件时私下补规则，不得自行判定规格表通过。四个交件不齐，总装不得开始合并。

本契约只规定交件接口。它不交付玩法实现，不创建 `modules/` 目录，也不修改 `specs/spec.md`。

## 2. 交件根目录

目录名不得改。

| 子 bot | 根目录 | 入口 |
| --- | --- | --- |
| 数值 Bot | `modules/numbers/` | `modules/numbers/index.js` |
| 碰撞 Bot | `modules/collision/` | `modules/collision/index.js` |
| AI Bot | `modules/ai/` | `modules/ai/index.js` |
| 关卡 Bot | `modules/levels/` | `modules/levels/index.js` |

总装代码不属于这四个目录。子模块不得依赖渲染、镜头或音频。

## 3. 规格写死公式

本节转录自规格第 2.7 节，供查询接口实现。实现必须能通过导出函数查出这些结果，不得只写在渲染代码里。

初始状态，每次开始或重新开始：

- 分数 = 0
- 波次 = 1
- 护盾 = 5
- 护盾最大值为 5

第 `W` 波应生成的来袭目标数量：

- `W = 1` 时为 7
- `W ≥ 2` 时为 `5 + W × 2`

对一切整数 `W ≥ 1`，`5 + W × 2` 与上面两条的数值相同（`W = 1` 时也是 7）。实现可以写成统一式，但查询结果必须与两条原文一致。

单个来袭目标生命值：

`2 + floor(W / 3)`

`floor` 是向下取整，用 `Math.floor`。每受一次有效命中，生命值减少 1；减至 0 时被击毁。击毁后该目标离开可碰撞状态。

击毁加分：每个被击毁目标加 `25 × 当前波次`。当前波次是击毁发生时会话里的波次。撞盾、离场不加分。

进入下一波时护盾变为 `min(5, 当前护盾 + 1)`。护盾已经为 0 时不得用这条回盾，因为此时已经失败。

主炮：单发直线投射物。默认射速为每 0.12 秒至多 1 发。规格写的 `±20ms` 是测量容差，不是第二个射速。`commitFire` 写入的冷却必须正好是 0.12 秒，不得把冷却实现成 0.10 秒或 0.14 秒再声称落在容差内。

无敌时间：有效受击后 0.8 秒。无敌时间内再次碰撞不减护盾，也不得把剩余无敌时间重置或延长。

胜负：

- 胜利：第 10 波应生成的目标全部被击毁，且此时护盾 ≥ 1。必须能进入可观察的胜利状态，并提供重新开始。
- 失败：护盾变为 0。必须能进入可观察的失败状态，读出本局波次与分数，并提供重新开始。
- 第 10 波之后继续出波不是必验项。本契约的 `applyWaveEnter` 在波次已经 ≥ 10 时必须抛错，避免必验交件把胜利推迟到第 11 波。若将来另作第 11 波，不得破坏上述胜利判定。

波次 1 至 10 的数量与生命值如下。证据的期望输出必须与这张表一致。

| 波次 W | 应生成数量 | 生命值 | 击毁一台的加分 |
| --- | --- | --- | --- |
| 1 | 7 | 2 | 25 |
| 2 | 9 | 2 | 50 |
| 3 | 11 | 3 | 75 |
| 4 | 13 | 3 | 100 |
| 5 | 15 | 3 | 125 |
| 6 | 17 | 4 | 150 |
| 7 | 19 | 4 | 175 |
| 8 | 21 | 4 | 200 |
| 9 | 23 | 5 | 225 |
| 10 | 25 | 5 | 250 |

进波条件与胜利条件不是同一条：

- 第 1 波到第 9 波：本波应生成数量已经全部生成，且每个已生成目标要么被击毁，要么离开可碰撞状态，并且护盾仍大于 0，才进入下一波并回盾。
- 第 10 波：只有全部被击毁且护盾 ≥ 1 才胜利。飞出战场或仅因其他原因离开可碰撞状态，不算击毁，不得因此进入胜利，也不得因此调用进波。

同一帧若护盾变为 0，失败优先于胜利和进波。

## 4. 对齐参数

这些数不是规格写死公式。改变它们而不改变第 3 节的结果，仍然必须同步修改本契约后才算接口相符；在本契约修订前，交件必须使用下表。

| 常数 | 值 | 归属 | 说明 |
| --- | --- | --- | --- |
| 副武器弹体数 | 3 | 数值 | 与主炮的 1 发不同 |
| 副武器轨迹 | `spread` | 数值 | 相对瞄准角的偏移为 `-0.22`、`0`、`+0.22` 弧度 |
| 主炮与副武器弹速 | 760 逻辑像素/秒 | 数值 | 两者必须相同，不得用弹速冒充「轨迹不同」 |
| 弹体碰撞半径 | 4 | 数值 | 关卡生成弹体时写入碰撞圆 |
| 熔岩彗星速率 | 90 逻辑像素/秒 | AI | 不随波次、分数、生命值变化 |
| 熔岩彗星半径 | 28 | AI | 碰撞圆半径 |
| 生成间隔 | 0.8 秒 | 关卡 | 不改变应生成数量 |
| 被保护对象半径 | 36 | 关卡 | 碰撞圆半径 |
| 建议逻辑战场 | 1280×720 | 关卡输入 | 总装可传入其他正尺寸；窗口分辨率适配属于总装 |

副武器归属：

- 武器目录、主炮「单发 + 直线 + 0.12 秒」、副武器「3 发 + 散射」、差异谓词、弹体初始速度描述，属于数值模块。这些必须能查询。
- 当前装备哪一种武器、开局默认主炮、切换动作，属于关卡模块。
- 把描述画成像素、播放射击音效，属于总装。总装必须使用数值模块返回的描述，不得在渲染层另写弹体数量或轨迹种类。

规格只要求副武器与主炮在「单次可见弹体数量」或「轨迹」上至少有一项不同。上表把两项都固定下来，是为了交件能拼装。只改颜色、或只改规格没有的伤害系数而数量与轨迹都相同，差异谓词必须返回假。

## 5. 坐标、时间与公共形状

逻辑坐标与 Canvas 2D 一致：`x` 向右增大，`y` 向下增大。角度是弧度，`0` 指向 `+x`，正角指向 `+y`，与 `Math.atan2(dy, dx)` 一致。

时间增量 `dtSec` 由总装按真实时间传入，单位是秒。子模块不得忽略 `dtSec` 而改用固定的 `1/60`。暂停或失焦期间，总装不得把这段时间补进 `dtSec`。单次传入 `tick` 的 `dtSec` 必须满足 `0 ≤ dtSec ≤ 0.1`；更长的间隔由总装在未暂停时拆成若干段再传入。这个上限是调用约定，不是规格公式。在对齐参数的速度和半径下，0.1 秒内的位移小于彗星与被保护对象的半径之和，步进不会一步穿透被保护对象。

子模块入口在导入时不得访问 `document`、`window`、`HTMLCanvasElement`、`AudioContext` 或 `requestAnimationFrame`。证据运行器可以在 Node.js 里导入入口。

公共形状用普通对象，不使用类。各模块在自己的文件里用 JSDoc 重复声明这些形状，不得为此再做一个会被循环依赖的第五个玩法模块。

```javascript
/**
 * @typedef {Object} Aabb
 * @property {'aabb'} shape
 * @property {number} x 左
 * @property {number} y 上
 * @property {number} w 宽，必须 > 0
 * @property {number} h 高，必须 > 0
 */

/**
 * @typedef {Object} Circle
 * @property {'circle'} shape
 * @property {number} x 圆心
 * @property {number} y 圆心
 * @property {number} r 半径，必须 > 0
 */

/**
 * @typedef {Aabb | Circle} Bounds
 */

/**
 * @typedef {Object} NumbersSession
 * @property {number} score
 * @property {number} wave
 * @property {number} shield
 * @property {number} fireCooldownRemainingSec
 * @property {number} invulnerableRemainingSec
 * @property {boolean} timeFrozen
 */

/**
 * @typedef {'start' | 'wave' | 'paused' | 'victory' | 'defeat'} Phase
 */

/**
 * @typedef {'primary' | 'secondary'} WeaponId
 */

/**
 * @typedef {'straight' | 'spread'} TrajectoryId
 */
```

相交包含边界接触。

- 两个 AABB：`a.x <= b.x + b.w && a.x + a.w >= b.x`，并且 `y` 与 `h` 同样比较。
- 两个圆：`dx * dx + dy * dy <= (r1 + r2) * (r1 + r2)`。
- AABB 与圆：取矩形上离圆心最近的点，该点到圆心的距离平方 `<= r * r`。圆心在矩形内时距离为 0，算相交。

## 6. 数值模块

入口：`modules/numbers/index.js`。不得导入另外三个玩法模块，不得导入渲染、镜头或音频。

### 6.1 常量

```javascript
export const SPEC = Object.freeze({
  initialScore: 0,
  initialWave: 1,
  initialShield: 5,
  shieldMax: 5,
  primaryFireIntervalSec: 0.12,
  primaryFireIntervalToleranceSec: 0.02,
  invulnerableSec: 0.8,
  scorePerWaveFactor: 25,
  firstWaveSpawnCount: 7,
  requiredLastWave: 10
});

export const ALIGN = Object.freeze({
  secondaryProjectilesPerShot: 3,
  secondarySpreadAnglesRad: Object.freeze([-0.22, 0, 0.22]),
  projectileSpeedPxPerSec: 760,
  projectileHitRadius: 4
});
```

`SPEC.primaryFireIntervalToleranceSec` 只供证据和总装说明测量容差。`canFire` 与 `commitFire` 不得读取它来提前开火。

### 6.2 纯查询

波次不是整数，或小于 1 时，`spawnCount`、`targetHp`、`scoreDeltaOnDestroy` 抛出 `RangeError`。

```javascript
/**
 * @param {number} wave
 * @returns {number}
 */
export function spawnCount(wave)

/**
 * @param {number} wave
 * @returns {number}
 */
export function targetHp(wave)

/**
 * @param {number} wave
 * @returns {number} 25 * wave
 */
export function scoreDeltaOnDestroy(wave)

/**
 * @param {number} shield 当前护盾，调用前必须是 1 以上 5 以下的整数
 * @returns {number} Math.min(5, shield + 1)
 */
export function nextShieldOnWaveEnter(shield)

/**
 * 第 10 波胜利查询。targets 含本波全部已生成目标，含已经击毁的，调用前不得删掉。
 * @param {{ wave: number, shield: number }} sessionLike
 * @param {Array<{ destroyed: boolean }>} targets
 * @param {number} spawnedThisWave
 * @returns {boolean}
 */
export function isWaveTenVictory(sessionLike, targets, spawnedThisWave)

/**
 * @param {{ shield: number }} sessionLike
 * @returns {boolean}
 */
export function isDefeat(sessionLike)

/**
 * @param {number} hp
 * @returns {{ hp: number, destroyed: boolean }}
 */
export function reduceHp(hp)
```

`isWaveTenVictory` 为真当且仅当：`wave === 10`，`shield >= 1`，`spawnedThisWave === spawnCount(10)`，`targets.length === spawnedThisWave`，且每个目标 `destroyed === true`。

`isDefeat` 为真当且仅当 `shield === 0`。

`reduceHp`：`hp` 必须是大于 0 的有限数，否则抛出 `RangeError`。返回 `{ hp: hp - 1, destroyed: hp - 1 <= 0 }`。本函数不改分数。

### 6.3 会话与计时

```javascript
/**
 * @returns {NumbersSession}
 */
export function createSession()

/**
 * 写回初始分数、波次、护盾，并把开火冷却与无敌剩余置 0，timeFrozen 置 false。
 * @param {NumbersSession} session
 * @returns {NumbersSession}
 */
export function resetSession(session)

/**
 * 返回浅拷贝。调用方改返回值不得影响会话。
 * @param {NumbersSession} session
 * @returns {{
 *   score: number,
 *   wave: number,
 *   shield: number,
 *   shieldMax: 5,
 *   fireCooldownRemainingSec: number,
 *   invulnerableRemainingSec: number,
 *   timeFrozen: boolean
 * }}
 */
export function getState(session)

/**
 * @param {NumbersSession} session
 * @param {boolean} frozen
 * @returns {void}
 */
export function setTimeFrozen(session, frozen)

/**
 * timeFrozen 为真时不改变任何剩余时间。否则从两个剩余时间里减去 dtSec，下限为 0。
 * @param {NumbersSession} session
 * @param {number} dtSec
 * @returns {void}
 */
export function tickTimers(session, dtSec)

/**
 * @param {NumbersSession} session
 * @returns {boolean}
 */
export function isInvulnerable(session)

/**
 * 冷却剩余 <= 0 且未冻结时为真。
 * @param {NumbersSession} session
 * @returns {boolean}
 */
export function canFire(session)

/**
 * 不能开火时返回 false，且不改冷却。能开火时把 fireCooldownRemainingSec 设为 0.12 并返回 true。
 * @param {NumbersSession} session
 * @returns {boolean}
 */
export function commitFire(session)
```

`createSession` 的结果必须是分数 0、波次 1、护盾 5、开火冷却 0、无敌剩余 0、未冻结。因此第一发可以立即打出，之后每 0.12 秒至多 1 发。

`isInvulnerable` 为真当且仅当 `invulnerableRemainingSec > 0`。

### 6.4 分数、护盾、进波

这些函数就地修改 `session`，并返回结果。它们在写入时调用数值日志钩子。

```javascript
/**
 * 分数 += 25 * session.wave。
 * @param {NumbersSession} session
 * @returns {{ score: number, delta: number, wave: number }}
 */
export function applyDestroyScore(session)

/**
 * 已处于无敌时：不改护盾，不改无敌剩余，返回 applied:false。
 * 否则护盾减 1，无敌剩余设为 0.8，返回 applied:true。
 * 护盾已经是 0 时抛出 Error，不得减成负数。
 * timeFrozen 为真时抛出 Error。
 * @param {NumbersSession} session
 * @returns {{
 *   applied: boolean,
 *   shield: number,
 *   previousShield: number,
 *   invulnerableRemainingSec: number,
 *   defeat: boolean
 * }}
 */
export function applyShieldHit(session)

/**
 * 仅当 session.wave 是 1 到 9 的整数且 shield >= 1。
 * 先把 wave 加 1，再把 shield 设为 nextShieldOnWaveEnter(原护盾)。
 * wave >= 10、wave < 1 或 shield < 1 时抛出 Error，会话保持原样。
 * @param {NumbersSession} session
 * @returns {{ wave: number, shield: number }}
 */
export function applyWaveEnter(session)
```

### 6.5 武器目录

```javascript
/**
 * @typedef {Object} WeaponDef
 * @property {WeaponId} id
 * @property {number} projectilesPerShot
 * @property {TrajectoryId} trajectory
 * @property {number} fireIntervalSec
 * @property {readonly number[]} spreadAnglesRad
 * @property {number} projectileSpeedPxPerSec
 * @property {false} pierce
 */

/**
 * @param {WeaponId} id
 * @returns {WeaponDef} 冻结的拷贝
 */
export function getWeapon(id)

/**
 * @returns {[WeaponDef, WeaponDef]} 顺序固定为主炮、副武器
 */
export function listWeapons()

/**
 * 仅当单次弹体数量不同，或轨迹种类不同，才返回 true。
 * @param {WeaponDef} a
 * @param {WeaponDef} b
 * @returns {boolean}
 */
export function weaponsDiffer(a, b)

/**
 * @param {WeaponId} weaponId
 * @param {{ x: number, y: number }} origin
 * @param {number} aimAngleRad
 * @returns {Array<{
 *   weaponId: WeaponId,
 *   trajectory: TrajectoryId,
 *   pierce: false,
 *   x: number,
 *   y: number,
 *   vx: number,
 *   vy: number
 * }>}
 */
export function createProjectileDescriptors(weaponId, origin, aimAngleRad)
```

主炮查询结果必须是：`projectilesPerShot === 1`，`trajectory === 'straight'`，`fireIntervalSec === 0.12`，`spreadAnglesRad` 为 `[0]`，`pierce === false`，弹速为对齐参数。

副武器必须是：`projectilesPerShot === 3`，`trajectory === 'spread'`，`spreadAnglesRad` 为 `[-0.22, 0, 0.22]`，`fireIntervalSec === 0.12`，`pierce === false`，弹速与主炮相同。

`weaponsDiffer(getWeapon('primary'), getWeapon('secondary'))` 必须为真。

`createProjectileDescriptors` 的数组长度必须等于 `projectilesPerShot`。第 `i` 个描述的角度是 `aimAngleRad + spreadAnglesRad[i]`，`vx = cos(角度) * projectileSpeedPxPerSec`，`vy = sin(角度) * projectileSpeedPxPerSec`，位置等于 `origin`。未知 `weaponId` 抛出 `RangeError`。

副武器与主炮共用会话里的同一冷却。切换武器不得刷新冷却。规格没有单独的副武器射速，不得再发明一条。

### 6.6 数值日志钩子

```javascript
/**
 * @callback NumbersLogger
 * @param {{
 *   timestampMs: number,
 *   module: 'numbers',
 *   event: 'reset' | 'score' | 'shield-hit' | 'shield-ignored' | 'wave-enter' | 'fire-commit' | 'invulnerability-start' | 'timer-frozen',
 *   formulaId: string,
 *   input: Record<string, unknown>,
 *   output: Record<string, unknown>
 * }} record
 * @returns {void}
 */

/**
 * @param {NumbersLogger | null} listener
 * @returns {void}
 */
export function setNumbersLogger(listener)

/** @returns {void} */
export function clearNumbersLogger()

/**
 * 只影响日志时间戳。计时逻辑使用传入的 dtSec，不读这个时钟。
 * 默认实现是 `performance.now`，没有该函数时用 `Date.now`。
 * @param {() => number} clockMs
 * @returns {void}
 */
export function setClock(clockMs)
```

`formulaId` 必须使用：

| 事件 | formulaId |
| --- | --- |
| 击毁加分 | `score-25-times-wave` |
| 护盾减 1 | `shield-minus-one` |
| 无敌内忽略 | `shield-ignored-while-invulnerable` |
| 进入无敌 | `invulnerable-0.8` |
| 进波回盾 | `shield-min-5-plus-one` |
| 开火冷却 | `primary-fire-interval-0.12` |
| 重置 | `initial-0-1-5` |

没有监听器时，状态函数仍须完成写入。监听器抛错不得回滚已经写好的规格状态；实现应先改状态，再记日志。

## 7. 碰撞模块

入口：`modules/collision/index.js`。允许静态导入 `../numbers/index.js`。不得导入关卡、AI、渲染、镜头或音频。

碰撞模块负责碰撞盒与圆的查询，以及相交之后同一帧内的结算。生命值、分数、护盾和无敌的写入必须调用数值模块，不得在碰撞模块里另写 `25 * wave`、`min(5, shield + 1)` 或 `0.8`。

### 7.1 查询

```javascript
/**
 * @param {Bounds} a
 * @param {Bounds} b
 * @returns {boolean}
 */
export function intersects(a, b)

/** @param {Aabb} a @param {Aabb} b @returns {boolean} */
export function intersectAabbAabb(a, b)

/** @param {Circle} a @param {Circle} b @returns {boolean} */
export function intersectCircleCircle(a, b)

/** @param {Aabb} box @param {Circle} circle @returns {boolean} */
export function intersectAabbCircle(box, circle)
```

`intersects` 按两边的 `shape` 分派。未知 `shape` 抛出 `TypeError`。这三个具名查询不写日志、不改会话。

### 7.2 同一帧结算

```javascript
/**
 * @typedef {Object} CollisionEvent
 * @property {number} frameIndex
 * @property {number} timestampMs
 * @property {'projectile-target' | 'target-actor'} kind
 * @property {string} sourceId
 * @property {string} targetId
 * @property {Array<'player' | 'protected' | 'comet' | 'projectile'>} roles
 * @property {boolean} intersected
 * @property {boolean} applied
 * @property {'hit' | 'destroyed' | 'invulnerable' | 'shield'} reason
 * @property {number | null} hpAfter
 * @property {number | null} shieldAfter
 */

/**
 * @typedef {Object} CollisionStepInput
 * @property {number} frameIndex
 * @property {number} timestampMs
 * @property {NumbersSession} session
 * @property {Array<{ id: string, alive: boolean, bounds: Bounds }>} projectiles
 * @property {Array<{
 *   id: string,
 *   alive: boolean,
 *   collidable: boolean,
 *   destroyed: boolean,
 *   hp: number,
 *   bounds: Bounds
 * }>} targets
 * @property {{ id: string, bounds: Bounds }} player
 * @property {{ id: string, bounds: Bounds }} protectedObject
 * @property {(event: CollisionEvent) => void} onProjectileHit
 * @property {(event: CollisionEvent) => void} onShieldHit
 */

/**
 * @param {CollisionStepInput} input
 * @returns {{ events: CollisionEvent[], defeat: boolean }}
 */
export function step(input)
```

`step` 的规范顺序：

1. 若 `isDefeat(session)` 已经为真，立即返回空事件，不再结算。
2. 对每个 `alive && collidable` 的目标，按数组顺序检查仍 `alive` 的弹体。相交则：
   - 调用 `reduceHp(target.hp)`，把返回的 `hp` 写回目标。
   - 该弹体 `alive = false`。
   - 若 `destroyed`，目标 `alive = false`、`collidable = false`、`destroyed = true`，并调用 `applyDestroyScore(session)`。同一目标只加一次分。
   - 同步调用 `onProjectileHit`。事件的 `frameIndex` 等于本次参数，`applied` 为真，`reason` 在击毁时为 `destroyed`，否则为 `hit`。
   - 该目标已击毁则不再检查它的其余弹体。
3. 再检查仍 `alive && collidable` 的目标是否与玩家或被保护对象相交。
   - 都不相交则不产生事件。
   - 相交且 `isInvulnerable(session)`：不调用 `applyShieldHit`。同步记一条 `kind: 'target-actor'`、`applied: false`、`reason: 'invulnerable'` 的事件。不调用 `onShieldHit`。同一目标本帧至多一条这类事件。不得重置无敌剩余。
   - 相交且不在无敌中：调用一次 `applyShieldHit`。同一目标即使同时叠到玩家和被保护对象，也只扣 1 点护盾。`roles` 在只碰到玩家时为 `['player']`，只碰到被保护对象时为 `['protected']`，两者都碰到时为 `['player', 'protected']`。然后同步调用 `onShieldHit`。`reason` 为 `shield`，`applied` 为真。目标保持 `destroyed === false`，并保持可碰撞，本契约不把撞盾当成击毁。
4. 全部回调在 `step` 返回前完成。总装每一渲染帧调用一次 `step`，不得把回调推迟到下一帧。
5. 返回的 `defeat` 等于结算后的 `isDefeat(session)`。

缺少 `onProjectileHit` 或 `onShieldHit` 时抛出 `TypeError`，避免命中被静默丢掉。`timeFrozen` 为真时抛出 `Error`，因为暂停期间不得结算伤害。

本帧新生成的弹体由关卡标记，总装不得把它们放进本次 `projectiles`。它们从下一帧起参与碰撞。

### 7.3 碰撞日志钩子

```javascript
/**
 * @callback CollisionLogger
 * @param {CollisionEvent & { module: 'collision', caseId?: string }} record
 * @returns {void}
 */

/** @param {CollisionLogger | null} listener @returns {void} */
export function setCollisionLogger(listener)

/** @returns {void} */
export function clearCollisionLogger()
```

每条放进返回值 `events` 的事件，都必须先同步交给监听器（若存在）。查询函数 `intersects` 等不记日志。日志是钩子，不是代替返回值。没有监听器时，回调和会话写入仍然发生。

## 8. AI 模块

入口：`modules/ai/index.js`。不得导入数值、碰撞、关卡、渲染、镜头或音频。不得读写分数、波次、护盾、生命值或应生成数量。

职责只有一条规格要求：熔岩彗星向被保护对象移动，并且以画面左侧、右侧或左右两侧进入。这是横版，不是俯视圆周向心。源模板 `comet-guard` 里以被保护对象为圆心、用随机角把彗星撒到四周再向心飞，不得作为本模块的生成方式。

### 8.1 常量与入口侧

```javascript
export const ENTRY_POLICY = 'horizontal-sides';

export const ALIGN = Object.freeze({
  lavaCometSpeedPxPerSec: 90,
  lavaCometRadius: 28
});

/**
 * @param {number} spawnIndex 本波内从 0 开始
 * @returns {'left' | 'right'} 偶数 left，奇数 right
 */
export function chooseEntrySide(spawnIndex)
```

因此任意连续两只彗星会分别从左右进入，满足「两侧进入」。

### 8.2 生成与步进

```javascript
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
export function planLavaCometEntry(args)

/**
 * 按当前速度积分。不改 vx、vy，不改生命值。
 * @param {{ x: number, y: number, vx: number, vy: number }} comet
 * @param {{ x: number, y: number }} protectedObject
 * @param {number} dtSec
 * @returns {void}
 */
export function stepLavaComet(comet, protectedObject, dtSec)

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
export function isSideEntry(motion, playfield)
```

`planLavaCometEntry` 必须同时满足：

- `policy` 为 `horizontal-sides`，`radius` 为 28。
- `entrySide = chooseEntrySide(spawnIndex)`。
- 左侧：`x = -radius`。右侧：`x = playfield.width + radius`。
- `y = playfield.height * (2 + (spawnIndex % 4)) / 8`。在 1280×720 下，`spawnIndex` 0 至 3 的 `y` 依次是 180、270、360、450，都在战场竖直范围之内。
- `dx = protectedObject.x - x`，`dy = protectedObject.y - y`，`len = Math.hypot(dx, dy)`。`vx = dx / len * 90`，`vy = dy / len * 90`。
- 左侧 `vx > 0`，右侧 `vx < 0`。速度指向生成瞬间的被保护对象位置。被保护对象在本契约中位置不变，因此之后保持该速度就是在向它移动。
- 返回对象不得包含 `hp`、`score`、`wave`、`shield`。

`isSideEntry` 为真当且仅当：

- `policy === 'horizontal-sides'`
- `entrySide` 为 `left` 或 `right`，且与 `x` 一致：左侧 `x + radius <= 0`，右侧 `x - radius >= width`
- `y` 满足 `0 <= y <= height`
- 左侧 `vx > 0`，右侧 `vx < 0`

俯视圆周样本（`policy` 不是 `horizontal-sides`，或 `y` 落在战场外，或水平速度朝外）必须得到假。只根据「`x` 在画面外」判断是不够的，因为圆周撒点也会落在左外侧或右外侧。

`stepLavaComet` 执行 `x += vx * dtSec`、`y += vy * dtSec`。`dtSec` 为 0 时位置不变。负的 `dtSec` 抛出 `RangeError`。`protectedObject` 参数保留给日志，步进本身不重新瞄准，避免在 AI 里引入随波次变化的速度公式。

在建议战场 1280×720、被保护对象位于 `(640, 396)`、`spawnIndex = 0` 时，生成点是 `(-28, 180)`，`entrySide` 为 `left`。以 `dtSec = 1` 步进一次后，到被保护对象的距离比步进前少 90，绝对误差不超过 `1e-6`。这个误差只容纳浮点，不是规格容差。

### 8.3 AI 日志钩子

```javascript
/**
 * @callback AiLogger
 * @param {{
 *   timestampMs: number,
 *   module: 'ai',
 *   event: 'entry' | 'step',
 *   policy: 'horizontal-sides',
 *   entrySide: 'left' | 'right' | null,
 *   input: Record<string, unknown>,
 *   output: Record<string, unknown>
 * }} record
 * @returns {void}
 */

/** @param {AiLogger | null} listener @returns {void} */
export function setAiLogger(listener)

/** @returns {void} */
export function clearAiLogger()

/** @param {() => number} clockMs @returns {void} */
export function setClock(clockMs)
```

`planLavaCometEntry` 成功返回前记 `entry`。`stepLavaComet` 记 `step`。日志里不得出现分数或生命值字段。

## 9. 关卡模块

入口：`modules/levels/index.js`。允许静态导入 `../numbers/index.js` 与 `../ai/index.js`。不得导入碰撞、渲染、镜头或音频。碰撞由总装在主循环里调用，避免关卡与碰撞互相导入。

关卡拥有流程：开始界面、进入第 1 波、第 1 波到第 10 波的推进、胜利、失败、重新开始，以及暂停和继续。它也拥有被保护对象、HUD 所需的分数、波次、护盾读数，以及武器切换状态。生成调度必须调用数值模块的数量与生命值，并调用 AI 的入场规划。关卡不得自己写 `5 + W * 2` 或 `2 + floor(W / 3)`。

### 9.1 常量与运行状态

```javascript
export const ALIGN = Object.freeze({
  spawnIntervalSec: 0.8,
  protectedObjectRadius: 36
});

/**
 * @typedef {Object} Run
 * @property {Phase} phase
 * @property {NumbersSession} session
 * @property {{ width: number, height: number }} playfield
 * @property {ProtectedObject} protectedObject
 * @property {LavaTarget[]} targets
 * @property {Projectile[]} projectiles
 * @property {WeaponId} weaponId
 * @property {number} spawnedThisWave
 * @property {number} spawnCooldownSec
 */

/**
 * @typedef {Object} ProtectedObject
 * @property {'protected-object'} id
 * @property {'protected'} role
 * @property {number} x
 * @property {number} y
 * @property {Circle} bounds
 * @property {true} collidable
 * @property {true} visible
 */

/**
 * @typedef {Object} LavaTarget
 * @property {string} id
 * @property {'lava-comet'} kind
 * @property {number} x
 * @property {number} y
 * @property {number} vx
 * @property {number} vy
 * @property {number} radius
 * @property {'left' | 'right'} entrySide
 * @property {'horizontal-sides'} policy
 * @property {number} hp
 * @property {boolean} alive
 * @property {boolean} collidable
 * @property {boolean} destroyed
 * @property {null | 'exit'} exitReason
 * @property {Circle} bounds
 * @property {boolean} bornThisFrame
 */

/**
 * @typedef {Object} Projectile
 * @property {string} id
 * @property {WeaponId} weaponId
 * @property {TrajectoryId} trajectory
 * @property {boolean} alive
 * @property {number} vx
 * @property {number} vy
 * @property {Circle} bounds
 * @property {boolean} bornThisFrame
 */
```

```javascript
/**
 * @param {{ width?: number, height?: number }} [options]
 * @returns {Run}
 */
export function createRun(options)
```

缺省 `width` 为 1280，`height` 为 720，都必须是有限正数。`createRun` 之后：

- `phase` 为 `start`
- 会话处于第 3 节的初始状态
- `weaponId` 为 `primary`
- `targets` 与 `projectiles` 为空
- `spawnedThisWave` 为 0
- `spawnCooldownSec` 为 0.8
- 被保护对象 `id` 为 `protected-object`，`visible` 与 `collidable` 都为真，圆心为 `(width / 2, height * 11 / 20)`，半径 36。1280×720 下圆心是 `(640, 396)`。该对象一直留在运行状态里，胜利或失败后仍然可被 `getProtectedObject` 读到，供总装绘制和碰撞使用

玩家角色的移动属于总装。总装每帧把玩家碰撞体传给 `collision.step`。关卡不保存玩家坐标，以免两处写入。

### 9.2 流程

```javascript
/**
 * 仅 phase 为 start 时可调用。将会话重置为初始状态，phase 变为 wave，武器回到 primary。
 * @param {Run} run
 * @returns {void}
 */
export function start(run)

/**
 * 仅 phase 为 wave 时可调用。phase 变为 paused，并对会话 setTimeFrozen(true)。
 * 不得修改分数、波次、护盾、目标生命值与位置、开火冷却和无敌剩余。
 * @param {Run} run
 * @returns {void}
 */
export function pause(run)

/**
 * 仅 phase 为 paused 时可调用。解除冻结，phase 回到 wave。计时从冻结值继续，不得重置。
 * @param {Run} run
 * @returns {void}
 */
export function resume(run)

/**
 * 任意 phase 都可调用。等价于重新开始：分数 0、波次 1、护盾 5、phase 为 wave、武器为 primary、清空目标与弹体、生成计时回到 0.8。
 * @param {Run} run
 * @returns {void}
 */
export function restart(run)

/**
 * phase 为 wave 或 paused 时可调用。在 primary 与 secondary 之间切换。
 * 不重置开火冷却。返回切换后的武器定义。
 * @param {Run} run
 * @returns {import('../numbers/index.js').WeaponDef}
 */
export function switchWeapon(run)

/** @param {Run} run @returns {WeaponId} */
export function getWeaponId(run)
```

暂停键位、失焦和可见控件由总装接到 `pause` 与 `resume`。规格要求进行中可用 `P` 或 `Esc`，或界面暂停控件。总装至少接 `P`、`Esc` 和一枚可见暂停控件。开始界面尚未进入 `wave` 时，失焦不得调用 `pause`。

### 9.3 HUD、结局与被保护对象

```javascript
/**
 * @param {Run} run
 * @returns {{
 *   score: number,
 *   wave: number,
 *   shield: number,
 *   shieldMax: 5,
 *   phase: Phase,
 *   weaponId: WeaponId,
 *   fireCooldownRemainingSec: number,
 *   invulnerableRemainingSec: number
 * }}
 */
export function getHudState(run)

/**
 * @param {Run} run
 * @returns {{ phase: Phase, score: number, wave: number, shield: number }}
 */
export function getOutcome(run)

/**
 * @param {Run} run
 * @returns {ProtectedObject}
 */
export function getProtectedObject(run)

/**
 * @param {number} wave
 * @returns {{ count: number, intervalSec: 0.8 }}
 */
export function getSpawnSchedule(wave)
```

`getHudState` 的分数、波次、护盾必须读自数值会话，不得在函数里重算一套公式。`shieldMax` 固定为 5。开始界面上的读数已经是 0、1、5。

失败时 `getOutcome` 必须仍能读出护盾变为 0 之前那一局的波次和分数（分数是当前分数，波次是当前波次），供总装显示。这两个字段在进入 `defeat` 后不得被清零。

`getSpawnSchedule(wave).count` 必须等于 `spawnCount(wave)`。`intervalSec` 固定为对齐参数 0.8。

### 9.4 生成、移动、射击

```javascript
/**
 * 仅 phase 为 wave 时可调用。
 * @param {Run} run
 * @param {number} dtSec
 * @returns {void}
 */
export function tick(run, dtSec)

/**
 * @param {Run} run
 * @param {{ x: number, y: number }} origin
 * @returns {number} 无目标时为 0
 */
export function aimAngleToNearestTarget(run, origin)

/**
 * @param {Run} run
 * @param {{
 *   origin: { x: number, y: number },
 *   aimAngleRad: number,
 *   aimMode: 'pointer' | 'auto-nearest'
 * }} shot
 * @returns {Projectile[]} 本次实际生成的弹体；冷却未到时为空数组
 */
export function tryFire(run, shot)
```

`tick` 的规范顺序：

1. `phase !== 'wave'` 时抛出 `Error`。因此暂停时总装不得调用它，调用了也不得推进。
2. `dtSec` 不是有限数，或不在 `[0, 0.1]` 时抛出 `RangeError`。
3. 调用 `tickTimers(session, dtSec)`。
4. 把每个目标的 `bornThisFrame` 置为 `false`。弹体同样处理。
5. `spawnCooldownSec -= dtSec`。当 `spawnedThisWave < getSpawnSchedule(wave).count` 且 `spawnCooldownSec <= 0` 时生成一只，然后 `spawnCooldownSec += 0.8`，直到数量达到上限或冷却大于 0。不得生成超过 `count` 的目标。
6. 生成一只时：`spawnIndex` 用生成前的 `spawnedThisWave` 调用 `planLavaCometEntry`。生命值设为 `targetHp(session.wave)`，`kind` 为 `lava-comet`，`alive` 与 `collidable` 为真，`destroyed` 为假，`exitReason` 为 `null`，`bornThisFrame` 为真。碰撞圆使用 AI 返回的 `x`、`y`、`radius`。然后 `spawnedThisWave` 加 1。
7. 对每个仍 `alive && collidable` 的目标：记下步进前坐标；调用 `stepLavaComet`；若步进前彗星圆已经与被保护对象圆相交，而步进后不再相交，则把坐标回退到步进前。这样已经接触被保护对象的彗星不会再步出接触，第 10 波不能靠飞出画面结束。AI 函数本身仍然只做积分。
8. 把 `bounds.x`、`bounds.y` 同步为彗星坐标。若彗星圆完全位于战场之外，则 `collidable = false`、`exitReason = 'exit'`、`destroyed` 保持原值。击毁以外的离场不加分。
9. 不得在 `tick` 内调用碰撞结算、`applyShieldHit`、`applyDestroyScore` 或 `applyWaveEnter`。

接触回退是关卡的空间调度，用来让规格里的两种结局都能到达：彗星要么被击毁，要么一直能撞到被保护对象并把护盾打到 0。它不把离场改记为击毁。若目标仍然完整地飞出战场，`exitReason` 必须是 `exit`，第 10 波胜利查询必须继续为假。

`aimAngleToNearestTarget` 在仍可碰撞的目标里选与 `origin` 距离最小的一只，返回指向它的 `atan2`。没有这样的目标时返回 `0`。

`tryFire` 仅在 `phase === 'wave'` 且 `canFire(session)` 时生效。它调用一次 `commitFire`，再按 `createProjectileDescriptors` 生成弹体。`aimMode === 'auto-nearest'` 时忽略传入角，改用 `aimAngleToNearestTarget`。空格射击由总装以 `auto-nearest` 调用；鼠标按住射击以 `pointer` 调用，角度由鼠标位置决定。两种方式共用同一冷却。

每个弹体：`alive` 为真，`bornThisFrame` 为真，碰撞圆半径为 `ALIGN.projectileHitRadius`，圆心在描述的 `x`、`y`，`vx`、`vy`、`trajectory`、`weaponId` 来自描述。一次副武器射击生成 3 个弹体，但只提交一次冷却。

总装在 `tryFire` 之后积分已有弹体的位置：`bounds.x += vx * dt`，`bounds.y += vy * dt`。`bornThisFrame` 为真的弹体，本帧不积分，也不送进碰撞。弹体完全离开战场外 64 逻辑像素后，总装将其 `alive` 设为假。这个裁剪不改变命中公式。

### 9.5 碰撞之后的流程判定

```javascript
/**
 * 仅 phase 为 wave 时可调用。总装在 collision.step 返回后立刻调用一次。
 * @param {Run} run
 * @returns {{ phase: Phase, score: number, wave: number, shield: number }}
 */
export function resolveAfterCollision(run)
```

规范顺序：

1. 若 `isDefeat(session)`，`phase = 'defeat'`，记日志，返回结局。不再进波，也不再判胜利。
2. 若 `isWaveTenVictory(session, targets, spawnedThisWave)`，`phase = 'victory'`，记日志，返回结局。不得调用 `applyWaveEnter`。
3. 若 `wave < 10`，且 `spawnedThisWave === spawnCount(wave)`，且 `targets.length` 等于该数量，且每个目标 `destroyed || !collidable`，则调用 `applyWaveEnter`，清空 `targets` 与 `projectiles`，`spawnedThisWave = 0`，`spawnCooldownSec = 0.8`，`phase` 保持 `wave`。
4. 第 10 波未全部击毁时，即使有目标 `exitReason === 'exit'`，也保持 `phase === 'wave'`，不得胜利，不得进波。日志事件为 `blocked-victory`，`reason` 为 `not-all-destroyed`。

目标在进波被清空之前不得从 `targets` 里删除。击毁和离场都靠标志表示，这样数量检查是客观的。

### 9.6 关卡日志钩子

```javascript
/**
 * @callback LevelsLogger
 * @param {{
 *   timestampMs: number,
 *   module: 'levels',
 *   event: 'phase' | 'spawn' | 'weapon-switch' | 'fire' | 'wave-advance' | 'victory' | 'defeat' | 'restart' | 'blocked-victory',
 *   input: Record<string, unknown>,
 *   output: Record<string, unknown>
 * }} record
 * @returns {void}
 */

/** @param {LevelsLogger | null} listener @returns {void} */
export function setLevelsLogger(listener)

/** @returns {void} */
export function clearLevelsLogger()

/** @param {() => number} clockMs @returns {void} */
export function setClock(clockMs)
```

`spawn` 的 `output` 必须含 `spawnIndex`、`entrySide`、`hp`、`wave`。`hp` 必须等于当时的 `targetHp(wave)`。`victory` 与 `defeat` 的 `output` 必须含 `score`、`wave`、`shield`。

## 10. 依赖方向与主循环

允许的调用方向：

```mermaid
flowchart LR
  integrator["总装：主循环、渲染、镜头、音频、输入"]
  levels["levels"]
  collision["collision"]
  ai["ai"]
  numbers["numbers"]
  integrator --> levels
  integrator --> collision
  integrator --> ai
  integrator --> numbers
  levels --> numbers
  levels --> ai
  collision --> numbers
```

禁止的边：

- `numbers` 导入 `collision`、`ai`、`levels` 或总装
- `ai` 导入另外三个玩法模块或总装
- `collision` 导入 `ai`、`levels` 或总装
- `levels` 导入 `collision` 或总装
- 任何子模块导入渲染、镜头、音频、HUD 绘制或主循环文件
- 任何方向上的环，包括 `import()` 动态导入造成的环

总装可以调用全部四个模块。播放中的主循环不得直接调用 `stepLavaComet`，也不得直接调用 `applyShieldHit`、`applyDestroyScore`、`applyWaveEnter` 或 `commitFire`，否则会和关卡、碰撞各结算一次。总装可以调用纯查询做抽查，例如 `spawnCount`、`getWeapon`、`isSideEntry`、`getState`。

播放中、且未暂停、未失焦时，每一渲染帧按这个顺序：

1. 计算本帧 `dtSec`。若大于 0.1，拆成若干次不超过 0.1 的调用，下面第 2 步到第 7 步随每次拆分走完，再绘制。
2. `levels.tick(run, dtSec)`。其内部先走数值计时，再按数值配置生成，再走 AI 步进。
3. 总装用同一 `dtSec` 积分玩家位置，并积分 `bornThisFrame === false` 的弹体。
4. 若鼠标左键按住，总装以 `aimMode: 'pointer'` 调用 `levels.tryFire`。若空格按住，再以 `aimMode: 'auto-nearest'` 调用。两次调用仍受同一 0.12 秒门闩约束，所以同一帧至多提交一次开火。
5. 总装调用 `collision.step`。送入的弹体排除 `bornThisFrame === true` 的那些。`protectedObject` 用 `levels.getProtectedObject(run)`。回调在这次调用返回前执行。
6. 总装调用 `levels.resolveAfterCollision(run)`。
7. 总装读取 `getHudState` 绘制分数、波次、护盾，并绘制 `getProtectedObject`。该对象的可见外形必须留在画面内，供来袭目标撞击。开火与命中的声音只由总装在数值日志 `fire-commit` 和碰撞回调上播放。子模块不发声。

暂停、或浏览器失去焦点、或页面隐藏时：

1. 若 `phase` 是 `wave`，总装调用 `levels.pause`。
2. 之后不得调用 `tick`、`tryFire`、`collision.step`、`stepLavaComet`。
3. 分数、波次、护盾、目标位置与生命值、玩家位置保持触发前的值。不得结算新伤害，不得进波，不得改分数。
4. 开火冷却、生成计时、无敌计时保持冻结值。
5. 总装停止音乐和音效。恢复时若未静音，按暂停前的音量继续；若浏览器仍禁止自动播放，则不得擅自出声。
6. 用户选择继续或重新获得焦点时，总装调用 `levels.resume`。不得因此回到第 1 波。只有 `restart` 才回到初始状态。

镜头若跟随角色，相邻已渲染帧的镜头中心位移不得超过当时视口宽度的 25%。整关固定取景则该条自然满足。镜头代码属于总装，子模块不提供镜头函数。

音频、全屏、分辨率、帧率和内存采样都属于总装，不在四个入口的导出里。

## 11. 测试证据

证据证明的是「这个模块的导出与规格写死项一致」，不是「整份规格表已经通过」。子 bot 不得在证据里写规格表通过，不得虚构录像、帧率、内存或浏览器版本。本契约不附带任何已经跑过的日志或录像。

每个模块目录下必须有：

```text
modules/<name>/
  index.js
  README.md
  evidence/
    manifest.json
    run.mjs
    cases/
      <caseId>.json
    logs/
      <caseId>.jsonl
```

`evidence/recordings/` 不是必交目录。本契约要求的用例都不把录像当作模块证据。规格里写明「录像或日志」的行，模块侧用日志支撑；真正的浏览器录像由总装在集成之后采集。`recordingRequired` 必须为 `false`，`recordingPath` 必须为 `null`。若填了录像路径，文件必须真实存在且是这次运行录到的，不得预填不存在的路径。出现 `fps`、`usedJSHeapSize`、`T-Chrome`、`T-Edge` 等验收性能字段时，按虚构越权证据拒绝。

### 11.1 `manifest.json`

必须是一个对象，字段如下。

| 字段 | 类型 | 要求 |
| --- | --- | --- |
| `module` | 字符串 | `numbers`、`collision`、`ai`、`levels` 之一，与目录一致 |
| `specSource` | 对象 | `repo`、`pr` 为 2、`commit` 为 `c46e04299fd3e7a94dccaaffc4dea9e752568894`、`path` 为 `specs/spec.md` |
| `cases` | 数组 | 覆盖第 11.4 节该模块的全部 `caseId`，不得少，不得改名 |

每个 case 对象：

| 字段 | 类型 | 要求 |
| --- | --- | --- |
| `caseId` | 字符串 | 与文件名一致 |
| `title` | 字符串 | 非空 |
| `specSections` | 字符串数组 | 例如 `"2.7.1"` |
| `specRows` | 整数数组 | 规格正文第 3 节验收表的行号，见本契约第 11.4 节 |
| `coreFunctions` | 字符串数组 | 如 `"C13"`；没有对应项时用空数组 |
| `input` | 对象 | 用例输入 |
| `expectedOutput` | 对象 | 必须等于本契约写明的期望，不得写成与第 3 节或签名矛盾的值 |
| `logRequired` | `true` | 本契约列出的用例全部要求日志 |
| `logPath` | 字符串 | `evidence/logs/<caseId>.jsonl` |
| `recordingRequired` | `false` | 固定 |
| `recordingPath` | `null` | 固定 |

`cases/<caseId>.json` 的内容与 manifest 里同名 case 对象相同。

### 11.2 日志行

`evidence/logs/<caseId>.jsonl` 每行一个 JSON 对象，至少包含：

| 字段 | 要求 |
| --- | --- |
| `timestampMs` | 有限数，由运行器时钟写出 |
| `module` | 模块名 |
| `caseId` | 与文件对应 |
| `event` | 该模块钩子允许的事件名，或 `assert` |
| `input` | 对象 |
| `output` | 对象，其中确定性结果必须等于 `expectedOutput` 的对应部分 |

文件不得为空。不得手写一条 `{"passed": true}` 来代替运行器输出。

### 11.3 运行器

`evidence/run.mjs` 用 Node.js 导入 `../index.js`，执行该模块全部必选用例，覆盖写入 `evidence/logs/*.jsonl`，并向标准输出打印一行 JSON：`{"module":"...","ok":true,"cases":[...]}`。全部实际输出与期望一致时进程退出码为 0，否则为 1。

证据运行器为了摆出用例输入，可以写入 `Run`、`NumbersSession` 和目标元素的公开字段，再调用被测导出。这只用于摆夹具。不得改导出函数里的写死公式来迎合断言。

总装的符合性检查是重新执行这个运行器，并核对三件事：

1. manifest 的 `expectedOutput` 与本契约第 11.4 节一致。
2. 日志里的实际输出与 `expectedOutput` 一致。
3. 总装当场重跑 `node evidence/run.mjs` 的结果与日志一致。

这三件事只说明接口与写死公式相符。它们不是规格验收通过。

### 11.4 必选用例

期望输出下面写的是规范值。manifest 必须使用这些值，不得改松。

数值模块：

| caseId | 支撑的规格 | 期望 |
| --- | --- | --- |
| `numbers-initial-state` | 2.7.1；行 11；C16 | `createSession` 后分数 0、波次 1、护盾 5 |
| `numbers-spawn-count-waves-1-to-10` | 2.7.1、2.7.2；行 11；C13 | 第 3 节数量表，波次 1 到 10 |
| `numbers-target-hp-waves-1-to-10` | 2.7.1；行 11；C13 | 第 3 节生命值表 |
| `numbers-score-delta-waves-1-to-10` | 2.7.1；行 13；C10 | 第 3 节加分表 |
| `numbers-shield-on-wave-enter` | 2.7.1、2.7.3；行 11 | `nextShieldOnWaveEnter(1)` 为 2，`(4)` 为 5，`(5)` 为 5。波次 1、护盾 4 时 `applyWaveEnter` 得到波次 2、护盾 5。波次已经是 10，或护盾为 0 时，`applyWaveEnter` 抛错且会话保持原样 |
| `numbers-primary-interval` | 2.7.4；行 12；C7 | 主炮间隔查询值为 0.12；`commitFire` 后剩余冷却为 0.12；再立刻 `canFire` 为假；`tickTimers(0.12)` 之后 `canFire` 为真 |
| `numbers-fire-gate-ignores-tolerance` | 2.7.4；行 12 | `tickTimers(0.10)` 后 `canFire` 仍为假。容差不得提前放行 |
| `numbers-invulnerability` | 2.7.3；行 9；C11 | 一次 `applyShieldHit` 后护盾减 1、无敌剩余 0.8；无敌中第二次 `applied` 为假且护盾不变、剩余时间不变 |
| `numbers-victory-predicate` | 2.7.3；行 11；C14 | 第 10 波、已生成 25、25 个全部 `destroyed`、护盾 ≥ 1 时为真。少一个击毁、或护盾为 0、或波次不是 10 时为假 |
| `numbers-defeat-predicate` | 2.7.3；行 11；C15 | 护盾 0 为真，护盾 1 为假 |
| `numbers-restart` | 2.7.1；行 11；C16 | `resetSession` 后回到 0、1、5，冷却与无敌剩余为 0 |
| `numbers-weapons-differ` | 2.7.4；行 12；C7、C8 | 主炮 1 发直线；副武器 3 发散射；`weaponsDiffer` 为真；两套描述的弹速相同 |
| `numbers-frozen-timers` | 2.11；行 19 | 冻结后 `tickTimers(1)` 不改变开火冷却和无敌剩余 |

碰撞模块。下面的几何输入是规范输入，期望由第 3 节和第 7 节推出：

| caseId | 支撑的规格 | 输入与期望 |
| --- | --- | --- |
| `collision-query-aabb` | 行 8 | 两个互相重叠的 AABB 为真；间隔 1 像素且不接触的两个 AABB 为假 |
| `collision-query-circle` | 行 8 | 两圆圆心距等于半径之和时为真；大于半径之和时为假 |
| `collision-query-aabb-circle` | 行 8、行 9 | 圆心在 AABB 内为真；圆心到矩形距离大于半径为假 |
| `collision-projectile-hit-same-frame` | 行 8；C10 | 弹体圆与目标圆相交，目标生命值 2。`step` 返回前回调已执行。生命值变为 1，弹体不再存活，分数不变，`reason` 为 `hit`，`frameIndex` 与参数相同 |
| `collision-destroy-and-score` | 行 8、行 13；C10 | 波次 3、生命值 1、分数 0，相交一次后生命值为 0，`destroyed` 为真，`collidable` 为假，分数变为 75 |
| `collision-shield-player` | 行 9；C11 | 非无敌，目标只与玩家相交。同一 `step` 内护盾从 5 变为 4，无敌剩余变为 0.8，`onShieldHit` 已调用，目标 `destroyed` 仍为假 |
| `collision-shield-protected` | 行 9、C12 | 非无敌，目标只与被保护对象相交。同样在返回前护盾减 1 并进入 0.8 秒无敌 |
| `collision-invulnerable-ignores` | 行 9；C11 | 无敌剩余 0.5 时重叠玩家。返回的 `events` 有一条 `applied` 为假、`reason` 为 `invulnerable` 的记录。护盾不变，无敌剩余仍为 0.5，不调用 `onShieldHit` |
| `collision-miss` | 行 8、行 9 | 所有形状互不相交。事件数组为空，两个回调都不调用，护盾与生命值不变 |
| `collision-logger` | 行 8、行 9 | 发生命中时，日志钩子收到的记录与返回的 `events` 中对应项一致，且在 `step` 返回前已经调用 |

AI 模块：

| caseId | 支撑的规格 | 期望 |
| --- | --- | --- |
| `ai-entry-sides` | 2.4、2.7.5；行 2 | 在 1280×720、被保护对象 `(640, 396)` 上，`spawnIndex` 0 到 9 的 `entrySide` 为偶左奇右，`x` 分别为 `-28` 或 `1308`，`isSideEntry` 全为真，左右都出现 |
| `ai-not-radial` | 2.4、2.7.5；行 2 | `policy` 为 `radial-topdown` 的样本使 `isSideEntry` 为假；`y < 0` 的样本也为假。规划函数返回的 `policy` 只能是 `horizontal-sides` |
| `ai-moves-toward-protected` | 2.7.5 | `spawnIndex` 0、`dtSec` 1 步进后，到 `(640, 396)` 的距离减少 90，绝对误差不超过 `1e-6`，且 `vx > 0` |
| `ai-does-not-emit-numbers` | 2.7.5 | 规划结果的键集合不得含 `hp`、`score`、`wave`、`shield` |
| `ai-step-uses-dt` | 2.9 的时间增量约定 | `dtSec` 为 0 时坐标不变；同一初值，`dtSec` 为 0.5 的位移是 `dtSec` 为 1 的一半，绝对误差不超过 `1e-6` |

行 2 的完整结论还要总装的实际运行录像。AI 日志只支撑「从左右进入、向被保护对象移动」这一点。

关卡模块：

| caseId | 支撑的规格 | 期望 |
| --- | --- | --- |
| `levels-start-initial-hud` | 2.7.1、2.7.2；行 10、行 11；C2 | `createRun` 后 `phase` 为 `start`，HUD 为分数 0、波次 1、护盾 5。`start` 之后 `phase` 为 `wave`，这三个数不变 |
| `levels-spawn-count-and-hp` | 2.7.1、2.7.5；行 11；C13 | `start` 之后调用七次 `tick(run, 0.8)`。`spawnedThisWave` 为 7，每只 `kind` 为 `lava-comet`，`hp` 为 2，`entrySide` 里左右都有。第八次在数量已满且冷却未再累积出新名额时不得变成 8 |
| `levels-protected-object-hittable` | 2.4、2.7.5；C12 | `getProtectedObject` 的 `visible`、`collidable` 为真，`bounds.shape` 为 `circle`，半径 36，圆心在战场内 |
| `levels-weapon-switch` | 2.7.4；行 12；C8 | 开始时武器为 `primary`。`switchWeapon` 后为 `secondary`，且 `weaponsDiffer` 为真。再切换回到 `primary`。冷却不因切换被清零 |
| `levels-advance-shield` | 2.7.1；行 11；C13 | 夹具：波次 1、护盾 4、`spawnedThisWave` 为 7、`targets.length` 为 7 且全部 `destroyed`。`resolveAfterCollision` 后波次为 2、护盾为 5、`phase` 仍为 `wave` |
| `levels-victory-wave-10` | 2.7.3；行 11；C14 | 会话波次为 10、护盾 ≥ 1、已生成 25 且 25 个全部 `destroyed` 时，`phase` 变为 `victory`，波次保持 10，不出现第 11 波 |
| `levels-defeat-shows-wave-score` | 2.7.3；行 11；C15 | 护盾被结算到 0 后 `phase` 为 `defeat`，`getOutcome` 的波次和分数等于结算前的波次和当时的分数，且可继续读到 |
| `levels-restart` | 2.7.1；行 10、行 11；C16 | 从 `victory` 和从 `defeat` 调用 `restart` 后，都是 `phase` 为 `wave`、分数 0、波次 1、护盾 5、武器 `primary`、目标数组为空 |
| `levels-pause-freezes` | 2.11；行 19；C3、C4 | `pause` 后分数、波次、护盾、目标坐标和生命值、开火冷却、生成冷却保持不变。暂停期间若错误调用 `tick` 则抛错且状态不变。`resume` 后 `phase` 回到 `wave`，冷却从冻结值继续而不是回到 0.12 或 0 |
| `levels-wave10-exit-not-victory` | 2.7.3；行 11；C14 | 第 10 波已生成满额，但至少一只 `destroyed` 为假且 `exitReason` 为 `exit`，其余均为击毁，护盾 ≥ 1。`phase` 保持 `wave`，日志含 `blocked-victory` |

第 1 波生命值期望是 2，因为 `floor(1 / 3) = 0`。不得把第 1 波生命值写成 1 或 3。

行 10 的六种流程里，开始、暂停、继续、胜利、失败、重新开始都要在关卡状态上能走通。浏览器里看得到这些界面，仍由总装录像支撑。

## 12. 目录与 README 模板

每个子 bot 只提交自己的根目录。目录必须是：

```text
modules/<name>/
  index.js
  README.md
  evidence/
    manifest.json
    run.mjs
    cases/
    logs/
```

允许在模块目录内增加被 `index.js` 导入的辅助文件。辅助文件同样不得触碰画布、音频和 DOM。不允许用 `src/index.js` 或 `index.ts` 代替规定的入口。不要求、也不允许为了「占位」提前提交空的 `modules/`。

`README.md` 必须按下面的模板填写。把尖括号里的说明换成该模块的实际内容。四个模块各交一份，不得删掉模板中的小节标题。

~~~~markdown
# <模块中文名>

## 模块说明

- 模块名：`<numbers|collision|ai|levels>`
- 对应子 bot：`<数值Bot|碰撞Bot|AIBot|关卡Bot>`
- 入口：`modules/<name>/index.js`
- 本模块负责：<用规格里的责任写，不写渲染和音频>
- 本模块不负责：<点名交给总装或其他模块的部分>
- 规格依据：`jonesrbo7-star/game-asset-base` PR #2，commit `c46e04299fd3e7a94dccaaffc4dea9e752568894`，`specs/spec.md`
- 契约：`docs/interface-contract.md`

## 入口与导出

列出契约规定的全部具名导出。每个导出写明参数类型、返回值类型，以及出错时抛出的异常。不得只写「见代码」。

| 导出名 | 种类 | 参数 | 返回值 |
| --- | --- | --- | --- |
| <name> | <function 或常量> | <参数与类型> | <返回值与类型> |

## 依赖

- 本模块导入：<无，或 `../numbers/index.js`，或再加 `../ai/index.js`>
- 允许调用本模块的一方：<总装，以及契约允许的其他模块>
- 明确不导入：渲染、镜头、音频、主循环，以及契约禁止的玩法模块

## 如何调用

给出总装或上游模块的调用顺序。播放中和暂停中分开写。示例代码只调用本模块的导出和契约允许的下游导出，不包含画布绘制。

```javascript
// 最小调用示例
```

## 状态字段

| 字段 | 类型 | 初始值 | 谁可以改 |
| --- | --- | --- | --- |
| <field> | <type> | <value> | <模块名> |

写死公式的字段要注明公式编号，例如「护盾进波：`min(5, shield + 1)`」。对齐参数要注明「对齐参数，不是规格写死公式」。

## 日志钩子

- 注册函数：`<setXxxLogger>`
- 清除函数：`<clearXxxLogger>`
- 事件名：<列表>
- 每条记录的必填字段：`timestampMs`、`module`、`event`、`input`、`output`
- 不注册监听器时，规格状态仍然按契约写入

## 证据索引

| caseId | 规格节 | 规格行 | 日志 |
| --- | --- | --- | --- |
| <caseId> | <节> | <行号> | `evidence/logs/<caseId>.jsonl` |

重跑命令：

```bash
node evidence/run.mjs
```

期望输出来自接口契约第 11.4 节，不在本 README 里改写。本目录不提供浏览器验收录像，也不提供帧率或内存数据。
~~~~

## 13. 总装拒绝标准

总装在把四个目录合并进主循环之前，逐条做下面的检查。任意一条失败，就拒绝该模块并退回对应子 bot。总装不得修改该模块的公式、入口或证据来让检查变绿，也不得用自己的渲染代码把缺的规则补上。

四件没有全部通过第 13.1 节到第 13.8 节之前，不得开始合并。只到了三件、或一件被拒绝，就停在集成之前。已经通过检查的其他模块保持不动，只退回失败的那一件。

拒绝记录必须写明：模块名、下面的条款编号、入口或导出的名字、实际观察到的值、契约要求的值。不得只写「不符合」。

符合本契约也不等于规格表通过。总装不得在集成说明里把任何规格行标成通过。验收通过只由验收官对照规格第 2.13 节的真实证据判定。

### 13.1 缺入口

`modules/numbers/index.js`、`modules/collision/index.js`、`modules/ai/index.js`、`modules/levels/index.js` 有任何一个文件不存在，拒绝对应子 bot。用其他文件名代替，同样算缺入口。

### 13.2 导出签名不符

在 Node.js 里以 ES module 导入入口。第 6 节到第 9 节列出的每个导出名都必须存在。函数的 `typeof` 必须是 `function`，常量必须是契约写明的值。然后按第 11.4 节做行为抽查，至少包括：

- `spawnCount(1) === 7`，`spawnCount(10) === 25`
- `targetHp(1) === 2`，`targetHp(10) === 5`
- `scoreDeltaOnDestroy(4) === 100`
- `nextShieldOnWaveEnter(5) === 5`
- `getWeapon('primary').fireIntervalSec === 0.12`
- `weaponsDiffer(getWeapon('primary'), getWeapon('secondary')) === true`
- `ENTRY_POLICY === 'horizontal-sides'`
- `createRun().phase === 'start'`

缺任何一个规定导出，或抽查值不一致，即签名不符。额外导出可以存在，但不得改变规定导出的行为。

### 13.3 循环依赖或非法依赖

从每个 `index.js` 出发，解析静态 `import` 和 `export ... from` 的说明符，并递归进入被导入文件。`import()` 也算一条边。

拒绝条件：

- 图里存在环
- `numbers` 或 `ai` 的图进入了另一个玩法模块
- `collision` 的图进入了 `ai`、`levels`、渲染、镜头或音频
- `levels` 的图进入了 `collision`、渲染、镜头或音频
- 任何子模块的图含有说明符或路径，其解析结果匹配 `render`、`camera`、`audio`、`hud`、`main-loop`、`web-audio`
- 入口或其传递导入的玩法源文件含有 `document`、`window`、`HTMLCanvasElement`、`AudioContext` 或 `requestAnimationFrame`

只允许的跨模块边是：`collision → numbers`，`levels → numbers`，`levels → ai`，以及总装指向四个模块。

### 13.4 缺 README

`modules/<name>/README.md` 不存在，或第 12 节模板中的七个小节标题有缺失，即拒绝。七个标题是：模块说明、入口与导出、依赖、如何调用、状态字段、日志钩子、证据索引。

### 13.5 缺证据

以下任一成立即拒绝：

- 没有 `evidence/manifest.json`、`evidence/run.mjs`、`evidence/cases/` 或 `evidence/logs/`
- 第 11.4 节该模块的 `caseId` 有缺失
- case 缺 `input`、`expectedOutput`、`specRows`、`specSections` 或 `logPath`
- `logRequired` 不是 `true`，或日志文件不存在，或日志文件为空
- `specSource.commit` 不是 `c46e04299fd3e7a94dccaaffc4dea9e752568894`

### 13.6 公式或行为与规格冲突

把实现的查询结果与第 3 节对照。下列情况都是冲突，必须拒绝并退回，总装不得在主循环里改掉：

- 第 1 波数量不是 7，或第 `W` 波（`W ≥ 2`）数量不是 `5 + W × 2`
- 生命值不是 `2 + floor(W / 3)`，或一次有效命中不是减 1
- 击毁加分不是 `25 × 当前波次`，或撞盾也加了分
- 进波护盾不是 `min(5, 当前护盾 + 1)`，或护盾上限不是 5
- 初始或重新开始不是分数 0、波次 1、护盾 5
- 主炮不是单发直线，或冷却常数不是 0.12 秒
- 把 `±20ms` 写进冷却，使 0.10 秒就能再发射
- 无敌时间不是 0.8 秒，或无敌期间再次碰撞仍扣护盾，或无敌期间刷新了剩余时间
- 第 10 波在尚未全部击毁时进入胜利，或护盾为 0 时仍能胜利
- 护盾变为 0 时没有失败状态，或失败状态读不到波次和分数
- 第 10 波清完后必须再打第 11 波才胜利
- 熔岩彗星以俯视圆周向心为生成方式，或主要从画面上方或下方进入
- AI 按波次改写生命值、数量、分数或护盾
- 被保护对象不在关卡状态中，或 `collidable` 不为真
- 开始时默认武器不是主炮，或副武器与主炮的弹体数量和轨迹都相同
- 写死公式只出现在总装渲染文件里，导出查询对不上

### 13.7 证据与重跑不一致

`node evidence/run.mjs` 退出码不是 0，或标准输出的实际结果与 manifest 的 `expectedOutput` 不同，或日志与这次重跑不同，即拒绝。不得把运行器改成永远退出 0。

manifest 的期望若与第 11.4 节不同，即使运行器自洽，也按冲突拒绝。自洽只说明运行器认可了自己，不能说明它符合规格。

### 13.8 四件不齐

`numbers`、`collision`、`ai`、`levels` 有任何一件未提交，或有任何一件处于拒绝状态，总装不得开始把它们合并进主循环，不得用临时桩模块代替未提交的一件并继续做玩法合并，也不得宣布可以验收。

退回时只退回缺件或检查失败的子 bot，并附上第 13 节的条款编号和观察到的事实。其余已符合契约的交件不得被总装改写。
