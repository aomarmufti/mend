/**
 * Adjusting an exercise's dose within its limits (ticket 101). Pure, so every
 * rule is unit tested.
 *
 * The current dose is worked out afresh from the exercise history and pain
 * check-ins each time, not stored: the same history always gives the same
 * dose, on any device, and nothing can drift out of step with what was done.
 *
 * DRAFT CLINICAL CONTENT, for physio sign-off (Shortcut 84):
 * - Up one step after two days in a row at the current dose that were done in
 *   full (no short holds), with good form where the camera scored it, and with
 *   pain of MOVE_UP_PAIN_MAX or less on the latest check-in (within a week).
 * - Down one step after two days in a row that fell short of the dose, or at
 *   once on a day with pain of STOP_PAIN or more.
 * - Never outside the limits in doseLimits.ts.
 */

import type { DoseLimits, DoseRange } from "@/data/doseLimits";
import { MOVE_UP_PAIN_MAX, STOP_PAIN } from "@/lib/safety";

export interface Dose {
  /** Reps for a movement, sets for a hold. */
  count: number;
  /** Seconds per hold, or null for a movement with no hold. */
  holdSec: number | null;
}

/** Camera-scored form at or above this counts as good. */
export const FORM_OK = 70;
/** Days in a row it takes to move up, or (falling short) down. */
export const DAYS_TO_CHANGE = 2;
/** A pain check-in older than this is too stale to move up on. */
const PAIN_FRESH_DAYS = 7;

const clamp = (v: number, r: DoseRange) => Math.min(r.max, Math.max(r.min, v));

function within(start: Dose, limits: DoseLimits): Dose {
  return {
    count: limits.count ? clamp(start.count, limits.count) : start.count,
    holdSec: start.holdSec !== null && limits.holdSec ? clamp(start.holdSec, limits.holdSec) : start.holdSec,
  };
}

/**
 * Every dose reachable from `start`, one step apart. Going up, the count rises
 * to its ceiling before the hold gets longer; going down, the reverse, so
 * someone struggling does fewer before holding for less.
 */
export function ladder(start: Dose, limits: DoseLimits | undefined): { up: Dose[]; down: Dose[] } {
  if (!limits) return { up: [], down: [] };
  const base = within(start, limits);
  const up: Dose[] = [];
  let d = base;
  for (;;) {
    let next: Dose | null = null;
    if (limits.count && d.count < limits.count.max) {
      next = { ...d, count: clamp(d.count + limits.count.step, limits.count) };
    } else if (limits.holdSec && d.holdSec !== null && d.holdSec < limits.holdSec.max) {
      next = { ...d, holdSec: clamp(d.holdSec + limits.holdSec.step, limits.holdSec) };
    }
    if (!next) break;
    up.push(next);
    d = next;
  }
  const down: Dose[] = [];
  d = base;
  for (;;) {
    let next: Dose | null = null;
    if (limits.holdSec && d.holdSec !== null && d.holdSec > limits.holdSec.min) {
      next = { ...d, holdSec: clamp(d.holdSec - limits.holdSec.step, limits.holdSec) };
    } else if (limits.count && d.count > limits.count.min) {
      next = { ...d, count: clamp(d.count - limits.count.step, limits.count) };
    }
    if (!next) break;
    down.push(next);
    d = next;
  }
  return { up, down };
}

/** The dose `level` steps from the start: positive is harder, negative easier. */
export function doseAt(start: Dose, limits: DoseLimits | undefined, level: number): Dose {
  if (!limits || level === 0) return limits ? within(start, limits) : start;
  const { up, down } = ladder(start, limits);
  if (level > 0) return up[Math.min(level, up.length) - 1] ?? within(start, limits);
  return down[Math.min(-level, down.length) - 1] ?? within(start, limits);
}

function bounds(start: Dose, limits: DoseLimits | undefined): [number, number] {
  const { up, down } = ladder(start, limits);
  return [-down.length, up.length];
}

export interface DoseHistoryRecord {
  date: string;
  at: number;
  reps: number;
  partialReps?: number;
  avgScore: number | null;
  selfReported?: boolean;
  /** The count the session asked for, when it was recorded. */
  target?: number;
}

export type DoseReason = "strong" | "short" | "pain";

