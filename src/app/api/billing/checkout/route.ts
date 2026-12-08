import { PRICES, TRIAL_DAYS, stripe, stripeConfigured } from "@/lib/server/stripe";
import { bearer, serviceConfigured, userFromToken } from "@/lib/server/supabase";
import { ownSubscription } from "@/lib/server/billing";
import { SITE_URL } from "@/lib/site";

/** Start a Stripe Checkout for the signed-in user and return its address. */
export async function POST(req: Request) {
  if (!stripeConfigured() || !serviceConfigured()) {
    return Response.json({ error: "Subscriptions are not available yet." }, { status: 503 });
  }
  const token = bearer(req);
  const user = await userFromToken(token);
  if (!user || !token) return Response.json({ error: "Please sign in first." }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { plan?: string; returnTo?: string };
  const price = body.plan === "annual" && PRICES.annual ? PRICES.annual : PRICES.monthly;
  const origin = req.headers.get("origin") ?? SITE_URL;
  const returnTo = body.returnTo?.startsWith("/") && !body.returnTo.startsWith("//") ? body.returnTo : "/today";

  const existing = await ownSubscription(token);
  if (existing && ["trialing", "active", "past_due"].includes(existing.status)) {
    return Response.json({ error: "You already have a subscription. Manage it from Settings." }, { status: 409 });
  }
  // One free trial per account.
  const trial = !existing && TRIAL_DAYS > 0;

  try {
    const session = await stripe<{ url: string }>("POST", "checkout/sessions", {
      mode: "subscription",
      "line_items[0][price]": price,
      "line_items[0][quantity]": 1,
      client_reference_id: user.id,
      ...(existing?.customer_id ? { customer: existing.customer_id } : { customer_email: user.email ?? undefined }),
      "subscription_data[metadata][user_id]": user.id,
      ...(trial ? { "subscription_data[trial_period_days]": TRIAL_DAYS } : {}),
      allow_promotion_codes: true,
      success_url: `${origin}/billing/return?status=success&next=${encodeURIComponent(returnTo)}`,
      cancel_url: `${origin}/billing/return?status=cancelled&next=${encodeURIComponent(returnTo)}`,
    });
    return Response.json({ url: session.url });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Checkout failed." }, { status: 502 });
  }
}
