import { stripe, stripeConfigured, type StripeSubscription } from "@/lib/server/stripe";
import { bearer, serviceConfigured, userFromToken } from "@/lib/server/supabase";
import { bestSubscription, ownSubscription, saveSubscription } from "@/lib/server/billing";

/**
 * Restore purchase: find this account's subscription in Stripe and record it
 * again. Looks first at the customer already linked to the account, then for
 * a subscription made by this user id, then for a customer with the account's
 * email address.
 */
export async function POST(req: Request) {
  if (!stripeConfigured() || !serviceConfigured()) {
    return Response.json({ error: "Subscriptions are not available yet." }, { status: 503 });
  }
  const token = bearer(req);
  const user = await userFromToken(token);
  if (!user || !token) return Response.json({ error: "Please sign in first." }, { status: 401 });

  try {
    let found: StripeSubscription | null = null;
    const row = await ownSubscription(token);
    if (row?.customer_id) found = await bestSubscription(row.customer_id);

    if (!found) {
      const search = await stripe<{ data: StripeSubscription[] }>("GET", "subscriptions/search", {
        query: `metadata['user_id']:'${user.id}'`,
        limit: 10,
      }).catch(() => ({ data: [] as StripeSubscription[] }));
      found = search.data.find((s) => ["trialing", "active", "past_due"].includes(s.status)) ?? search.data[0] ?? null;
    }

    if (!found && user.email) {
      const customers = await stripe<{ data: { id: string }[] }>("GET", "customers", { email: user.email, limit: 5 });
      for (const c of customers.data) {
        const s = await bestSubscription(c.id);
        if (s && (!found || ["trialing", "active"].includes(s.status))) found = s;
      }
    }

    if (!found) return Response.json({ status: "none" });
    await saveSubscription(user.id, found);
    return Response.json({ status: found.status });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Restore failed." }, { status: 502 });
  }
}
