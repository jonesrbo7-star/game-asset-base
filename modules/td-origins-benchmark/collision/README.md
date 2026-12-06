# 碰撞与物理反馈

## 模块说明

本模块是新塔防项目的碰撞检测与物理反馈层。它负责受击盒、沿预设路径行进、受保护出口事件、兵营单位与援军对非飞行敌人的阻挡、飞行敌人不受阻挡、兵营集结点重设、防穿透，以及阻挡单位离场后路径重新可通行。

它不负责伤害公式、护甲、魔抗、金币、生命、星级、波次编排、英雄技能、敌人决策、美术、音效或可玩整局。刷新冷却由调用方计时；本模块只提供补员放置钩子。

目录名 `td-origins-benchmark` 是调度给定的技术路径，不是产品标题。建议的后续组装目录（本模块不创建可玩整局）是 `games/tower-defense-origins-benchmark/`，同样只是技术路径。

仓库中没有面向本塔防项目的交件接口契约。main 上的 `docs/interface-contract.md` 属于另一项目，本模块不引用、不沿用、不修改它。下文的查询与步进接口是为本项目单独定义的，供组装层调用。

速度、半径、集结半径和 `dt` 都是调用方输入。证据与单元测试里的数字只是夹具，不是战役数值表。`EPSILON`（`1e-9`）和 `SEPARATION_ITERATIONS`（`4`）是几何求解参数，不是冷却或造价。

## 入口与导出

入口文件：`modules/td-origins-benchmark/collision/index.js`（ES module，仅命名导出）。

| 导出 | 作用 |
| --- | --- |
| `createWorld(options)` | 创建世界。`options.logger` 可选；`options.paths` 可一次放入多条路径 |
| `addPath(world, spec)` | 增加一条带入口与出口标签的折线路径 |
| `addBody(world, spec)` | 放入英雄、塔、弹体、兵营单位、援军或敌人 |
| `registerBarracks(world, spec)` | 登记兵营锚点、允许半径与当前集结点 |
| `setRally(world, barracksId, point)` | 在允许半径内重设集结点，或拒绝越界点 |
| `setMoveTarget(world, id, point)` | 给英雄或单位设直线移动目标；`null` 表示清除 |
| `killBody(world, id)` | 标记死亡。阻挡单位会放开路径 |
| `placeRespawnedBarracksUnit(world, spec)` | 放置一名新的兵营单位，不启动冷却 |
| `step(world, dt)` | 推进一个时间步，返回本步新事件 |
| `queryHitbox(world, id)` | 读取某个实体的当前受击盒 |
| `queryOverlaps(world, id, filter)` | 查询与该实体重叠的存活实体 |
| `hitTest(world, shape, filter)` | 用任意圆或轴对齐盒做命中查询 |
| `queryPathPose(world, pathId, distance)` | 路径弧长对应的坐标 |
| `queryBlockStations(world, pathId)` | 当前挡在该路径上的站点 |
| `drainEvents(world)` / `peekEvents(world)` | 取走或查看尚未取走的事件 |
| `getBody(world, id)` / `listBodies(world, filter)` | 读取实体快照 |
| `snapshot(world)` | 世界快照 |
| `shapesOverlap(a, b)` | 纯函数：两个形状是否重叠 |
| `sweepCircleAgainstShape(...)` | 纯函数：移动圆对静止形状的最早接触时间 |
| `BODY_KINDS` | `hero`、`tower`、`projectile`、`barracksUnit`、`reinforcement`、`enemy` |
| `EVENT_TYPES` | 本模块会发出的事件名 |
| `EPSILON` / `SEPARATION_ITERATIONS` | 几何容差与分离迭代次数 |

## 依赖

无运行时依赖。实现只使用 Node 内置模块与本目录源码，不导入 `modules/collision`、`modules/numbers`、`modules/ai`、`modules/levels` 或其他玩法目录。

