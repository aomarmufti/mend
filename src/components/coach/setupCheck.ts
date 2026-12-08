/**
 * Line-up: before the coach counts anything it checks the user is in a place
 * the pose model can actually read — whole body in frame, at a sensible
 * distance, centred, the right way round, in decent light and standing still.
 * Pure functions only (no DOM, no React) so each hint is unit tested.
 *
 * Coordinates: landmarks are the model's raw, un-mirrored image coordinates.
 * The on-screen preview is mirrored, so left/right hints are given from the
 * user's point of view (what they see in the mirror).
 */

export interface SetupLandmark {
  x: number;
  y: number;
  visibility?: number;
}

export type Orientation = "side" | "front" | "any";

export interface SetupSpec {
  orientation: Orientation;
  /**
   * Left/right landmark pairs that must be visible and inside the frame.
   * Side-on, the far limb is hidden behind the near one and the model
   * reports it at low visibility, so one of each pair is enough; front-on
   * both must be read.
   */
  required: [number, number][];
  /** Allowed body extent as a fraction of the frame's longer axis. */
  minExtent: number;
  maxExtent: number;
}

/** Shoulders, hips, knees, ankles: what every coached exercise reads. */
export const DEFAULT_REQUIRED: [number, number][] = [
  [11, 12],
  [23, 24],
  [25, 26],
  [27, 28],
];

export const DEFAULT_SETUP: SetupSpec = {
  orientation: "any",
  required: DEFAULT_REQUIRED,
  // The filmed reference clips put the body at about 0.45 of the frame, and
  // the coach scores them fine; 0.5 asked real users to come closer until
  // their feet fell out of frame, then to step back again. An iPhone's wide
  // front camera makes someone standing a normal 2 to 3 metres away fill only
  // about a third of the portrait frame, so 0.38 kept saying "come closer" to
  // people who were in a sensible place.
  minExtent: 0.3,
  maxExtent: 0.92,
};

export type HintId =
  | "no-body"
  | "not-visible"
  | "step-back"
  | "come-closer"
  | "move-left"
  | "move-right"
  | "turn-side"
  | "face-camera"
  | "more-light"
  | "hold-still"
  | "ready";

export const HINT_COPY: Record<HintId, string> = {
  "no-body": "Step into view",
  "not-visible": "Get your whole body in view",
  "step-back": "Step back a little",
  "come-closer": "Come a little closer",
  "move-left": "Move a little to your left",
  "move-right": "Move a little to your right",
  "turn-side": "Turn side-on to the camera",
  "face-camera": "Face the camera",
  "more-light": "More light, please",
  "hold-still": "Hold still",
  ready: "Perfect",
};

export type CheckId = "distance" | "framing" | "angle" | "light";

export interface SetupCheck {
  id: CheckId;
  label: string;
  ok: boolean;
}

export interface SetupAssessment {
  /** Everything except stillness is fine. Stillness is the gate's job. */
  ready: boolean;
  hint: HintId;
  checks: SetupCheck[];
  /** Body centre (raw coords) of everything visible, used for centring. */
  centre: { x: number; y: number } | null;
  /**
   * Centre of the torso (shoulders and hips), used by the gate to measure
   * stillness. The bounding-box centre includes the feet and hands, so a
   * raised foot in a quad stretch swings it about even when the person is
   * holding the position perfectly well. Falls back to `centre`.
   */
  anchor?: { x: number; y: number } | null;
  /** Bounding box of every readable joint (raw coords), for the framing guide. */
  box?: { minX: number; maxX: number; minY: number; maxY: number } | null;
}

export interface FrameStats {
  /** Mean brightness of the frame, 0 to 1. null when not measured. */
  luma: number | null;
}

// A hand gripping an ankle (quad stretch) or a limb behind the body drops that
// joint to about 0.4 to 0.6; 0.5 flickered "get your whole body in view".
const VIS = 0.4;
const EDGE = 0.015;
const MIN_LUMA = 0.16;
/** Dead zone for centring, as fraction of frame width either side of centre. */
export const CENTRE_TOL = 0.18;

function vis(p: SetupLandmark | undefined): number {
  return typeof p?.visibility === "number" ? p.visibility : 1;
}

