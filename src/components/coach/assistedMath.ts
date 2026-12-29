/**
 * Counting movements on one named side, most of them with someone else helping.
 *
 * The other signals ask "has this joint reached the angle the exercise wants?".
 * That is the wrong question for a very weak limb: how far it goes is set by
 * comfort, not by a target. So each movement here is one number (an angle, or a
 * distance in torso lengths) measured against where that limb rested when the
 * set began. A rep is a clear move away from rest and most of the way back.
 *
 * Only the weak side's joints are read. The strong side is never a fallback:
 * if the weak limb can't be seen, the reading is null and the count waits.
 *
 * The travel needed is a cautious guess, not a measurement: no footage of
 * assisted stroke exercises has been put through it yet.
 */

import type { NormalizedLandmark } from "@mediapipe/tasks-vision";
import { jointAngle, type Point, type Side } from "@/components/coach/poseMath";

export type AssistedMovement =
  | "elbowBend"
  | "tableReach"
  | "shoulderLift"
  | "bridge"
  | "legOut"
  | "kneeBend"
  | "legLower"
  | "wallPush"
  | "wallSlide"
  | "bandRow";

export interface AssistedSignal {
  kind: "assisted";
  movement: AssistedMovement;
}

interface Spec {
  limb: "arm" | "leg";
  /** Whether the number goes up or down as the movement is done. */
  direction: 1 | -1;
  /** Where rest can plausibly be. A measured rest outside this is pulled back in. */
  rest: [number, number];
  /** Change from rest that counts as having done it. */
  travel: number;
  /** Change from rest that scores 100. */
  full: number;
  hint: string;
}

export const MOVEMENTS: Record<AssistedMovement, Spec> = {
  // Elbow angle: about 90 with the forearm resting level, closing as the hand comes up.
  elbowBend: { limb: "arm", direction: -1, rest: [80, 170], travel: 25, full: 55, hint: "Bring the hand up a little more, if it's comfortable." },
  // Sideways distance from shoulder to wrist, in torso lengths.
  tableReach: { limb: "arm", direction: 1, rest: [0, 0.75], travel: 0.22, full: 0.5, hint: "Slide a little further forward, if it's comfortable." },
  // Angle between the trunk and the upper arm: 0 hanging down, 90 at shoulder level.
  shoulderLift: { limb: "arm", direction: 1, rest: [0, 45], travel: 28, full: 65, hint: "Lift a little higher, only if it's pain-free." },
  // Hip height above the shoulder, in torso lengths.
  bridge: { limb: "leg", direction: 1, rest: [-0.25, 0.25], travel: 0.12, full: 0.32, hint: "Lift the hips a little more." },
  // Angle between the line of the trunk and the leg.
  legOut: { limb: "leg", direction: 1, rest: [0, 20], travel: 12, full: 28, hint: "Slide the leg out a little further." },
  kneeBend: { limb: "leg", direction: -1, rest: [130, 180], travel: 30, full: 65, hint: "Roll the ball in a little closer." },
  // Ankle below the hip, in torso lengths. Counted when the leg comes back up.
  legLower: { limb: "leg", direction: 1, rest: [-0.5, 0.35], travel: 0.25, full: 0.6, hint: "Lower the leg a little further, with your helper holding it." },
  // Done alone, for a winging shoulder blade. Stronger arms, so more is asked before it counts.
  // Elbow angle: straight at the start, closing towards the wall.
  wallPush: { limb: "arm", direction: -1, rest: [130, 180], travel: 40, full: 75, hint: "Bend the elbows a little more, if it's comfortable." },
  // Angle between the trunk and the upper arm, from the front: about 90 at the start, up to 150 or so.
  wallSlide: { limb: "arm", direction: 1, rest: [40, 110], travel: 30, full: 55, hint: "Slide a little higher, if it's comfortable." },
  // Elbow angle: arms out in front, then pulled in to the ribs.
  bandRow: { limb: "arm", direction: -1, rest: [120, 180], travel: 45, full: 80, hint: "Pull a little further, towards your ribs." },
};

/** What comes after a counted rep: a short rest, the rest between sets, the end, or simply the next one. */
export function afterRep(
  inSet: number,
  setIndex: number,
  dose: { reps: number; sets: number; restEvery?: number },
): "rest" | "nextSet" | "done" | null {
  if (inSet >= dose.reps) return setIndex + 1 < dose.sets ? "nextSet" : "done";
  return dose.restEvery && inSet > 0 && inSet % dose.restEvery === 0 ? "rest" : null;
}

/** A rep ends once the limb is this far back towards rest (fraction of `travel`). */
const RETURN_AT = 0.4;
/** Say what to change only once they are clearly on the way, not while resting. */
const TRYING_AT = 0.45;
/** Shoulder level is 90. Warn a little above, allowing for noise. */
const SHOULDER_LIMIT = 105;
/** Leaning forward this many degrees beyond the starting posture. */
const LEAN_LIMIT = 18;

const VIS = 0.4;

export function limbOf(movement: AssistedMovement): "arm" | "leg" {
  return MOVEMENTS[movement].limb;
}

/** Shoulder, elbow, wrist or hip, knee, ankle: the joints to highlight for this side. */
export function limbIndices(movement: AssistedMovement, side: Side): number[] {
  const i = side === "left" ? 0 : 1;
  return (limbOf(movement) === "arm" ? [11, 13, 15] : [23, 25, 27]).map((n) => n + i);
}

function point(lm: NormalizedLandmark[], i: number, aspect: number): Point | null {
  const p = lm[i];
  if (!p || (typeof p.visibility === "number" && p.visibility < VIS)) return null;
  return { x: p.x * aspect, y: p.y };
}

