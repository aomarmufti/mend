import type { HoldExerciseConfig } from "@/components/coach/HoldCoach";
import type { AssistedMovement } from "@/components/coach/assistedMath";
import type { ManualDose } from "@/data/catalog";

/**
 * Exercises for scapular winging: a shoulder blade that sticks out from the ribs.
 *
 * Names, instructions and doses are transcribed from an exercise sheet and the
 * written advice that came with it. The sheet says 2 to 3 sets, the advice says
 * 2, so it is 2. Reps start at the bottom of the sheet's range and may climb
 * within it (doseLimits.ts), never past it.
 *
 * Two places where the sheet leaves a question, for a physio to settle:
 * - Wall slides: the words say back against the wall, the picture shows someone
 *   facing it. The words are followed.
 * - The advice also names thoracic mobility work, without an exercise or a dose,
 *   so there is none here.
 *
 * Lines under `tips` are ours, not the sheet's.
 */
export interface ScapularExercise {
  slug: string;
  name: string;
  dosage: string;
  steps: string[];
  cues: string[];
  tips: string[];
  movement: AssistedMovement | null;
  noCameraReason?: string;
  framing: "side" | "front";
  posture: "standing" | "lying";
  setup: string;
  ready: string[];
  guide: [string, string, string];
  manual: ManualDose;
}

const REPS = 10;
const SETS = 2;
const counted: ManualDose = { kind: "reps", reps: REPS, sets: SETS, block: REPS };

const START = "Hold still in the starting position. It starts by itself.";
const SIDE_ON: ScapularExercise["guide"] = ["Prop the phone at chest height", "Leave 2 metres of space", "Stand side-on, {side} arm nearest the phone"];

