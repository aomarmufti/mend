import { after } from "next/server";
import { bearer, insertPublic, rateLimiter, supabaseConfigured, userFromToken } from "@/lib/server/supabase";
import { CONTACT_EMAIL } from "@/lib/site";

/**
 * In-app feedback, problem reports and injury or adverse-event reports.
 * Stored in the `feedback` table for triage. Injury reports are also emailed
 * to the support inbox straight away when Resend is configured, so the
 * clinical lead sees them without opening the dashboard.
 */
const limited = rateLimiter(6, 60_000);
const KINDS = ["feedback", "problem", "injury"] as const;
type Kind = (typeof KINDS)[number];

async function alertInbox(kind: Kind, message: string, contact: string | null) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return;
  const from = process.env.EMAIL_FROM ?? "Reknit <waitlist@reknit.co.uk>";
  const subject = kind === "injury" ? "[Reknit] Injury or adverse event reported" : `[Reknit] New ${kind}`;
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [CONTACT_EMAIL],
        subject,
        text: `${message}\n\nContact: ${contact ?? "not given"}\n\nTriage it in Supabase → reknit → feedback.`,
        reply_to: contact ?? undefined,
      }),
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    console.error("[feedback] alert email failed", err instanceof Error ? err.message : err);
  }
}

export async function POST(req: Request) {
  if (limited(req)) return Response.json({ error: "Too many messages. Please wait a minute." }, { status: 429 });
  if (!supabaseConfigured()) return Response.json({ error: "Feedback isn't available right now." }, { status: 503 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const kind = KINDS.includes(body.kind as Kind) ? (body.kind as Kind) : null;
  const message = typeof body.message === "string" ? body.message.trim().slice(0, 4000) : "";
  const contactRaw = typeof body.contact === "string" ? body.contact.trim().slice(0, 254) : "";
  const contact = contactRaw || null;
  if (!kind || !message) return Response.json({ error: "Please write a message." }, { status: 400 });

  const user = await userFromToken(bearer(req));
  const res = await insertPublic("feedback", {
    kind,
    message,
    contact,
    user_id: user?.id ?? null,
    path: typeof body.path === "string" ? body.path.split("?")[0].slice(0, 200) : null,
    device: typeof body.device === "string" ? body.device.slice(0, 120) : null,
  });
  if (!res.ok) return Response.json({ error: "Something went wrong. Please try again." }, { status: 502 });
  if (kind === "injury" || process.env.FEEDBACK_EMAIL_ALL === "1") after(() => alertInbox(kind, message, contact));
  return Response.json({ ok: true });
}
