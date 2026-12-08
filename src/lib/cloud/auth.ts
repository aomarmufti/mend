"use client";

/**
 * Sign-in with Supabase Auth: Google and Apple through OAuth, and an emailed
 * sign-in link or code.
 *
 * Which buttons work depends on what is switched on in the Supabase project,
 * which is read from its public settings endpoint rather than hard-coded, so
 * turning Google on in the dashboard turns it on here with no deploy. Email
 * sign-in also needs custom SMTP (Supabase's built-in sender only reaches the
 * project's own team), so it is opt-in with NEXT_PUBLIC_AUTH_EMAIL=1.
 */

import { useEffect, useState } from "react";
import { SUPABASE_KEY, SUPABASE_URL, cloudConfigured, supabase } from "@/lib/cloud/supabase";

export type OAuthProvider = "google" | "apple";

export interface ProviderSettings {
  google: boolean;
  apple: boolean;
  email: boolean;
}

const NONE: ProviderSettings = { google: false, apple: false, email: false };
const EMAIL_OPT_IN = process.env.NEXT_PUBLIC_AUTH_EMAIL === "1";

let settingsPromise: Promise<ProviderSettings> | null = null;

export function loadProviderSettings(): Promise<ProviderSettings> {
  if (!cloudConfigured()) return Promise.resolve(NONE);
  settingsPromise ??= fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } })
    .then((r) => (r.ok ? r.json() : null))
    .then((s: { external?: Record<string, boolean> } | null) => ({
      google: !!s?.external?.google,
      apple: !!s?.external?.apple,
      email: EMAIL_OPT_IN && !!s?.external?.email,
    }))
    .catch(() => {
      settingsPromise = null;
      return NONE;
    });
  return settingsPromise;
}

/** Null until the settings have loaded. */
export function useProviderSettings(): ProviderSettings | null {
  const [settings, setSettings] = useState<ProviderSettings | null>(cloudConfigured() ? null : NONE);
  useEffect(() => {
    let live = true;
    loadProviderSettings().then((s) => live && setSettings(s));
    return () => {
      live = false;
    };
  }, []);
  return settings;
}

function callbackUrl(next: string): string {
  const url = new URL("/auth/callback", window.location.origin);
  url.searchParams.set("next", next.startsWith("/") ? next : "/start");
  return url.toString();
}

export async function signInWithProvider(provider: OAuthProvider, next: string): Promise<string | null> {
  const sb = supabase();
  if (!sb) return "Sign-in is not available right now.";
  const { error } = await sb.auth.signInWithOAuth({
    provider,
    options: {
      redirectTo: callbackUrl(next),
      // Ask Google for the account picker every time, so a shared computer
      // does not silently sign in as whoever used it last.
      queryParams: provider === "google" ? { prompt: "select_account" } : undefined,
    },
  });
  return error ? error.message : null;
}

export async function sendEmailSignIn(email: string, next: string): Promise<string | null> {
  const sb = supabase();
  if (!sb) return "Sign-in is not available right now.";
  const { error } = await sb.auth.signInWithOtp({
    email: email.trim().toLowerCase(),
    options: { emailRedirectTo: callbackUrl(next), shouldCreateUser: true },
  });
  return error ? error.message : null;
}

export async function verifyEmailCode(email: string, code: string): Promise<string | null> {
  const sb = supabase();
  if (!sb) return "Sign-in is not available right now.";
  const { error } = await sb.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: "email" });
  return error ? error.message : null;
}

/** The signed-in user's access token, for calls to our own API routes. */
export async function accessToken(): Promise<string | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session?.access_token ?? null;
}
