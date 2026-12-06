# Run screenshots

These two files are actual run screenshots. They are not a spec-table pass, and they are not T-Chrome or T-Edge official acceptance.

## Source

The user submitted them in the assembly-bot chat at about 19:15 Asia/Shanghai on 2026-12-06. At that time PR #9 had zero conversation comments and zero review comments. The copies committed in this directory are the canonical copies in the repository. The bytes were stored as submitted. They were not recompressed or redrawn.

## What each image shows

- `wave-08-in-progress.png` (2770×1488): gameplay at wave 8. The HUD reads score 11500, weapon 「主炮 - 直线」, and 5 shield pips. Several lava comets are on screen.
- `wave-10-victory.png` (2844×1534): the victory overlay 「轨道守住了」. The body text is 「第 10 波的来袭目标已经全部清除，护盾仍在。」. The result line is 「第 10 波 · 分数 26125」. 5 shield pips are still shown. The button is 「重新开始」.

## What the images do not identify

Neither image includes browser chrome. The operating system and the browser, including T-Chrome and T-Edge, cannot be identified from the images themselves.

## Relation to the earlier Node record

Before this commit, the only in-repo wave-progress record was the Node autopilot result already documented in `CHECKLIST.md`: `phase: defeat`, score 14500, wave 8, shield 0, `peakWave` 8. That run is not a wave-10 victory. `wave-10-victory.png` is the first wave-10 clear screenshot in the repository. The autopilot defeat record stays; it is a different run.

## Still missing

Relative to the 2026-12-06 验收官 rejection of HEAD `3725f44c57edf8b9347f9678747e7e5685169b23`, these files do not supply target-browser recordings or logs, and they do not supply the section 2.10 10-minute FPS and memory data. Those items are still absent. Nothing in this directory invents them.

## In-game logger

The page can export FPS and memory logs. This does not mark any spec row passed, and a file produced here is not by itself an official T-Chrome or T-Edge result.

How to use it:

1. Open the assembly page. Recording does not start on load, and it does not run a 10-minute or 30-minute test by itself.
2. Press 「开始记录」. Press 「停止记录」 to stop. Partial seconds at stop are marked `partial: true`.
3. Press 「下载帧率日志」 to save `comet-guard-fps.json`. Each rendered frame interval is listed, and each completed second has a timestamp plus that second's average FPS. Intervals use the `requestAnimationFrame` timestamp, which is the `performance.now` clock.
4. Press 「下载内存日志」 to save `comet-guard-memory.json`. Every 5 seconds, if `performance.memory` exists, the line includes `usedJSHeapSize` in bytes and a timestamp. If it does not exist, the line says it is unavailable and does not invent a number.
5. The status line shows `navigator.userAgent` and the current window size. The same fields are in each file header. The optional 「自填版本」 box is stored as `userTypedVersion`. The file sets `browserClassification` to null. Typing a version does not make the logger call the browser T-Chrome or T-Edge.

Official evidence still requires all of the following, which this logger does not supply by itself:

- Windows 10 or Windows 11, x64.
- Chrome 157–159 and Edge 156–158, with the full version string written down.
- Recordings or screenshots that show the browser chrome, so the browser and OS can be seen.
- Hardware fields: the exact OS version, the CPU model, the GPU model, and RAM of at least 8 GB.
- The wave-5 scene for the 10-minute FPS run: at least 3 targets on screen, with the player moving and firing continuously.
- A 30-minute memory run.
- For T-Edge memory, readings at 0, 15, and 30 minutes. Those can be screenshots of the browser or system memory panel, or `performance.memory` at those three times if that API exists. The 15-minute reading is only a comparison. The 0-minute and 30-minute readings are the ones the spec uses for the pass line.

Rows stay not accepted until those official records exist. Row 30 in particular is not passed. The Node autopilot defeat and the two screenshots above remain what they were.

The effective spec on this integration branch is now `2e3d1489a7fd5253ea8fcf83b73cb3e2babcba60` (`specs/spec.md` from that commit, unmodified). No spec-table row is marked passed, and this note does not say the branch is ready for review.
