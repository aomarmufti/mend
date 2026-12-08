-- First-party product analytics and in-app feedback, kept in the same EU
-- project as everything else so no new processor is needed.
-- Rows arrive only through the app's own API routes (/api/events,
-- /api/feedback), which validate and rate-limit them. Nobody can read them
-- through the API; the project owner reads them in the dashboard.

create table public.events (
  id bigint generated always as identity primary key,
  -- A random id made on the device. Not linked to the account or any person.
  install_id uuid not null,
  name text not null check (name ~ '^[a-z0-9_]{1,48}$'),
  props jsonb not null default '{}'::jsonb check (jsonb_typeof(props) = 'object' and pg_column_size(props) < 4000),
  path text check (length(path) <= 200),
  created_at timestamptz not null default now()
);

create index events_name_created_at on public.events (name, created_at);
create index events_install_id on public.events (install_id);

alter table public.events enable row level security;
create policy "Anyone can record an event" on public.events for insert to anon, authenticated with check (true);
revoke all on public.events from anon, authenticated;
grant insert (install_id, name, props, path) on public.events to anon, authenticated;

create table public.feedback (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('feedback', 'problem', 'injury')),
  message text not null check (length(message) between 1 and 4000),
  contact text check (contact is null or length(contact) <= 254),
  user_id uuid,
  path text check (length(path) <= 200),
  device text check (length(device) <= 120),
  status text not null default 'new' check (status in ('new', 'triaged', 'closed')),
  created_at timestamptz not null default now()
);

alter table public.feedback enable row level security;
create policy "Anyone can send feedback" on public.feedback for insert to anon, authenticated with check (true);
revoke all on public.feedback from anon, authenticated;
grant insert (kind, message, contact, user_id, path, device) on public.feedback to anon, authenticated;

-- The onboarding to day-7 funnel, per install. Owner-only (no grants).
create view public.funnel_by_install
with (security_invoker = true)
as
select
  install_id,
  min(created_at) as first_seen,
  bool_or(name = 'welcome_viewed') as welcome,
  bool_or(name in ('preview_started', 'signin_started')) as tried_or_signed_in,
  bool_or(name = 'plan_created') as setup_complete,
  bool_or(name = 'session_completed') as first_session,
  bool_or(name = 'app_open' and (props ->> 'day')::int >= 3) as day_3,
  bool_or(name = 'app_open' and (props ->> 'day')::int >= 7) as day_7,
  bool_or(name = 'subscribed') as converted
from public.events
group by install_id;

revoke all on public.funnel_by_install from anon, authenticated;
