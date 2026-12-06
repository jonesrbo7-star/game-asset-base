# 碰撞

## 模块说明

- 模块名：`collision`
- 对应子 bot：碰撞Bot
- 入口：`modules/collision/index.js`
- 本模块负责：碰撞盒与圆的相交查询，以及弹体命中、击毁加分、护盾与无敌在同一帧内的结算。查询包含边界接触。结算按契约第 7.2 节的顺序调用数值模块。
- 本模块不负责：渲染、镜头、音频、主循环、波次生成、武器切换、熔岩彗星的移动规划。分数、护盾、无敌时长和击毁加分的公式属于数值模块。可选的落地起跳在 `src/` 里，不是核心功能 C1–C22，也不是总装入口。
- 规格依据：`jonesrbo7-star/game-asset-base` PR #2，commit `c46e04299fd3e7a94dccaaffc4dea9e752568894`，`specs/spec.md`
- 契约：`docs/interface-contract.md`

`src/` 保留已交付的命中盒、扫掠防穿模、落地和可选跳跃，供 `npm test` 使用。总装不得把 `src/index.js` 当作入口。

## 入口与导出

| 导出名 | 种类 | 参数 | 返回值 |
| --- | --- | --- | --- |
| `intersects` | function | `a: Bounds`, `b: Bounds` | `boolean`。按 `shape` 分派。未知 `shape` 抛出 `TypeError`。不写日志，不改会话 |
| `intersectAabbAabb` | function | `a: Aabb`, `b: Aabb` | `boolean`。边界接触算相交。不写日志，不改会话 |
| `intersectCircleCircle` | function | `a: Circle`, `b: Circle` | `boolean`。`dx*dx+dy*dy <= (r1+r2)^2`。不写日志，不改会话 |
| `intersectAabbCircle` | function | `box: Aabb`, `circle: Circle` | `boolean`。圆心在矩形内算相交。不写日志，不改会话 |
| `step` | function | `input: CollisionStepInput`（`frameIndex`, `timestampMs`, `session`, `projectiles`, `targets`, `player`, `protectedObject`, `onProjectileHit`, `onShieldHit`） | `{ events: CollisionEvent[], defeat: boolean }`。缺少任一回调抛出 `TypeError`。`session.timeFrozen === true` 抛出 `Error`，并且不结算伤害 |
| `setCollisionLogger` | function | `listener: CollisionLogger \| null` | `void`。不是函数也不是 `null` 时抛出 `TypeError` |
| `clearCollisionLogger` | function | 无 | `void` |

`Bounds` 是 `Aabb` 或 `Circle`。`Aabb` 的 `shape` 为 `"aabb"`，`x`/`y` 是左上角。`Circle` 的 `shape` 为 `"circle"`，`x`/`y` 是圆心。`y` 向下增大。

## 依赖

- 本模块导入：`../numbers/index.js`（`reduceHp`、`applyDestroyScore`、`applyShieldHit`、`isInvulnerable`、`isDefeat`）
- 允许调用本模块的一方：总装
- 明确不导入：渲染、镜头、音频、主循环、`modules/ai`、`modules/levels`

## 如何调用

播放中，总装每渲染帧调用一次 `step`。`dtSec` 不传入 `step`；暂停或失焦期间不要调用 `step` 来结算伤害。本帧新生成的弹体从下一帧才放进 `projectiles`。

暂停中，会话 `timeFrozen` 为真。此时调用 `step` 会抛出 `Error`，生命值、分数和护盾都不变。

```javascript
import { createSession } from "../numbers/index.js";
import { clearCollisionLogger, setCollisionLogger, step } from "./index.js";

const session = createSession();
setCollisionLogger((record) => {
  // record.module === "collision"
});

const playing = step({
  frameIndex: 1,
  timestampMs: 16,
  session,
  projectiles,
  targets,
  player,
  protectedObject,
  onProjectileHit(event) {},
  onShieldHit(event) {},
});
// playing.events 已包含本帧全部结算；playing.defeat 为结算后的失败判定

clearCollisionLogger();
```

