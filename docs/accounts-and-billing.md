# Accounts, cloud data and subscriptions: setup

The code for real sign-in, cloud data, account deletion and Stripe
subscriptions is in the app. Each part switches itself on once the matching
setting below exists. Until then the app behaves as before: device-only sign-in
and the device-only 14-day trial. Nothing breaks while a step is missing.

The database side is done. The **reknit** Supabase project (EU, Ireland) has
the `user_documents`, `subscriptions` and `waitlist` tables with row-level
security, and the `delete_my_account()` function. The SQL is in
`supabase/migrations/`.

## 1. Supabase: allowed redirect addresses (5 minutes, do this first)

Supabase dashboard → **reknit** → Authentication → URL Configuration:

- **Site URL:** `https://reknit.co.uk`
- **Redirect URLs:** add
  - `https://reknit.co.uk/auth/callback`
  - `https://*-seedsacademy.vercel.app/auth/callback` (Vercel previews)
  - `http://localhost:3000/auth/callback` (local development)

## 2. Google sign-in (about 15 minutes)

1. Google Cloud Console → APIs & Services → **OAuth consent screen**. Choose
   External, app name "Reknit", support email `reknit.support@gmail.com`, and
   add `reknit.co.uk` as an authorised domain. Scopes: `email`, `profile`,
   `openid`. Publish the app (Testing mode only lets listed test users in).
2. Credentials → **Create credentials → OAuth client ID** → Web application.
   - Authorised JavaScript origins: `https://reknit.co.uk`
   - Authorised redirect URI: `https://enuhsrpafryhohyttpqc.supabase.co/auth/v1/callback`
3. Copy the Client ID and Client secret into Supabase → Authentication →
   **Sign In / Providers → Google**, and switch it on.

The "Continue with Google" button now signs in for real; no deploy needed.
Google blocks sign-in inside embedded web views, so in the iPhone app the
Google button is hidden whenever Apple or email sign-in is on.

## 3. Apple sign-in (needs the Apple Developer Program, about 30 minutes)

1. developer.apple.com → Certificates, Identifiers & Profiles:
   - An **App ID** with "Sign in with Apple" enabled (`uk.co.reknit.app`).
   - A **Services ID** (for example `uk.co.reknit.signin`) with Sign in with
     Apple enabled. Domain: `enuhsrpafryhohyttpqc.supabase.co`. Return URL:
     `https://enuhsrpafryhohyttpqc.supabase.co/auth/v1/callback`.
   - A **Key** with Sign in with Apple enabled. Download the `.p8` file.
2. Supabase → Authentication → Sign In / Providers → **Apple**: enter the
   Services ID as the client ID, and generate the secret from the Team ID,
   Key ID and `.p8` file (the Supabase page explains how). Switch it on.

Apple's secret expires after six months, so put a reminder in the calendar to
regenerate it.

## 4. Email sign-in (optional; needs your own email sender)

Supabase's built-in email only reaches the project's own team members, so
real users need custom SMTP. Resend is already used for waitlist email:

1. Supabase → Authentication → **Emails → SMTP settings**: host
   `smtp.resend.com`, port 465, user `resend`, password = a Resend API key,
   sender `Reknit <hello@reknit.co.uk>` (the domain must be verified in Resend).
2. Authentication → Emails → **Magic Link** template: add the code so people
   can type it in, for example `Your sign-in code is {{ .Token }}`.
3. In Vercel, add `NEXT_PUBLIC_AUTH_EMAIL` = `1` and redeploy.

## 5. Subscriptions with Stripe (about 20 minutes)

1. Stripe dashboard → **Product catalogue** → add a product "Reknit" with two
   recurring prices: monthly and yearly, in GBP. Copy both `price_...` IDs.
2. Developers → **Webhooks** → add an endpoint
   `https://reknit.co.uk/api/billing/webhook` listening to
   `checkout.session.completed`, `customer.subscription.created`,
   `customer.subscription.updated` and `customer.subscription.deleted`.
   Copy its signing secret (`whsec_...`).
3. Settings → Billing → **Customer portal**: switch it on and allow
   cancelling, switching between the two prices and updating the card.
4. Supabase → Project Settings → **API Keys**: copy the `service_role` key
   (or create a secret key). Only the server uses it, to record subscriptions.
5. Vercel → mend → Settings → **Environment Variables** (Production and
   Preview), then redeploy:

   | Name | Value |
   | --- | --- |
   | `STRIPE_SECRET_KEY` | `sk_live_...` (or `sk_test_...` on Preview) |
   | `STRIPE_WEBHOOK_SECRET` | `whsec_...` |
   | `STRIPE_PRICE_MONTHLY` | `price_...` |
   | `STRIPE_PRICE_ANNUAL` | `price_...` (optional) |
   | `STRIPE_TRIAL_DAYS` | `14` (optional; `0` for no trial) |
   | `SUPABASE_SERVICE_ROLE_KEY` | the key from step 4. Mark it **Sensitive**. |

Once these are set, the paywall shows the real prices from Stripe, "Start free
trial" opens Stripe Checkout, and Settings gets "Manage subscription" (Stripe's
portal) and a working "Restore purchase". Entitlement comes from the
subscription, not the device. A failed card keeps access while Stripe retries,
then drops to the free plan with all history kept.

**App Store note:** the iPhone app loads the website. Apple does not allow
selling a digital subscription inside an iOS app except through in-app
purchase, so before an App Store submission either hide the paywall in the
native shell (`isNativeShell()` in `src/lib/device.ts`) or add in-app purchase.

## 6. Daily reminder notifications (optional, about 10 minutes)

See [reminders.md](reminders.md): three Vercel variables and one SQL snippet.

## How the data works

- Signed in, everything the app used to keep only in the browser (plan,
  stages, exercise history, pain log, preferences, consent) is saved to the
  account and merged across devices: logs are combined, never overwritten.
  The app still works offline and uploads when the connection comes back.
- Signing in for the first time uploads anything done before signing in.
- Signing out clears this device's copy. Signing in as a different person on
  the same device clears the previous person's copy first.
- **Settings → Delete my account** cancels any subscription immediately, then
  erases the account and all of its data.
