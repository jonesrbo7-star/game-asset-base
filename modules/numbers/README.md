# 数值

## 模块说明

- 模块名：`numbers`
- 对应子 bot：数值Bot
- 入口：`modules/numbers/index.js`
- 本模块负责：分数、波次应生成数量、来袭目标生命值、护盾、无敌时间、开火冷却，以及主炮与副武器的弹体数量、轨迹和初速度描述
- 本模块不负责：碰撞结算、来袭目标移动、波次流程与暂停流程、武器当前装备状态、绘制、镜头、发声、主循环
- 规格依据：`jonesrbo7-star/game-asset-base` PR #2，commit `c46e04299fd3e7a94dccaaffc4dea9e752568894`，`specs/spec.md`
- 契约：`docs/interface-contract.md`

仓库根目录的 `numbers/` 是先前的 Python 数值包，不是本契约的入口。本模块不读取那个包。

## 入口与导出

入口是 ES module。`modules/numbers/package.json` 的 `type` 为 `module`，供 Node.js 把 `index.js` 当作 ES module 加载。

| 导出名 | 种类 | 参数 | 返回值 |
| --- | --- | --- | --- |
| `SPEC` | 常量 | 无 | 冻结对象。字段为 `initialScore: 0`、`initialWave: 1`、`initialShield: 5`、`shieldMax: 5`、`primaryFireIntervalSec: 0.12`、`primaryFireIntervalToleranceSec: 0.02`、`invulnerableSec: 0.8`、`scorePerWaveFactor: 25`、`firstWaveSpawnCount: 7`、`requiredLastWave: 10` |
| `ALIGN` | 常量 | 无 | 冻结对象。`secondaryProjectilesPerShot: 3`，`secondarySpreadAnglesRad: [-0.22, 0, 0.22]`，`projectileSpeedPxPerSec: 760`，`projectileHitRadius: 4`。这些是对齐参数，不是规格写死公式 |
| `spawnCount` | function | `wave: number` | `number`。波次 1 为 7；`W >= 2` 为 `5 + W * 2`。`wave` 不是整数或小于 1 时抛出 `RangeError` |
| `targetHp` | function | `wave: number` | `number`，`2 + Math.floor(wave / 3)`。`wave` 不是整数或小于 1 时抛出 `RangeError` |
| `scoreDeltaOnDestroy` | function | `wave: number` | `number`，`25 * wave`。`wave` 不是整数或小于 1 时抛出 `RangeError` |
| `nextShieldOnWaveEnter` | function | `shield: number` | `number`，`Math.min(5, shield + 1)` |
| `isWaveTenVictory` | function | `sessionLike: { wave: number, shield: number }`，`targets: Array<{ destroyed: boolean }>`，`spawnedThisWave: number` | `boolean`。仅当 `wave === 10`、`shield >= 1`、`spawnedThisWave === spawnCount(10)`、`targets.length === spawnedThisWave` 且每个目标 `destroyed === true` |
| `isDefeat` | function | `sessionLike: { shield: number }` | `boolean`。仅当 `shield === 0` |
| `reduceHp` | function | `hp: number` | `{ hp: number, destroyed: boolean }`，即 `{ hp: hp - 1, destroyed: hp - 1 <= 0 }`。不改分数。`hp` 不是大于 0 的有限数时抛出 `RangeError` |
| `createSession` | function | 无 | `NumbersSession`。分数 0、波次 1、护盾 5、开火冷却 0、无敌剩余 0、`timeFrozen` 为 false |
| `resetSession` | function | `session: NumbersSession` | 同一个 `NumbersSession`。写回分数 0、波次 1、护盾 5，开火冷却与无敌剩余置 0，`timeFrozen` 置 false |
| `getState` | function | `session: NumbersSession` | 浅拷贝：`score`、`wave`、`shield`、`shieldMax: 5`、`fireCooldownRemainingSec`、`invulnerableRemainingSec`、`timeFrozen`。改返回值不影响会话 |
| `setTimeFrozen` | function | `session: NumbersSession`，`frozen: boolean` | `void`。写入 `timeFrozen` |
| `tickTimers` | function | `session: NumbersSession`，`dtSec: number` | `void`。`timeFrozen` 为真时不改剩余时间；否则两个剩余时间减去 `dtSec`，下限为 0 |
| `isInvulnerable` | function | `session: NumbersSession` | `boolean`。仅当 `invulnerableRemainingSec > 0` |
| `canFire` | function | `session: NumbersSession` | `boolean`。冷却剩余 `<= 0` 且未冻结。不读取 `primaryFireIntervalToleranceSec` |
| `commitFire` | function | `session: NumbersSession` | `boolean`。不能开火时返回 false 且不改冷却。能开火时把 `fireCooldownRemainingSec` 设为 0.12 并返回 true |
| `applyDestroyScore` | function | `session: NumbersSession` | `{ score: number, delta: number, wave: number }`。分数增加 `25 * session.wave` |
| `applyShieldHit` | function | `session: NumbersSession` | `{ applied: boolean, shield: number, previousShield: number, invulnerableRemainingSec: number, defeat: boolean }`。已无敌时不改护盾、不改无敌剩余，`applied` 为 false。否则护盾减 1，无敌剩余设为 0.8，`applied` 为 true。护盾已经是 0 时抛出 `Error`，不得减成负数。`timeFrozen` 为真时抛出 `Error` |
| `applyWaveEnter` | function | `session: NumbersSession` | `{ wave: number, shield: number }`。仅当 `wave` 是 1 到 9 的整数且 `shield >= 1`：先把 `wave` 加 1，再把 `shield` 设为 `nextShieldOnWaveEnter(原护盾)`。`wave >= 10`、`wave < 1` 或 `shield < 1` 时抛出 `Error`，会话保持原样 |
| `getWeapon` | function | `id: 'primary' \| 'secondary'` | 冻结的 `WeaponDef` 拷贝。未知 `id` 抛出 `RangeError` |
| `listWeapons` | function | 无 | `[WeaponDef, WeaponDef]`，顺序为主炮、副武器 |
| `weaponsDiffer` | function | `a: WeaponDef`，`b: WeaponDef` | `boolean`。仅当 `projectilesPerShot` 不同或 `trajectory` 不同 |
| `createProjectileDescriptors` | function | `weaponId: 'primary' \| 'secondary'`，`origin: { x: number, y: number }`，`aimAngleRad: number` | 描述数组，长度等于 `projectilesPerShot`。第 `i` 个角度为 `aimAngleRad + spreadAnglesRad[i]`，`vx = cos(角度) * projectileSpeedPxPerSec`，`vy = sin(角度) * projectileSpeedPxPerSec`，位置等于 `origin`，`pierce` 为 false。未知 `weaponId` 抛出 `RangeError` |
| `setNumbersLogger` | function | `listener: NumbersLogger \| null` | `void` |
| `clearNumbersLogger` | function | 无 | `void` |
| `setClock` | function | `clockMs: () => number` | `void`。只影响日志时间戳。计时使用传入的 `dtSec` |

