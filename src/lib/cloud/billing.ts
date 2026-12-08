"use client";

/**
 * The client side of subscriptions: the signed-in user's subscription status
 * (read from their own row in Supabase, which only the billing webhook
 * writes), and the calls that open Stripe Checkout, the customer portal and
 * restore a purchase.
 *
 * The status is cached on the device so entitlement is known offline and on
 * first paint. It is not part of the synced data: the server is the only
 * source of truth for it.
 */

import { useEffect, useState } from "react";
import { readRaw, writeRaw } from "@/lib/store";
import { supabase } from "@/lib/cloud/supabase";
import { accessToken } from "@/lib/cloud/auth";

export const BILLING_KEY = "reknit:billing:v1";

/** Built in from the server's Stripe settings (see next.config.ts); never the keys themselves. */
export const BILLING_ENABLED = process.env.NEXT_PUBLIC_BILLING_ENABLED === "1";

export interface Subscription {
  userId: string;
  status: string;
  priceId: string | null;
  trialEnd: number | null;
  periodEnd: number | null;
  cancelAtPeriodEnd: boolean;
  checkedAt: number;
}

export function readSubscription(userId: string | undefined): Subscription | null {
  if (!userId) return null;
  try {
    const raw = readRaw(BILLING_KEY);
    const s = raw ? (JSON.parse(raw) as Subscription) : null;
    return s && s.userId === userId ? s : null;
  } catch {
    return null;
  }
}

/** Statuses that keep the full app unlocked. past_due is Stripe retrying a failed card. */
export function isEntitled(s: Subscription | null): boolean {
  return !!s && ["active", "trialing", "past_due"].includes(s.status);
}

/** Re-read the signed-in user's subscription from the server. */
export async function refreshSubscription(): Promise<Subscription | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data: auth } = await sb.auth.getSession();
  const userId = auth.session?.user.id;
  if (!userId) return null;
  const { data, error } = await sb
    .from("subscriptions")
    .select("status, price_id, trial_end, current_period_end, cancel_at_period_end")
    .maybeSingle();
  if (error) return readSubscription(userId);
  const next: Subscription | null = data
    ? {
        userId,
        status: data.status,
        priceId: data.price_id,
        trialEnd: data.trial_end ? Date.parse(data.trial_end) : null,
        periodEnd: data.current_period_end ? Date.parse(data.current_period_end) : null,
        cancelAtPeriodEnd: !!data.cancel_at_period_end,
        checkedAt: Date.now(),
      }
    : null;
  writeRaw(BILLING_KEY, next ? JSON.stringify(next) : null, "cloud");
  return next;
}

export function clearSubscription() {
  writeRaw(BILLING_KEY, null, "cloud");
}

async function call(path: string, body: unknown = {}): Promise<{ url?: string; status?: string; error?: string }> {
  const token = await accessToken();
  if (!token) return { error: "Please sign in first." };
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    return (await res.json()) as { url?: string; status?: string; error?: string };
  } catch {
    return { error: "No connection. Check your internet and try again." };
  }
}

/** Go to Stripe Checkout. Resolves only with an error; on success the page is leaving. */
export async function startCheckout(plan: "monthly" | "annual", returnTo: string): Promise<string | null> {
  const r = await call("/api/billing/checkout", { plan, returnTo });
  if (r.url) {
    window.location.assign(r.url);
    return null;
  }
  return r.error ?? "Checkout is not available right now.";
}

export async function openBillingPortal(): Promise<string | null> {
  const r = await call("/api/billing/portal");
  if (r.url) {
    window.location.assign(r.url);
    return null;
  }
  return r.error ?? "Billing is not available right now.";
}

/** "restored", "none", or an error message. */
export async function restorePurchase(): Promise<string> {
  const r = await call("/api/billing/restore");
  if (r.error) return r.error;
  await refreshSubscription();
  return r.status && r.status !== "none" ? "restored" : "none";
}

export interface PriceInfo {
  amount: number;
  currency: string;
  interval: string;
}
export interface BillingConfig {
  enabled: boolean;
  trialDays?: number;
  monthly?: PriceInfo | null;
  annual?: PriceInfo | null;
}

let configPromise: Promise<BillingConfig> | null = null;

export function useBillingConfig(): BillingConfig | null {
  const [config, setConfig] = useState<BillingConfig | null>(BILLING_ENABLED ? null : { enabled: false });
  useEffect(() => {
    if (!BILLING_ENABLED) return;
    configPromise ??= fetch("/api/billing/config")
      .then((r) => r.json() as Promise<BillingConfig>)
      .catch(() => {
        configPromise = null;
        return { enabled: false };
      });
    let live = true;
    configPromise.then((c) => live && setConfig(c));
    return () => {
      live = false;
    };
  }, []);
  return config;
}

export function formatPrice(p: PriceInfo): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: p.currency.toUpperCase() }).format(p.amount / 100);
}
