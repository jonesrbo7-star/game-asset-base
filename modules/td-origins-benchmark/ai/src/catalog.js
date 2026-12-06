/**
 * Distinguishable enemy kinds.
 * Each row differs by locomotion, movement pattern, armor-class label,
 * ability, boss mechanic, cast pause, or summon target.
 * Armor labels are none / high-physical-armor / high-magic-resist.
 * No combat quantities are stored.
 */

import { ABILITIES, BOSS_MECHANICS, getAbility, getBossMechanic } from "./definitions.js";

export const ARMOR_CLASSES = Object.freeze(["none", "high-physical-armor", "high-magic-resist"]);
export const LOCOMOTIONS = Object.freeze(["ground", "flying"]);
export const MOVEMENTS = Object.freeze([
  "steady",
  "waypoint-dwell",
  "burst-step",
  "self-gate",
  "signal-reverse",
]);

/**
 * These flying hecklers show heckle-windup while continuing to translate.
 * Every other cast in the catalog pauses translation.
 */
const MOBILE_CAST_IDS = new Set(["bolt-heckler", "bolt-plateheckler", "bolt-wardheckler"]);

const ROWS = [
  ["fen-drifter", "Fen Drifter", "ground", "steady", "none", null, null],
  ["fen-plateback", "Fen Plateback", "ground", "steady", "high-physical-armor", null, null],
  ["fen-wardshell", "Fen Wardshell", "ground", "steady", "high-magic-resist", null, null],
  ["briar-caller", "Briar Caller", "ground", "steady", "none", "briar-call", null],
  ["briar-platecaller", "Briar Platecaller", "ground", "steady", "high-physical-armor", "briar-call", null],
  ["briar-wardcaller", "Briar Wardcaller", "ground", "steady", "high-magic-resist", "briar-call", null],
  ["thorn-netter", "Thorn Netter", "ground", "steady", "none", "thorn-net", null],
  ["thorn-platenetter", "Thorn Platenetter", "ground", "steady", "high-physical-armor", "thorn-net", null],
  ["thorn-wardnetter", "Thorn Wardnetter", "ground", "steady", "high-magic-resist", "thorn-net", null],
  ["ash-urn", "Ash Urn", "ground", "steady", "none", "ash-burst", null],
  ["ash-plateurn", "Ash Plateurn", "ground", "steady", "high-physical-armor", "ash-burst", null],
  ["ash-wardurn", "Ash Wardurn", "ground", "steady", "high-magic-resist", "ash-burst", null],
  ["kin-chanter", "Kin Chanter", "ground", "steady", "none", "kin-banner", null],
  ["kin-platechanter", "Kin Platechanter", "ground", "steady", "high-physical-armor", "kin-banner", null],
  ["kin-wardchanter", "Kin Wardchanter", "ground", "steady", "high-magic-resist", "kin-banner", null],
  ["quill-heckler", "Quill Heckler", "ground", "steady", "none", "quill-heckle", null],
  ["quill-plateheckler", "Quill Plateheckler", "ground", "steady", "high-physical-armor", "quill-heckle", null],
  ["quill-wardheckler", "Quill Wardheckler", "ground", "steady", "high-magic-resist", "quill-heckle", null],
  ["static-veil", "Static Veil", "ground", "steady", "none", "spire-static", null],
  ["static-plateveil", "Static Plateveil", "ground", "steady", "high-physical-armor", "spire-static", null],
  ["static-wardveil", "Static Wardveil", "ground", "steady", "high-magic-resist", "spire-static", null],
  ["gale-mote", "Gale Mote", "flying", "steady", "none", null, null],
  ["gale-plateback", "Gale Plateback", "flying", "steady", "high-physical-armor", null, null],
  ["gale-wardshell", "Gale Wardshell", "flying", "steady", "high-magic-resist", null, null],
  ["gale-caller", "Gale Caller", "flying", "steady", "none", "briar-call", null],
  ["gale-platecaller", "Gale Platecaller", "flying", "steady", "high-physical-armor", "briar-call", null],
  ["gale-wardcaller", "Gale Wardcaller", "flying", "steady", "high-magic-resist", "briar-call", null],
  ["cinder-mote", "Cinder Mote", "flying", "steady", "none", "ash-burst", null],
  ["cinder-plateback", "Cinder Plateback", "flying", "steady", "high-physical-armor", "ash-burst", null],
  ["cinder-wardshell", "Cinder Wardshell", "flying", "steady", "high-magic-resist", "ash-burst", null],
  ["sky-chanter", "Sky Chanter", "flying", "steady", "none", "kin-banner", null],
  ["sky-platechanter", "Sky Platechanter", "flying", "steady", "high-physical-armor", "kin-banner", null],
  ["sky-wardchanter", "Sky Wardchanter", "flying", "steady", "high-magic-resist", "kin-banner", null],
  ["bolt-heckler", "Bolt Heckler", "flying", "steady", "none", "quill-heckle", null],
  ["bolt-plateheckler", "Bolt Plateheckler", "flying", "steady", "high-physical-armor", "quill-heckle", null],
  ["bolt-wardheckler", "Bolt Wardheckler", "flying", "steady", "high-magic-resist", "quill-heckle", null],
  ["storm-veil", "Storm Veil", "flying", "steady", "none", "spire-static", null],
  ["storm-plateveil", "Storm Plateveil", "flying", "steady", "high-physical-armor", "spire-static", null],
  ["storm-wardveil", "Storm Wardveil", "flying", "steady", "high-magic-resist", "spire-static", null],
  ["moss-dweller", "Moss Dweller", "ground", "waypoint-dwell", "none", null, null],
  ["moss-plateback", "Moss Plateback", "ground", "waypoint-dwell", "high-physical-armor", null, null],
  ["moss-wardchanter", "Moss Wardchanter", "ground", "waypoint-dwell", "high-magic-resist", "kin-banner", null],
  ["odd-strider", "Odd Strider", "ground", "burst-step", "none", null, null],
  ["odd-platenetter", "Odd Platenetter", "ground", "burst-step", "high-physical-armor", "thorn-net", null],
  ["odd-wardshell", "Odd Wardshell", "ground", "burst-step", "high-magic-resist", null, null],
  ["gate-pilgrim", "Gate Pilgrim", "ground", "self-gate", "none", null, null],
  ["gate-plateback", "Gate Plateback", "ground", "self-gate", "high-physical-armor", null, null],
  ["gate-wardveil", "Gate Wardveil", "ground", "self-gate", "high-magic-resist", "spire-static", null],
  ["reeve-skirmisher", "Reeve Skirmisher", "ground", "signal-reverse", "none", "quill-heckle", null],
  ["reeve-plateback", "Reeve Plateback", "ground", "signal-reverse", "high-physical-armor", null, null],
  ["reeve-wardcaller", "Reeve Wardcaller", "ground", "signal-reverse", "high-magic-resist", "briar-call", null],
  ["bend-warden", "Bend Warden", "ground", "steady", "none", null, "segment-rewind"],
  ["choir-matron", "Choir Matron", "ground", "steady", "high-magic-resist", null, "banner-directive"],
  ["spire-hexarch", "Spire Hexarch", "flying", "steady", "high-physical-armor", null, "channeled-hex"],
];

