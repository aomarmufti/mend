# Daily reminder notifications

People can choose to get a notification at their reminder time each day. It works in Chrome, Edge,
Firefox and on Android, and on an iPhone once Reknit has been added to the home screen (iOS 16.4 or
later). It doesn't work in an iPhone Safari tab or in the App Store shell, so there the "Add to your
calendar" reminder is still offered.

Until the keys below are set, the notification button is hidden and nothing changes.

## 1. Keys (once)

Generate a VAPID key pair on your own machine:

```bash
npx web-push generate-vapid-keys
```

Add these in Vercel → Project → Settings → Environment Variables (Production and Preview), then redeploy:

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | the **Public Key** |
| `VAPID_PRIVATE_KEY` | the **Private Key** |
| `CRON_SECRET` | any long random string, e.g. from `openssl rand -hex 32` |
| `SUPABASE_SERVICE_ROLE_KEY` | already needed for billing (Supabase → Project Settings → API keys) |

Don't change the VAPID keys after launch: every saved subscription is tied to them.

## 2. Schedule (once)

`/api/push/send` sends whatever is due. It needs calling every 15 minutes. Run this in the Supabase SQL
editor, using the same `CRON_SECRET` value:

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;

select vault.create_secret('PASTE_CRON_SECRET_HERE', 'reknit_cron_secret');

select cron.schedule(
  'reknit-daily-reminders',
  '*/15 * * * *',
  $$
  select net.http_post(
    url := 'https://reknit.co.uk/api/push/send',
    headers := jsonb_build_object(
      'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'reknit_cron_secret')
    ),
    timeout_milliseconds := 30000
  );
  $$
);
```

To check it ran: `select * from cron.job_run_details order by start_time desc limit 5;` and
`select status_code, content from net._http_response order by created desc limit 5;`. A healthy
response looks like `{"sent":3,"skipped":1,"removed":0,"checked":40}`.

To stop it: `select cron.unschedule('reknit-daily-reminders');`

## How it behaves

- A reminder fires from its time until two hours after, at most once per local day, in the person's own
  time zone (so a missed run is caught by the next one).
- If they're signed in and have already finished today's session, it's skipped.
- The text is generic ("Time for today's session"), because it shows on a lock screen. It never names
  the condition.
- When a browser withdraws a subscription (404/410 from the push service), the row is deleted.
- Data: `push_subscriptions` in Supabase. RLS is on and only the server (service key) can read or write it.