需要 Node.js 18 或更新版本。

```bash
cd modules/td-origins-benchmark/collision
npm test
node evidence/run.mjs
```

`npm test` 跑单元测试。证据命令成功时向标准输出打印一行 JSON 并以退出码 0 结束，同时覆盖 `evidence/logs/*.jsonl` 与 `evidence/summary.json`。

## 如何调用

坐标由调用方定义，本模块不翻转 Y 轴。路径距离是从第一个路点起算的弧长。同一输入与同一个 `dt` 序列得到同一结果：遍历按 id 排序，不使用随机数。

### 路径与出口

`addPath` 可重复调用。每条路径至少两个路点，并带上调用方自己的 `entranceId` 与 `exitId`。敌人通过 `pathId` 与 `pathDistance` 走上其中一条。走到终点时发出一次 `exit-reached`。事件里只有敌人、路径、入口和出口标识，没有生命扣减。已经离开的敌人停在终点，后续步进不再重复发该事件。

### 阻挡

兵营单位与援军默认 `blocks: true`。侧向距离不超过 `blockRadius` 时，它们在路径投影处形成站点。未传入 `blockRadius` 时，缺省等于自身碰撞净空（圆半径，或矩形半宽与半高中的较大值），只表示贴身接触范围。

非飞行敌人每个步进最多前进 `speed * dt`，但不能越过站点的接触面，也不能从前方敌人的身体里穿过去。接触面按双方净空计算，使圆刚好相切而不是重叠。每个阻挡单位同时握住的敌人数量为 `slots`，缺省为 1；排在后面的地面敌人按净空排队。飞行敌人忽略站点和地面队列，继续沿路径走到出口。

`killBody` 作用于阻挡单位时，依次发出 `enemy-unblocked`（`reason: "blocker-died"`）、`blocker-died` 和 `path-cleared`。下一次 `step` 起，这段路径可以再走，直到新的阻挡单位占上。

### 集结点与补员

`registerBarracks` 需要锚点 `anchor` 和允许半径 `maxRadius`，二者都由调用方传入。`setRally` 在距离小于或等于 `maxRadius` 时接受新点，给现存兵营单位分配槽位并设置 `moveTarget`；超出半径则返回 `{ ok: false, reason: "out-of-radius" }` 并发出 `rally-rejected`，原目标不变。一名单位时槽位就在集结点上；多名单位时槽位落在半径为 `slotSpacing` 的圆环上。未传入 `slotSpacing` 时，圆环半径取这些单位最大净空的 2 倍，用来减少叠在同一个点上。

`placeRespawnedBarracksUnit` 要求已经登记的 `barracksId`。它放入一个存活的兵营单位，按当前集结点分槽，并发出 `barracks-unit-placed`。它不读取、不保存刷新时间。

### 步进顺序

`step(world, dt)` 要求 `dt >= 0`。顺序是：

1. 英雄、兵营单位、援军朝 `moveTarget` 移动，单步不会越过目标。
2. 仍重叠的实体圆做最多 4 次分离。
3. 刷新阻挡单位与路径的接触关系。离开路径范围时发出 `path-cleared`（`reason: "out-of-range"`）。
4. 敌人沿路径前进，并按上一节处理阻挡与出口。
5. 弹体沿 `vx/vy` 做连续扫描，对扫描结束时的目标位置取最早接触。缺省 `stopOnHit: true`，弹体停在接触点并变为非存活。事件是 `projectile-contact`，不含伤害数值。

查询函数不改状态，也不写日志。

### 最小例子

