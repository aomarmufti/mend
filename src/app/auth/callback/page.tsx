"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/cloud/supabase";
import { btnPrimary } from "@/components/ui/kit";
import { LogoMark } from "@/components/brand/Logo";
import { useHydrated } from "@/lib/profile";

/**
 * Where Google, Apple and emailed sign-in links return to. The Supabase client
 * exchanges the one-time code in the address for a session as it starts; this
 * page waits for that, then carries on to where the user was going.
 */
function Callback() {
  const router = useRouter();
  const params = useSearchParams();
  const providerError = params.get("error_description") ?? params.get("error");
  const hydrated = useHydrated();
  // Only in the browser: on the server there is no client, and saying so would not match the first paint.
  const sb = hydrated ? supabase() : null;
  const [failure, setError] = useState<string | null>(null);
  const error =
    (providerError ? providerError.replace(/\+/g, " ") : null) ??
    (!hydrated ? null : sb ? failure : "Sign-in is not available right now.");

  useEffect(() => {
    if (providerError || !sb) return;
    const next = params.get("next");
    const dest = next && next.startsWith("/") && !next.startsWith("//") ? next : "/start";
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      router.replace(dest);
    };
    sb.auth.getSession().then(({ data, error: e }) => {
      if (data.session) go();
      else if (e) setError(e.message);
    });
    const { data } = sb.auth.onAuthStateChange((_event, session) => {
      if (session) go();
    });
    const timeout = setTimeout(() => {
      if (!done) setError("That sign-in link has expired or was already used. Please try again.");
    }, 12_000);
    return () => {
      clearTimeout(timeout);
      data.subscription.unsubscribe();
    };
  }, [params, router, providerError, sb]);

  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-md flex-col items-center justify-center px-6 text-center font-sans">
      <LogoMark className="h-10 w-10 text-mint-deep" />
      {error ? (
        <>
          <h1 className="mt-5 font-display text-2xl font-extrabold">We couldn&apos;t sign you in</h1>
          <p className="mt-2 text-sm text-ink/60">{error}</p>
          <Link href="/welcome" className={`${btnPrimary} mt-6`}>
            Try again
          </Link>
        </>
      ) : (
        <>
          <h1 className="mt-5 font-display text-2xl font-extrabold">Signing you in…</h1>
          <p className="mt-2 text-sm text-ink/60">Loading your plan and history.</p>
        </>
      )}
    </main>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense>
      <Callback />
    </Suspense>
  );
}
