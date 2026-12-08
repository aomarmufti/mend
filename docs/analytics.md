# Analytics, camera telemetry and feedback

All first-party, stored in the **reknit** Supabase project (EU). There's no
third-party script and no cookie. Each device gets a random install id that
isn't linked to the account. No health data, condition or exercise names are
sent. Users can turn it off in Settings, and it is off when the browser sends
Do Not Track or Global Privacy Control. Code: `src/lib/analytics.ts`, route
`/api/events`.

## Events

| Event | When | Properties |
| --- | --- | --- |
| `app_open` | first open each day | `day` since install, `browser`, `os`, `standalone` |
| `welcome_viewed` | welcome screen | |
| `preview_started` | "Try for free, no sign-up" | |
| `signin_started` | a sign-in button | `provider`, `local` (device-only demo sign-in) |
| `signed_in` | a real sign-in completes | `provider` |
| `plan_created` | setup finished | `adding` (a second plan) |
| `trial_started` | device-only trial (no Stripe) | |
| `checkout_started` | Stripe Checkout opened | `plan`, `trial` |
| `subscribed` | back from Checkout with a live subscription | `status` |
| `exercise_completed` | an exercise logged | `camera`, `sets` |
| `session_completed` | the day's session first completed | `total` days completed |
| `coach_run` | the camera coach closes | `browser`, `os`, `engine`, `delegate`, `modelMs`, `readyMs`, `firstDetectionFrame`, `lineupPassed`, `outcome` (done, exited, timer, error), `error` (camera, model), `portrait` |

## Queries (Supabase → SQL editor)

Onboarding to day-7 funnel, last 30 days:

```sql
select count(*) installs,
  count(*) filter (where welcome) welcome,
  count(*) filter (where tried_or_signed_in) tried_or_signed_in,
  count(*) filter (where setup_complete) setup_complete,
  count(*) filter (where first_session) first_session,
  count(*) filter (where day_3) day_3,
  count(*) filter (where day_7) day_7,
  count(*) filter (where converted) converted
from funnel_by_install
where first_seen > now() - interval '30 days';
```

Camera line-up success and time to line up, by browser and device:

```sql
select props->>'os' os, props->>'browser' browser, props->>'engine' engine, props->>'delegate' delegate,
  count(*) runs,
  round(avg((props->>'lineupPassed')::boolean::int) * 100) "lined up %",
  percentile_cont(0.5) within group (order by (props->>'modelMs')::numeric) "median model ms",
  percentile_cont(0.5) within group (order by (props->>'readyMs')::numeric) "median ready ms",
  count(*) filter (where props->>'outcome' = 'timer') "switched to timer",
  count(*) filter (where props->>'outcome' = 'error') errors
from events where name = 'coach_run' and created_at > now() - interval '30 days'
group by 1, 2, 3, 4 order by runs desc;
```

## Feedback and safety reports

**Settings → Help and feedback** (also linked from Plan) stores messages in the
`feedback` table: `kind` is feedback, problem or injury. Injury reports show
safety advice (stop, NHS 111, 999) and are emailed to
`reknit.support@gmail.com` immediately when `RESEND_API_KEY` is set. Set
`FEEDBACK_EMAIL_ALL=1` to email every message. Triage by setting `status` to
`triaged` or `closed` in the table editor.
