import type { HoldExerciseConfig } from "@/components/coach/HoldCoach";
import type { ReferenceClip } from "@/components/coach/ReferenceLoop";

/**
 * Camera-coached hold/stretch exercises, kept separate from `exercises.ts`.
 * That file is an exact transcription of the NHS Lanarkshire PFPS protocol —
 * every entry in it must trace back to that one source. These do not: they
 * come from footage filmed directly by the person building this app, so
 * folding them into that array would misrepresent their provenance.
 *
 * `conditions` lists the conditions each stretch is offered under. This is NOT
 * a prescribed protocol: it is general mobility work relevant to the area,
 * surfaced for conditions that have no sourced programme so they are not a
 * dead end. The distinction matters and the UI states it — sets, reps and
 * progressions still only come from a clinical source.
 *
 * `hold` is null where the movement cannot be tracked from a phone camera —
 * see `cameraNote` for why. Those still show their cues and a plain timer
 * rather than pretending to check form.
 */
export interface MobilityExercise {
  slug: string;
  name: string;
  position: string;
  dosage: string;
  cues: string[];
  hold: HoldExerciseConfig | null;
  /** Condition slugs this stretch is offered under. See the note above. */
  conditions: string[];
  cameraNote?: string;
  /** Looping footage of the movement done correctly, shown beside the camera. */
  reference?: ReferenceClip;
  /** Where the reference footage and cues came from, for the same traceability the sourced programme has. */
  provenance: string;
}

const FILMED = "Filmed reference. Thresholds measured from that footage — one clip, one person, not clinically validated.";

/** Re-verified frame by frame against the source clip, not just derived from it. */
const FILMED_VERIFIED =
  "Filmed reference, re-verified frame by frame with scripts/calibrate.mjs (271/271 frames tracked) and replayed through the shipped logic with scripts/replay.mjs. Still one clip, one person, not clinically validated.";

const QUAD_VERIFIED =
  "Filmed reference, re-verified frame by frame with scripts/calibrate.mjs (151/151 frames tracked) and replayed through the shipped logic with scripts/replay.mjs. Still one clip, one person, not clinically validated.";

/** One hold length across the set, so the coach behaves the same everywhere. */
const HOLD_MS = 15_000;

