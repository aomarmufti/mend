import { writeRaw } from "@/lib/store";
import { track } from "@/lib/analytics";

// Prototype-only local persistence. A real backend would replace all of this;
// it exists so the Today <-> Session <-> Progress flow feels alive across
// reloads instead of resetting to static mock data every time.

const STORAGE_KEY = "mend:session-log:v1";
// No seeded streak and no seeded pain history. Everything shown to the user is
// something the user actually did. A rehab app that invents a downward pain
// trend is making the one claim it has no right to make.
const PAIN_WINDOW = 7;

interface SessionLog {
  completedDates: string[]; // YYYY-MM-DD, sessions marked done
  painLog: Record<string, number>; // YYYY-MM-DD -> pain 0-10
}

// Deliberately NOT date.toISOString().slice(0, 10) — that gives the UTC
// calendar date, which silently shifts to the wrong day near midnight for
// any visitor not in UTC. This uses the browser's local date instead.
function localDateKey(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function todayKey(): string {
  return localDateKey(new Date());
}

function read(): SessionLog {
  if (typeof window === "undefined") return { completedDates: [], painLog: {} };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { completedDates: [], painLog: {} };
    const parsed = JSON.parse(raw);
    return {
      completedDates: Array.isArray(parsed.completedDates) ? parsed.completedDates : [],
      painLog: typeof parsed.painLog === "object" && parsed.painLog ? parsed.painLog : {},
    };
  } catch {
    return { completedDates: [], painLog: {} };
  }
}

function write(log: SessionLog) {
  writeRaw(STORAGE_KEY, JSON.stringify(log));
}

function rawSnapshotKey(): string {
  let raw: string | null = null;
  try {
    raw = typeof window === "undefined" ? "" : window.localStorage.getItem(STORAGE_KEY);
  } catch {
    raw = null;
  }
  return `${todayKey()}|${raw ?? ""}`;
}

/**
 * useSyncExternalStore requires getSnapshot to return a referentially stable
 * value when nothing has changed — otherwise React treats every render as a
 * "the store changed" signal and loops. This memoizes an array/object
 * snapshot against the raw storage string (+ today's date) so repeated calls
 * between actual writes return the same reference.
 */
function memoized<T>(compute: () => T): () => T {
  let cacheKey: string | null = null;
  let cacheValue: T;
  return () => {
    const key = rawSnapshotKey();
    if (cacheKey !== key) {
      cacheKey = key;
      cacheValue = compute();
    }
    return cacheValue;
  };
}

export function isCompletedToday(): boolean {
  return read().completedDates.includes(todayKey());
}

export function markCompletedToday() {
  const log = read();
  const key = todayKey();
  if (!log.completedDates.includes(key)) {
    log.completedDates.push(key);
    write(log);
    track("session_completed", { total: log.completedDates.length });
  }
}

/** Consecutive days ending today (or yesterday, if today isn't done yet) that have a completed session. */
export function currentStreak(): number {
  const log = read();
  const set = new Set(log.completedDates);
  const cursor = new Date();
  if (!set.has(todayKey())) {
    cursor.setDate(cursor.getDate() - 1);
  }
  let streak = 0;
  while (set.has(localDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function logPain(value: number) {
  const log = read();
  log.painLog[todayKey()] = value;
  write(log);
}

/** The pain value logged on a given day, or null. */
export function painOn(dateKey: string): number | null {
  const v = read().painLog[dateKey];
  return v === undefined ? null : v;
}

/** Forgets the pain value logged on a given day. */
export function removePainOn(dateKey: string) {
  const log = read();
  delete log.painLog[dateKey];
  write(log);
}

/** Today's logged pain value, or null if no check-in has been logged yet today. */
export function todaysPain(): number | null {
  const value = read().painLog[todayKey()];
  return value === undefined ? null : value;
}

/** The user's own last few pain check-ins, oldest first. Empty until they log one. */
export const painHistory = memoized((): number[] => {
  const log = read();
  return Object.keys(log.painLog)
    .sort()
    .slice(-PAIN_WINDOW)
    .map((k) => log.painLog[k]);
});

/** Share of the last 7 days with a completed session. Null until there is a day to count. */
export const weekAdherencePct = memoized((): number | null => {
  const set = new Set(read().completedDates);
  if (set.size === 0) return null;
  let done = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    if (set.has(localDateKey(d))) done += 1;
  }
  return Math.round((done / 7) * 100);
});

/** Last 7 calendar days, oldest first, with whether a session was completed. */
export const weekAdherence = memoized(
  (): { label: string; done: boolean; isToday: boolean }[] => {
    const log = read();
    const set = new Set(log.completedDates);
    const days: { label: string; done: boolean; isToday: boolean }[] = [];
    const labels = ["S", "M", "T", "W", "T", "F", "S"];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = localDateKey(d);
      days.push({
        label: labels[d.getDay()],
        done: set.has(key),
        isToday: i === 0,
      });
    }
    return days;
  }
);

/** Every pain check-in, oldest first, as date/value pairs. */
export const painEntries = memoized((): { date: string; value: number }[] => {
  const log = read();
  return Object.keys(log.painLog)
    .sort()
    .map((date) => ({ date, value: log.painLog[date] }));
});

/** Dates (YYYY-MM-DD) with a completed session. */
export const completedDates = memoized((): string[] => [...read().completedDates].sort());

/** Log pain for a specific day. Used by onboarding to record the starting point. */
export function logPainOn(dateKey: string, value: number) {
  const log = read();
  log.painLog[dateKey] = value;
  write(log);
}

export { localDateKey as sessionDateKey, todayKey };