```js
import {
  addBody,
  addPath,
  createWorld,
  placeRespawnedBarracksUnit,
  registerBarracks,
  setRally,
  step,
} from "./index.js";

const world = createWorld({
  logger(event) {
    console.log(event.type, event.seq);
  },
});

addPath(world, {
  id: "causeway",
  entranceId: "outer-arch",
  exitId: "keep-door",
  waypoints: [
    { x: 0, y: 0 },
    { x: 400, y: 0 },
  ],
});

registerBarracks(world, {
  id: "pike-yard",
  anchor: { x: 80, y: 0 },
  maxRadius: 120,
  rally: { x: 80, y: 0 },
});

addBody(world, {
  id: "pike-a",
  kind: "barracksUnit",
  barracksId: "pike-yard",
  x: 80,
  y: 0,
  radius: 10,
  speed: 0,
});

addBody(world, {
  id: "marcher",
  kind: "enemy",
  pathId: "causeway",
  radius: 10,
  speed: 40,
});

step(world, 1);
setRally(world, "pike-yard", { x: 140, y: 0 });
placeRespawnedBarracksUnit(world, {
  id: "pike-b",
  barracksId: "pike-yard",
  x: 140,
  y: 0,
  radius: 10,
  speed: 30,
});
```

夹具里的 `40`、`10`、`120` 只说明调用形状，不是策划表。

## 状态字段

世界：

| 字段 | 含义 |
| --- | --- |
| `time` | 已累积的 `dt` |
| `bodies` | 实体表 |
| `paths` | 路径表 |
| `barracks` | 兵营锚点、允许半径、当前集结点 |
| `assignments` | 地面敌人 id → 当前握住它的阻挡单位 id |

实体快照：

| 字段 | 含义 |
| --- | --- |
| `id` / `kind` / `alive` | 标识、种类、是否存活。死亡实体不再参与命中与阻挡 |
| `flying` | 为真的敌人忽略阻挡与地面排队 |
| `shape` | `circle` 或 `aabb` |
| `x` / `y` | 当前位置。路径上的敌人由弧长换算，传入的坐标会被路径覆盖 |
| `radius` 或 `halfWidth` / `halfHeight` | 受击盒尺寸 |
| `speed` | 沿路径或朝目标的速率，单位与 `dt` 由调用方约定。缺省 0 |
| `vx` / `vy` | 弹体速度 |
| `pathId` / `pathDistance` / `exited` | 所在路径、弧长、是否已到达出口 |
| `blocks` / `blockRadius` / `slots` | 是否阻挡、侧向阻挡距离、同时握住的敌人数量 |
| `barracksId` | 兵营单位所属兵营 |
| `solid` | 是否参与静止重叠分离。兵营单位与援军缺省为真 |
| `immovable` | 塔缺省为真，分离时不被推开 |
| `moveTarget` | 直线移动目标 |
| `hitKinds` | 弹体可接触的种类。`null` 表示除自己以外的全部存活实体 |
| `stopOnHit` | 接触后是否停住。缺省为真 |
| `engagingPathIds` | 当前侧向距离内的路径 id |

`getBody` 在 id 不存在时返回 `null`。`killBody`、`queryHitbox`、`setMoveTarget` 遇到未知 id 会抛错。

## 日志钩子

`createWorld({ logger })` 的 `logger` 在每次状态事件发出时被调用，参数是冻结后的事件对象。不传入则只把事件留在队列里。查询不触发钩子。

每个事件都有 `type`、`time`（世界时间）和 `seq`（从 0 递增）。

| type | 何时 | 主要字段 |
| --- | --- | --- |
| `exit-reached` | 敌人第一次到达路径终点 | `enemyId`、`pathId`、`entranceId`、`exitId` |
| `enemy-blocked` | 地面敌人被某个单位握住 | `enemyId`、`blockerId`、`blockerKind`、`pathId`、`pathDistance` |
| `enemy-unblocked` | 握住关系结束 | `reason`：`blocker-died`、`out-of-range`、`retarget`、`exit`、`enemy-died` |
| `blocker-died` | 阻挡单位被 `killBody` | `bodyId`、`kind`、`barracksId` |
| `path-cleared` | 站点不再挡住该路径 | `reason`：`blocker-died` 或 `out-of-range`；另有 `pathId`、`stationDistance` |
| `rally-reset` | 集结点重设成功 | `barracksId`、`x`、`y`、`slots` |
| `rally-rejected` | 新点超出允许半径 | `distance`、`maxRadius` |
| `barracks-unit-placed` | 补员钩子放入单位 | `bodyId`、`barracksId`、`x`、`y` |
| `projectile-contact` | 弹体扫描到最早接触 | `projectileId`、`targetId`、`targetKind`、`x`、`y`、`sweepT` |

