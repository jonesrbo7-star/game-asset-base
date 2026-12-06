# Index

结构化索引。字段：玩法标签、引擎类型、验收文档路径、资产 ID。

OpenGame 模板索引 v1 见 [`opengame-v1.json`](opengame-v1.json)。那份文件只统计 `web/catalog/hyperframes.json` 与 `web/catalog/metadata.json` 里的横版格斗（`beat-em-up`）和横版射击（`side-scrolling-shooter`）。这两份目录里没有符合的条目，所以 `templates` 仍为空。

`templates/games` 的单独评估不计入上面的 0 条。Comet Guard 见 [`templates/comet-guard.json`](templates/comet-guard.json)。景阳冈见 [`templates/jingyang-ridge.json`](templates/jingyang-ridge.json)。两者都不是 Hyperframes 目录里的记录。

## OpenGame v1

- 抽取条数：0
- 品类：`beat-em-up` 0，`side-scrolling-shooter` 0
- 同步时间（Asia/Shanghai，UTC+8）：2026-12-06T15:32:56+08:00

### 数据源

| 项 | 值 |
| --- | --- |
| 仓库 | https://github.com/jonesrbo7-star/opengame |
| 读取 ref | `main` @ `629a925ad47fb3b35ca33a6b0de1b4fa9e032b4e` |
| 文件 | `web/catalog/hyperframes.json`（blob `d7de5824c762df031a9643f24f95b3e7af6be977`，559,634 bytes，891 entries） |
| 文件 | `web/catalog/metadata.json`（blob `5997d8da70529f1b298ae8af46738b5756456ada`，165,700 bytes，387 entries） |
| 目录内自带 syncedAt | hyperframes `2026-10-26T15:31:08.812Z`；metadata `2026-11-03T15:53:53.207Z` |

两个文件都完整解析，没有截断。hyperframes 条目字段是 `id`、`collection`、`title`、`description`、`tags`、`seconds`、`ratio`、`video`、`poster`、`sourceUrl`、`author`，以及部分条目上的 `role`、`resultVideo`、`videoAvailable`、`mediaFingerprint`、`posterAvailable`。metadata 条目字段是 `id`、`videoUrl`、`sourceUrl`、`authorName`、`role`、`mechanics`、`platform`、`views`。两边都没有 `genre`、`engine`、`license`。

### 记录字段约定

每条模板只写这 8 个字段：`id`、`title`、`genre`、`engine`、`author`、`description`、`sourceUrl`、`license`。`genre` 只用 `beat-em-up` 或 `side-scrolling-shooter`。源里缺失的值写空字符串 `""`，不写成 `null`，也不用仓库 LICENSE 或其它文件补作者、许可证或 URL。

本轮没有入选记录。若以后有入选条目，`engine` 与 `license` 仍会是空字符串，因为这两个键在两份目录里都不存在。`author` 与 `sourceUrl` 在全部 891 条 hyperframes 记录上均有值。`description` 有 42 条为空，`tags` 有 8 条为空（全部是 `hf-example-*`）。

### 筛选

对照标题、描述、标签、id，以及能 join 上的 metadata（`role`、`mechanics`、`authorName`）一起看。中英文都查过：横版、格斗、射击、beat-em-up、brawler、shmup、shooter、side-scroll、melee、combo、fighter、run-and-gun、platformer、danmaku。零命中。目录内容是 Hyperframes 动态图形（collections：moment 393、component 238、block 210、reference 42、example 8），不是可玩的横版格斗或横版射击模板。

### 缺口与排除

缺失字段（目录级，不是单条记录漏读）：

- `license`：两份文件都没有。不把仓库的 Apache-2.0 填进来。个别描述提到第三方着色器许可（例如 shaders.com MIT），但那不是结构化许可证字段。
- `engine`：两份文件都没有。正文里的 “Content Engine”“Ads Engine”“Engineering” 是文案，不是游戏引擎。
- `genre`：没有游戏品类字段。仅有的 “genre” 出现在音乐宣传标题里。

metadata 与 hyperframes 的衔接：

