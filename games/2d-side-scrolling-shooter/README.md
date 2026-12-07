# Comet Guard — side-scrolling trench

A browser side-scrolling shooter derived from OpenGame Comet Guard. No install and no network are required after the files are on disk.

## Run

Open `index.html` in Chrome or Edge (double-click, or a static server):

```sh
cd games/2d-side-scrolling-shooter
python3 -m http.server 8765
```

Then open `http://127.0.0.1:8765/`. The same files are copied under `release/` for static hosting. Disconnecting the network after the files are local still starts the game: art and code are relative, and sound is synthesized in the page.

## Controls

| Action | Input |
| --- | --- |
| Move | W A S D or arrow keys |
| Aim | Mouse cursor sets the shot direction |
| Fire | Hold the left mouse button |
| Auto-aim fire | Hold Space (aims at the nearest comet, then fires) |
| Pause | P, Esc, or the Pause button |
| Resume | P, Esc, or Resume. Losing the window also pauses; focus returns to the round only when that pause was caused by the window, not by P/Esc |
| Restart | R, or Restart on the pause / victory / defeat screen. Score 0, wave 1, shield 5, main cannon |
| Main cannon | 1, or the weapon button until it reads Main cannon. One straight shot, at most one shot per 0.12s |
| Spread | 2 or Q, or the weapon button until it reads Spread. Three shots on different straight trajectories |
| Volume | The Vol slider |
| Mute | Mute / Unmute. Before the first click or key, the button reads Enable sound and nothing is played |
| Full screen | F or Full. Window leaves full screen |

The round starts on **Start & enable sound**. That click is the gesture that unlocks audio. Comets enter from the right and move toward the station on the left. Clear wave 10 while shield is at least 1 to win. Shield 0 is a loss and shows the wave and score.

## Performance log

The page always records per-second FPS (`requestAnimationFrame` + `performance.now()`) and, when the browser exposes it, `performance.memory.usedJSHeapSize` every 5 seconds. Each second is also printed to the console as `[fps]` and `[heap]`.

- Press **F3**, or open `index.html?perf=1`, to show the on-screen readout and **Download perf log**.
- `index.html?stress=12` adds extra drawing so a machine can be pulled into the 30–40 FPS band used by the movement check. It is a test switch, not a gameplay mode.

## Layout

| Path | What it is |
| --- | --- |
| `index.html`, `game.js`, `assets/` | Source you can open directly |
| `release/` | Static copy of those files |
| `rollback/best/` | Saved best snapshot. See `ROLLBACK.md` |
| `specs/spec.md` | Frozen spec this build was written against |
| `DERIVATION.md` | Template repository, path, and commit |
| `ASSETS.md` | Art and audio license notes |
| `REPORT.md` | Row-by-row result. This is not an acceptance sign-off |
| `KNOWN-ISSUES.md` | Unverified items |
| `evidence/` | Screenshots, logs, and one gameplay video from this Linux host |