这些事件故意不含生命、星级、金币、伤害、护甲或冷却。

## 证据索引

证据是本模块的自测，不是规格总表的通过结论，也不包含浏览器或真机记录。

命令：

```bash
cd modules/td-origins-benchmark/collision && node evidence/run.mjs
```

| 日志 | 观察内容 |
| --- | --- |
| `evidence/logs/hitboxes.jsonl` | 英雄、塔、弹体、兵营单位、援军、敌人的受击盒与重叠查询 |
| `evidence/logs/path-follow.jsonl` | 折线跟随，以及第二条入口/路径互不串线 |
| `evidence/logs/exit-reached.jsonl` | 一次 `exit-reached`，带入口与出口标识，无生命字段 |
| `evidence/logs/barracks-blocks.jsonl` | 非飞行敌人被兵营单位停住 |
| `evidence/logs/reinforcement-blocks.jsonl` | 非飞行敌人被援军停住 |
| `evidence/logs/flying-ignores-blockers.jsonl` | 飞行敌人穿过兵营与援军并到达出口，弹体仍可接触它 |
| `evidence/logs/rally-reset.jsonl` | 越界集结点被拒绝；合法重设后单位移动到新点 |
| `evidence/logs/anti-tunnel.jsonl` | 大步长不能穿过阻挡或跳过薄目标；重叠的援军被分开 |
| `evidence/logs/blocker-death-respawn.jsonl` | 阵亡后路径清空，敌人继续前进；`placeRespawnedBarracksUnit` 放入的单位再次挡住 |
| `evidence/summary.json` | 上述场景的一行摘要的格式化副本 |

与规格的对应关系只说明这些自测覆盖了哪些可观察行为，不表示整行验收已通过：

| 规格位置 | 本模块证据 |
| --- | --- |
| §3.2 路径、多入口数据、集结点半径 | 路径跟随、出口事件、集结点重设 |
| §3.4 阻挡与飞行 | 兵营阻挡、援军阻挡、飞行穿过 |
| §3.6 援军作为阻挡单位 | 援军受击盒与阻挡；冷却与施放 UI 不在本模块 |
| A10 的集结点、地面阻挡、飞行不挡 | 日志级自测，没有战斗截图 |
| A15 中飞行忽略兵营/援军阻挡的部分 | 没有护甲或魔抗伤害系数 |
| A32 的补员放置 | 只有放置钩子。刷新时间由数值模块以后调用，本模块不写冷却 |

## 隔离声明

本项目未以 `2e3d1489` / PR #9 / `comet-guard-assembly` / comet-guard / jingyang-ridge 作为玩法或规格基础。

按规格单记录的模板索引结论（PR #1，head `38b91ab225f27f14624e8f951c1ca6e480d656a5`，当时尚未合入 main）：索引里没有可直接复用的塔防模板。`comet-guard` 是俯视守点射击，逻辑层评估为 rewrite，不是塔防模板。`jingyang-ridge` 是固定镜头三车道 Boss 战，逻辑层评估为 rewrite，不是塔防模板。本模块没有把这两套模板当作玩法或碰撞实现来源。

本模块也不修改 `specs/spec.md`、`specs/tower-defense-origins-benchmark/spec.md`、`games/comet-guard-assembly`、`modules/collision`、`modules/numbers`、`modules/ai` 或 `modules/levels`。
