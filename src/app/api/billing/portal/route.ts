import { stripe, stripeConfigured } from "@/lib/server/stripe";
import { bearer, userFromToken } from "@/lib/server/supabase";
import { ownSubscription } from "@/lib/server/billing";
import { SITE_URL } from "@/lib/site";

/** Open Stripe's customer portal: change plan, update card, cancel, invoices. */
export async function POST(req: Request) {
  if (!stripeConfigured()) return Response.json({ error: "Subscriptions are not available yet." }, { status: 503 });
  const token = bearer(req);
  const user = await userFromToken(token);
  if (!user || !token) return Response.json({ error: "Please sign in first." }, { status: 401 });
  const row = await ownSubscription(token);
  if (!row?.customer_id) return Response.json({ error: "No subscription found for this account." }, { status: 404 });
  const origin = req.headers.get("origin") ?? SITE_URL;
  try {
    const session = await stripe<{ url: string }>("POST", "billing_portal/sessions", {
      customer: row.customer_id,
      return_url: `${origin}/settings`,
    });
    return Response.json({ url: session.url });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Could not open billing." }, { status: 502 });
  }
}
