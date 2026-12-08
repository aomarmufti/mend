import { sendNotification, setVapidDetails } from "web-push";
import { restAsService, serviceConfigured } from "@/lib/server/supabase";
import { reminderDue } from "@/lib/reminderDue";
import { SITE_URL, CONTACT_EMAIL } from "@/lib/site";

/**
 * Sends the daily reminders that are due. Called every 15 minutes by a
 * scheduler with `Authorization: Bearer $CRON_SECRET` (see docs/reminders.md).
 * Skips anyone signed in whose session is already done today, and forgets
 * subscriptions the browser has withdrawn.
 *
 * The notification never names the condition: it shows on a lock screen.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface Row {
  id: number;
  endpoint: string;
  p256dh: string;
  auth: string;
  user_id: string | null;
  reminder: string;
  tz: string;
  last_sent_on: string | null;
}

async function doneToday(userId: string, localDate: string): Promise<boolean> {
  const res = await restAsService(
    `user_documents?select=value&user_id=eq.${userId}&key=eq.${encodeURIComponent("mend:session-log:v1")}`,
  );
  if (!res.ok) return false;
  const rows = (await res.json()) as { value: { completedDates?: string[] } }[];
  return rows[0]?.value?.completedDates?.includes(localDate) ?? false;
}

async function handle(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!serviceConfigured() || !pub || !priv) return Response.json({ sent: 0, reason: "not configured" });
  setVapidDetails(`mailto:${CONTACT_EMAIL}`, pub, priv);

  const res = await restAsService("push_subscriptions?select=id,endpoint,p256dh,auth,user_id,reminder,tz,last_sent_on&limit=5000");
  if (!res.ok) return Response.json({ error: "read failed" }, { status: 502 });
  const rows = (await res.json()) as Row[];
  const now = new Date();
  let sent = 0;
  let skipped = 0;
  let removed = 0;

  const markSent = (id: number, date: string) =>
    restAsService(`push_subscriptions?id=eq.${id}`, {
      method: "PATCH",
      headers: { prefer: "return=minimal" },
      body: JSON.stringify({ last_sent_on: date }),
    });

  for (const row of rows) {
    const { due, localDate } = reminderDue(row, now);
    if (!due || !localDate) continue;
    if (row.user_id && (await doneToday(row.user_id, localDate))) {
      skipped += 1;
      await markSent(row.id, localDate);
      continue;
    }
    try {
      await sendNotification(
        { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
        JSON.stringify({
          title: "Time for today's session",
          body: "Your exercises are ready. About 10 minutes.",
          url: `${SITE_URL}/today`,
        }),
        { TTL: 60 * 60 * 2, urgency: "normal" },
      );
      sent += 1;
      await markSent(row.id, localDate);
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        removed += 1;
        await restAsService(`push_subscriptions?id=eq.${row.id}`, { method: "DELETE" });
      } else {
        console.error("[push] send failed", status, err instanceof Error ? err.message : err);
      }
    }
  }
  return Response.json({ sent, skipped, removed, checked: rows.length });
}

export const GET = handle;
export const POST = handle;