export const scapularExercises: ScapularExercise[] = [
  {
    slug: "scapular-wall-push-up",
    name: "Wall push-ups",
    dosage: "10–15 reps, 2 sets daily",
    steps: ["Stand facing a wall, hands on it at shoulder height.", "Bend your elbows, then push back."],
    cues: ["Keep your back straight.", "Push all the way back until the arms are straight."],
    tips: ["Use both arms. The camera counts by watching the {side} one."],
    movement: "wallPush",
    framing: "side",
    posture: "standing",
    setup: "Stand side-on, with the {side} arm nearest the camera. Head to hips, both hands and the wall in frame.",
    ready: ["Face the wall with your {side} arm nearest the camera.", "Hands on the wall at shoulder height, arms straight.", START],
    guide: SIDE_ON,
    manual: counted,
  },
  {
    slug: "scapular-wall-slide",
    name: "Wall slides",
    dosage: "10–15 reps, 2 sets daily",
    steps: ["Stand with your back against a wall, arms up and elbows bent.", "Slide your arms up slowly, then back down."],
    cues: ["Keep your shoulders down.", "Go only as high as is comfortable."],
    tips: ["Move both arms. The camera counts by watching the {side} one."],
    movement: "wallSlide",
    framing: "front",
    posture: "standing",
    setup: "Stand facing the camera, back against the wall, with room above your head for your arms.",
    ready: ["Back against the wall, facing the camera.", "Arms against the wall, elbows bent at about shoulder height, hands up.", START],
    guide: ["Prop the phone at chest height", "Leave 2 metres of space", "Face the phone, back to the wall, room above your head"],
    manual: counted,
  },
  {
    slug: "scapular-band-row",
    name: "Resistance band rows",
    dosage: "10–15 reps, 2 sets daily",
    steps: ["Hold the band and pull it towards your ribs.", "Squeeze your shoulder blades together, then let it out slowly."],
    cues: ["Squeeze your shoulder blades together.", "Keep your back straight."],
    tips: ["Check the band is anchored firmly and has no splits before you pull.", "The camera counts by watching the {side} arm."],
    movement: "bandRow",
    framing: "side",
    posture: "standing",
    setup: "Stand side-on, with the {side} arm nearest the camera. Head to hips and the whole {side} arm in frame.",
    ready: ["Anchor the band in front of you at about chest height.", "{side} arm nearest the camera, arms out in front holding the band.", START],
    guide: SIDE_ON,
    manual: counted,
  },
  ...(["Y", "T"] as const).map((letter): ScapularExercise => ({
    slug: `scapular-prone-${letter.toLowerCase()}`,
    name: `Prone ${letter} raises`,
    dosage: "10 reps, 2 sets daily",
    steps: [
      `Lie on your stomach with your arms out in a ${letter} shape${letter === "Y" ? ", up and out past your head" : ", straight out to the sides"}.`,
      "Lift both arms, hold for 2 seconds, then lower slowly.",
    ],
    cues: ["Lower slowly.", "Lift only as far as is pain-free."],
    tips: ["Once you start, it counts all ten out loud, so there is no need to touch the phone."],
    movement: null,
    noCameraReason: "Lying face down, the arms lift only a little and mostly towards the ceiling, which the camera can't judge. The timer talks you through each lift instead.",
    framing: "front",
    posture: "lying",
    setup: "",
    ready: [],
    guide: SIDE_ON,
    manual: { kind: "reps", reps: REPS, sets: SETS, holdSec: 2, auto: { relaxSec: 4, go: "Lift", release: "Lower slowly" } },
  })),
  {
    slug: "scapular-chest-stretch",
    name: "Chest stretch",
    dosage: "Hold 20–30s, 2–3 times daily",
    steps: ["Stand in a doorway with your {side} forearm on the frame.", "Gently move forward until you feel a stretch across the chest."],
    cues: ["Keep your body upright.", "A gentle stretch, never pain."],
    tips: [],
    movement: null,
    noCameraReason: "The door frame hides part of the arm, and a stretch is something you feel rather than something a camera can see. Use the hold timer.",
    framing: "front",
    posture: "standing",
    setup: "",
    ready: [],
    guide: SIDE_ON,
    manual: { kind: "hold", holdSec: 20, sets: 2 },
  },
  {
    slug: "scapular-retraction",
    name: "Scapular retraction",
    dosage: "10–15 reps, hold 5s, 2 sets daily",
    steps: ["Pull your shoulder blades back and down.", "Hold for 5 seconds, then relax."],
    cues: ["Back and down, not up towards your ears.", "Breathe normally."],
    tips: ["Once you start, it counts them out loud, so there is no need to touch the phone."],
    movement: null,
    noCameraReason: "The camera follows joints, not shoulder blades, and this movement is only a few centimetres. The timer talks you through each one instead.",
    framing: "front",
    posture: "standing",
    setup: "",
    ready: [],
    guide: SIDE_ON,
    manual: { kind: "reps", reps: REPS, sets: SETS, holdSec: 5, auto: { relaxSec: 3, go: "Squeeze", release: "Relax" } },
  },
];

export const SCAPULAR_STOP_NOTE =
  "Move within a pain-free range. If pain increases or the winging gets worse, stop and speak to your physio.";

export const SCAPULAR_SOURCE_NOTE =
  "These exercises and doses come from a scapular winging exercise sheet, not from an assessment of you. Winging that is marked, or not improving, should be checked by a clinician to rule out a nerve problem.";

/** The sheet's own posture advice. */
export const SCAPULAR_POSTURE = ["Keep your back straight", "Avoid rounded shoulders", "Take breaks from sitting"];

export const SCAPULAR_PROVENANCE =
  "How far the arm must move to count is a cautious estimate, not yet measured against footage. The camera counts the arm movement. It can't see the shoulder blade itself.";

export function scapularCoach(e: ScapularExercise): HoldExerciseConfig | null {
  if (!e.movement) return null;
  return {
    slug: e.slug,
    name: e.name,
    mode: "reps",
    signal: { kind: "assisted", movement: e.movement },
    solo: true,
    targetReps: REPS,
    sets: SETS,
    rep: { minInZoneMs: 250, minRepMs: 1_200, graceMs: 300 },
    setupHint: e.setup,
    ready: e.ready,
    guide: e.guide,
  };
}
