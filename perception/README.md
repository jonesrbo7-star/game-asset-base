# Perception player-behavior logs

This directory defines the perception-layer log for player behavior. It is a JSON Lines stream the decision layer (spec bot) can filter by index tag. It is not the assembly FPS/memory recorder at `games/comet-guard-assembly/js/evidence-log.js`, and it does not mark `specs/spec.md` as accepted.

The assembly observes official level events and appends these records. It does not change spawn, score, shield, hit, camera, or module formulas.

## Format

Each line is one UTF-8 JSON object, terminated by `\n`. There is no surrounding array. The schema is `schema/player-behavior.v1.json` (`schemaVersion` 1, id `game-asset-base.perception.player-behavior`).

Required behavior fields use stable English keys. The Chinese names are the product names for those fields:

| Key | 中文名 | Meaning |
| --- | --- | --- |
| `timestamp` | 时间戳 | ISO-8601 UTC time of the observation. `timestampMs` is the same instant in Unix milliseconds. |
| `eventType` | 事件类型 | One of the event tokens below. |
| `wave` | 波次 | Wave this event is about. |
| `score` | 分数 | Score observed with this event. |
| `operationSequence` | 操作序列 | Ordered behavior tokens in the current session, ending with this event. |
| `result` | 胜负结果 | `win` (clear), `loss` (death), or `null` (not decided). |
| `churnPoint` | 流失点 | Where the attempt was dropped, or `null`. |

Event tokens:

| `eventType` | 中文名 | When it is written |
| --- | --- | --- |
| `wave-start` | 波次开始 | A wave becomes active (run start, wave advance, or the wave after a restart). |
| `wave-end` | 波次结束 | A wave finishes by advance, death, or clear. `wave` is the wave that finished. |
| `pause` | 暂停 | The run pauses. `context.pauseCause` is `user` or `focus`. |
| `restart` | 重新开始 | The player restarts. `wave` and `score` are the values being left, not the reset values. |
| `weapon-switch` | 武器切换 | Primary and secondary swap. `context.weaponFrom` / `weaponTo` name them. |
| `death` | 死亡 | Shield defeat. `result` is `loss`. |
| `victory` | 通关 | Wave-10 clear. `result` is `win`. |

A death writes `wave-end` and then `death`. A clear writes `wave-end` and then `victory`. A normal advance writes `wave-end` for the finished wave and `wave-start` for the next one. Resume is not its own line. The token `resume` is inserted into `operationSequence` so the next line still shows the continue. `confirm` is the start-screen operation and appears the same way.

`result` stays `null` on open play, including `wave-end` of a wave that advanced. It is `loss` on `death` and `win` on `victory`. A later `restart` keeps that result when the attempt had already ended, and stays `null` when the player leaves mid-run.

`churnPoint` is `null` during play and on a victory. On death it is `{ "kind": "defeat", "wave", "score", "phase": "defeat" }` (死亡流失). On a mid-run restart it is `{ "kind": "restart", "wave", "score", "phase" }` using the pre-restart phase (中途重开流失). Restarting after a clear does not invent a churn point.

`operationSequence` is the key-event history, capped at the latest 200 tokens. It is not a per-frame list of movement or shots. Per-frame logging would sit on the animation loop; these lines do not.

## Index tag linkage

Every line carries `indexTags` and `session` so a historical file can be filtered without opening the index.

Tag values are copied from `index/templates/comet-guard.json` as published on pull request #1 (`cursor/opengame-v1-index-8539`). That file is not on this branch. This directory does not add it, edit it, or rewrite its assessment. `logicLayerAssessment` is the index value `rewrite`, stored so a filter can see it. The gap write-up and evidence notes stay in the index record.

`perception/tags/comet-guard.json` is that tag snapshot. Top-level filter fields:

| Field | Value | Role |
| --- | --- | --- |
| `templateId` | `comet-guard` | Index record id |
| `genre` | `shooter` | 玩法 |
| `engine` | `HTML5 Canvas 2D` | 引擎 |
| `artStyle` | `painted non-pixel 2D, top-down` | 美术风格 |
| `sourcePath` | `templates/games/comet-guard` | 源路径 |
| `sourceRepository` | `https://github.com/jonesrbo7-star/opengame` | 源仓库 |
| `sourceCommit` | `629a925ad47fb3b35ca33a6b0de1b4fa9e032b4e` | 源 commit |
| `author`, `license`, `sourceUrl` | empty strings | Absent on the template, same as the index |
| `logicLayerAssessment` | `rewrite` | Index classification, unchanged |
| `citedGameJson` | genre, style `minimal`, orientation `landscape`, view `top-down`, tagIds `format-2d`, `mechanic-shooting-fps`, `mechanic-roguelike-td` | Tags the index evidence quotes from `game.json` |

`session` repeats the join keys: `templateId`, `indexPath` (`index/templates/comet-guard.json`), `indexPullRequest`, `assemblyPath` (`games/comet-guard-assembly`), `stream` (`player-behavior`), `sessionId`, and `startedAt`. A restart closes the old session and opens a new `sessionId`. The restart line stays on the old session. The following `wave-start` is the first line of the new one.

Filter example:

```bash
jq -c 'select(
  .indexTags.templateId == "comet-guard"
  and .indexTags.genre == "shooter"
  and .indexTags.engine == "HTML5 Canvas 2D"
  and .indexTags.artStyle == "painted non-pixel 2D, top-down"
  and .indexTags.sourcePath == "templates/games/comet-guard"
  and (.indexTags.citedGameJson.tagIds | index("format-2d"))
  and .eventType == "death"
)' games/comet-guard-assembly/logs/sessions/*.jsonl
```

## Where lines are written

Browsers cannot write into this repository. The page keeps an in-memory buffer and does not open a network request. 「导出行为日志」 downloads `comet-guard-player-behavior.jsonl`. That buffer is independent of the FPS/memory evidence buttons.

Node, including `games/comet-guard-assembly/harness/perception.mjs`, appends asynchronously to:

`games/comet-guard-assembly/logs/sessions/<sessionId>.jsonl`

The hook returns before the file write. A failed write is discarded and does not propagate into the frame. Generated `*.jsonl` files under `logs/` are gitignored.

Check the hook with:

```bash
node games/comet-guard-assembly/harness/perception.mjs
```
