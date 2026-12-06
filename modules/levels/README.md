# 关卡模块

## 模块说明

- 模块名：`levels`
- 对应子 bot：关卡Bot
- 入口：`modules/levels/index.js`
- 本模块负责：开始界面、进入第 1 波、第 1 波到第 10 波的推进、暂停、继续、胜利、失败、重新开始；被保护对象；当前武器（开局默认主炮）；按数值模块给出的数量和生命值调度熔岩彗星，并调用 AI 规划入场与步进。
- 本模块不负责：碰撞结算、伤害和护盾公式、敌人怎么选择路线的实现、渲染、镜头、音频、玩家坐标、HUD 绘制。分数、波次、护盾从数值会话读取，不在这里重算。
- 规格依据：`jonesrbo7-star/game-asset-base` PR #2，commit `c46e04299fd3e7a94dccaaffc4dea9e752568894`，`specs/spec.md`
- 契约：`docs/interface-contract.md`（撰写时的 commit `2736c134c1b37e45bf2d110525d6d84fd2425c8e`，PR #6）。本分支没有这份文件，因为契约 PR 尚未并入当前基线。
- 已有关卡内容：空间布局、节奏注释和挑战设计仍在 `content/levels/`，本入口不改那些文件，也不把示意图再画一遍。运行时的被保护对象圆心和彗星入场坐标按契约执行，以便和数值、AI 拼装；设计图仍以 `content/levels/waves/wave-01.md` 至 `wave-10.md` 为准。

## 入口与导出

| 导出名 | 种类 | 参数 | 返回值 |
| --- | --- | --- | --- |
| `ALIGN` | 常量 | 无 | `{ spawnIntervalSec: 0.8, protectedObjectRadius: 36 }`，冻结对象。对齐参数，不是规格写死公式 |
| `createRun` | function | `options?: { width?: number, height?: number }` | `Run`。缺省宽 1280、高 720。不是有限正数时抛出 `RangeError` |
| `start` | function | `run: Run` | `void`。仅 `phase === 'start'`，否则抛出 `Error` |
| `pause` | function | `run: Run` | `void`。仅 `phase === 'wave'`，否则抛出 `Error` |
| `resume` | function | `run: Run` | `void`。仅 `phase === 'paused'`，否则抛出 `Error` |
| `restart` | function | `run: Run` | `void`。任意 `phase` 都可调用 |
| `switchWeapon` | function | `run: Run` | 数值模块的 `WeaponDef`。仅 `wave` 或 `paused`，否则抛出 `Error`。不重置开火冷却 |
| `getWeaponId` | function | `run: Run` | `'primary' \| 'secondary'` |
| `getHudState` | function | `run: Run` | `{ score, wave, shield, shieldMax, phase, weaponId, fireCooldownRemainingSec, invulnerableRemainingSec }`。分数、波次、护盾读自数值会话 |
| `getOutcome` | function | `run: Run` | `{ phase, score, wave, shield }` |
| `getProtectedObject` | function | `run: Run` | `ProtectedObject` |
| `getSpawnSchedule` | function | `wave: number` | `{ count, intervalSec }`。`count` 等于数值模块 `spawnCount(wave)`。波次不合法时由数值模块抛出 `RangeError` |
| `tick` | function | `run: Run, dtSec: number` | `void`。`phase` 不是 `wave` 时抛出 `Error`。`dtSec` 不是有限非负数、或大于 0.1 且不等于生成间隔时抛出 `RangeError` |
| `aimAngleToNearestTarget` | function | `run: Run, origin: { x: number, y: number }` | `number`。没有仍可碰撞的目标时为 `0` |
| `tryFire` | function | `run: Run, shot: { origin, aimAngleRad, aimMode }` | `Projectile[]`。不在 `wave` 或冷却未到时为空数组 |
| `resolveAfterCollision` | function | `run: Run` | `{ phase, score, wave, shield }`。`phase` 不是 `wave` 时抛出 `Error` |
| `setLevelsLogger` | function | `listener: LevelsLogger \| null` | `void` |
| `clearLevelsLogger` | function | 无 | `void` |
| `setClock` | function | `clockMs: () => number` | `void`。只影响日志时间戳 |

