# AI 模块（熔岩彗星入场）

## 模块说明

- 模块名：`ai`
- 对应子 bot：AIBot
- 入口：`modules/ai/index.js`
- 本模块负责：熔岩彗星从画面左侧、右侧或左右两侧进入，并沿生成时瞄准的方向向被保护对象移动。位置更新使用调用方传入的 `dtSec`。
- 本模块不负责：生命值、分数、波次数量、护盾、碰撞相交、玩家输入、渲染、镜头、音频，以及暂停流程本身。总装在暂停或失焦时不要把时间补进 `dtSec`。
- 规格依据：`jonesrbo7-star/game-asset-base` PR #2，commit `c46e04299fd3e7a94dccaaffc4dea9e752568894`，`specs/spec.md`
- 契约：`docs/interface-contract.md`
- 行为图：`modules/ai/docs/behavior.md`
- 测试与录像分镜：`modules/ai/docs/testing.md`
- 本目录的日志不表示规格表已经通过。

源模板 Comet Guard（`templates/games/comet-guard`，commit `ea55c73cc96c466b317fcfa50458babc8d68f9dd`）把彗星撒在俯视圆周上再向心飞。本模块不使用那种生成。

## 入口与导出

| 导出名 | 种类 | 参数 | 返回值 |
| --- | --- | --- | --- |
| `ENTRY_POLICY` | 常量 | 无 | `'horizontal-sides'` |
| `ALIGN` | 常量 | 无 | `{ lavaCometSpeedPxPerSec: 90, lavaCometRadius: 28 }`，已冻结 |
| `chooseEntrySide` | function | `spawnIndex: number` | `'left' \| 'right'`。偶数 `left`，奇数 `right` |
| `planLavaCometEntry` | function | `{ playfield: { width, height }, protectedObject: { x, y }, spawnIndex: number }` | `CometMotion`：`{ x, y, vx, vy, entrySide, radius, policy }`。生成点与被保护对象重合时抛出 `RangeError` |
| `stepLavaComet` | function | `comet: { x, y, vx, vy }`，`protectedObject: { x, y }`，`dtSec: number` | `void`。负的或非有限的 `dtSec` 抛出 `RangeError`，并且不改位置。`dtSec === 0` 时位置与速度都不变 |
| `isSideEntry` | function | `motion`，`playfield: { width, height }` | `boolean` |
| `deriveLavaCometCue` | function | `comet: { x, y }`，`protectedObject: { x, y }` | `{ active, cue, phase, distance }`。附加导出，只读，不改速度，不表示伤害 |
| `CUE_DISTANCE_PX` | 常量 | 无 | `180`。呈现阈值，不是对齐参数 |
| `setAiLogger` | function | `listener: function \| null` | `void` |
| `clearAiLogger` | function | 无 | `void` |
| `setClock` | function | `clockMs: () => number` | `void`。不是函数时抛出 `TypeError` |

`CometMotion.policy` 固定为 `'horizontal-sides'`，`radius` 固定为 28。返回对象没有 `hp`、`score`、`wave`、`shield`。

`isSideEntry` 仅在下列同时成立时为真：`policy === 'horizontal-sides'`；`entrySide` 为 `left` 或 `right`；左侧 `x + radius <= 0` 且 `vx > 0`；右侧 `x - radius >= width` 且 `vx < 0`；`0 <= y <= height`。俯视样本、战场外的 `y`、朝外的水平速度都为假。

## 依赖

- 本模块导入：无
- 允许调用本模块的一方：总装，以及关卡模块
- 明确不导入：渲染、镜头、音频、主循环，以及数值、碰撞、关卡

## 如何调用

播放中：关卡按生成序号调用 `planLavaCometEntry` 一次，之后每帧用真实 `dtSec` 调用 `stepLavaComet`。渲染用 `deriveLavaCometCue` 画前摇，不要把返回值写回 `vx`、`vy`。

暂停中：不要调用 `stepLavaComet`。不要把暂停或失焦的时间加进恢复后的 `dtSec`。

```javascript
import {
  deriveLavaCometCue,
  planLavaCometEntry,
  stepLavaComet,
} from './modules/ai/index.js';

const playfield = { width: 1280, height: 720 };
const protectedObject = { x: 640, y: 396 };
const comet = planLavaCometEntry({
  playfield,
  protectedObject,
  spawnIndex: 0,
});

// 播放中。dtSec 来自真实时间，且由总装限制在 0 到 0.1 秒。
stepLavaComet(comet, protectedObject, dtSec);
const cue = deriveLavaCometCue(comet, protectedObject);

// 暂停中：不调用 stepLavaComet。
```

左右同时出现时，连续的 `spawnIndex` 会交替取左和右，不需要把 `side` 写成 `both`。

## 状态字段

| 字段 | 类型 | 初始值 | 谁可以改 |
| --- | --- | --- | --- |
| `policy` | `'horizontal-sides'` | `ENTRY_POLICY` | 规划时写入，之后不改 |
| `entrySide` | `'left' \| 'right'` | `chooseEntrySide(spawnIndex)` | 规划时写入，之后不改 |
| `x` | number | 左 `-28`，右 `playfield.width + 28` | `stepLavaComet` 加 `vx * dtSec` |
| `y` | number | `height * (2 + spawnIndex % 4) / 8` | `stepLavaComet` 加 `vy * dtSec` |
| `vx`, `vy` | number | 指向生成瞬间的被保护对象，速率 90 | 规划时写入。步进不改。90 是对齐参数，不是规格写死公式 |
| `radius` | number | 28 | 不改。28 是对齐参数，不是规格写死公式 |
| 前摇 `cue` / `phase` | 返回值，不存在彗星对象上 | 距离大于 180 时为 `none` | 只由 `deriveLavaCometCue` 读出。180 不是规格公式 |

本模块不保存分数、波次、护盾或生命值。那些公式属于数值模块：生命 `2 + floor(W / 3)`，击毁加分 `25 × W`，护盾进波 `min(5, 当前 + 1)`。

## 日志钩子

- 注册函数：`setAiLogger`
- 清除函数：`clearAiLogger`
- 时钟：`setClock`
- 事件名：`entry`、`step`
- 每条记录的必填字段：`timestampMs`、`module`、`event`、`policy`、`entrySide`、`input`、`output`
- 不注册监听器时，规划结果和步进仍然写回调用方传入的对象

`planLavaCometEntry` 在返回前记 `entry`。`stepLavaComet` 记 `step`。记录里没有分数字段，也没有生命值字段。`module` 为 `'ai'`。

## 证据索引

| caseId | 规格节 | 规格行 | 日志 |
| --- | --- | --- | --- |
| `ai-entry-sides` | 2.4、2.7.5 | 2 | `evidence/logs/ai-entry-sides.jsonl` |
| `ai-not-radial` | 2.4、2.7.5 | 2 | `evidence/logs/ai-not-radial.jsonl` |
| `ai-moves-toward-protected` | 2.7.5 |  | `evidence/logs/ai-moves-toward-protected.jsonl` |
| `ai-does-not-emit-numbers` | 2.7.5 |  | `evidence/logs/ai-does-not-emit-numbers.jsonl` |
| `ai-step-uses-dt` | 2.9 |  | `evidence/logs/ai-step-uses-dt.jsonl` |

重跑命令：

```bash
node evidence/run.mjs
```

期望输出来自接口契约第 11.4 节，不在本 README 里改写。本目录不提供浏览器验收录像，也不提供帧率或内存数据。
