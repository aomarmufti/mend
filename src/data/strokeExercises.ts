import type { HoldExerciseConfig } from "@/components/coach/HoldCoach";
import type { AssistedMovement } from "@/components/coach/assistedMath";

/**
 * Assisted exercises for weakness on one side after a stroke.
 *
 * Names, doses, instructions and warnings are transcribed from a home exercise
 * sheet a physiotherapist gave one person. That makes them a real clinician's
 * choice for that person and nothing wider: the app says so, and asks that
 * anyone else has their own therapist agree them first. The dose is fixed. It
 * is deliberately absent from doseLimits.ts, so the app never raises it.
 *
 * The sheet is written for a weak right side. Here the side is a setting
 * (`weakSide` in prefs), and `{side}` / `{other}` are filled in when shown.
 *
 * Lines under `tips` are ours, not the sheet's: camera placement, and care with
 * an arm that can't feel. They need the same clinical sign-off as safety.ts.
 */

export type StrokePart = "arm" | "leg";
export type SessionSlot = "morning" | "night";

export const SLOT_LABEL: Record<SessionSlot, string> = {
  morning: "Morning: arm, sitting",
  night: "Night: leg and core, in bed",
};

export interface StrokeExercise {
  slug: string;
  name: string;
  part: StrokePart;
  slot: SessionSlot;
  reps: number;
  sets: number;
  steps: string[];
  cues: string[];
  /** Ours, not the sheet's. */
  tips: string[];
  /** null: no reliable camera check, see `noCameraReason`. */
  movement: AssistedMovement | null;
  noCameraReason?: string;
  posture: "sitting" | "lying";
  setup: string;
  /** How to get ready, before the count starts. */
  ready: string[];
  /** The three captions of the set-up guide, where the usual ones would be wrong. */
  guide: [string, string, string];
}

export const REST_EVERY = 10;
/** The sheet says to rest after every 10 but not for how long. These are ours, and can be skipped. */
export const SHORT_REST_SEC = 20;
export const SET_REST_SEC = 60;

/** The box at the foot of the sheet. */
export const STROKE_STOP_NOTE =
  "Rest after every 10 reps. Stop for pain (especially in the shoulder), dizziness, chest pain or unusual breathlessness, and tell your therapist.";

const NUMB = "If the {side} arm is numb, pain may not warn you. Go gently, and both of you keep an eye on it.";
const HELPER_ARM = "Helper: reach in from behind or from the {other} side, so the phone can see the whole {side} arm.";
const HELPER_LEG = "Helper: stay clear of the line between the phone and the {side} leg.";
const START = "Rest in the starting position and keep still. It starts by itself.";

const SIT_SETUP = "Sit side-on, with the {side} arm nearest the camera. Head to hips and the whole {side} arm in frame.";
const BED_SETUP = "Lie on your back, side-on, with the {side} side nearest the camera and your whole body in frame.";
const FOOT_SETUP = "Prop the phone up high beyond the foot of the bed, looking down at you, with your whole body in frame.";

const SIT_GUIDE: StrokeExercise["guide"] = ["Prop the phone at chest height", "Leave 2 metres of space", "Sit side-on, {side} arm nearest the phone"];
const BED_GUIDE: StrokeExercise["guide"] = ["Prop the phone level with the bed", "Leave 2 metres of space", "Lie with your {side} side nearest the phone"];
const FOOT_GUIDE: StrokeExercise["guide"] = ["Prop the phone up high, past the foot of the bed", "Point it down at the bed", "Get your whole body in the picture"];

