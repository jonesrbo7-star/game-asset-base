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