`tick` 的增量上限同时要满足契约两处写法：第 9.4 节要求单帧不超过 0.1 秒，第 11.4 节的生成用例又直接传入 0.8 秒。因此正好等于 `ALIGN.spawnIntervalSec` 的增量可以进入生成调度，比它更大的值抛出 `RangeError`。总装播放时仍应按第 5 节把更长的帧拆成不超过 0.1 秒的若干段。

## 依赖

- 本模块导入：`../numbers/index.js`、`../ai/index.js`。这是入口上的静态导入。
- 数值交件：PR #5，分支 `cursor/numeric-balance-system-5262`。任务里给出的 SHA `91f2fe2c83e1` 是该分支上的前一个提交，里面还没有 `modules/numbers/index.js`。本入口对照的是该 PR 当前头 `133b10b23dd9ada956987a5cffffd06b14e36c3a` 上的 JavaScript 入口，导出名称与契约第 6 节一致。数值模块不在本分支里。
- AI 交件：尚未提交，本分支没有 `modules/ai/index.js`。
- 允许调用本模块的一方：总装。
- 明确不导入：碰撞、渲染、镜头、音频、主循环。

只检出本分支时，`node evidence/run.mjs` 会在加载入口时因缺少这两个邻模块而失败。把 PR #5 的 `modules/numbers/` 和后续 AI 的 `modules/ai/` 放到同一棵树上之后，才能按下面的命令重跑。证据日志是在本工作区用 PR #5 的数值入口，加上一份未提交、只实现契约第 8 节签名的 AI 替身跑出来的。那份替身没有进入本 PR。正式 AI 若与契约第 8 节的入场规则一致，重跑应得到相同日志；若不一致，以重跑结果为准，不要把这份日志当成 AI 已经交件。

## 如何调用

播放中，且未暂停、未失焦。碰撞由总装调用，不在这里。

```javascript
import {
  createRun,
  getHudState,
  getProtectedObject,
  resolveAfterCollision,
  start,
  tick,
  tryFire,
} from './modules/levels/index.js';

const run = createRun();
start(run);
tick(run, dtSec);
if (pointerDown) {
  tryFire(run, { origin, aimAngleRad, aimMode: 'pointer' });
}
if (spaceDown) {
  tryFire(run, { origin, aimAngleRad: 0, aimMode: 'auto-nearest' });
}
// 总装接着调用 collision.step，再：
resolveAfterCollision(run);
getHudState(run);
getProtectedObject(run);
```

暂停中：若 `phase` 是 `wave`，调用 `pause(run)`。之后不要调用 `tick` 或 `tryFire`。继续时调用 `resume(run)`，不要改回第 1 波。只有 `restart(run)` 才回到初始分数、波次、护盾和主炮。开始界面还没进入 `wave` 时，不要因为失焦调用 `pause`。

## 状态字段

