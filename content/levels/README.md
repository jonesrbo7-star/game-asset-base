# 横版波次关卡

规格没有指定关卡输出目录。本目录 `content/levels/` 只放关卡和内容：空间布局、节奏、挑战、胜负，以及开始、暂停、继续、失焦和重新开始。后续集成直接读取这里的数据和流程接口。

对照规格是仓库里的 `specs/spec.md`（commit `c46e04299fd3e7a94dccaaffc4dea9e752568894`）。空间来自把 Comet Guard（`https://github.com/jonesrbo7-star/opengame` 的 `templates/games/comet-guard`，commit `ea55c73cc96c466b317fcfa50458babc8d68f9dd`）的守点、波次、护盾和射击循环映射到固定镜头的横版单屏。本目录不含该模板的源代码，也不是可玩的完整游戏。

## 范围

本目录包含：

- 一屏横版空域：地面水平轴、左右各三扇入口、空间站、玩家起始点、HUD 预留。
- 第 1 波到第 10 波的入口编排和节奏。第 5 波同时打开三条走廊，供高强度战斗取景。没有第 11 波。
- 开始、暂停、继续、失焦、胜利、失败、重新开始的流程。暂停和失焦会冻结流程时钟，并原样保住调用方交给它的局面快照。
- 胜利和失败的界面文案。失败界面带上当前波次，并留出外部分数文本。

本目录不包含，调用方也不要到这里找：

- 碰撞检测和物理。
- 伤害、生命、护盾点数、分数、生成数量、成长和难度曲线。
- 敌人 AI。
- 射击、音效、分辨率验收和性能日志。

护盾是否已经归零、护盾是否仍满足胜利条件、本波配额是否生成完并且目标是否都已离开可碰撞状态，都由调用方在 `tick` 时回答。本流程不读取这些数字。进入下一波时，调用方自己按规格处理护盾恢复。

## 布局图和节奏注释

每一波都有布局图和节奏注释，两处都要看：

| 波次 | 布局图与节奏注释 | 矢量布局图（底部同时写着节奏） |
| --- | --- | --- |
| 第 1 波 | `content/levels/waves/wave-01.md` 的「布局图」「节奏注释」 | `content/levels/waves/wave-01.svg` |
| 第 2 波 | `content/levels/waves/wave-02.md` 的「布局图」「节奏注释」 | `content/levels/waves/wave-02.svg` |
| 第 3 波 | `content/levels/waves/wave-03.md` 的「布局图」「节奏注释」 | `content/levels/waves/wave-03.svg` |
| 第 4 波 | `content/levels/waves/wave-04.md` 的「布局图」「节奏注释」 | `content/levels/waves/wave-04.svg` |
| 第 5 波 | `content/levels/waves/wave-05.md` 的「布局图」「节奏注释」 | `content/levels/waves/wave-05.svg` |
| 第 6 波 | `content/levels/waves/wave-06.md` 的「布局图」「节奏注释」 | `content/levels/waves/wave-06.svg` |
| 第 7 波 | `content/levels/waves/wave-07.md` 的「布局图」「节奏注释」 | `content/levels/waves/wave-07.svg` |
| 第 8 波 | `content/levels/waves/wave-08.md` 的「布局图」「节奏注释」 | `content/levels/waves/wave-08.svg` |
| 第 9 波 | `content/levels/waves/wave-09.md` 的「布局图」「节奏注释」 | `content/levels/waves/wave-09.svg` |
| 第 10 波 | `content/levels/waves/wave-10.md` 的「布局图」「节奏注释」 | `content/levels/waves/wave-10.svg` |

共用空域的总图在 `content/levels/diagrams/arena.md` 的「布局图」和 `content/levels/diagrams/arena.svg`。节拍词汇在 `content/levels/pacing-legend.md`。这些图是示意图，不是游戏画面，不能当作规格要求的运行截图。

## 集成

数据源是 `catalog.mjs`。提交里的 JSON 必须和它一致。集成方读取 JSON 即可。

```javascript
import { createSession } from './flow/session.mjs';
import { loadContent } from './flow/load.mjs';

const session = createSession(loadContent(), {
  onEnterWave({ wave, reason }) {
    // 读取 wave.pacing。reason 为 start、restart 或 advance。
    // 只有 advance 时才按规格恢复护盾。本函数不计算护盾。
  },
  onPause() {
    // 停住生成、敌人位移、伤害结算和音频。
  },
  onResume({ world }) {
    // world 是暂停或失焦时原样冻住的快照。从这些值继续，不要重置波次。
  },
  onVictory({ waveNumber, scoreText }) {},
  onDefeat({ waveNumber, scoreText }) {
    // 界面显示 waveNumber，并把 scoreText 当作外部分数文本。
  },
  onRestart({ playerAnchorId }) {
    // 把角色放回 player-start。分数和护盾回到规格里的初始状态，数值不在本包。
  },
});

session.start();
session.tick(dt, {
  isWaveResolved: (waveNumber) => false,
  isShieldDepleted: () => false,
  isShieldIntact: () => true,
  readScoreText: () => '',
});
```

`loadContent` 只在 Node 里读文件。浏览器里自行取 JSON，把组装后的对象交给 `createSession`。组装结果要和 `catalog.mjs` 的 `levelPack` 同形。

暂停键是 P、Esc 或暂停控件，对应 `pause(snapshot)`。`snapshot` 必须能被结构化克隆；没有额外数据时传 `null`。本流程不解释快照里的字段。继续对应 `resume()`。失焦对应 `notifyBlur(snapshot)`，获得焦点对应 `notifyFocus()`，获得焦点不会继续。重新开始对应 `restart()`，只会在对局、暂停、失焦、胜利或失败时接受。

进行中的 `tick` 先看查询，再推进 `runClock` 和 `waveClock`。暂停、失焦、胜利和失败都不推进这两个时钟。进入下一波只把 `waveClock` 归零。调用方若要让生成计时跟着冻结，就用 `getClocks()`，不要用墙钟。每一拍占多少秒不在本目录。

两个护盾查询互相矛盾时，以「已经归零」为准，进入失败。终波已经清场，但「护盾仍在」为否时，停在第 10 波，不进入胜利，也不生成第 11 波。

## 重新生成和检查

```bash
node content/levels/render-diagrams.mjs
node --test content/levels/flow/session.test.mjs content/levels/flow/content.test.mjs
```

生成文件清单见 `OUTPUTS.md`。手写文件是本 README、`pacing-legend.md`、`catalog.mjs`、`render-diagrams.mjs`，以及 `flow/` 下的 `validate.mjs`、`session.mjs`、`load.mjs`、`index.mjs`、`session.test.mjs` 和 `content.test.mjs`。
