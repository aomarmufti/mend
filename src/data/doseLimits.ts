/**
 * How far each exercise's dose may move, up or down, as someone gets stronger
 * or struggles. Ticket 101.
 *
 * DRAFT CLINICAL CONTENT, for physio sign-off (Shortcut 84). Every range below
 * is the range the source guidance prints for that exercise (see `dosage` in
 * exercises.ts and mobilityExercises.ts); nothing here goes beyond it, except
 * where marked `provisional`, which the UI and docs call out.
 *
 * `count` is reps for a movement and sets for a hold. `holdSec` is the length
 * of each hold. An exercise with no entry keeps a fixed dose.
 */

export interface DoseRange {
  min: number;
  max: number;
  /** How much one step changes it. */
  step: number;
}

export interface DoseLimits {
  count?: DoseRange;
  holdSec?: DoseRange;
  /** The printed guidance this range comes from. */
  source: string;
  /** A limit the guidance does not state, chosen conservatively until a physio sets it. */
  provisional?: string;
}

export const DOSE_LIMITS: Record<string, DoseLimits> = {
  // NHS Lanarkshire PFPS programme
  "isometric-knee-extension": {
    count: { min: 5, max: 10, step: 1 },
    holdSec: { min: 5, max: 45, step: 5 },
    source: "5–10 reps · hold 5–45s",
  },
  "hip-abduction": { count: { min: 5, max: 15, step: 2 }, source: "5–15 reps · hold 5s" },
  "heel-slides": { count: { min: 5, max: 10, step: 1 }, source: "5–10 reps" },
  "mini-squat": { count: { min: 5, max: 15, step: 2 }, source: "5–15 a day" },
  "full-squat": { count: { min: 5, max: 15, step: 2 }, source: "5–15 a day" },
  "single-leg-stand": {
    holdSec: { min: 10, max: 30, step: 5 },
    source: "Aim for 10s, build up",
    provisional: "The guidance says to build up from 10 seconds without giving a ceiling; 30 seconds is a cautious cap until a physio sets one.",
  },
  "single-leg-squat": { count: { min: 5, max: 15, step: 2 }, source: "5–15 a day" },
  "forward-lunge": { count: { min: 5, max: 15, step: 2 }, source: "5–15 a day" },

  // Scapular winging sheet. Prone Y and T raises are a flat 10, so they are not here.
  "scapular-wall-push-up": { count: { min: 10, max: 15, step: 1 }, source: "10–15 reps" },
  "scapular-wall-slide": { count: { min: 10, max: 15, step: 1 }, source: "10–15 reps" },
  "scapular-band-row": { count: { min: 10, max: 15, step: 1 }, source: "10–15 reps" },
  "scapular-retraction": { count: { min: 10, max: 15, step: 1 }, source: "10–15 reps · hold 5s" },
  "scapular-chest-stretch": {
    count: { min: 2, max: 3, step: 1 },
    holdSec: { min: 20, max: 30, step: 5 },
    source: "Hold 20–30s, 2–3 times daily",
  },

  // Filmed stretches
  "active-knee-extension-stretch": { holdSec: { min: 15, max: 30, step: 5 }, source: "Hold 15–30s" },
  "prom-hip-flexion": { holdSec: { min: 15, max: 30, step: 5 }, source: "Hold 15–30s" },
  "supine-knee-hugs": { holdSec: { min: 15, max: 30, step: 5 }, source: "Hold 15–30s" },
  "standing-calf-stretch": { holdSec: { min: 15, max: 30, step: 5 }, source: "Hold 15–30s" },
};
