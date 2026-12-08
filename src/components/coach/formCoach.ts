/**
 * Spoken form corrections, and how much leeway to give, adapted to the person.
 * Pure: every rule here is unit tested (tests/formCoach.test.mjs).
 *
 * Two jobs:
 *
 * 1. When to speak. A correction is said only once the same fault has lasted a
 *    moment, with a gap between corrections, a longer one before repeating the
 *    same correction, and a cap per attempt. Never over a countdown or another
 *    announcement. So it talks when it helps, not every second.
 *
 * 2. Support level, 0 to 2. Someone who gets into position easily (0) hears
 *    short, direct corrections, and on a stretch is invited to go a little
 *    deeper. Someone who finds it harder (1, 2) hears gentler, more encouraging
 *    corrections, is never pushed deeper, and is given a few degrees' leeway
 *    to count a rep or hold that is nearly there. The level starts from their
 *    history on this exercise and moves with how this session is going.
 *
 * The leeway changes only what counts. The form score is still the real one,
 * so the dose (src/lib/dose.ts) moves up only on genuinely good form.
 */

import type { HoldSignal, SignalReading } from "./holdMath";

export type Support = 0 | 1 | 2;

// ---------------------------------------------------------------------------
// Leeway

/** The quality a signal reports exactly at its target, for the signals that can be eased. */
function qualityAtTarget(kind: HoldSignal["kind"]): number | null {
  switch (kind) {
    case "jointBand":
      return 100; // 100 anywhere inside the band, ~3.3 points per degree outside
    case "footLift":
    case "kneeRoll":
    case "singleLegStance":
    case "legSeparation":
      return 70; // the floor of a one-sided "at least" target
    default:
      return null; // composite or differently scaled: never eased
  }
}

/** Never ease below this: it is where a hold already in progress stops counting (STAY_QUALITY). */
const EASE_FLOOR = 62;
const EASE_SLACK: Record<Support, number> = { 0: 0, 1: 12, 2: 20 };

/** The quality that counts as "in position" for this person, or null for the normal target. */
export function easedEntryQuality(kind: HoldSignal["kind"], support: Support): number | null {
  const at = qualityAtTarget(kind);
  if (at === null || support === 0) return null;
  return Math.max(EASE_FLOOR, at - EASE_SLACK[support]);
}

/** A reading that is nearly there counts, for someone who needs the leeway. */
export function easeReading(
  reading: SignalReading | null,
  kind: HoldSignal["kind"],
  support: Support,
): { reading: SignalReading | null; eased: boolean } {
  const q = easedEntryQuality(kind, support);
  if (!reading || reading.inPosition || q === null || reading.quality < q) return { reading, eased: false };
  return { reading: { ...reading, inPosition: true, hint: undefined }, eased: true };
}

// ---------------------------------------------------------------------------
// Starting level from history

export interface PastSession {
  avgScore: number | null;
  reps: number;
  partialReps?: number;
  target?: number;
}

/** From the last few sessions of this exercise: low form or many short sets start with more support. */
export function initialSupport(past: PastSession[]): Support {
  const recent = past.slice(-3);
  const scored = recent.filter((s) => s.avgScore !== null).map((s) => s.avgScore as number);
  const shortfall = recent.filter((s) => (s.partialReps ?? 0) > 0 || (s.target !== undefined && s.reps < s.target)).length;
  const form = scored.length ? scored.reduce((a, b) => a + b, 0) / scored.length : null;
  if ((form !== null && form < 45) || (recent.length >= 2 && shortfall === recent.length)) return 2;
  if ((form !== null && form < 65) || shortfall >= 2) return 1;
  return 0;
}

// ---------------------------------------------------------------------------
// When and what to say

interface Timing {
  /** The same fault must last this long before it is mentioned. */
  persistMs: number;
  /** Quiet time after anything the coach says. */
  gapMs: number;
  /** Before the same correction again. */
  repeatMs: number;
  /** Corrections per attempt. */
  maxPerAttempt: number;
}

