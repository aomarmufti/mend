"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * The one Supabase client in the browser. Null when the deployment has no
 * Supabase project configured, in which case the app runs device-only, as the
 * prototype did.
 */

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

let client: SupabaseClient | null | undefined;

export function cloudConfigured(): boolean {
  return Boolean(URL && KEY);
}

export function supabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  if (typeof window === "undefined" || !cloudConfigured()) {
    client = null;
    return client;
  }
  client = createClient(URL, KEY, {
    auth: {
      flowType: "pkce",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storageKey: "reknit-auth",
    },
  });
  return client;
}

export const SUPABASE_URL = URL;
export const SUPABASE_KEY = KEY;
