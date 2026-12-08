import "server-only";
export { verifyWebhook } from "@/lib/server/webhookSignature";

/**
 * Stripe over its REST API (form-encoded), with no SDK.
 *
 * Configured with:
 *   STRIPE_SECRET_KEY        sk_live_... / sk_test_...
 *   STRIPE_WEBHOOK_SECRET    whsec_...  (the endpoint secret for /api/billing/webhook)
 *   STRIPE_PRICE_MONTHLY     price_...  (recurring, monthly)
 *   STRIPE_PRICE_ANNUAL      price_...  (recurring, yearly; optional)
 *   STRIPE_TRIAL_DAYS        default 14; 0 for no trial
 */

const KEY = process.env.STRIPE_SECRET_KEY ?? "";
export const PRICES = {
  monthly: process.env.STRIPE_PRICE_MONTHLY ?? "",
  annual: process.env.STRIPE_PRICE_ANNUAL ?? "",
};
export const TRIAL_DAYS = Number(process.env.STRIPE_TRIAL_DAYS ?? 14) || 0;

export function stripeConfigured(): boolean {
  return Boolean(KEY && PRICES.monthly);
}

type Params = Record<string, string | number | boolean | undefined>;

function form(params: Params): string {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) body.append(k, String(v));
  return body.toString();
}

export async function stripe<T = Record<string, unknown>>(
  method: "GET" | "POST" | "DELETE",
  path: string,
  params: Params = {},
): Promise<T> {
  const query = method === "GET" && Object.keys(params).length ? `?${form(params)}` : "";
  const res = await fetch(`https://api.stripe.com/v1/${path}${query}`, {
    method,
    headers: {
      authorization: `Bearer ${KEY}`,
      "content-type": "application/x-www-form-urlencoded",
      "stripe-version": "2024-06-20",
    },
    body: method === "GET" ? undefined : form(params),
    cache: "no-store",
  });
  const json = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(json.error?.message ?? `Stripe ${res.status}`);
  return json;
}

export interface StripeSubscription {
  id: string;
  customer: string;
  status: string;
  cancel_at_period_end: boolean;
  current_period_end: number | null;
  trial_end: number | null;
  metadata?: Record<string, string>;
  items?: { data: { price: { id: string } }[] };
}

/** The row the app reads, from a Stripe subscription. */
export function subscriptionRow(userId: string, s: StripeSubscription) {
  return {
    user_id: userId,
    provider: "stripe",
    customer_id: s.customer,
    subscription_id: s.id,
    status: s.status,
    price_id: s.items?.data?.[0]?.price?.id ?? null,
    current_period_end: s.current_period_end ? new Date(s.current_period_end * 1000).toISOString() : null,
    trial_end: s.trial_end ? new Date(s.trial_end * 1000).toISOString() : null,
    cancel_at_period_end: !!s.cancel_at_period_end,
    updated_at: new Date().toISOString(),
  };
}