/** The movement as one number, or null when the weak side can't be read. */
export function measure(
  lm: NormalizedLandmark[],
  movement: AssistedMovement,
  side: Side,
  aspect: number,
  torso: number,
): number | null {
  const s = side === "left" ? 0 : 1;
  const P = (i: number) => point(lm, i + s, aspect);
  const sh = P(11);
  const hip = P(23);
  switch (movement) {
    case "elbowBend":
    case "wallPush":
    case "bandRow": {
      const el = P(13), wr = P(15);
      return sh && el && wr ? jointAngle(sh, el, wr) : null;
    }
    case "tableReach": {
      const wr = P(15);
      return sh && wr && torso > 0 ? Math.abs(wr.x - sh.x) / torso : null;
    }
    case "shoulderLift":
    case "wallSlide": {
      const el = P(13);
      return sh && hip && el ? jointAngle(hip, sh, el) : null;
    }
    case "bridge":
      return sh && hip && torso > 0 ? (sh.y - hip.y) / torso : null;
    case "legOut": {
      const an = P(27);
      if (!sh || !hip || !an) return null;
      // The middle of the trunk where both sides are seen: one side alone slants inwards.
      const sh2 = point(lm, 12 - s, aspect), hip2 = point(lm, 24 - s, aspect);
      const top = sh2 ? { x: (sh.x + sh2.x) / 2, y: (sh.y + sh2.y) / 2 } : sh;
      const base = hip2 ? { x: (hip.x + hip2.x) / 2, y: (hip.y + hip2.y) / 2 } : hip;
      const along = { x: hip.x + base.x - top.x, y: hip.y + base.y - top.y };
      return jointAngle(along, hip, an);
    }
    case "kneeBend": {
      const kn = P(25), an = P(27);
      return hip && kn && an ? jointAngle(hip, kn, an) : null;
    }
    case "legLower": {
      const an = P(27);
      return hip && an && torso > 0 ? (an.y - hip.y) / torso : null;
    }
  }
}

/** Lean of the trunk from upright, in degrees. */
export function trunkLean(lm: NormalizedLandmark[], side: Side, aspect: number): number | null {
  const s = side === "left" ? 0 : 1;
  const sh = point(lm, 11 + s, aspect);
  const hip = point(lm, 23 + s, aspect);
  if (!sh || !hip) return null;
  return (Math.atan2(Math.abs(sh.x - hip.x), hip.y - sh.y) * 180) / Math.PI;
}

export interface AssistedRest {
  value: number | null;
  lean: number | null;
}

/** Still for this long is a new resting place, not a pause in a rep. */
const SETTLED_MS = 5_000;
/** Still means staying within this fraction of the travel. */
const STILL = 0.3;

/**
 * Where the limb rests, kept up to date. Over a hundred reps a weak arm settles
 * somewhere a little different, and judged against the old place it would never
 * look like it had come back, so the count would stop for good.
 */
export class RestingPlace {
  private base: number | null = null;
  private value: number | null = null;
  private anchor = 0;
  private since = 0;

  constructor(private readonly movement: AssistedMovement) {}

  get current(): number | null {
    return this.value;
  }

  set(value: number | null, now: number) {
    this.base = value;
    this.value = value;
    this.anchor = value ?? 0;
    this.since = now;
  }

  /** After a pause or a lost view, stillness is timed from scratch. */
  hold(now: number) {
    this.since = now;
  }

  update(v: number, now: number) {
    const { travel, direction } = MOVEMENTS[this.movement];
    // They paused at the far end, not at rest: go back to where they started.
    if (this.value !== null && this.value !== this.base && (v - this.value) * direction < -0.6 * travel) this.value = this.base;
    if (Math.abs(v - this.anchor) > STILL * travel) {
      this.anchor = v;
      this.since = now;
    } else if (now - this.since >= SETTLED_MS) {
      this.value = v;
      this.since = now;
    }
  }
}

export interface AssistedReading {
  inPosition: boolean;
  quality: number;
  side: Side;
  kneeAngle: null;
  hipAngle: null;
  hint?: string;
  /** Something to ease off now, even though the rep counts. */
  warn?: string;
}

/**
 * One frame. `engaged` is whether a rep is already under way: starting one needs
 * the full travel, finishing it needs most of the way back, so a limb resting
 * near the threshold can't run the count up.
 */
export function evaluateAssisted(
  lm: NormalizedLandmark[],
  aspect: number,
  movement: AssistedMovement,
  side: Side,
  rest: AssistedRest,
  torso: number | null,
  engaged: boolean,
): AssistedReading | null {
  const spec = MOVEMENTS[movement];
  const value = measure(lm, movement, side, aspect, torso ?? 0);
  if (value === null) return null;
  const [lo, hi] = spec.rest;
  const from = Math.min(hi, Math.max(lo, rest.value ?? (lo + hi) / 2));
  const moved = (value - from) * spec.direction;
  const done = moved / spec.travel;
  const inPosition = engaged ? done > RETURN_AT : done >= 1;
  const quality =
    done >= 1
      ? 70 + 30 * Math.min(1, (moved - spec.travel) / (spec.full - spec.travel))
      : 70 * Math.max(0, done);

  let warn: string | undefined;
  if (movement === "shoulderLift" && value > SHOULDER_LIMIT) warn = "That's high enough. Keep the arm at shoulder level or below.";
  if (movement === "tableReach" && rest.lean !== null) {
    const lean = trunkLean(lm, side, aspect);
    if (lean !== null && lean - rest.lean > LEAN_LIMIT) warn = "Keep the back upright and let the arm do the sliding.";
  }
  return {
    inPosition,
    quality,
    side,
    kneeAngle: null,
    hipAngle: null,
    hint: !inPosition && done >= TRYING_AT ? spec.hint : undefined,
    warn,
  };
}
