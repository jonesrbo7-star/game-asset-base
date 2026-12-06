# Index

结构化索引。字段：玩法标签、引擎类型、验收文档路径、资产 ID。

OpenGame 模板索引 v1 见 [`opengame-v1.json`](opengame-v1.json)。本轮只收录横版格斗（`beat-em-up`）与横版射击（`side-scrolling-shooter`）。源目录里没有符合这两类的条目，所以 `templates` 为空。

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

同一 commit 的 `templates/games/` 里有可玩项目目录，包括 `jingyang-ridge` 与 `comet-guard`。它们不在这两份 catalog JSON 里，本索引不收录，也不从目录名推断品类、作者、引擎或许可证。

