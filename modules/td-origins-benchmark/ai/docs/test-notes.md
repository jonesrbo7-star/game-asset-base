# 测试说明

本文件说明如何在证据运行器里把每一种特殊能力和每一种首领机制至少触发一次，并核对路径行进、`dt` 边界，以及飞行与地面对阻挡报告的差别。

运行器不是规格表全表通过，也不构成游戏验收。它只证明本模块的敌人行为输出。

## 如何运行

在仓库根目录：

```bash
node modules/td-origins-benchmark/ai/evidence/run.mjs
```

在模块目录：

```bash
node evidence/run.mjs
```

通过时进程退出码为 0。标准输出只有一行 JSON。逐项记录打在标准错误。路径夹具是 `evidence/fixtures/paths.json`。运行器传给 `createEnemy` 的 `speed` 为 10，这是调用方给出的步长，不是图鉴里的数值。

夹具里有两条互不相关的路径，`lane-a` 与 `lane-b`，外加一条短出口 `short-exit`。模块源码不写死这些点。

## 路径行进

1. `fen-drifter` 放在 `lane-a`，`speed` 10。`updateEnemy(enemy, 0, {})` 后 `distance` 仍为 0。
2. `updateEnemy(enemy, 1, {})` 后 `distance` 为 10，坐标 `{ x: 10, y: 0 }`。
3. 再走 2 秒到达第一段终点 `{ x: 30, y: 0 }`。再走 1 秒进入竖段 `{ x: 30, y: 10 }`。
4. 另一名同种类放在 `lane-b`。走 1 秒后坐标为 `{ x: 100, y: 10 }`，与 `lane-a` 上的敌人互不影响。
5. `short-exit` 长度 30。`dt` 为 3 时姿态变为 `arrived`，事件 `reached-end` 只出现一次。再更新也不会移动。

`moss-dweller` 用大 `dt` 穿过中间路点时，会停在距离 30 的中间路点，姿态 `dwelling`，不会一次冲到出口。`releaseDwell` 或幡令 `surge` 之后才继续。

`odd-strider` 走到奇数段入口（距离 30）进入 `burst-hold`。`burstRelease` 或 `surge` 才进入该段。

`gate-pilgrim` 在 `phaseOpen` 不为 true 时保持 `self-gated` 且不移动。`phaseOpen: true` 或 `surge` 后才前进。

`reeve-plateback` 从距离 15 出发，`reverseLane: true` 时姿态 `reversing`，距离减少。

## dt 边界

- `dt === 0`：距离与坐标不变。
- `dt` 为负数、`NaN`、`Infinity` 或 `-Infinity`：抛出 `RangeError`。抛出前后坐标、距离、姿态都不变。
- 已有前摇时，`dt === 0` 且 `resolveCast: true` 不会结算能力。

## 飞行与地面阻挡

调用方用同一个输入报告兵营或援军。模块不做碰撞。

```javascript
blocker: { shouldHold: true, role: "barracks" }
blocker: { shouldHold: true, occupancy: 2, role: "reinforcement" }
```

- 地面 `fen-drifter`：`blockerResponse` 为 `blocked`，姿态 `held`，距离不变。`role` 原样回显。
- 地面高物理护甲 `fen-plateback`：姿态 `braced`，进入时事件 `brace`。同一段阻挡只发一次；放开后再挡住会再发。
- 地面高魔抗 `fen-wardshell`：姿态 `anchored`，进入时事件 `anchor`。
- 飞行 `gale-mote`：上述两种 `role` 都得到 `blockerResponse: "passing-through"`，距离照常增加。
- `occupancy: 0` 且 `shouldHold: false`：地面照常走。
- 只给 `occupancy > 0`、不给 `shouldHold`：地面仍停下。

飞行在施法暂停时可以不移动，但 `blockerResponse` 仍是 `passing-through`，不会变成 `blocked`。

## 特殊能力

前摇出现在结算的前一次更新。带暂停的结算步本身也不移动。结算要 `dt > 0` 且 `resolveCast: true`，并且前摇在本步开始时已经存在。同一步里既下命令又 `resolveCast` 只会进入前摇，不会结算。

命令在进入前摇的那一步之后应设回 false，否则下一步会再次进入前摇。

### briar-call 荆丛呼唤

种类 `briar-caller`。

1. `signals.orderSummon: true`。姿态 `windup`，`readTelegraph` 的 `cueId` 为 `briar-windup`，没有 `summon` 事件，距离不变。
2. 下一步 `signals.resolveCast: true`，`dt > 0`。事件 `summon`，`summonKindId` 为 `fen-drifter`，带有当前锚点。这一步距离仍不变。
3. 再下一步才继续沿路径移动。

飞行种类 `gale-caller` 同样暂停，召唤种类是 `gale-mote`。即便 `shouldHold: true`，`blockerResponse` 仍为 `passing-through`。

### thorn-net 棘网

种类 `thorn-netter`。`orderSnare: true` 进入 `thorn-windup`。下一步 `resolveCast` 发出 `snare`，锚点是当前路径位置。该事件不会自动挡住任何人。

