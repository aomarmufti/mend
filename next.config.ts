import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server output, so the app runs from a plain Docker image on any host.
  output: "standalone",
  // The browser needs the Supabase project URL and its publishable key for
  // sign-in. Both are public by design (row-level security does the guarding),
  // and the server already has them as SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY,
  // so expose those unless NEXT_PUBLIC_ versions are set explicitly.
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
    // Only whether paid plans are switched on, never the Stripe keys.
    NEXT_PUBLIC_BILLING_ENABLED: process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_MONTHLY ? "1" : "",
  },
  async headers() {
    // The service worker must never be cached, or a bad one could stick.
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] }];
  },
  async redirects() {
    return [
      // Library and Coach tabs were merged into Plan.
      { source: "/library", destination: "/plan", permanent: false },
      { source: "/library/:slug", destination: "/exercise/:slug", permanent: false },
      { source: "/plan/:slug", destination: "/exercise/:slug", permanent: false },
      // Coach is a full-screen mode entered from an exercise; bare /coach has
      // nothing to coach.
      {
        source: "/coach",
        missing: [{ type: "query", key: "exercise" }],
        destination: "/plan",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
