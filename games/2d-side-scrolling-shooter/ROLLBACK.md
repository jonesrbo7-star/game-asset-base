# Best version and rollback

The best snapshot is the copy under `rollback/best/` (`index.html`, `game.js`, `assets/`). It matches the source at the delivery commit. A second copy used for static hosting is `release/`.

## Restore

From the repository root:

```sh
rm -rf /tmp/cg-rollback
cp -a games/2d-side-scrolling-shooter/rollback/best /tmp/cg-rollback
cd /tmp/cg-rollback
python3 -m http.server 8770
```

Open `http://127.0.0.1:8770/`. Wave, score, and shield formulas are the constants in `game.js` (`FORMULAS`). Start still enters wave 1 with score 0 and shield 5.

Git alternative, after this branch is pushed: check out the delivery commit (or this branch) and open `games/2d-side-scrolling-shooter/index.html`. That commit is the same tree as `rollback/best/` for the game files.

## Executed once

`evidence/logs/rollback-run.json` is a launch of that restored copy on this host: the page reached the start screen and `FORMULAS` reported wave-1 count 7, wave-10 count 25, HP `2 + floor(W / 3)`, score `25 × W`, shield start/max 5, invulnerability 0.8, fire interval 0.12. See that file for the raw fields. This was not a Windows acceptance pass.