### ash-burst 灰烬爆散

种类 `ash-urn`。先让它走一步，记下坐标。

1. `markDefeated(enemy)`。姿态 `defeated-windup`，线索 `ash-windup`，事件为空，坐标不变。
2. `updateEnemy(enemy, 0, {})` 不发事件，坐标不变。
3. `updateEnemy(enemy, 1, {})` 先发 `death-burst`，再发 `removed`。坐标仍是倒下时的坐标。

没有该能力的种类调用 `markDefeated` 会立刻 `removed`，没有 `death-burst`。前摇中的 `briar-caller` 被 `markDefeated` 后不会发出 `summon`。

### kin-banner 亲族幡

种类 `kin-chanter`。`orderAura: true`，`alliesInAura: ["ally-id"]`。结算事件 `aura`，`effectTag` 为 `kindred-presence`，并带回那些 id。正在 `dwelling` 的盟友不会因此移动。这和首领幡令不同。

### quill-heckle 羽刺骚扰

地面 `quill-heckler` 会暂停。`orderHarass: true` 且 `harassTarget: { id: "north-tower" }`。前摇与结算两步距离都不变。结算事件为 `ranged-harass`。缺少 `id` 时事件是 `ability-ignored`，不会进入前摇。

飞行 `bolt-heckler` 的 `pausesToCast` 为 false。前摇期间 `readTelegraph` 仍返回 `heckle-windup`，`pausesMovement` 为 false，距离继续增加，阻挡报告为 `passing-through`。

### spire-static 尖塔静电

种类 `static-veil`。`orderInterference: true` 且 `interferenceTarget: { id: "west-tower" }`。结算事件 `tower-interference`，`mode` 为 `pulse`，`effectTag` 为 `scramble`。之后再给 `interruptChannel` 也不会出现 `fizzle`。

## 首领机制

### segment-rewind 折段回走

种类 `bend-warden`，`startDistance: 20`，路径 `lane-a`。

1. `orderRewind: true`。线索 `rewind-omen`，距离保持 20。
2. `resolveCast: true`。事件 `boss-mechanic`，`phase` 为 `begin`，姿态 `rewinding`，方向为 -1，这一步距离仍是 20。
3. 下一步 `dt` 1，距离变为 10，姿态仍是 `rewinding`。
4. 再下一步距离到 0，`phase` 为 `complete`，方向回到 1。
5. 再次 `orderRewind` 得到 `phase: "spent"`，距离向前增加，不会再倒退。

普通 `fen-drifter` 收到 `orderRewind` 不会发出 `boss-mechanic`，并且照常前进。

回走途中若调用方报告地面阻挡，姿态变为 `held`，距离暂停，但 `rewindActive` 仍为 true。阻挡消失后继续倒退。

### banner-directive 幡令

种类 `choir-matron`。`orderBanner: true`，`alliesInAura` 写上盟友 id。结算事件 `boss-mechanic`，`phase` 为 `issued`，`directive` 为 `surge`。

盟友不会自动改变。调用方需要 `applyDirective(ally, "surge")`，或在该盟友的 `updateEnemy` 里传入 `directive: "surge"`。

`surge` 会取消主动停留：

- `moss-dweller` 离开 `dwelling` 并继续走。
- `odd-strider` 不再需要 `burstRelease` 也能离开奇数段入口。
- `gate-pilgrim` 不再需要 `phaseOpen` 也能前进。

地面盟友同时被阻挡时仍然停下。`surge` 不把地面单位变成飞行。

### channeled-hex 引导咒封

种类 `spire-hexarch`。可以同时带上 `blocker.shouldHold: true`。

1. `orderHex: true`，`hexTarget: { id: "citadel-spire" }`。线索 `hex-windup`，距离不变，`blockerResponse` 为 `passing-through`。
2. `resolveCast: true`。姿态 `channeling`，线索变为 `hex-channel`，事件 `phase: "tick"`，`mode: "channel"`。同一步就算带了 `sealHex` 也不会封印。
3. 通道打开后再 `updateEnemy(enemy, 0, {})` 不追加 `tick`。
4. `sealHex: true` 且 `dt > 0` 发出 `phase: "seal"`，`effectTag` 为 `hex-seal`，姿态回到 `march`。下一步才继续飞行。
5. 另一名首领在通道中给 `interruptChannel: true` 发出 `phase: "fizzle"`，没有 `seal`。`interruptChannel` 与 `sealHex` 同时为 true 时只取 `fizzle`。
6. 前摇结算那一步若已经带 `interruptChannel`，则直接 `fizzle`，不进入通道。

`static-veil` 的单次脉冲没有 tick、seal、fizzle 这三段。

## 线索

任何攻击或能力的线索都用 `readTelegraph(enemy)` 读取。返回值只有 `cueId`、`phase`、`source`、`sourceId`、`pausesMovement`。多次读取不改变距离。线索本身不写速度；是否暂停由该种类的 `pausesToCast` 决定，并写在上表对应能力里。
