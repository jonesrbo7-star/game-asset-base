# Game Asset Base

数字资产层：开源游戏模板的索引、去重与许可证标注，作为开发 bot 的基座供应仓。

## 目录结构

- `templates/` — 按品类归档的模板快照（来源、版本、许可证）
- `content/levels/` — 横版波次的布局、节奏、挑战，以及开始、暂停、继续和胜负流程
- `index/` — 结构化索引，玩法标签、引擎类型、验收文档格式
- `licenses/` — 许可证原文与商用约束摘录
- `dedup/` — 重复模板比对记录

## 首批来源

- OpenGame (nexu-io/opengame, Apache 2.0) — 25 套可玩模板，含水墨格斗 Jingyang Ridge、横版射击 Comet Guard

## 原则

- 只收 Apache 2.0 / MIT / 同等宽松许可证
- 每条资产必须可追溯到源仓库与 commit
- 开发 bot 按标签取用，不直接读源码