function holdStyleFor(locomotion, armorClass) {
  if (locomotion === "flying") return "none";
  if (armorClass === "high-physical-armor") return "brace";
  if (armorClass === "high-magic-resist") return "anchor";
  return "plain";
}

function summonKindFor(locomotion, abilityId) {
  if (abilityId !== "briar-call") return null;
  return locomotion === "flying" ? "gale-mote" : "fen-drifter";
}

function describe(kind) {
  const travel = kind.locomotion === "flying"
    ? "Flies the caller path and reports caller blockers as passing-through."
    : `Marches the caller path and, when the caller reports a blocker, publishes pose ${kind.holdStyle === "brace" ? "braced" : kind.holdStyle === "anchor" ? "anchored" : "held"} without translating.`;
  const pattern = {
    steady: "Movement pattern steady: translates whenever not paused.",
    "waypoint-dwell": "Movement pattern waypoint-dwell: stops on each intermediate waypoint until releaseDwell or surge.",
    "burst-step": "Movement pattern burst-step: stops at the entrance of each odd segment until burstRelease or surge.",
    "self-gate": "Movement pattern self-gate: translates only while phaseOpen is true, or while surge is applied.",
    "signal-reverse": "Movement pattern signal-reverse: faces backward while reverseLane is true.",
  }[kind.movement];
  const ability = kind.abilityId
    ? `Ability ${kind.abilityId}. ${kind.pausesToCast ? "That cast pauses translation." : "That telegraph does not pause translation."}`
    : "No special ability.";
  const boss = kind.bossMechanicId
    ? `Boss mechanic ${kind.bossMechanicId}.`
    : "Not a boss.";
  const summon = kind.summonKindId ? `Summon target kind ${kind.summonKindId}.` : "";
  return `${kind.name} (${kind.id}) is ${kind.locomotion} with armor class ${kind.armorClass}. ${travel} ${pattern} ${ability} ${boss} ${summon}`.replace(/\s+/g, " ").trim();
}