主炮查询结果：`projectilesPerShot === 1`，`trajectory === 'straight'`，`fireIntervalSec === 0.12`，`spreadAnglesRad` 为 `[0]`，`pierce === false`，弹速 760。副武器：`projectilesPerShot === 3`，`trajectory === 'spread'`，`spreadAnglesRad` 为 `[-0.22, 0, 0.22]`，`fireIntervalSec === 0.12`，`pierce === false`，弹速与主炮相同。两者共用会话里的同一冷却。

## 依赖

- 本模块导入：无
- 允许调用本模块的一方：总装、碰撞模块、关卡模块
- 明确不导入：渲染、镜头、音频、主循环，以及碰撞、AI、关卡模块

## 如何调用

播放中，总装或上游模块传入真实时间增量。数值模块不采集输入，也不绘制。

```javascript
import {
  createSession,
  canFire,
  commitFire,
  tickTimers,
  applyDestroyScore,
  applyShieldHit,
  applyWaveEnter,
  getState,
  getWeapon,
  createProjectileDescriptors,
} from './index.js';

const session = createSession();
tickTimers(session, dtSec);
if (canFire(session)) {
  commitFire(session);
  const shots = createProjectileDescriptors(getWeapon('primary').id, origin, aimAngleRad);
}
applyDestroyScore(session);
applyShieldHit(session);
applyWaveEnter(session);
getState(session);
```

暂停中：调用 `setTimeFrozen(session, true)`。此后 `tickTimers` 不减少开火冷却和无敌剩余，`canFire` 为 false，`applyShieldHit` 抛出 `Error`。恢复时调用 `setTimeFrozen(session, false)`，冷却和无敌从冻结值继续。只有 `resetSession(session)` 才回到分数 0、波次 1、护盾 5。

`SPEC.primaryFireIntervalToleranceSec` 只说明测量容差。`commitFire` 成功时写入的冷却正好是 0.12 秒。

## 状态字段