| 字段 | 类型 | 初始值 | 谁可以改 |
| --- | --- | --- | --- |
| `phase` | `'start' \| 'wave' \| 'paused' \| 'victory' \| 'defeat'` | `'start'` | 关卡模块 |
| `session.score` | number | `0`。规格写死初始分数，由数值模块写入 | 数值模块 |
| `session.wave` | number | `1`。规格写死初始波次；进波由数值模块 `applyWaveEnter` 写入 | 数值模块 |
| `session.shield` | number | `5`。规格写死初始护盾和上限；进波恢复是数值模块的 `min(5, shield + 1)` | 数值模块 |
| `session.fireCooldownRemainingSec` | number | `0`。开火冷却由数值模块写入，主炮间隔是数值模块的 0.12 秒 | 数值模块 |
| `session.invulnerableRemainingSec` | number | `0`。无敌时长由数值模块写入 | 数值模块 |
| `session.timeFrozen` | boolean | `false` | 数值模块，经 `pause` / `resume` 调用 |
| `playfield` | `{ width, height }` | 宽 1280、高 720，或 `createRun` 传入的正数 | 关卡模块在创建时 |
| `protectedObject` | `ProtectedObject` | 圆心 `(width / 2, height * 11 / 20)`，半径 36。半径是对齐参数，不是规格写死公式 | 关卡模块 |
| `targets` | `LavaTarget[]` | `[]` | 关卡模块。生命值来自数值模块 `targetHp` |
| `projectiles` | `Projectile[]` | `[]` | 关卡模块。弹体描述来自数值模块 |
| `weaponId` | `'primary' \| 'secondary'` | `'primary'` | 关卡模块 |
| `spawnedThisWave` | number | `0` | 关卡模块。上限是数值模块 `spawnCount` |
| `spawnCooldownSec` | number | `0.8`。对齐参数，不是规格写死公式 | 关卡模块 |

## 日志钩子

- 注册函数：`setLevelsLogger`
- 清除函数：`clearLevelsLogger`
- 事件名：`phase`、`spawn`、`weapon-switch`、`fire`、`wave-advance`、`victory`、`defeat`、`restart`、`blocked-victory`
- 每条记录的必填字段：`timestampMs`、`module`、`event`、`input`、`output`
- 不注册监听器时，规格状态仍然按契约写入。监听器抛错不会回滚已经写好的状态

`spawn` 的 `output` 含 `spawnIndex`、`entrySide`、`hp`、`wave`。`victory` 和 `defeat` 的 `output` 含 `score`、`wave`、`shield`。

## 证据索引

| caseId | 规格节 | 规格行 | 日志 |
| --- | --- | --- | --- |
| `levels-start-initial-hud` | 2.7.1、2.7.2 | 10、11 | `evidence/logs/levels-start-initial-hud.jsonl` |
| `levels-spawn-count-and-hp` | 2.7.1、2.7.5 | 11 | `evidence/logs/levels-spawn-count-and-hp.jsonl` |
| `levels-protected-object-hittable` | 2.4、2.7.5 | 2 | `evidence/logs/levels-protected-object-hittable.jsonl` |
| `levels-weapon-switch` | 2.7.4 | 12 | `evidence/logs/levels-weapon-switch.jsonl` |
| `levels-advance-shield` | 2.7.1 | 11 | `evidence/logs/levels-advance-shield.jsonl` |
| `levels-victory-wave-10` | 2.7.3 | 11 | `evidence/logs/levels-victory-wave-10.jsonl` |
| `levels-defeat-shows-wave-score` | 2.7.3 | 11 | `evidence/logs/levels-defeat-shows-wave-score.jsonl` |
| `levels-restart` | 2.7.1 | 10、11 | `evidence/logs/levels-restart.jsonl` |
| `levels-pause-freezes` | 2.11 | 19 | `evidence/logs/levels-pause-freezes.jsonl` |
| `levels-wave10-exit-not-victory` | 2.7.3 | 11 | `evidence/logs/levels-wave10-exit-not-victory.jsonl` |

重跑命令：

```bash
node evidence/run.mjs
```

期望输出来自接口契约第 11.4 节，不在本 README 里改写。本目录不提供浏览器验收录像，也不提供帧率或内存数据。

在只有本分支的树上，上面的命令会因为缺少 `modules/numbers/index.js` 和 `modules/ai/index.js` 而无法开始。十个用例都已用「PR #5 的数值入口 + 未提交的契约第 8 节 AI 替身」跑通一次；替身没有提交。因此本分支单独重跑目前是被挡住的，不是这十个用例本身没有实现。