export function assessSetup(
  landmarks: SetupLandmark[] | null,
  frame: FrameStats,
  aspect: number,
  spec: SetupSpec = DEFAULT_SETUP,
): SetupAssessment {
  const torsoPts = landmarks
    ? [11, 12, 23, 24].map((i) => landmarks[i]).filter((p): p is SetupLandmark => !!p && vis(p) >= VIS)
    : [];
  const anchor =
    torsoPts.length >= 2
      ? {
          x: torsoPts.reduce((t, p) => t + p.x, 0) / torsoPts.length,
          y: torsoPts.reduce((t, p) => t + p.y, 0) / torsoPts.length,
        }
      : null;
  let box: SetupAssessment["box"] = null;
  const mk = (
    hint: HintId,
    ok: Partial<Record<CheckId, boolean>>,
    centre: SetupAssessment["centre"] = null,
  ): SetupAssessment => {
    const checks: SetupCheck[] = [
      { id: "distance", label: "Distance", ok: ok.distance ?? false },
      { id: "framing", label: "Framing", ok: ok.framing ?? false },
      { id: "angle", label: "Angle", ok: ok.angle ?? false },
      { id: "light", label: "Light", ok: ok.light ?? true },
    ];
    return { ready: hint === "ready" || hint === "hold-still", hint, checks, centre, anchor, box };
  };

  const lightOk = frame.luma === null || frame.luma >= MIN_LUMA;

  if (!landmarks || landmarks.length === 0) {
    return mk("no-body", { light: lightOk });
  }

  // Required joints must be readable AND inside the frame. Side-on, the
  // better-seen joint of each pair stands for the pair.
  const eitherSide = spec.orientation !== "front";
  const req = spec.required.flatMap(([a, b]) => {
    const pa = landmarks[a], pb = landmarks[b];
    if (!eitherSide) return [pa, pb];
    if (!pa) return [pb];
    if (!pb) return [pa];
    return [vis(pa) >= vis(pb) ? pa : pb];
  });
  const readable = req.every((p) => p && vis(p) >= VIS);
  const inFrame = req.every(
    (p) => p && p.x > EDGE && p.x < 1 - EDGE && p.y > EDGE && p.y < 1 - EDGE,
  );

  const pts = landmarks.filter((p) => vis(p) >= VIS);
  if (pts.length === 0) return mk("no-body", { light: lightOk });

  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const centre = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  box = { minX, maxX, minY, maxY };
  // Longer axis, so a person lying down is judged by their length, not height.
  const extent = Math.max(maxY - minY, maxX - minX);

  const distanceOk = extent >= spec.minExtent && extent <= spec.maxExtent;
  // Mirrored preview: displayed x = 1 - raw x.
  const displayedCx = 1 - centre.x;
  const centred = Math.abs(displayedCx - 0.5) <= CENTRE_TOL;

  let angleOk = true;
  let angleHint: HintId = "ready";
  if (spec.orientation !== "any") {
    const ls = landmarks[11], rs = landmarks[12], lh = landmarks[23], rh = landmarks[24];
    if (ls && rs && lh && rh && vis(ls) >= VIS && vis(rs) >= VIS && vis(lh) >= VIS && vis(rh) >= VIS) {
      const shoulderGap = Math.abs(ls.x - rs.x) * aspect;
      const torso = Math.hypot(
        ((ls.x + rs.x) / 2 - (lh.x + rh.x) / 2) * aspect,
        (ls.y + rs.y) / 2 - (lh.y + rh.y) / 2,
      );
      const ratio = torso > 0 ? shoulderGap / torso : 0;
      if (spec.orientation === "side" && ratio > 0.55) {
        angleOk = false;
        angleHint = "turn-side";
      } else if (spec.orientation === "front" && ratio < 0.5) {
        angleOk = false;
        angleHint = "face-camera";
      }
    }
  }

  const ok = { distance: distanceOk, framing: readable && inFrame && centred, angle: angleOk, light: lightOk };

  if (!readable || !inFrame) {
    // Too big for the frame is the usual reason joints fall off the edge.
    if (extent > spec.maxExtent || !inFrame) return mk("step-back", ok, centre);
    return mk("not-visible", ok, centre);
  }
  if (extent > spec.maxExtent) return mk("step-back", ok, centre);
  if (extent < spec.minExtent) return mk("come-closer", ok, centre);
  if (!centred) return mk(displayedCx < 0.5 ? "move-right" : "move-left", ok, centre);
  if (!angleOk) return mk(angleHint, ok, centre);
  if (!lightOk) return mk("more-light", ok, centre);
  return mk("ready", ok, centre);
}

// ---------------------------------------------------------------------------
// Gate: ready -> still for a moment -> 3, 2, 1 -> go. Any slip resets it.

export type GatePhase = "aligning" | "steadying" | "countdown" | "go";