- 387 条 metadata 的 `id` 都能对上 hyperframes，没有落单的 metadata。
- 504 条 hyperframes 没有 metadata。其中 498 条不是 moment。另外 6 条 moment 没有 metadata：`hf-moment-A01`、`hf-moment-A02`、`hf-moment-A03`、`hf-moment-A04`、`hf-moment-A05`、`hf-moment-A06`。
- 387 条都能对上的记录里，`sourceUrl` 与 `role` 一致。`author` 与 `authorName` 全部 387 条写法不同（handle，例如 `@Vintage_god`，对显示名，例如 `Vintage`）。索引若收录，作者以 hyperframes 的 `author` 为准，不把显示名改写成另一个作者。
- 53 条 moment 的 hyperframes `tags` 比 metadata `mechanics` 多出内容标签（如 `text`、`logo`、`list`）。没有顺序冲突，也没有 metadata 独有、hyperframes 没有的 mechanic。没有重复 id。

未收录的接近项（动态图形，不是横版战斗或横版射击）：

- 音乐节拍，不是 beat 'em up：`hf-block-beat-freeze-cut`、`hf-component-beat-accent`、`hf-component-beat-pulse-background`、`hf-component-beat-timeline`、`hf-component-icon-morph-beat`、`hf-component-line-swap`。
- 音乐品类，不是游戏品类：`hf-moment-M1137`（New hybrid genres）、`hf-moment-M1135`（pink genre words）、`hf-moment-M1136`（Genre wheel settles on Rock）、`hf-moment-M1111`（Genre browse）。
- 字面 top-down，但是排版不是俯视射击：`hf-component-top-down-letters`。
- 竖屏版式，不是纵版射击：13 条带 `vertical` 标签的聊天、笔记、通知和广告组件，例如 `hf-block-message-thread-reveal`、`hf-component-chat-thread`、`hf-block-yt-vertical-fill`。9:16 与 1080/1920 是竖屏视频画幅。
- 页面或代码滚动，不是横版卷轴：`hf-block-code-scroll`、`hf-component-scroll-camera-story`、`hf-component-scroll-feed`，以及标签或标题里带 scroll 的 moment。
- 看起来像游戏、实际是宣传镜头：`hf-moment-M1124`（Superman 宣传，计分牌动画）、`hf-moment-M1145`（FIGMA KART 标题卡）。
- 名字接近但不是景阳冈或射击模板：`hf-block-ridged-burn`（shader 名）、`hf-example-play-mode`（弹性动画，标签为空，描述是 Playful elastic animations）。

同一 commit 的 `templates/games/` 有 378 个带 `game.json` 的目录。Hyperframes 的 `total` 仍是 0。`comet-guard` 与 `jingyang-ridge` 按各自目录建档，见下面两节，不计入 v1 的品类计数。

## Comet Guard（templates/games）

- 索引：[`templates/comet-guard.json`](templates/comet-guard.json)
- 源 commit：`629a925ad47fb3b35ca33a6b0de1b4fa9e032b4e`
- 路径：`templates/games/comet-guard`（36 个条目：`game.json`、`index.html`、`cover.webp`、`assets/`、`heroes/`、`skins/{candy,forest,sea}/assets/`、`themes/`）
- 设计文件：`plan.md`、`assets.csv`、`verification.md` 都不存在。目录里也没有 README、LICENSE、`package.json`
- 引擎：HTML5 Canvas 2D（`index.html` 里 `getContext('2d')`，同一页用 Web Audio 发声；没有第三方引擎清单）
- 美术：非像素的绘制风 2D，俯视。`game.json` 的 `style` 是 `minimal`，`remix.heroAi.view` 是 `top-down`。飞船与空间站贴图是鼻尖朝上的绘制图，不是像素块，也不是横版侧视
- 玩法层：`rewrite`。固定镜头、空间站在画面中心、彗星从四周飞向中心。没有横版卷轴
- 相对「高精度非像素 2D 横版射击」：画面是非像素 2D 射击，但是单屏俯视守点，对不上横版卷轴；玩法层和俯视表现都要换
- 空字段：`author`、`license`、`sourceUrl` 在源文件里没有，索引里写 `""`。没有把仓库的 Apache-2.0 填进来

## Jingyang Ridge（templates/games）