## 状态字段

| 字段 | 类型 | 初始值 | 谁可以改 |
| --- | --- | --- | --- |
| 碰撞日志监听器 | `function \| null` | `null` | 碰撞模块，经 `setCollisionLogger` / `clearCollisionLogger` |
| `session.score` | number | 0 | 数值模块 `applyDestroyScore`。击毁加分公式 `25 × 当前波次` 不在碰撞模块里 |
| `session.shield` | number | 5 | 数值模块 `applyShieldHit`。护盾减 1 不在碰撞模块里。进波 `min(5, shield + 1)` 不属于本模块 |
| `session.invulnerableRemainingSec` | number | 0 | 数值模块 `applyShieldHit`。无敌时长不在碰撞模块里。无敌期间碰撞模块不调用 `applyShieldHit`，也不改剩余时间 |
| `session.timeFrozen` | boolean | false | 数值模块。为真时本模块拒绝结算 |
| `target.hp` | number | 关卡或夹具写入 | 碰撞 `step` 写回 `reduceHp` 的结果。一次有效命中减 1 由数值模块计算 |
| `target.alive` / `target.collidable` / `target.destroyed` | boolean | 关卡或夹具写入 | 仅当 `reduceHp` 报告击毁时，由 `step` 把目标标成不可碰撞。撞盾不把目标标成击毁 |
| `projectile.alive` | boolean | 关卡或夹具写入 | 与目标相交后，`step` 把它设为 `false` |

`src/` 里的重力、落地和可选跳跃使用自己的内部调参。那些字段不是本入口的会话，也不是规格写死公式。可选跳跃不是 C1–C22。

## 日志钩子

- 注册函数：`setCollisionLogger`
- 清除函数：`clearCollisionLogger`
- 事件名：`projectile-target`、`target-actor`，证据断言行使用 `assert`
- 每条记录的必填字段：`timestampMs`、`module`、`event`、`input`、`output`
- 不注册监听器时，规格状态仍然按契约写入

放进返回值 `events` 的每一条，都会先同步交给监听器（若已注册），并带上 `module: "collision"`。`intersects` 等查询不记日志。

## 证据索引

| caseId | 规格节 | 规格行 | 日志 |
| --- | --- | --- | --- |
| `collision-query-aabb` | 2.5 | 8 | `evidence/logs/collision-query-aabb.jsonl` |
| `collision-query-circle` | 2.5 | 8 | `evidence/logs/collision-query-circle.jsonl` |
| `collision-query-aabb-circle` | 2.5 | 8、9 | `evidence/logs/collision-query-aabb-circle.jsonl` |
| `collision-projectile-hit-same-frame` | 2.5 | 8 | `evidence/logs/collision-projectile-hit-same-frame.jsonl` |
| `collision-destroy-and-score` | 2.5、2.7.1 | 8、13 | `evidence/logs/collision-destroy-and-score.jsonl` |
| `collision-shield-player` | 2.5、2.7.3 | 9 | `evidence/logs/collision-shield-player.jsonl` |
| `collision-shield-protected` | 2.4、2.5 | 9 | `evidence/logs/collision-shield-protected.jsonl` |
| `collision-invulnerable-ignores` | 2.5、2.7.3 | 9 | `evidence/logs/collision-invulnerable-ignores.jsonl` |
| `collision-miss` | 2.5 | 8、9 | `evidence/logs/collision-miss.jsonl` |
| `collision-logger` | 2.5 | 8、9 | `evidence/logs/collision-logger.jsonl` |

重跑命令：

```bash
node evidence/run.mjs
```

期望输出来自接口契约第 11.4 节，不在本 README 里改写。本目录不提供浏览器验收录像，也不提供帧率或内存数据。