export const strokeExercises: StrokeExercise[] = [
  {
    slug: "stroke-elbow-bend",
    name: "Elbow bending with a glass",
    part: "arm",
    slot: "morning",
    reps: 50,
    sets: 2,
    steps: [
      "Sit tall in a chair with back support, feet flat on the floor.",
      "Helper supports the {side} forearm, and the hand on the glass.",
      "Bend the elbow up, then lower slowly.",
    ],
    cues: ["Use an empty plastic glass.", "Lower slowly."],
    tips: [HELPER_ARM, NUMB],
    movement: "elbowBend",
    posture: "sitting",
    setup: SIT_SETUP,
    ready: ["Sit tall, back supported, feet flat, with your {side} arm nearest the camera.", "Rest the {side} forearm level, hand on an empty plastic glass.", HELPER_ARM, START],
    guide: SIT_GUIDE,
  },
  {
    slug: "stroke-table-reach",
    name: "Table reach with a cloth",
    part: "arm",
    slot: "morning",
    reps: 50,
    sets: 2,
    steps: [
      "Sit at a table in a chair with back support, feet flat on the floor.",
      "Put the {side} hand on the cloth, with the {other} hand or your helper's hand on top.",
      "Slide forward, then back.",
    ],
    cues: ["Keep your trunk upright.", "Slide, don't lift."],
    tips: [HELPER_ARM, NUMB],
    movement: "tableReach",
    posture: "sitting",
    setup: SIT_SETUP,
    ready: ["Sit at the table with your {side} arm nearest the camera, feet flat.", "{side} hand on the cloth, close to you, with the other hand or a helper's hand on top.", HELPER_ARM, START],
    guide: SIT_GUIDE,
  },
  {
    slug: "stroke-forearm-turn",
    name: "Forearm turning with a spoon",
    part: "arm",
    slot: "morning",
    reps: 50,
    sets: 2,
    steps: ["Sit with the {side} elbow by your side and the forearm on the table.", "Hold the spoon in the {side} hand, with help.", "With help, turn the palm up, then down."],
    cues: ["Elbow stays by your side.", "Palm up, then palm down."],
    tips: [NUMB],
    movement: null,
    noCameraReason:
      "Turning the palm barely moves the arm, and the helper's hand covers the hand doing it, so the camera would be guessing. Tap once for every 10 turns instead.",
    posture: "sitting",
    setup: SIT_SETUP,
    ready: [],
    guide: SIT_GUIDE,
  },
  {
    slug: "stroke-shoulder-lift",
    name: "Shoulder lifting forward",
    part: "arm",
    slot: "morning",
    reps: 50,
    sets: 2,
    steps: [
      "Sit in a chair with back support, feet flat on the floor.",
      "Helper supports under the {side} elbow and hand.",
      "Lift only as far as is pain-free, up to shoulder level, then lower.",
    ],
    cues: ["Never pull the arm.", "Shoulder level is the limit."],
    tips: [HELPER_ARM, NUMB],
    movement: "shoulderLift",
    posture: "sitting",
    setup: SIT_SETUP,
    ready: ["Sit tall with your {side} arm nearest the camera, feet flat.", "Let the {side} arm hang down, with your helper supporting under the elbow and hand.", HELPER_ARM, START],
    guide: SIT_GUIDE,
  },
  {
    slug: "stroke-bridging",
    name: "Bridging",
    part: "leg",
    slot: "night",
    reps: 30,
    sets: 2,
    steps: ["Lie on your back, knees bent, feet flat.", "Lift your hips, hold briefly, lower slowly.", "Helper steadies the {side} knee."],
    cues: ["Breathe normally and do not hold your breath.", "Lower slowly."],
    tips: [HELPER_LEG],
    movement: "bridge",
    posture: "lying",
    setup: BED_SETUP,
    ready: ["Lie on your back with your {side} side nearest the camera, knees bent, feet flat.", "Helper: steady the {side} knee from the foot end, not from in front of the phone.", START],
    guide: BED_GUIDE,
  },
  {
    slug: "stroke-leg-out-in",
    name: "Leg out and in",
    part: "leg",
    slot: "night",
    reps: 30,
    sets: 2,
    steps: ["Lie on your back.", "With help, slide the {side} leg out to the side and back."],
    cues: ["Keep the toes pointing up.", "Breathe normally and do not hold your breath."],
    tips: [HELPER_LEG],
    movement: "legOut",
    posture: "lying",
    setup: FOOT_SETUP,
    ready: ["Lie on your back with your legs straight and together.", "The phone goes beyond the foot of the bed, up high, so it sees you from head to feet.", HELPER_LEG, START],
    guide: FOOT_GUIDE,
  },
  {
    slug: "stroke-knee-bend-ball",
    name: "Knee bend with ball under heel",
    part: "leg",
    slot: "night",
    reps: 30,
    sets: 2,
    steps: ["Lie on your back with the {side} heel on the ball.", "With help, roll it towards you, then straighten slowly."],
    cues: ["Do not let the knee fall out.", "Straighten slowly."],
    tips: [HELPER_LEG],
    movement: "kneeBend",
    posture: "lying",
    setup: BED_SETUP,
    ready: ["Lie on your back with your {side} side nearest the camera.", "{side} heel on the ball, leg straight.", HELPER_LEG, START],
    guide: BED_GUIDE,
  },
  {
    slug: "stroke-hip-lift-edge",
    name: "Hip lift from the edge of the bed",
    part: "leg",
    slot: "night",
    reps: 30,
    sets: 2,
    steps: ["Lie near the {side} edge of the bed.", "Helper must stand on that side.", "Lower the {side} leg out and down, then lift it back up."],
    cues: ["Helper stays on the {side} side throughout.", "Breathe normally and do not hold your breath."],
    tips: ["Helper: stand level with the hips, so the phone can still see the {side} leg."],
    movement: "legLower",
    posture: "lying",
    setup: FOOT_SETUP,
    ready: ["Lie near the {side} edge of the bed, legs straight, on the bed.", "Helper: stand on the {side} side, level with the hips.", "The phone goes beyond the foot of the bed, up high.", START],
    guide: FOOT_GUIDE,
  },
];

export const STROKE_PROVENANCE =
  "How far the limb must move to count is a cautious estimate, not yet measured against footage of assisted exercise. The camera counts movement on the weak side. It can't tell who is doing the work.";

export function strokeCoach(e: StrokeExercise): HoldExerciseConfig | null {
  if (!e.movement) return null;
  return {
    slug: e.slug,
    name: e.name,
    mode: "reps",
    signal: { kind: "assisted", movement: e.movement },
    targetReps: e.reps,
    sets: e.sets,
    restEvery: REST_EVERY,
    // Assisted movement is slow; two "reps" inside this is tracking noise.
    rep: { minInZoneMs: 250, minRepMs: 1_200, graceMs: 300 },
    setupHint: e.setup,
    ready: e.ready,
    guide: e.guide,
  };
}

/** Fill in the side, or `unknown` until they have said which. Capitalised when it opens the sentence. */
export function fillSide(text: string, side: "left" | "right" | null, unknown = "weaker"): string {
  const other = side === null ? "stronger" : side === "left" ? "right" : "left";
  const s = text.replaceAll("{side}", side ?? unknown).replaceAll("{other}", other);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Said wherever a stroke plan is offered: whose choice these exercises were, and whose they weren't. */
export const STROKE_SOURCE_NOTE =
  "These exercises and doses come from a home exercise sheet a physiotherapist wrote for one person. If they weren't given to you by your own therapist, check with them before you start.";

/** Rough minutes: about three seconds a rep, plus the rests. */
export function strokeMinutes(e: StrokeExercise): number {
  const shortRests = (Math.ceil(e.reps / REST_EVERY) - 1) * e.sets;
  return Math.round((e.reps * e.sets * 3 + shortRests * SHORT_REST_SEC + (e.sets - 1) * SET_REST_SEC) / 60);
}