| 字段 | 类型 | 初始值 | 谁可以改 |
| --- | --- | --- | --- |
| `score` | number | 0 | 数值模块 `applyDestroyScore`、`resetSession`。击毁加分：`25 * 当前波次` |
| `wave` | number | 1 | 数值模块 `applyWaveEnter`、`resetSession`。`applyWaveEnter` 在波次已经大于等于 10 时抛错，不把胜利推迟到第 11 波 |
| `shield` | number | 5 | 数值模块 `applyShieldHit`、`applyWaveEnter`、`resetSession`。上限 5。进波：`min(5, shield + 1)`。护盾变为 0 即失败 |
| `fireCooldownRemainingSec` | number | 0 | 数值模块 `commitFire`、`tickTimers`、`resetSession`。成功开火写入 0.12。对齐用的副武器不另设射速 |
| `invulnerableRemainingSec` | number | 0 | 数值模块 `applyShieldHit`、`tickTimers`、`resetSession`。有效受击后为 0.8。无敌期间再次受击不重置、不延长 |
| `timeFrozen` | boolean | false | 数值模块 `setTimeFrozen`、`resetSession` |
| `shieldMax` | 5 | 只出现在 `getState` 的返回值，固定为 5 | 数值模块返回，不写入会话 |

`ALIGN` 里的副武器弹体数、散射角、弹速和弹体半径是对齐参数，不是规格写死公式。

## 日志钩子

- 注册函数：`setNumbersLogger`
- 清除函数：`clearNumbersLogger`
- 时钟函数：`setClock`。默认使用 `performance.now`，没有该函数时用 `Date.now`。计时逻辑不读这个时钟
- 事件名：`reset`、`score`、`shield-hit`、`shield-ignored`、`wave-enter`、`fire-commit`、`invulnerability-start`、`timer-frozen`
- `formulaId`：`score-25-times-wave`、`shield-minus-one`、`shield-ignored-while-invulnerable`、`invulnerable-0.8`、`shield-min-5-plus-one`、`primary-fire-interval-0.12`、`initial-0-1-5`。时间冻结事件使用 `timer-frozen`，它不是规格公式
- 每条记录的必填字段：`timestampMs`、`module`、`event`、`input`、`output`
- 不注册监听器时，规格状态仍然按契约写入。先写状态，再调用监听器；监听器抛错不会回滚已经写好的状态

## 证据索引

| caseId | 规格节 | 规格行 | 日志 |
| --- | --- | --- | --- |
| `numbers-initial-state` | 2.7.1 | 11 | `evidence/logs/numbers-initial-state.jsonl` |
| `numbers-spawn-count-waves-1-to-10` | 2.7.1、2.7.2 | 11 | `evidence/logs/numbers-spawn-count-waves-1-to-10.jsonl` |
| `numbers-target-hp-waves-1-to-10` | 2.7.1 | 11 | `evidence/logs/numbers-target-hp-waves-1-to-10.jsonl` |
| `numbers-score-delta-waves-1-to-10` | 2.7.1 | 13 | `evidence/logs/numbers-score-delta-waves-1-to-10.jsonl` |
| `numbers-shield-on-wave-enter` | 2.7.1、2.7.3 | 11 | `evidence/logs/numbers-shield-on-wave-enter.jsonl` |
| `numbers-primary-interval` | 2.7.4 | 12 | `evidence/logs/numbers-primary-interval.jsonl` |
| `numbers-fire-gate-ignores-tolerance` | 2.7.4 | 12 | `evidence/logs/numbers-fire-gate-ignores-tolerance.jsonl` |
| `numbers-invulnerability` | 2.7.3 | 9 | `evidence/logs/numbers-invulnerability.jsonl` |
| `numbers-victory-predicate` | 2.7.3 | 11 | `evidence/logs/numbers-victory-predicate.jsonl` |
| `numbers-defeat-predicate` | 2.7.3 | 11 | `evidence/logs/numbers-defeat-predicate.jsonl` |
| `numbers-restart` | 2.7.1 | 11 | `evidence/logs/numbers-restart.jsonl` |
| `numbers-weapons-differ` | 2.7.4 | 12 | `evidence/logs/numbers-weapons-differ.jsonl` |
| `numbers-frozen-timers` | 2.11 | 19 | `evidence/logs/numbers-frozen-timers.jsonl` |

重跑命令：

```bash
node evidence/run.mjs
```

在 `modules/numbers/` 下执行。期望输出来自接口契约第 11.4 节，不在本 README 里改写。本目录不提供浏览器验收录像，也不提供帧率或内存数据。