export interface DoseChange {
  dir: "up" | "down";
  date: string;
  reason: DoseReason;
  from: Dose;
  to: Dose;
}

export interface DoseState {
  level: number;
  /** The latest change, or null if the dose has not moved. */
  change: DoseChange | null;
}

export interface DoseStarts {
  /** The camera coach's starting dose, when there is a camera check. */
  camera: Dose | null;
  /** The timer's starting dose. */
  manual: Dose;
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
}

/** Replay the history, day by day, to find today's level. */
export function deriveDose(input: {
  records: DoseHistoryRecord[];
  /** Pain check-ins, any order. */
  pain: { date: string; value: number }[];
  starts: DoseStarts;
  limits: DoseLimits | undefined;
}): DoseState {
  const { starts, limits } = input;
  if (!limits) return { level: 0, change: null };

  const byDay = new Map<string, DoseHistoryRecord[]>();
  for (const r of input.records) {
    const list = byDay.get(r.date);
    if (list) list.push(r);
    else byDay.set(r.date, [r]);
  }
  const days = [...byDay.keys()].sort();
  const pain = [...input.pain].sort((a, b) => a.date.localeCompare(b.date));
  const painOn = new Map(pain.map((p) => [p.date, p.value]));
  const latestPain = (date: string): number | null => {
    for (let i = pain.length - 1; i >= 0; i--) {
      if (pain[i].date <= date) return daysBetween(pain[i].date, date) <= PAIN_FRESH_DAYS ? pain[i].value : null;
    }
    return null;
  };

  let level = 0;
  let good = 0;
  let short = 0;
  let change: DoseChange | null = null;

  for (const date of days) {
    const recs = byDay.get(date)!;
    const camera = starts.camera !== null && recs.some((r) => !r.selfReported);
    const start = camera ? starts.camera! : starts.manual;
    const [lo, hi] = bounds(start, limits);
    const current = doseAt(start, limits, level);
    const full = (r: DoseHistoryRecord) => r.reps - (r.partialReps ?? 0);
    const best = recs.reduce((a, b) => (full(b) > full(a) ? b : a));
    const target = best.target ?? current.count;
    const done = full(best) >= target;
    const formOk = best.avgScore === null || best.avgScore >= FORM_OK;
    const painToday = painOn.get(date);
    const painNow = latestPain(date);

    const move = (dir: 1 | -1, reason: DoseReason) => {
      const next = Math.min(hi, Math.max(lo, level + dir));
      good = 0;
      short = 0;
      if (next === level) return;
      change = { dir: dir > 0 ? "up" : "down", date, reason, from: current, to: doseAt(start, limits, next) };
      level = next;
    };

    if (painToday !== undefined && painToday >= STOP_PAIN) {
      move(-1, "pain");
    } else if (!done) {
      good = 0;
      short += 1;
      if (short >= DAYS_TO_CHANGE) move(-1, "short");
    } else if (formOk && painNow !== null && painNow <= MOVE_UP_PAIN_MAX) {
      short = 0;
      good += 1;
      if (good >= DAYS_TO_CHANGE) move(1, "strong");
    } else {
      good = 0;
      short = 0;
    }
  }
  return { level, change };
}

/** "5–15 reps", "15–30 second holds", for showing the range. */
export function describeRange(limits: DoseLimits | undefined, kind: "reps" | "hold"): string | null {
  if (!limits) return null;
  const parts: string[] = [];
  if (limits.count) parts.push(`${limits.count.min}–${limits.count.max} ${kind === "reps" ? "reps" : "sets"}`);
  if (limits.holdSec) parts.push(`${limits.holdSec.min}–${limits.holdSec.max} second holds`);
  return parts.join(", ") || null;
}

/** What changed and why, in a sentence. */
export function describeChange(change: DoseChange, kind: "reps" | "hold"): string {
  const unit = kind === "reps" ? "reps" : "sets";
  const what =
    change.from.count !== change.to.count
      ? `${change.to.count} ${unit} (from ${change.from.count})`
      : `${change.to.holdSec}-second holds (from ${change.from.holdSec})`;
  if (change.reason === "strong") return `Up to ${what} after two strong sessions in a row.`;
  if (change.reason === "pain") return `Down to ${what} after a high pain score, to let things settle.`;
  return `Down to ${what} after two sessions that fell short. It goes back up as it gets easier.`;
}
