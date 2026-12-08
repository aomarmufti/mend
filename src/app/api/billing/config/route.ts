import { PRICES, TRIAL_DAYS, stripe, stripeConfigured } from "@/lib/server/stripe";
import { serviceConfigured } from "@/lib/server/supabase";

/** Whether paid plans are on, and their prices as Stripe has them, for the paywall. */
export const revalidate = 3600;

interface Price {
  id: string;
  unit_amount: number | null;
  currency: string;
  recurring: { interval: string; interval_count: number } | null;
}

export async function GET() {
  if (!stripeConfigured() || !serviceConfigured()) return Response.json({ enabled: false });
  try {
    const [monthly, annual] = await Promise.all([
      stripe<Price>("GET", `prices/${PRICES.monthly}`),
      PRICES.annual ? stripe<Price>("GET", `prices/${PRICES.annual}`) : Promise.resolve(null),
    ]);
    const shape = (p: Price | null) =>
      p && p.unit_amount !== null
        ? { amount: p.unit_amount, currency: p.currency, interval: p.recurring?.interval ?? "month" }
        : null;
    return Response.json({ enabled: true, trialDays: TRIAL_DAYS, monthly: shape(monthly), annual: shape(annual) });
  } catch {
    return Response.json({ enabled: false });
  }
}