const TIMING: Record<Support, Timing> = {
  0: { persistMs: 1200, gapMs: 5000, repeatMs: 10_000, maxPerAttempt: 3 },
  1: { persistMs: 1500, gapMs: 6500, repeatMs: 12_000, maxPerAttempt: 3 },
  2: { persistMs: 1800, gapMs: 8000, repeatMs: 14_000, maxPerAttempt: 2 },
};

/** Trying this long in one attempt (a fault showing, moving towards it) is a struggle. */
export const STRUGGLE_MS = 12_000;
/** Clean entries in a row before stepping support back down. */
const CLEAN_TO_EASE_OFF = 3;
/** Above this, the attempt is close: say so. */
const CLOSE_QUALITY = 75;

const PHRASES: Record<Support, ((h: string) => string)[]> = {
  0: [(h) => h, (h) => `Quick fix: ${lower(h)}`, (h) => h],
  1: [(h) => h, (h) => `Nearly there. ${h}`, (h) => `Take your time. ${h}`],
  2: [(h) => `You're doing fine. ${h}`, (h) => `Only as far as is comfortable. ${h}`, (h) => `${h} No rush.`],
};
const PRAISE = ["That's better.", "Yes, like that.", "Perfect.", "Good, that's it."];
const DEEPER = ["Feeling OK? Ease a little deeper.", "If it feels fine, go a touch further."];
const REASSURE = "Go as far as is comfortable. That still counts.";