- 索引：[`templates/jingyang-ridge.json`](templates/jingyang-ridge.json)
- 源 commit：`629a925ad47fb3b35ca33a6b0de1b4fa9e032b4e`（`main` 仍停在这个 SHA）
- 路径：`templates/games/jingyang-ridge`（4 个 git 条目：`game.json`、`index.html`、`cover.webp`）
- 设计文件：`plan.md`、`assets.csv`、`verification.md` 都不存在。目录里也没有 README、LICENSE、`package.json`
- 引擎：HTML5 Canvas 2D（`getContext('2d')`，同一页用 Web Audio 发声）
- 源字段：`genre` 是 `casual`，`genreId` 是 `arcade`，`style` 是 `anime`。索引里的 `genre` 用 `casual`，不改写成 beat-em-up
- 美术：程序绘制的水墨固定场景。玩家在画面下方、从背后画；老虎面向观众。`cover.webp` 是 1280×720 的绘制海报，画布循环没有把它画出来
- 玩法层：`rewrite`。三条横道闪避，看扑、掀、剪的起手，在老虎回气时出拳。镜头不卷轴，也不是侧视行走
- 相对「水墨格斗 / 横版格斗」：水墨近战是有的，但是固定镜头的三道 Boss 战，对不上横版卷轴格斗
- 空字段：`author`、`license`、`sourceUrl` 写 `""`

## templates/games 扫描

- 同步时间（Asia/Shanghai，UTC+8）：2026-12-06T20:18:34+08:00
- 源：同一 commit 的 `templates/games`，378 份 `game.json`。其中 27 个目录有 `index.html`。全库没有 `plan.md`、`assets.csv`、`verification.md`、README、LICENSE 或 `package.json`
- 确认规则：目录名不够。`game.json` 的 genre、tags、view、style、描述要和可玩源码或设计文档对得上镜头与规则。只有文案、没有源码的，算接近项，不建品类索引
- 明确的横版格斗：**0**
- 明确的横版射击：**0**
- Comet Guard 已索引，但是俯视守点，不是横版射击。景阳冈已索引，但是三道 Boss 战，不是横版格斗。这两条都不算进上面的 0

接近项（不收入品类索引）：

- `gunner-rooster-run`：中文写「横版射击」，英文写 side-scrolling stages，操作是移动、跳跃、开火。`genre` 是 shooter，但 `orientation` 是 portrait，目录里只有 `game.json` 和封面，没有可玩源码确认镜头
- `chibi-3kingdoms`：英文写 side-scrolling brawls，但 `genre` 是 strategy，操作是点英雄放大招。没有可玩源码
- `stickman-3kingdoms`：中文写「横版动作」，操作是方向和攻击。没有可玩源码
- `duke-duck-quest`、`squirrel-brawl-2d`、`tiny-hero-quest`：文案是横版平台跳跃，带踩怪、扔箱子或挥剑。`genre` 都是 platformer，没有可玩源码。平台跳跃不是横版格斗
- `battle-cats-clash`：中文写「横版推塔」，是车道推塔，不是格斗
- `stickman-sniper-pro`、`target-range-shot`：中文带「横版」，实际是开镜或打靶，不是卷轴射击。没有可玩源码
- `plane-fight-arcade`：中文写「竖版弹幕」。`pixel-air-strike` 是拖动驾驶的像素空战。竖版或未证实的空战不收
- `periscope-depth`：有 `index.html`。Canvas 2D，镜头是潜望镜方位角加声呐图，不是横版卷轴
- `harbor-skirmish`：有 `index.html`，内嵌 Three.js 透视相机，是第一人称 3D 射击
- `starlight-bastion`：`remix.heroAi.view` 是 top-down，守晶核，不是横版
- `lantern-hop`：源码有 `scroll`，屋顶横向卷动，但是像素跑酷，没有战斗
- `skyline-courier`：侧向跑酷送货，没有射击或格斗
- `ws-e4eb4c78-1943-46e2-8b66-e83458e1d2ca-sv`：文案是 60 秒 1v1 动物对打（A/D 移动、W 跳、J/K 攻击）。没有源码证明横版卷轴，按 1v1 对战排除
- `crazy-crowd-brawl`：3D 竖屏小队乱斗，不是横版
- `gold-miner`：美术描述是侧视矿井截面和侧视矿车，玩法是摆爪抓宝，不是卷轴战斗