export const mobilityExercises: MobilityExercise[] = [
  {
    slug: "active-knee-extension-stretch",
    name: "Hamstring Stretch (Active Knee Extension)",
    position:
      "Lying on your back. Bend one knee and bring it toward your chest, then clasp your hands behind your thigh — not over the knee itself. Keeping the thigh still, slowly straighten the knee, reaching the foot up toward the ceiling.",
    dosage: "Hold 15–30s · repeat on one or both legs",
    cues: [
      "Keep the thigh where it is — the stretch comes from straightening the knee, not pulling the leg further back.",
      "Straighten only as far as feels like a stretch, not pain, at the back of the thigh.",
      "Breathe normally through the hold.",
    ],
    hold: {
      slug: "active-knee-extension-stretch",
      name: "Hamstring Stretch",
      // Measured: knee reached 156–179° at full comfortable extension with the
      // thigh held at hip 75–95°. Angles track cleanly here — the hands clasp
      // behind the thigh, clear of the hip and knee landmarks.
      signal: { kind: "jointBand", knee: { min: 155 }, hip: { min: 70, max: 100 } },
      targetReps: 3,
      hold: { minHoldMs: HOLD_MS },
      setupHint: "Lie on your back, side-on to the camera, with your whole body in frame.",
    },
    conditions: ["non-specific-low-back-pain", "lumbar-radiculopathy", "knee-osteoarthritis"],
    provenance: FILMED,
  },
  {
    slug: "prom-hip-flexion",
    name: "Hip Flexion Stretch (Knee to Chest)",
    position:
      "Lying on your back with your neck relaxed on the floor, knees bent and feet flat. Reach underneath one knee and pull it toward your chest as far as feels comfortable, gripping behind the thigh rather than on top of the knee.",
    dosage: "Hold 15–30s · repeat on one or both legs",
    cues: [
      "Grip behind the thigh, not on the kneecap — that avoids compressing the knee joint.",
      "Only pull as far as is comfortable; this is a gentle stretch, not a strain.",
      "Keep your neck and shoulders relaxed against the floor throughout.",
    ],
    hold: {
      slug: "prom-hip-flexion",
      name: "Hip Flexion Stretch",
      // The hands clasp directly behind the thigh, right where the hip and knee
      // landmarks sit. Measured against real footage: angles there swing by tens
      // of degrees between consecutive frames even at "confident" visibility,
      // and smoothing barely helps. The lifted foot is untouched by the hands
      // and tracks far more cleanly, so this gates on foot lift instead.
      signal: { kind: "footLift", minLift: 0.28 },
      targetReps: 3,
      hold: { minHoldMs: HOLD_MS },
      setupHint: "Lie on your back, side-on to the camera, with your whole body in frame.",
    },
    conditions: ["non-specific-low-back-pain", "hip-osteoarthritis"],
    provenance: FILMED,
  },
  {
    slug: "supine-knee-hugs",
    name: "Supine Knee Hugs",
    position:
      "Lying on your back. Draw one foot up and then the other, then bring one knee toward your chest followed by the other, using your hands to help curl yourself into a ball.",
    dosage: "Hold 15–30s · repeat as comfortable",
    cues: [
      "Bring the knees up one at a time rather than lifting both together.",
      "Let your hands do the work — the legs should stay relaxed into the hug.",
      "Keep your head and shoulders resting on the floor.",
    ],
    hold: {
      slug: "supine-knee-hugs",
      name: "Supine Knee Hugs",
      // Cleanest signal of the set: hip angle goes 175° lying flat to 37–52°
      // fully tucked, and the two sides agreed within ~2° throughout a 4.8s
      // hold. No knee constraint — the knees fold naturally as the hips close,
      // and constraining both would reject valid variations in leg position.
      signal: { kind: "jointBand", hip: { max: 60 } },
      targetReps: 3,
      hold: { minHoldMs: HOLD_MS },
      setupHint: "Lie on your back, side-on to the camera, with your whole body in frame.",
    },
    conditions: ["non-specific-low-back-pain", "lumbar-radiculopathy"],
    provenance: FILMED,
  },
  {
    slug: "lumbar-rolling-stretch",
    name: "Lumbar Rolling Stretch",
    position:
      "Lying on your back with knees bent and feet flat on the floor. Keeping your shoulders flat, let both knees roll a little way over to one side and hold, then bring them back to the middle and roll to the other side.",
    dosage: "Hold 15s each side · alternate sides",
    cues: [
      "A small movement is the whole exercise — roll only as far as your lower back stays grounded.",
      "Shoulders stay flat throughout; the movement comes from the hips and lower back.",
      "Knees stay together, and come back through the middle before rolling the other way.",
    ],
    hold: {
      slug: "lumbar-rolling-stretch",
      name: "Lumbar Rolling Stretch",
      // Knee separation is the obvious measurement and the wrong one: the roll
      // runs along a side-on camera's depth axis, so both knees project onto
      // the same point (0.000–0.004 apart for a whole clip). What the camera
      // does see is the knees dropping as they roll. Measured across two rolls
      // in the reference clip: knees up and neutral sits at -0.60 torso
      // lengths, rolled reaches -0.48 to -0.39. -0.52 splits them with margin
      // on both sides, and it catches the roll about a third of a second after
      // the movement visibly starts.
      signal: { kind: "kneeRoll", maxKneeHeight: -0.52 },
      targetReps: 4,
      hold: { minHoldMs: HOLD_MS },
      setupHint: "Lie on your back, side-on to the camera, with your whole body in frame.",
    },
    conditions: ["non-specific-low-back-pain", "lumbar-radiculopathy"],
    provenance: FILMED,
  },
  {
    slug: "standing-calf-stretch",
    name: "Calf Stretch (Standing)",
    position:
      "Standing, holding a table or chair for support. Step the affected leg back behind you, heel down and toes pointing forwards. Bend the front knee and move your body forwards until you feel a stretch through the back of the calf.",
    dosage: "Hold 15–30s · repeat on the affected side",
    cues: [
      "Keep the back heel pressed down — letting it lift takes the stretch off the calf.",
      "The back knee stays straight; bend only the front knee.",
      "Use the chair for balance, not to take your weight.",
    ],
    hold: {
      slug: "standing-calf-stretch",
      name: "Calf Stretch",
      // Re-measured against the October 2026 clip with scripts/calibrate.mjs,
      // 271/271 frames tracked. Over the held phase:
      //
      //   back knee   167.4 – 174.6   (front knee 122.9 – 156.8)
      //   separation  0.66 – 0.94 torso lengths, dipping to 0.67 at its
      //               shallowest; 0.31 on the step back in, 0.10 feet together
      //
      // backKneeMin 165 sits 2.4° below the back knee's floor and 8.2° above
      // the front knee's ceiling, so it separates the two legs cleanly.
      //
      // minSeparation is a fraction of TORSO LENGTH. It was a fraction of the
      // frame — first 0.13, then 0.10 — and both were wrong for the same
      // reason: measured against the frame, the number moves with how far the
      // user is standing from the camera, so a threshold that fits footage
      // shot head-to-toe rejects the identical stretch done two steps back.
      // 0.55 torso lengths sits 0.12 under the hold's floor and 0.24 over the
      // step-in, and means the same thing at any distance.
      signal: { kind: "splitStance", backKneeMin: 165, minSeparation: 0.55 },
      targetReps: 3,
      hold: { minHoldMs: HOLD_MS },
      setupHint: "Stand side-on to the camera with your whole body and both feet in frame.",
    },
    conditions: ["achilles-tendinopathy", "plantar-fasciitis"],
    reference: {
      src: "/reference/standing-calf-stretch.mp4",
      poster: "/reference/standing-calf-stretch.jpg",
      watchFor: "Back heel stays down, back knee straight — only the front knee bends.",
    },
    provenance: FILMED_VERIFIED,
  },
  {
    slug: "standing-quad-stretch",
    name: "Quadriceps Stretch (Standing)",
    position:
      "Standing, using a desk or chair for support. Raise one leg behind you and take hold of the ankle or lower leg, drawing the heel up toward your buttocks while keeping the knee pointing down at the floor.",
    dosage: "Hold · then repeat on the other leg",
    cues: [
      "Keep the knee pointing at the floor — letting it drift forwards loses the stretch.",
      "Draw the heel up only as far as is comfortable.",
      "Stand tall; don't lean forward over the support.",
    ],
    hold: {
      slug: "standing-quad-stretch",
      name: "Quadriceps Stretch",
      // Re-verified against the October 2026 clip, 151/151 frames tracked, and
      // replayed through the shipped logic with scripts/replay.mjs. Over the
      // held phase (2.4s onward):
      //
      //   stretching knee  10 – 65° folded, with single-frame spikes to 115°
      //   same-side hip    170 – 180°  (the "knee pointing down" cue)
      //   standing leg     knee 155 – 167°, hip 130 – 138°
      //
      // The hip floor of 155 is what earns its place here: raising the leg
      // without folding it reads knee 100 – 170° and hip 145 – 170°, and the
      // early part of the clip — leg up, not yet drawn in — is correctly
      // rejected until 2.4s, when the heel comes to the buttock.
      //
      // Ankle visibility sits at 0.62 – 0.66 throughout because a hand is
      // gripping it, which makes this the noisiest of the tracked set: the
      // knee angle spikes for a frame at a time. Those are absorbed by the
      // hold's grace window rather than tightened away, and the replay
      // confirms it — a solid run of in-position frames from 2.4s with no
      // broken holds.
      // Loosened for a phone held at arm's length: a thigh within 40 degrees of
      // vertical with the heel folded in is a quad stretch. 155 rejected real,
      // correct stretches because the hip angle jitters a few degrees a frame.
      signal: { kind: "jointBand", knee: { max: 105 }, hip: { min: 130 } },
      targetReps: 3,
      // Single-leg balance on a phone: 10s, and a generous grace and pause so a
      // wobble or a flickering joint stalls the timer rather than ending the set.
      hold: { minHoldMs: 10_000, graceMs: 2_000, pauseMs: 10_000 },
      setupHint: "Stand side-on to the camera with your whole body in frame.",
    },
    conditions: ["patellofemoral-pain-syndrome", "knee-osteoarthritis"],
    reference: {
      src: "/reference/standing-quad-stretch.mp4",
      poster: "/reference/standing-quad-stretch.jpg",
      watchFor: "Knee stays pointing at the floor as the heel comes up — stand tall, don't lean.",
    },
    provenance: QUAD_VERIFIED,
  },
];

export function getMobilityExercise(slug: string): MobilityExercise | undefined {
  return mobilityExercises.find((e) => e.slug === slug);
}

/** Stretches offered under a condition. Not a prescribed protocol — see the note above. */
export function getMobilityForCondition(conditionSlug: string): MobilityExercise[] {
  return mobilityExercises.filter((e) => e.conditions.includes(conditionSlug));
}
