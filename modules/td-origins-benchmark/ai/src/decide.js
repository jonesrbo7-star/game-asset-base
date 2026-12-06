/**
 * Published pose for one enemy.
 * Memory flags live on the model; this function only picks the pose.
 * Priority is top to bottom. The first match wins.
 *
 * 1. removed / arrived / defeat wind-up stay terminal
 * 2. an open hex channel
 * 3. a wind-up whose kind pauses to cast
 * 4. a caller blocker, and only when the model is not flying
 * 5. an active segment rewind
 * 6. signal-reverse while reverseLane is set
 * 7. self-gate while the phase is closed, unless surge is applied
 * 8. waypoint dwell, unless release or surge
 * 9. burst-step hold, unless surge
 * 10. march
 *
 * A telegraph is not an input. Pausing is a cast flag, not a cue id.
 */

export const MOVING_POSES = Object.freeze(["march", "reversing", "rewinding"]);

export function holdPose(holdStyle) {
  if (holdStyle === "brace") return "braced";
  if (holdStyle === "anchor") return "anchored";
  return "held";
}

export function decidePose(model, context = {}) {
  if (model === null || typeof model !== "object") {
    throw new TypeError("decidePose model must be an object");
  }
  const blocked = context.blocked === true;
  const reverseLane = context.reverseLane === true;
  const phaseOpen = context.phaseOpen === true;
  const releaseDwell = context.releaseDwell === true;
  const burstHolding = context.burstHolding === true;
  const surge = model.directive === "surge";

  if (model.removed) return "removed";
  if (model.arrived) return "arrived";
  if (model.defeatPending) return "defeated-windup";
  if (model.channelActive) return "channeling";
  if (model.cast && model.cast.phase === "windup" && model.cast.pausesToCast === true) return "windup";
  if (blocked && model.locomotion !== "flying") return holdPose(model.holdStyle);
  if (model.rewindActive) return "rewinding";
  if (model.movement === "signal-reverse" && reverseLane) return "reversing";
  if (model.movement === "self-gate" && !phaseOpen && !surge) return "self-gated";
  if (model.dwellActive && !releaseDwell && !surge) return "dwelling";
  if (burstHolding && !surge) return "burst-hold";
  return "march";
}
