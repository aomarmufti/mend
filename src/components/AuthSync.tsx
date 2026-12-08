"use client";

import { useEffect } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/cloud/supabase";
import { startSync, stopSync, trackWrites } from "@/lib/cloud/sync";
import { clearSubscription, refreshSubscription } from "@/lib/cloud/billing";
import { readProfile, setAccount, type Provider } from "@/lib/profile";
import { refreshPush } from "@/lib/push";
import { track, trackAppOpen } from "@/lib/analytics";

function providerOf(session: Session): Provider {
  const p = session.user.app_metadata?.provider;
  return p === "google" || p === "apple" ? p : "email";
}

function nameOf(session: Session): string | null {
  const m = session.user.user_metadata ?? {};
  const name = m.full_name ?? m.name ?? null;
  return typeof name === "string" && name.trim() ? name.trim() : null;
}

/**
 * Follows the auth session for the whole app: records the account in the
 * profile and keeps the user's data synced while they are signed in. Renders
 * nothing.
 */
export function AuthSync() {
  useEffect(() => {
    trackWrites();
    trackAppOpen();
    const sb = supabase();
    if (!sb) return;
    let current: string | null = null;

    const apply = (session: Session | null) => {
      if (session) {
        const id = session.user.id;
        setAccount({
          provider: providerOf(session),
          signedInAt: readProfile().account?.signedInAt ?? Date.now(),
          userId: id,
          email: session.user.email ?? null,
          name: nameOf(session),
        });
        if (current !== id) {
          current = id;
          void startSync(sb, id).then(() => {
            // The merge can replace the profile; make sure the account survives it.
            setAccount({
              provider: providerOf(session),
              signedInAt: readProfile().account?.signedInAt ?? Date.now(),
              userId: id,
              email: session.user.email ?? null,
              name: nameOf(session),
            });
          });
          void refreshSubscription();
          // Link this browser's reminder to the account, so it is skipped on days already done.
          void refreshPush(readProfile().reminder);
        }
      } else if (current) {
        current = null;
        stopSync();
        clearSubscription();
        if (readProfile().account?.userId) setAccount(null);
      }
    };

    const { data } = sb.auth.onAuthStateChange((event, session) => {
      // Supabase advises against awaiting other Supabase calls inside this
      // callback; defer the work to the next tick.
      if (event === "SIGNED_IN" && session && !readProfile().account?.userId) track("signed_in", { provider: providerOf(session) });
      if (event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        setTimeout(() => apply(session), 0);
      }
    });
    // Pick up a subscription change made elsewhere (the portal, another device).
    const onVisible = () => {
      if (document.visibilityState === "visible" && current) void refreshSubscription();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      data.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return null;
}
