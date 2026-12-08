"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card, Pill, btnSecondary } from "@/components/ui/kit";
import { signOut, useProfile } from "@/lib/profile";
import { accessToken } from "@/lib/cloud/auth";
import { BILLING_ENABLED, openBillingPortal, restorePurchase } from "@/lib/cloud/billing";
import { clearLocalData, onSyncState, stopSync, syncState } from "@/lib/cloud/sync";
import { supabase } from "@/lib/cloud/supabase";

const SYNC_LABEL = {
  off: null,
  syncing: "Saving…",
  synced: "Saved to your account",
  offline: "Offline, will save when you reconnect",
} as const;

function statusLine(status: string, periodEnd: number | null, cancel: boolean, trialEnd: number | null): string {
  const date = (t: number | null) => (t ? new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "long" }) : "");
  if (status === "trialing") return `Free trial until ${date(trialEnd)}${cancel ? ", then it ends" : ""}`;
  if (status === "active") return cancel ? `Ends on ${date(periodEnd)}` : `Renews on ${date(periodEnd)}`;
  if (status === "past_due") return "Payment failed. Update your card to keep access.";
  if (status === "canceled") return "Cancelled";
  return status;
}

/** Settings: who is signed in, their subscription, sign out and account deletion. */
export function AccountCard() {
  const router = useRouter();
  const profile = useProfile();
  const sync = useSyncExternalStore(onSyncState, syncState, () => "off" as const);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const account = profile.account;
  const real = !!account?.userId;
  const sub = profile.subscription;

  if (!account) {
    return (
      <Card className="mt-6 p-5">
        <h2 className="font-display text-lg font-extrabold">Account</h2>
        <p className="mt-2 text-sm text-ink/70">
          You&apos;re not signed in. Sign in to save your plan and history to your account and use them on any device.
        </p>
        <Link href="/welcome" className={`${btnSecondary} mt-3 w-full`}>
          Sign in
        </Link>
      </Card>
    );
  }

  const deleteAccount = async () => {
    if (
      !window.confirm(
        "Delete your Reknit account? Your plan, history and pain log are erased from our servers and this device, and any subscription is cancelled straight away. This cannot be undone.",
      )
    )
      return;
    setBusy(true);
    setNote(null);
    const token = await accessToken();
    const res = await fetch("/api/account/delete", {
      method: "POST",
      headers: { authorization: `Bearer ${token ?? ""}` },
    }).catch(() => null);
    const body = res ? ((await res.json().catch(() => ({}))) as { error?: string }) : { error: "No connection." };
    if (!res?.ok) {
      setBusy(false);
      setNote(body.error ?? "Deleting the account failed. Please try again.");
      return;
    }
    stopSync();
    await supabase()?.auth.signOut({ scope: "local" });
    clearLocalData();
    router.replace("/welcome");
  };

  return (
    <Card className="mt-6 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-extrabold">Account</h2>
        {real && SYNC_LABEL[sync] && <Pill tone={sync === "offline" ? "warn" : "ok"}>{SYNC_LABEL[sync]}</Pill>}
      </div>
      <p className="mt-2 text-sm text-ink/70">
        {account.name ? <strong>{account.name}</strong> : null}
        {account.name && account.email ? " · " : null}
        {account.email ?? (real ? "Signed in" : "Signed in on this device only")}
        {" · "}
        {account.provider === "apple" ? "Apple" : account.provider === "google" ? "Google" : "Email"}
      </p>

      {(BILLING_ENABLED || sub) && (
        <div className="mt-4 rounded-2xl bg-chip px-4 py-3">
          <p className="text-sm font-bold">{sub ? "Reknit subscription" : "Free plan"}</p>
          <p className="text-xs text-ink/60">
            {sub
              ? statusLine(sub.status, sub.periodEnd, sub.cancelAtPeriodEnd, sub.trialEnd)
              : "Two stretches with the camera coach. Subscribe for every plan."}
          </p>
          {sub ? (
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                const e = await openBillingPortal();
                if (e) {
                  setNote(e);
                  setBusy(false);
                }
              }}
              className={`${btnSecondary} mt-3 w-full`}
            >
              Manage subscription
            </button>
          ) : (
            <button
              type="button"
              onClick={async () => {
                setNote("Checking…");
                const r = await restorePurchase();
                setNote(r === "restored" ? "Subscription restored." : r === "none" ? "No previous purchase found for this account." : r);
              }}
              className="mt-2 text-xs font-bold text-mint-deep"
            >
              Restore purchase
            </button>
          )}
        </div>
      )}

      {note && (
        <p role="status" className="mt-3 text-xs font-semibold text-ink/70">
          {note}
        </p>
      )}

      <button
        type="button"
        className={`${btnSecondary} mt-4 w-full`}
        onClick={() => {
          const message = real
            ? "Sign out? Your plan and history are saved to your account and come back when you sign in."
            : "Sign out and clear this phone's plan? Your exercise history stays on this phone.";
          if (window.confirm(message)) void signOut().then(() => router.replace("/welcome"));
        }}
      >
        Sign out
      </button>
      {real && (
        <button
          type="button"
          disabled={busy}
          onClick={deleteAccount}
          className="mt-3 w-full text-center text-xs font-bold text-coral disabled:opacity-50"
        >
          Delete my account
        </button>
      )}
    </Card>
  );
}