function lower(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

export interface VoiceMemory {
  support: Support;
  /** When the current attempt to get into position began, or null while in position. */
  attemptSince: number | null;
  tryingMs: number;
  correctionsThisAttempt: number;
  hint: string | null;
  hintSince: number;
  lastSpokenAt: number;
  lastSaidAt: Record<string, number>;
  /** A correction was said this attempt, so getting in earns a word of praise. */
  correctedThisAttempt: boolean;
  reassured: boolean;
  /** Support already went up during this attempt. */
  bumped: boolean;
  cleanStreak: number;
  /** In position, below a comfortable depth, since. */
  shallowSince: number | null;
  deeperSaid: boolean;
  variant: number;
  lastFrameAt: number;
}

export function initialVoice(support: Support, now: number): VoiceMemory {
  return {
    support,
    attemptSince: now,
    tryingMs: 0,
    correctionsThisAttempt: 0,
    hint: null,
    hintSince: now,
    lastSpokenAt: -Infinity,
    lastSaidAt: {},
    correctedThisAttempt: false,
    reassured: false,
    bumped: false,
    cleanStreak: 0,
    shallowSince: null,
    deeperSaid: false,
    variant: 0,
    lastFrameAt: now,
  };
}

export interface VoiceFrame {
  now: number;
  inPosition: boolean;
  /** What to fix, when out of position. */
  hint?: string;
  quality: number;
  /** Something else is being said, or a countdown is running: stay quiet. */
  busy: boolean;
  /** Resting between sets, or not counting yet: nothing to correct. */
  idle: boolean;
  /** "hold" exercises can be invited deeper; reps never are. */
  mode: "hold" | "reps";
  /** The reading was eased into position (support leeway). */
  eased: boolean;
}

export interface VoiceStep {
  memory: VoiceMemory;
  say: string | null;
  /** The support level changed on this frame. */
  supportChanged: boolean;
}

/** One frame: maybe say something, and keep the support level up to date. */
export function stepVoice(prev: VoiceMemory, f: VoiceFrame): VoiceStep {
  const m: VoiceMemory = { ...prev, lastSaidAt: prev.lastSaidAt };
  const dt = Math.max(0, Math.min(500, f.now - prev.lastFrameAt));
  m.lastFrameAt = f.now;
  const t = TIMING[m.support];
  let say: string | null = null;
  let supportChanged = false;
  const canSpeak = !f.busy && f.now - m.lastSpokenAt >= t.gapMs;
  const said = (text: string, key: string) => {
    say = text;
    m.lastSpokenAt = f.now;
    m.lastSaidAt = { ...m.lastSaidAt, [key]: f.now };
    m.variant += 1;
  };

  if (f.idle) {
    m.hint = null;
    m.shallowSince = null;
    return { memory: m, say: null, supportChanged };
  }

  if (f.inPosition) {
    if (m.attemptSince !== null) {
      // Just got in: how did that attempt go?
      const struggled = m.bumped || m.tryingMs >= STRUGGLE_MS || m.correctionsThisAttempt >= t.maxPerAttempt;
      const clean = !struggled && !f.eased && m.correctionsThisAttempt === 0;
      if (struggled && !m.bumped && m.support < 2) {
        m.support = (m.support + 1) as Support;
        m.cleanStreak = 0;
        supportChanged = true;
      } else if (clean) {
        m.cleanStreak += 1;
        if (m.cleanStreak >= CLEAN_TO_EASE_OFF && m.support > 0) {
          m.support = (m.support - 1) as Support;
          m.cleanStreak = 0;
          supportChanged = true;
        }
      } else {
        m.cleanStreak = 0;
      }
      if (m.correctedThisAttempt && f.mode === "reps" && !f.busy) said(PRAISE[m.variant % PRAISE.length], "praise");
      m.attemptSince = null;
      m.tryingMs = 0;
      m.correctionsThisAttempt = 0;
      m.correctedThisAttempt = false;
      m.reassured = false;
      m.bumped = false;
      m.hint = null;
      m.shallowSince = null;
    }
    // Someone finding it easy, holding a stretch short of comfortable depth: invite more, once.
    if (f.mode === "hold" && m.support === 0 && !m.deeperSaid && f.quality < 85) {
      m.shallowSince ??= f.now;
      if (f.now - m.shallowSince >= 3000 && canSpeak && say === null) {
        said(DEEPER[m.variant % DEEPER.length], "deeper");
        m.deeperSaid = true;
      }
    } else if (f.quality >= 85) {
      m.shallowSince = null;
    }
    return { memory: m, say, supportChanged };
  }

  // Out of position: a new attempt, or carrying on with one.
  if (m.attemptSince === null) {
    m.attemptSince = f.now;
    m.tryingMs = 0;
    m.correctionsThisAttempt = 0;
    m.deeperSaid = false;
  }
  if (!f.hint) {
    m.hint = null;
    return { memory: m, say: null, supportChanged };
  }
  if (f.quality >= 20) m.tryingMs += dt;
  // A long struggle: give the leeway now, not only once they finally get in.
  if (m.tryingMs >= STRUGGLE_MS && !m.bumped && m.support < 2) {
    m.support = (m.support + 1) as Support;
    m.bumped = true;
    m.cleanStreak = 0;
    supportChanged = true;
  }
  if (f.hint !== m.hint) {
    m.hint = f.hint;
    m.hintSince = f.now;
  }

  const persisted = f.now - m.hintSince >= t.persistMs;
  const fresh = f.now - (m.lastSaidAt[f.hint] ?? -Infinity) >= t.repeatMs;
  if (persisted && canSpeak) {
    if (m.correctionsThisAttempt < t.maxPerAttempt && fresh) {
      const close = f.quality >= CLOSE_QUALITY;
      const phrases = PHRASES[m.support];
      const base = phrases[m.variant % phrases.length](f.hint);
      said(close && m.support > 0 ? `So close. ${f.hint}` : base, f.hint);
      m.correctionsThisAttempt += 1;
      m.correctedThisAttempt = true;
    } else if (m.correctionsThisAttempt >= t.maxPerAttempt && m.support > 0 && !m.reassured) {
      said(REASSURE, "reassure");
      m.reassured = true;
    }
  }
  return { memory: m, say, supportChanged };
}
