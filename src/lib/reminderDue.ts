/**
 * Whether a daily reminder is due now, in the user's own time zone. Pure, so
 * it can be tested. A reminder is due from its time until two hours after,
 * once per local day; the sender runs every 15 minutes, so a missed run is
 * caught by the next one rather than lost.
 */

export const DUE_WINDOW_MIN = 120;

export function localParts(now: Date, tz: string): { date: string; minutes: number } | null {
  try {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(now)
        .map((p) => [p.type, p.value]),
    );
    return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
  } catch {
    return null;
  }
}

export function reminderDue(
  sub: { reminder: string; tz: string; last_sent_on: string | null },
  now: Date,
): { due: boolean; localDate: string | null } {
  const local = localParts(now, sub.tz);
  const m = /^(\d{2}):(\d{2})$/.exec(sub.reminder);
  if (!local || !m) return { due: false, localDate: null };
  const at = Number(m[1]) * 60 + Number(m[2]);
  const inWindow = local.minutes >= at && local.minutes < at + DUE_WINDOW_MIN;
  return { due: inWindow && sub.last_sent_on !== local.date, localDate: local.date };
}