export interface GateState {
  phase: GatePhase;
  /** When the current run of "ready" began (ms), or null. */
  readySince: number | null;
  countdownStart: number | null;
  lastCentre: { x: number; y: number } | null;
  lastAt: number | null;
  lastMovingAt: number;
  /** First frame of the current run of not-ready frames, or null. */
  notReadySince: number | null;
}

export const initialGate: GateState = {
  phase: "aligning",
  readySince: null,
  countdownStart: null,
  lastCentre: null,
  lastAt: null,
  lastMovingAt: 0,
  notReadySince: null,
};

/** How long the user must be ready and still before the countdown starts. */
export const STEADY_MS = 500;
export const COUNT_STEP_MS = 1000;
/**
 * A run of not-ready frames shorter than this is a tracking blip (a joint's
 * visibility dipping under 0.5 for a frame), not the user leaving position,
 * so it does not reset the countdown.
 */
export const GRACE_MS = 500;
/**
 * Torso speed (fraction of frame per second) above which they are "moving".
 * Balancing on one leg wobbles the torso a little, so this is looser than a
 * standing-still threshold would be.
 */
const MOVING_SPEED = 1.0;
/**
 * Once the 3-2-1 has started, only a clear step or walk cancels it. Going back
 * to "Hold still" because someone swayed while balancing reads as the app not
 * paying attention.
 */
const COUNTDOWN_MOVING_SPEED = 1.6;

export interface GateStep {
  state: GateState;
  /** What to tell the user right now. */
  hint: HintId;
  /** 3, 2, 1 while counting down, else null. */
  count: number | null;
  go: boolean;
}

export function stepGate(prev: GateState, a: SetupAssessment, now: number): GateStep {
  // Stillness from how fast the body centre is travelling.
  let lastMovingAt = prev.lastMovingAt;
  const point = a.anchor ?? a.centre;
  if (point && prev.lastCentre && prev.lastAt !== null && now > prev.lastAt) {
    const dt = (now - prev.lastAt) / 1000;
    const speed = Math.hypot(point.x - prev.lastCentre.x, point.y - prev.lastCentre.y) / dt;
    const limit = prev.phase === "countdown" ? COUNTDOWN_MOVING_SPEED : MOVING_SPEED;
    if (speed > limit) lastMovingAt = now;
  }
  const base = { ...prev, lastCentre: point, lastAt: now, lastMovingAt, notReadySince: null };

  if (prev.phase === "go") return { state: { ...base, phase: "go" }, hint: "ready", count: null, go: true };

  if (!a.ready) {
    const notReadySince = prev.notReadySince ?? now;
    const settling = prev.phase === "steadying" || prev.phase === "countdown";
    if (settling && now - notReadySince < GRACE_MS) {
      const counting = prev.phase === "countdown" && prev.countdownStart !== null;
      const step = counting ? Math.floor((now - prev.countdownStart!) / COUNT_STEP_MS) : 0;
      return {
        state: { ...base, notReadySince },
        hint: counting ? "ready" : "hold-still",
        count: counting ? Math.max(1, 3 - step) : null,
        go: false,
      };
    }
    return {
      state: { ...base, phase: "aligning", readySince: null, countdownStart: null, notReadySince },
      hint: a.hint,
      count: null,
      go: false,
    };
  }

  const readySince = prev.readySince ?? now;
  const still = now - lastMovingAt >= 300;

  if (prev.phase === "countdown" && prev.countdownStart !== null) {
    // Leaving position during the count cancels it (handled by !a.ready
    // above); walking about does too.
    if (!still) {
      return {
        state: { ...base, phase: "steadying", readySince: now, countdownStart: null },
        hint: "hold-still",
        count: null,
        go: false,
      };
    }
    const step = Math.floor((now - prev.countdownStart) / COUNT_STEP_MS);
    if (step >= 3) {
      return { state: { ...base, phase: "go", readySince }, hint: "ready", count: null, go: true };
    }
    return {
      state: { ...base, phase: "countdown", readySince },
      hint: "ready",
      count: 3 - step,
      go: false,
    };
  }

  if (!still || now - readySince < STEADY_MS) {
    return {
      state: { ...base, phase: "steadying", readySince: still ? readySince : now, countdownStart: null },
      hint: "hold-still",
      count: null,
      go: false,
    };
  }

  return {
    state: { ...base, phase: "countdown", readySince, countdownStart: now },
    hint: "ready",
    count: 3,
    go: false,
  };
}

/** Mean luminance of an RGBA buffer, 0 to 1. Feeds `FrameStats.luma`. */
export function meanLuminance(data: Uint8ClampedArray): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < data.length; i += 4) {
    sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    n += 1;
  }
  return n ? sum / n / 255 : 0;
}
