import { bearer, restAsService, serviceConfigured, userFromToken } from "@/lib/server/supabase";

/**
 * Save or remove this browser's push subscription for the daily reminder.
 * POST { subscription, reminder: "HH:MM", tz } · DELETE { endpoint }.
 * Linked to the account when signed in, so the reminder can be skipped on
 * days the session is already done.
 */
const TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

export async function POST(req: Request) {
  if (!serviceConfigured() || !process.env.VAPID_PRIVATE_KEY) {
    return Response.json({ error: "Notifications aren't available yet." }, { status: 503 });
  }
  const body = (await req.json().catch(() => ({}))) as {
    subscription?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
    reminder?: string;
    tz?: string;
  };
  const s = body.subscription;
  const endpoint = typeof s?.endpoint === "string" && /^https:\/\//.test(s.endpoint) ? s.endpoint.slice(0, 1000) : null;
  const p256dh = s?.keys?.p256dh;
  const auth = s?.keys?.auth;
  const reminder = typeof body.reminder === "string" && TIME.test(body.reminder) ? body.reminder : null;
  let tz = typeof body.tz === "string" ? body.tz.slice(0, 64) : "Europe/London";
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: tz });
  } catch {
    tz = "Europe/London";
  }
  if (!endpoint || !p256dh || !auth || !reminder) return Response.json({ error: "Bad subscription." }, { status: 400 });

  const user = await userFromToken(bearer(req));
  const res = await restAsService("push_subscriptions?on_conflict=endpoint", {
    method: "POST",
    headers: { prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({
      endpoint,
      p256dh: String(p256dh).slice(0, 200),
      auth: String(auth).slice(0, 100),
      user_id: user?.id ?? null,
      reminder,
      tz,
      updated_at: new Date().toISOString(),
    }),
  });
  if (!res.ok) return Response.json({ error: "Couldn't save the reminder." }, { status: 502 });
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!serviceConfigured()) return Response.json({ ok: true });
  const body = (await req.json().catch(() => ({}))) as { endpoint?: string };
  if (typeof body.endpoint !== "string") return Response.json({ error: "Missing endpoint." }, { status: 400 });
  await restAsService(`push_subscriptions?endpoint=eq.${encodeURIComponent(body.endpoint)}`, { method: "DELETE" });
  return Response.json({ ok: true });
}
