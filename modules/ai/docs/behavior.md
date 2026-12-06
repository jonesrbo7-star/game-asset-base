# 熔岩彗星行为图

运动由接口契约规定：生成时瞄准一次，之后速度不变。前摇是沿这条直线读出来的相位，不改 `vx`、`vy`，也不表示已经造成伤害。

暂停不是本模块里的状态。总装在暂停或失焦时不要调用 `stepLavaComet`，也不要把这段时间补进下一次 `dtSec`。若传入 `dtSec === 0`，位置保持不变。

## 状态机

下面的状态是观察结果，不是写在彗星对象上的字段。碰撞模块负责相交和护盾，数值模块负责生命值。

```mermaid
stateDiagram-v2
  [*] --> planned: planLavaCometEntry
  planned --> inbound: 速度已锁定
  inbound --> approach: 进入战场后速度仍相同
  approach --> telegraph: 到被保护对象的距离小于等于观察距离
  telegraph --> telegraph: stepLavaComet 只做 x+=vx*dt y+=vy*dt
```

`planned` 的入场规则：

- `spawnIndex` 偶数从左，奇数从右。
- 左侧 `x = -28`，右侧 `x = playfield.width + 28`。
- `y = playfield.height * (2 + spawnIndex % 4) / 8`。
- `vx, vy` 是生成点指向当时被保护对象的单位向量乘 90。

在 1280×720、被保护对象 `(640, 396)`、`spawnIndex` 0 时，生成点是 `(-28, 180)`，方向向右。

## 行为树

每帧只做步进。不在步进里重新选择左右，也不重新瞄准。

```mermaid
flowchart TD
  root["选择器 熔岩彗星"] --> once["序列 只规划一次"]
  once --> side["偶数左侧 奇数右侧"]
  once --> place["贴在左右外侧 高度按 spawnIndex"]
  once --> aim["速度只瞄准一次 每秒 90 像素"]
  root --> step["动作 步进 x += vx * dtSec"]
  root --> cue["动作 读取派生前摇 不写回速度"]
```

## 前摇

`deriveLavaCometCue` 用彗星中心到被保护对象中心的距离。

- 距离大于 180：`cue` 为 `none`，相位 0。
- 距离小于等于 180：`cue` 为 `lava-charge`，相位从 0 增加到 1。
- 180 是呈现阈值，约两秒直线飞行。它不是碰撞半径，也不是对齐参数里的 28。

渲染必须画出 `lava-charge`。彗星在前摇期间仍以生成时的速度直线飞行，不能为了「前摇」把速度乘一个系数。玩家能顺着这条不变的直线看出要往哪边让，或者开枪打掉它。

打掉与否由碰撞和数值模块决定。本模块的对象里没有生命值。

## 时序

```mermaid
sequenceDiagram
  participant Level as 关卡
  participant AI as AI
  participant View as 渲染
  participant Hit as 碰撞
  Level->>AI: planLavaCometEntry
  AI->>View: 位置与恒定速度
  loop 每个真实 dtSec
    Level->>AI: stepLavaComet
    AI->>View: deriveLavaCometCue
  end
  Note over Hit: 相交和护盾不在 AI
```
