/**
 * Following one person when two are in the picture.
 *
 * Assisted exercises have a helper's body, and especially a helper's arms,
 * right on top of the limb being coached. The pose model reports whole people,
 * in no fixed order, so "the first one" can be the patient on one frame and the
 * helper on the next. This picks the patient once, then follows them by where
 * their torso is. A patient in a chair or bed barely moves their torso, so any
 * body whose torso is somewhere else is somebody else.
 *
 * The rule that matters: when the patient cannot be found, the answer is
 * "nobody", never "whoever is left". An unreadable moment pauses the count. A
 * wrong body would count the helper's movements as the patient's.
 *
 * Pure (no DOM), so every case is unit tested in tests/patientLock.test.mjs.
 */

import type { NormalizedLandmark } from "@mediapipe/tasks-vision";
import type { Side } from "@/components/coach/poseMath";

export type PatientPosture = "standing" | "sitting" | "lying";
type Pose = NormalizedLandmark[];
interface P {
  x: number;
  y: number;
}

const TORSO = [11, 12, 23, 24] as const;
const VIS = 0.4;

/** How far, in torso lengths, the torso may sit from where it was last seen. */
const FOLLOW_GATE = 0.35;
/** The same after a gap in tracking, when they have had time to shift. */
const REFIND_GATE = 0.5;
const GAP_MS = 600;
/** Total drift allowed from where they were first locked. Beyond this, ask. */
const HOME_GATE = 0.9;
/** Someone else's torso is a different size on screen; outside this it is not them. */
const SIZE_RANGE: [number, number] = [0.6, 1.65];
/** Two detections this close (in torso lengths) are one person reported twice. */
const SAME_PERSON = 0.15;

const vis = (p: NormalizedLandmark | undefined) => (p ? (typeof p.visibility === "number" ? p.visibility : 1) : 0);
const at = (pose: Pose, i: number, aspect: number): P => ({ x: pose[i].x * aspect, y: pose[i].y });
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export interface Torso {
  centre: P;
  length: number;
}

/** Torso centre and length in aspect-corrected units, or null when it can't be read. */
export function torsoOf(pose: Pose, aspect: number): Torso | null {
  if (TORSO.some((i) => !pose[i])) return null;
  const pick = (l: number, r: number): P | null => {
    const lv = vis(pose[l]) >= VIS;
    const rv = vis(pose[r]) >= VIS;
    if (lv && rv) return mid(at(pose, l, aspect), at(pose, r, aspect));
    if (lv) return at(pose, l, aspect);
    return rv ? at(pose, r, aspect) : null;
  };
  const sh = pick(11, 12);
  const hip = pick(23, 24);
  if (!sh || !hip) return null;
  const length = dist(sh, hip);
  return length > 0.02 ? { centre: mid(sh, hip), length } : null;
}

/** 0 to 1: how much a body looks like it is in the position the exercise is done in. */
export function postureMatch(pose: Pose, posture: PatientPosture, aspect: number): number {
  const t = torsoOf(pose, aspect);
  if (!t) return 0;
  const sh = mid(at(pose, 11, aspect), at(pose, 12, aspect));
  const hip = mid(at(pose, 23, aspect), at(pose, 24, aspect));
  const knee = mid(at(pose, 25, aspect), at(pose, 26, aspect));
  const upright = Math.abs(hip.y - sh.y) / t.length;
  // A standing thigh hangs down almost as far as it is long. A seated one doesn't.
  const drop = (knee.y - hip.y) / t.length;
  if (posture === "lying") return 1 - Math.min(1, upright);
  if (posture === "sitting") return upright > 0.6 ? 1 - Math.min(1, Math.max(0, drop - 0.2) / 0.5) : 0;
  return upright > 0.6 ? Math.min(1, Math.max(0, drop - 0.2) / 0.5) : 0;
}

/** Drop repeat detections of the same body, keeping the better-seen one. */
export function distinctPeople(poses: Pose[], aspect: number): Pose[] {
  const seen = (p: Pose) => TORSO.reduce((s, i) => s + vis(p[i]), 0);
  const out: Pose[] = [];
  for (const p of [...poses].sort((a, b) => seen(b) - seen(a))) {
    const t = torsoOf(p, aspect);
    if (!t) continue;
    const dup = out.some((q) => {
      const u = torsoOf(q, aspect)!;
      return dist(t.centre, u.centre) < SAME_PERSON * Math.max(t.length, u.length);
    });
    if (!dup) out.push(p);
  }
  return out;
}

export interface LockResult {
  /** The patient this frame, or null: not found. Never someone else. */
  patient: Pose | null;
  /** Everyone else in the picture. */
  others: Pose[];
  /** Locked on, but not found for a while: ask to be pointed at them again. */
  lost: boolean;
}

/** Not found for this long counts as lost. */
export const LOST_MS = 2_500;

export class PatientLock {
  private last: Torso | null = null;
  private home: P | null = null;
  private lastAt = 0;
  private chosen = false;

  constructor(private readonly posture: PatientPosture) {}

  get locked(): boolean {
    return this.last !== null;
  }

  /** Forget who we were following. A choice made by tapping is forgotten too. */
  reset() {
    this.last = null;
    this.home = null;
    this.chosen = false;
  }

  private lockTo(t: Torso, now: number) {
    this.last = t;
    this.home = t.centre;
    this.lastAt = now;
  }

