import "server-only";
import { restAsService, restAsUser } from "@/lib/server/supabase";
import { stripe, subscriptionRow, type StripeSubscription } from "@/lib/server/stripe";

export interface SubscriptionRow {
  user_id: string;
  customer_id: string | null;
  subscription_id: string | null;
  status: string;
}

/** The signed-in user's own subscription row, read as them. */
export async function ownSubscription(token: string): Promise<SubscriptionRow | null> {
  const res = await restAsUser(token, "subscriptions?select=user_id,customer_id,subscription_id,status&limit=1");
  if (!res.ok) return null;
  const rows = (await res.json()) as SubscriptionRow[];
  return rows[0] ?? null;
}

export async function saveSubscription(userId: string, s: StripeSubscription): Promise<void> {
  const res = await restAsService("subscriptions?on_conflict=user_id", {
    method: "POST",
    headers: { prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify(subscriptionRow(userId, s)),
  });
  if (!res.ok) throw new Error(`Saving subscription failed: ${res.status} ${await res.text()}`);
}

const LIVE = ["trialing", "active", "past_due", "unpaid", "incomplete"];

/** The customer's subscription that matters most: a live one if any, else the latest. */
export async function bestSubscription(customerId: string): Promise<StripeSubscription | null> {
  const list = await stripe<{ data: StripeSubscription[] }>("GET", "subscriptions", {
    customer: customerId,
    status: "all",
    limit: 10,
  });
  const live = list.data.find((s) => LIVE.includes(s.status));
  return live ?? list.data[0] ?? null;
}
