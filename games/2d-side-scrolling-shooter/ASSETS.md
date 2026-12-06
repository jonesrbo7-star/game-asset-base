# Assets and licenses

No commercial game art, music, or sound files are included. The only license used here is Apache-2.0. The upstream text is `LICENSE-APACHE-2.0.txt` (copied from https://github.com/jonesrbo7-star/opengame at `ea55c73cc96c466b317fcfa50458babc8d68f9dd`). Original art and the side-scrolling code in this directory are distributed under that same license.

## Pictures

Every PNG is an original painting produced by `tools/generate_assets.py` (deterministic seed 4178, drawn above final size and downscaled with Lanczos). They are not taken from the Comet Guard LFS pointers, and they are not retro pixel-grid sprites. Trace: this directory in the delivery commit of `jonesrbo7-star/game-asset-base`.

| File | Pixels | Role |
| --- | --- | --- |
| `assets/nebula.png` | 1600×900 | Sky |
| `assets/ridge.png` | 1800×520 | Far mesas (parallax) |
| `assets/terrain.png` | 1800×420 | Trench floor, the horizontal axis |
| `assets/ship.png` | 542×179 | Player ship, side view, nose to the right |
| `assets/comet.png` | 354×303 | Lava comet |
| `assets/station.png` | 515×416 | Station that must be protected, side view |
| `assets/bolt.png` | 163×45 | Main-cannon projectile |
| `assets/orb.png` | 125×125 | Spread projectile |

The game draws each sprite with one uniform scale (`spriteH`), so the on-screen rectangle keeps the file’s aspect ratio.

## Audio

There are no audio files. Fire, hit, destroy, shield, and wave cues are short oscillator tones in `game.js` (`tone`). The looping pad (`startMusic`) is two sine oscillators. Both go through one gain node controlled by the volume slider and mute. This is the same Web Audio approach as Comet Guard’s `tone()` at the commit above, extended with a master gain and an explicit unlock step. Nothing plays until a click or key creates the `AudioContext`.

## Not included

`templates/games/comet-guard/assets/*.webp` at the frozen commit are Git LFS pointer text, not bitmaps. They were not vendored. `cover.webp` in that commit is also an LFS pointer and is not used.