  /** Someone tapped the screen, at (x, y) in the raw camera frame: follow whoever is there. */
  choose(poses: Pose[], x: number, y: number, aspect: number, now: number): boolean {
    const tap = { x: x * aspect, y };
    let best: { t: Torso; d: number } | null = null;
    for (const p of distinctPeople(poses, aspect)) {
      const t = torsoOf(p, aspect)!;
      const nose = p[0] ? at(p, 0, aspect) : t.centre;
      const d = Math.min(dist(tap, t.centre), dist(tap, nose)) / t.length;
      if (d < 1.2 && (!best || d < best.d)) best = { t, d };
    }
    if (!best) return false;
    this.lockTo(best.t, now);
    this.chosen = true;
    return true;
  }

  /**
   * One frame. While `settling` (still lining up) and nobody has been tapped,
   * the best match is chosen afresh, so a helper who walked in first is not
   * locked for good. After that only the same body will do.
   */
  update(poses: Pose[], aspect: number, now: number, settling: boolean): LockResult {
    const people = distinctPeople(poses, aspect);
    if (settling && !this.chosen) {
      let best: Pose | null = null;
      let bestScore = -Infinity;
      for (const p of people) {
        const t = torsoOf(p, aspect)!;
        const offCentre = Math.abs(t.centre.x / aspect - 0.5);
        // Staying with the current choice is worth a little, so two similar bodies don't alternate.
        const same = this.last && dist(this.last.centre, t.centre) < FOLLOW_GATE * this.last.length ? 0.3 : 0;
        const score = postureMatch(p, this.posture, aspect) * 1.5 - offCentre + same;
        if (score > bestScore) {
          best = p;
          bestScore = score;
        }
      }
      if (best) this.lockTo(torsoOf(best, aspect)!, now);
      return { patient: best, others: people.filter((p) => p !== best), lost: false };
    }

    const last = this.last;
    if (!last || !this.home) return { patient: null, others: people, lost: true };
    const gate = now - this.lastAt > GAP_MS ? REFIND_GATE : FOLLOW_GATE;
    let best: { p: Pose; t: Torso; cost: number } | null = null;
    for (const p of people) {
      const t = torsoOf(p, aspect)!;
      const size = t.length / last.length;
      if (size < SIZE_RANGE[0] || size > SIZE_RANGE[1]) continue;
      const d = dist(t.centre, last.centre) / last.length;
      if (d > gate || dist(t.centre, this.home) / last.length > HOME_GATE) continue;
      const cost = d + 0.5 * Math.abs(Math.log(size));
      if (!best || cost < best.cost) best = { p, t, cost };
    }
    if (!best) return { patient: null, others: people, lost: now - this.lastAt > LOST_MS };
    const k = 0.3;
    this.last = {
      centre: {
        x: last.centre.x + (best.t.centre.x - last.centre.x) * k,
        y: last.centre.y + (best.t.centre.y - last.centre.y) * k,
      },
      length: last.length + (best.t.length - last.length) * k,
    };
    this.lastAt = now;
    const patient = best.p;
    return { patient, others: people.filter((p) => p !== patient), lost: false };
  }
}

// ---------------------------------------------------------------------------
// The patient's own arm

/**
 * Even on the right body, the model can put the wrist on the helper's hand when
 * the two arms overlap. That shows up as an arm that is suddenly too long, or a
 * wrist that jumps across the picture between two frames. Either way the arm is
 * reported as not seen for that frame, which holds the count rather than
 * scoring the helper's arm.
 */
const MAX_SEGMENT = 0.95; // upper arm or forearm, in torso lengths: longer isn't one person's arm
const MAX_SPEED = 5; // torso lengths a second. Assisted movement is far slower.
const JUMP_HOLD_MS = 700;

export class OwnArm {
  private wrist: P | null = null;
  private lastAt = 0;

  reset() {
    this.wrist = null;
  }

  /** The same landmarks, with the arm marked unseen when it can't be the patient's. */
  check(pose: Pose, side: Side, aspect: number, torso: number, now: number): Pose {
    const [s, e, w] = side === "left" ? [11, 13, 15] : [12, 14, 16];
    if (torso <= 0 || vis(pose[w]) < VIS || vis(pose[e]) < VIS) return pose;
    const sh = at(pose, s, aspect);
    const el = at(pose, e, aspect);
    const wr = at(pose, w, aspect);
    const tooLong = dist(sh, el) > MAX_SEGMENT * torso || dist(el, wr) > MAX_SEGMENT * torso;
    const dt = now - this.lastAt;
    // One repeated or near-instant frame must not divide by nothing.
    const step = dist(wr, this.wrist ?? wr) / torso;
    const jumped = this.wrist !== null && dt < JUMP_HOLD_MS && step > 0.15 && step / Math.max(dt / 1000, 0.03) > MAX_SPEED;
    if (tooLong || jumped) {
      return pose.map((p, i) => (i === e || i === w ? { ...p, visibility: 0 } : p));
    }
    this.wrist = wr;
    this.lastAt = now;
    return pose;
  }
}

// ---------------------------------------------------------------------------
// From a tap on the screen to a point in the camera frame

/** Undo the mirroring and the crop or letterbox. Null when the tap missed the picture. */
export function tapToFrame(
  tap: { x: number; y: number },
  box: { width: number; height: number },
  video: { width: number; height: number },
  fit: "cover" | "contain",
): { x: number; y: number } | null {
  if (!(box.width > 0 && box.height > 0 && video.width > 0 && video.height > 0)) return null;
  const sx = box.width / video.width;
  const sy = box.height / video.height;
  const k = fit === "cover" ? Math.max(sx, sy) : Math.min(sx, sy);
  const x = (tap.x - box.width / 2) / (video.width * k) + 0.5;
  const y = (tap.y - box.height / 2) / (video.height * k) + 0.5;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { x: 1 - x, y };
}
