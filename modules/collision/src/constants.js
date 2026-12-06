/**
 * Numbers taken from Comet Guard's `update(dt)` loop so assembly can keep
 * the same contact sizes, shield, i-frames, and fire cadence.
 *
 * Template: https://github.com/jonesrbo7-star/opengame
 * Path: templates/games/comet-guard
 * SHA used: 629a925ad47fb3b35ca33a6b0de1b4fa9e032b4e
 *
 * That commit contains `templates/games/comet-guard`. The spec's frozen
 * reference commit is ea55c73cc96c466b317fcfa50458babc8d68f9dd; 629a925 is
 * later and still has this path, so it is the SHA this module was written
 * against. Spec file: PR #2, c46e04299fd3e7a94dccaaffc4dea9e752568894.
 *
 * Gravity and jumpSpeed are side-scroller additions. Jump is not a core
 * feature (C1–C22). The sealed spec does not require a jump key.
 */

export const TEMPLATE = {
  repo: "https://github.com/jonesrbo7-star/opengame",
  path: "templates/games/comet-guard",
  sha: "629a925ad47fb3b35ca33a6b0de1b4fa9e032b4e",
  specFrozenSha: "ea55c73cc96c466b317fcfa50458babc8d68f9dd",
  specSha: "c46e04299fd3e7a94dccaaffc4dea9e752568894",
  specPr: 2,
};

export const TUNING = {
  moveSpeed: 310,
  bulletSpeed: 760,
  bulletRadius: 5,
  bulletLife: 1.9,
  playerRadius: 18,
  stationRadius: 55,
  cometRadius: 28,
  cometHp: 2,
  fireCooldown: 0.12,
  iframeDuration: 0.8,
  shieldMax: 5,
  gravity: 2200,
  jumpSpeed: 640,
};

export const HITBOX_ROLES = ["player", "target", "projectile", "protected", "terrain"];
