/**
 * Ability and boss-mechanic definitions.
 * Triggers are inputs the caller can set. Outputs are event types.
 * No potency, price, or recovery quantity is stored here.
 */

function freeze(value) {
  return Object.freeze(value);
}

export const ABILITIES = freeze({
  "briar-call": freeze({
    id: "briar-call",
    name: "Briar Call",
    kind: "summon",
    orderSignal: "orderSummon",
    cueId: "briar-windup",
    eventType: "summon",
    summary: "Calls one catalogued attendant to the caster's current path anchor.",
    trigger:
      "Arm with signals.orderSummon true. A later update with dt > 0 and signals.resolveCast true emits summon. The arming update never resolves. The summon names a catalog kind id and an anchor. It does not create the attendant by itself.",
  }),
  "thorn-net": freeze({
    id: "thorn-net",
    name: "Thorn Net",
    kind: "snare",
    orderSignal: "orderSnare",
    cueId: "thorn-windup",
    eventType: "snare",
    summary: "Drops a snare marker on the caster's path anchor for the caller to honor.",
    trigger:
      "Arm with signals.orderSnare true. A later update with dt > 0 and signals.resolveCast true emits snare with the current anchor, path id, and distance. The marker does not stop anyone by itself. Ground enemies stop only when the caller reports a blocker.",
  }),
  "ash-burst": freeze({
    id: "ash-burst",
    name: "Ash Burst",
    kind: "death-burst",
    orderSignal: null,
    cueId: "ash-windup",
    eventType: "death-burst",
    summary: "On defeat, shows a burst wind-up and then emits a burst at the death anchor.",
    trigger:
      "Call markDefeated. The pose becomes defeated-windup and readTelegraph returns cue ash-windup. update with dt 0 keeps the pose and emits nothing. A later update with dt > 0 emits death-burst and then removed. Position stays at the defeat anchor.",
  }),
  "kin-banner": freeze({
    id: "kin-banner",
    name: "Kin Banner",
    kind: "aura",
    orderSignal: "orderAura",
    cueId: "kin-windup",
    eventType: "aura",
    summary: "Raises a kinship banner that names ally ids the caller already gathered.",
    trigger:
      "Arm with signals.orderAura true. Optional signals.alliesInAura is a list of ids. A later update with dt > 0 and signals.resolveCast true emits aura with effectTag kindred-presence and those ids. Allies are not changed until something else applies a directive.",
  }),
  "quill-heckle": freeze({
    id: "quill-heckle",
    name: "Quill Heckle",
    kind: "ranged-harass",
    orderSignal: "orderHarass",
    cueId: "heckle-windup",
    eventType: "ranged-harass",
    summary: "Telegraphs a ranged heckle at a caller-named target id.",
    trigger:
      "Arm with signals.orderHarass true and signals.harassTarget { id }. Missing id emits ability-ignored and does not arm. A later update with dt > 0 and signals.resolveCast true emits ranged-harass for that id. Kinds with pausesToCast false keep marching during the cue. Kinds with pausesToCast true do not translate during the wind-up or the resolve step.",
  }),
  "spire-static": freeze({
    id: "spire-static",
    name: "Spire Static",
    kind: "tower-interference",
    orderSignal: "orderInterference",
    cueId: "static-windup",
    eventType: "tower-interference",
    summary: "Sends one scramble pulse at a caller-named target id.",
    trigger:
      "Arm with signals.orderInterference true and signals.interferenceTarget { id }. A later update with dt > 0 and signals.resolveCast true emits tower-interference with mode pulse and effectTag scramble. It does not open a channel, and interruptChannel does not fizzle it.",
  }),
});

export const BOSS_MECHANICS = freeze({
  "segment-rewind": freeze({
    id: "segment-rewind",
    name: "Segment Rewind",
    orderSignal: "orderRewind",
    cueId: "rewind-omen",
    summary:
      "Once per enemy, pauses, then walks backward to the start of the current path segment and faces forward again.",
    trigger:
      "Arm with signals.orderRewind true. The cue is rewind-omen and translation pauses. A later update with dt > 0 and signals.resolveCast true emits boss-mechanic phase begin, sets direction backward, and still does not translate on that step. Later positive dt walks back to the segment floor, then emits phase complete and faces forward. Another orderRewind emits phase spent and does not reverse again. A non-boss ignores orderRewind.",
  }),
  "banner-directive": freeze({
    id: "banner-directive",
    name: "Banner Directive",
    orderSignal: "orderBanner",
    cueId: "banner-windup",
    summary:
      "Issues a surge directive for named allies. Surge clears voluntary holds and does not clear caller blockers.",
    trigger:
      "Arm with signals.orderBanner true. Optional signals.alliesInAura lists ally ids. A later update with dt > 0 and signals.resolveCast true emits boss-mechanic phase issued with directive surge. The caster does not mutate allies. The caller applies it with applyDirective(ally, \"surge\") or inputs.directive on that ally's update. Surge suppresses waypoint dwell, burst-step holds, and self-gate. A caller blocker still stops a ground ally. Kin Banner aura does not issue surge.",
  }),
  "channeled-hex": freeze({
    id: "channeled-hex",
    name: "Channeled Hex",
    orderSignal: "orderHex",
    cueId: "hex-windup",
    channelCueId: "hex-channel",
    summary:
      "Pauses to open a hex channel on a caller-named target, then seals or fizzles. Flying casters still report blockers as passing-through.",
    trigger:
      "Arm with signals.orderHex true and signals.hexTarget { id }. The cue is hex-windup and translation pauses. A later update with dt > 0 and signals.resolveCast true opens the channel, switches the cue to hex-channel, and emits boss-mechanic phase tick. If that resolve step also has interruptChannel, it emits phase fizzle instead and does not channel. While channeling, each update with dt > 0 emits another tick and does not translate. signals.interruptChannel emits phase fizzle. signals.sealHex emits phase seal. If both are set, fizzle wins. sealHex on the opening step does not seal. A one-shot Spire Static pulse is not this channel.",
  }),
});

export function getAbility(id) {
  const ability = ABILITIES[id];
  if (!ability) throw new TypeError(`unknown ability: ${id}`);
  return ability;
}

export function getBossMechanic(id) {
  const mechanic = BOSS_MECHANICS[id];
  if (!mechanic) throw new TypeError(`unknown boss mechanic: ${id}`);
  return mechanic;
}

export function listAbilities() {
  return Object.values(ABILITIES).map((ability) => ({ ...ability }));
}

export function listBossMechanics() {
  return Object.values(BOSS_MECHANICS).map((mechanic) => ({ ...mechanic }));
}