function buildKind(row) {
  const [id, name, locomotion, movement, armorClass, abilityId, bossMechanicId] = row;
  if (!/^[a-z0-9-]+$/.test(id)) throw new TypeError(`bad kind id: ${id}`);
  if (!LOCOMOTIONS.includes(locomotion)) throw new TypeError(`bad locomotion on ${id}`);
  if (!MOVEMENTS.includes(movement)) throw new TypeError(`bad movement on ${id}`);
  if (!ARMOR_CLASSES.includes(armorClass)) throw new TypeError(`bad armor class on ${id}`);
  if (abilityId != null && !ABILITIES[abilityId]) throw new TypeError(`bad ability on ${id}`);
  if (bossMechanicId != null && !BOSS_MECHANICS[bossMechanicId]) throw new TypeError(`bad boss mechanic on ${id}`);
  const pausesToCast = Boolean(abilityId || bossMechanicId) && !MOBILE_CAST_IDS.has(id);
  const holdStyle = holdStyleFor(locomotion, armorClass);
  const summonKindId = summonKindFor(locomotion, abilityId);
  const boss = bossMechanicId != null;
  const tags = [
    locomotion,
    movement,
    `armor:${armorClass}`,
    `hold:${holdStyle}`,
    abilityId ? `ability:${abilityId}` : "ability:none",
    bossMechanicId ? `boss:${bossMechanicId}` : "boss:none",
    pausesToCast ? "cast:pause" : "cast:mobile",
  ];
  const kind = {
    id,
    name,
    locomotion,
    movement,
    armorClass,
    holdStyle,
    abilityId,
    boss,
    bossMechanicId,
    pausesToCast,
    summonKindId,
    tags,
  };
  kind.summary = describe(kind);
  return Object.freeze(kind);
}

const KINDS = ROWS.map(buildKind);

function signature(kind) {
  return [
    kind.locomotion,
    kind.movement,
    kind.armorClass,
    kind.holdStyle,
    kind.abilityId ?? "none",
    kind.bossMechanicId ?? "none",
    kind.pausesToCast ? "pause" : "mobile",
    kind.summonKindId ?? "none",
  ].join("|");
}

const seenIds = new Set();
const seenNames = new Set();
const seenSignatures = new Set();
for (const kind of KINDS) {
  if (seenIds.has(kind.id)) throw new TypeError(`duplicate kind id ${kind.id}`);
  if (seenNames.has(kind.name)) throw new TypeError(`duplicate kind name ${kind.name}`);
  const sig = signature(kind);
  if (seenSignatures.has(sig)) throw new TypeError(`duplicate behavior signature for ${kind.id}: ${sig}`);
  seenIds.add(kind.id);
  seenNames.add(kind.name);
  seenSignatures.add(sig);
  if (kind.summonKindId && !seenIds.has(kind.summonKindId) && !KINDS.some((other) => other.id === kind.summonKindId)) {
    throw new TypeError(`summon target missing for ${kind.id}`);
  }
}
for (const id of MOBILE_CAST_IDS) {
  const kind = KINDS.find((entry) => entry.id === id);
  if (!kind || kind.abilityId !== "quill-heckle" || kind.locomotion !== "flying" || kind.pausesToCast !== false) {
    throw new TypeError(`mobile cast kind is misconfigured: ${id}`);
  }
}
if (KINDS.length < 49) throw new TypeError("catalog dropped below 49 kinds");

const BY_ID = new Map(KINDS.map((kind) => [kind.id, kind]));

function cloneKind(kind) {
  return { ...kind, tags: kind.tags.slice() };
}

export function listKinds() {
  return KINDS.map(cloneKind);
}

export function getKind(id) {
  const kind = BY_ID.get(id);
  if (!kind) throw new TypeError(`unknown kindId: ${id}`);
  return cloneKind(kind);
}

export function hasKind(id) {
  return BY_ID.has(id);
}

export function kindSignature(id) {
  return signature(getKind(id));
}

export function readBestiaryEntry(kindId) {
  const kind = getKind(kindId);
  return {
    kind,
    ability: kind.abilityId ? { ...getAbility(kind.abilityId) } : null,
    bossMechanic: kind.bossMechanicId ? { ...getBossMechanic(kind.bossMechanicId) } : null,
  };
}

export const KIND_COUNT = KINDS.length;
