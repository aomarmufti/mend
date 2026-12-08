import { stripe, stripeConfigured } from "@/lib/server/stripe";
import { bearer, restAsUser, userFromToken } from "@/lib/server/supabase";
import { ownSubscription } from "@/lib/server/billing";

/**
 * Delete my account: cancel any subscription immediately, then delete the
 * user, which removes their stored data and subscription record with it
 * (`delete_my_account` in the database, run as the user themself).
 */
export async function POST(req: Request) {
  const token = bearer(req);
  const user = await userFromToken(token);
  if (!user || !token) return Response.json({ error: "Please sign in again, then retry." }, { status: 401 });

  const sub = await ownSubscription(token);
  if (sub?.subscription_id && stripeConfigured() && !["canceled", "incomplete_expired"].includes(sub.status)) {
    try {
      await stripe("DELETE", `subscriptions/${sub.subscription_id}`);
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      // Already cancelled or gone in Stripe: nothing left to stop.
      if (!/No such subscription|canceled/i.test(message)) {
        return Response.json(
          { error: "We couldn't cancel your subscription, so your account was not deleted. Please try again." },
          { status: 502 },
        );
      }
    }
  }

  const res = await restAsUser(token, "rpc/delete_my_account", { method: "POST", body: "{}" });
  if (!res.ok) return Response.json({ error: "Deleting the account failed. Please try again." }, { status: 502 });
  return Response.json({ deleted: true });
}
