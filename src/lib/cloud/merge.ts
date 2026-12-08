/**
 * How this device's copy of a stored key and the cloud copy are combined when
 * someone signs in, or comes back to the app after using another device.
 *
 * Logs are merged, never replaced, so nothing done on either device is lost:
 * exercise records by id, completed days and pain scores by date, plans by
 * condition. Anything else (preferences, tips, consent, the active plan) is a
 * single value, and the copy changed most recently wins.
 *
 * Pure functions on the raw stored strings, so they can be tested without a
 * browser or a database.
 */

export const EXERCISE_LOG_KEY = "mend:exercise-log:v1";
export const SESSION_LOG_KEY = "mend:session-log:v1";
export const PROFILE_KEY = "mend:profile:v1";
const MAX_RECORDS = 500;

export interface Side {
  raw: string | null;
  /** Milliseconds since epoch the copy last changed; 0 if unknown. */
  at: number;
}

function parse<T>(raw: string | null): T | null {
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

type Rec = { id?: string; at?: number };

function mergeExerciseLog(a: string, b: string): string {
  const all = [...(parse<Rec[]>(a) ?? []), ...(parse<Rec[]>(b) ?? [])].filter((r) => r && typeof r === "object");
  const byId = new Map<string, Rec>();
  for (const r of all) byId.set(r.id ?? JSON.stringify(r), r);
  const merged = [...byId.values()].sort((x, y) => (y.at ?? 0) - (x.at ?? 0)).slice(0, MAX_RECORDS);
  return JSON.stringify(merged);
}

type SessionLog = { completedDates?: string[]; painLog?: Record<string, number> };

function mergeSessionLog(older: string, newer: string): string {
  const o = parse<SessionLog>(older) ?? {};
  const n = parse<SessionLog>(newer) ?? {};
  const dates = new Set([...(o.completedDates ?? []), ...(n.completedDates ?? [])]);
  return JSON.stringify({
    completedDates: [...dates].sort(),
    painLog: { ...(o.painLog ?? {}), ...(n.painLog ?? {}) },
  });
}

type Plan = { conditionSlug: string; stage: string; addedAt: number };
type Profile = {
  plans?: Plan[];
  notifyAreas?: string[];
  trialStartedAt?: number | null;
  [k: string]: unknown;
};

const STAGES = ["Early", "Middle", "Late"];

function mergeProfile(older: string, newer: string): string {
  const o = parse<Profile>(older) ?? {};
  const n = parse<Profile>(newer) ?? {};
  const plans = new Map<string, Plan>();
  for (const p of [...(o.plans ?? []), ...(n.plans ?? [])]) {
    if (!p || typeof p.conditionSlug !== "string") continue;
    const seen = plans.get(p.conditionSlug);
    // Keep the furthest stage reached and the earliest start.
    if (!seen) plans.set(p.conditionSlug, p);
    else
      plans.set(p.conditionSlug, {
        conditionSlug: p.conditionSlug,
        stage: STAGES.indexOf(p.stage) > STAGES.indexOf(seen.stage) ? p.stage : seen.stage,
        addedAt: Math.min(seen.addedAt || Infinity, p.addedAt || Infinity) || 0,
      });
  }
  const trials = [o.trialStartedAt, n.trialStartedAt].filter((t): t is number => typeof t === "number");
  return JSON.stringify({
    ...o,
    ...n,
    plans: [...plans.values()].sort((a, b) => a.addedAt - b.addedAt),
    notifyAreas: [...new Set([...(o.notifyAreas ?? []), ...(n.notifyAreas ?? [])])],
    trialStartedAt: trials.length ? Math.min(...trials) : null,
  });
}

/**
 * The value both sides should hold afterwards. A side with no value and no
 * timestamp has simply never stored the key; a side with no value but a
 * timestamp deleted it on purpose, and a newer deletion wins.
 */
export function mergeKey(key: string, local: Side, remote: Side): string | null {
  if (local.raw === null && remote.raw === null) return null;
  const localNewer = local.at >= remote.at;
  if (local.raw === null) return local.at > remote.at ? null : remote.raw;
  if (remote.raw === null) return remote.at > local.at ? null : local.raw;
  if (local.raw === remote.raw) return local.raw;

  const [older, newer] = localNewer ? [remote.raw, local.raw] : [local.raw, remote.raw];
  if (key === EXERCISE_LOG_KEY) return mergeExerciseLog(older, newer);
  if (key === SESSION_LOG_KEY) return mergeSessionLog(older, newer);
  if (key === PROFILE_KEY) return mergeProfile(older, newer);
  return newer;
}

/** localStorage holds strings; the cloud holds JSON. Plain strings are kept as JSON strings. */
export function toCloud(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

export function fromCloud(key: string, value: unknown): string {
  // The active condition is stored as a bare slug, not JSON.
  if (typeof value === "string" && key === "mend:active-condition:v1") return value;
  return JSON.stringify(value);
}
