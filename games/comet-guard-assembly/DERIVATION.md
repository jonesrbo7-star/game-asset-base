# Derivation and license

## Source

- Repository: `https://github.com/jonesrbo7-star/opengame`
- Path: `templates/games/comet-guard`
- Frozen commit required by `specs/spec.md` section 2.1: `ea55c73cc96c466b317fcfa50458babc8d68f9dd`
- Upstream license: Apache License 2.0. A copy is `LICENSE-APACHE-2.0.txt` in this directory. Upstream file: `LICENSE` at that commit.
- Template metadata read from that commit: `templates/games/comet-guard/game.json`

`game.json` describes a landscape shooter: defend a luminous orbital station, fly an interceptor, break molten comets across waves. Its control line is WASD or arrows to move, mouse aim, hold click to fire, Space to auto-aim and fire, P or Esc to pause, R to restart. The template's hero view is top-down.

## What this assembly keeps

The side-view game keeps that structure, rewritten rather than copied:

- One interceptor defends one station against lava comets.
- Waves, shield, and shooting are the session.
- Keyboard movement, mouse aim, held fire, Space auto-aim, pause, and restart use the same keys.
- The picture is painted (gradients and curves on Canvas 2D), which is the direction of the template's "painted starfield", not a pixel font or a block grid.
- Sound is synthesized in the page. No template audio files are used.

Weapon switch (Q) is required by the sealed spec and is not in the template's control line. The primary and secondary shot patterns come from `modules/numbers/index.js`.

The player start anchor (36% across, 56% down the 1280×720 field) follows `content/levels/arena.json`. The station's collidable circle is **not** taken from that file's `y: 0.72` anchor. `modules/levels` places it at `(width / 2, height * 11 / 20)`. The assembly draws and hits that circle. A diagram coordinate is not given a second hitbox.

## What was not copied

- `templates/games/comet-guard/index.html` was not copied.
- No `game.js` from any pull request, including PR #7 `games/2d-side-scrolling-shooter/`, is imported or vendored.
- The template's webp skins, heroes, and cover were not copied. Art in this directory is drawn in Canvas 2D at runtime.
- Remix sliders that scale ship speed, fire rate, comet speed, or spawn rate were not brought over. Those would fight the sealed formulas.
- Touch-drag flight from the template is not implemented. The spec's required inputs are keyboard and mouse.

## This directory's code

Presentation, input, the fixed camera, the main-loop order, and the synthesized audio are new code for this assembly. Gameplay numbers and outcomes are delegated to the four official module entries. Changing those formulas here is out of bounds.

Apache 2.0 still applies to the derived work as a whole because the structure comes from the template. The assembly's own source files are the rewrite described above. They were not taken from the template's source text.
