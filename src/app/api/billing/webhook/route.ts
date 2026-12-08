import { stripe, verifyWebhook, type StripeSubscription } from "@/lib/server/stripe";
import { serviceConfigured } from "@/lib/server/supabase";
import { saveSubscription } from "@/lib/server/billing";

/**
 * Stripe webhook. Point an endpoint at /api/billing/webhook with these events:
 * checkout.session.completed, customer.subscription.created,
 * customer.subscription.updated, customer.subscription.deleted.
 * Every one is answered by re-reading the subscription from Stripe, so events
 * arriving out of order cannot leave a stale status behind.
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET ?? "";
  const payload = await req.text();
  if (!verifyWebhook(payload, req.headers.get("stripe-signature"), secret)) {
    return new Response("Bad signature", { status: 400 });
  }
  if (!serviceConfigured()) return new Response("Not configured", { status: 503 });

  const event = JSON.parse(payload) as { type: string; data: { object: Record<string, unknown> } };
  const obj = event.data.object;

  let subscriptionId: string | null = null;
  let userId: string | null = null;
  if (event.type === "checkout.session.completed") {
    subscriptionId = typeof obj.subscription === "string" ? obj.subscription : null;
    userId = typeof obj.client_reference_id === "string" ? obj.client_reference_id : null;
  } else if (event.type.startsWith("customer.subscription.")) {
    subscriptionId = typeof obj.id === "string" ? obj.id : null;
  } else {
    return Response.json({ received: true, ignored: event.type });
  }
  if (!subscriptionId) return Response.json({ received: true });

  try {
    const sub = await stripe<StripeSubscription>("GET", `subscriptions/${subscriptionId}`);
    userId = sub.metadata?.user_id ?? userId;
    if (!userId) return Response.json({ received: true, unlinked: true });
    await saveSubscription(userId, sub);
    return Response.json({ received: true });
  } catch (e) {
    console.error("[billing-webhook]", e instanceof Error ? e.message : e);
    // A 500 makes Stripe retry later.
    return new Response("Failed", { status: 500 });
  }
}
