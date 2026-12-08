"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { isEntitled, refreshSubscription } from "@/lib/cloud/billing";
import { track } from "@/lib/analytics";
import { btnPrimary } from "@/components/ui/kit";
import { LogoMark } from "@/components/brand/Logo";

/**
 * Back from Stripe Checkout. Stripe tells our server about the new
 * subscription by webhook, which can land a moment after the user does, so
 * this waits for it (a few seconds at most) before carrying on.
 */
function Return() {
  const router = useRouter();
  const params = useSearchParams();
  const success = params.get("status") === "success";
  const next = params.get("next");
  const dest = next && next.startsWith("/") && !next.startsWith("//") ? next : "/today";
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!success) return;
    let live = true;
    (async () => {
      for (let i = 0; i < 10 && live; i++) {
        const sub = await refreshSubscription();
        if (isEntitled(sub)) {
          track("subscribed", { status: sub!.status });
          router.replace(dest);
          return;
        }
        await new Promise((r) => setTimeout(r, 1500));
      }
      if (live) setSlow(true);
    })();
    return () => {
      live = false;
    };
  }, [success, dest, router]);

  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-md flex-col items-center justify-center px-6 text-center font-sans">
      <LogoMark className="h-10 w-10 text-mint-deep" />
      {!success ? (
        <>
          <h1 className="mt-5 font-display text-2xl font-extrabold">No payment taken</h1>
          <p className="mt-2 text-sm text-ink/60">You can start your plan whenever you&apos;re ready.</p>
          <Link href={dest} className={`${btnPrimary} mt-6`}>
            Back to Reknit
          </Link>
        </>
      ) : slow ? (
        <>
          <h1 className="mt-5 font-display text-2xl font-extrabold">Almost there</h1>
          <p className="mt-2 text-sm text-ink/60">
            Your payment went through. It can take a minute to show here; your plan will unlock on its own.
          </p>
          <Link href={dest} className={`${btnPrimary} mt-6`}>
            Continue
          </Link>
        </>
      ) : (
        <>
          <h1 className="mt-5 font-display text-2xl font-extrabold">Welcome to Reknit</h1>
          <p className="mt-2 text-sm text-ink/60">Unlocking your full plan…</p>
        </>
      )}
    </main>
  );
}

export default function BillingReturnPage() {
  return (
    <Suspense>
      <Return />
    </Suspense>
  );
}
