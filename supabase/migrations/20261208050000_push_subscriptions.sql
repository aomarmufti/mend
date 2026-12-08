-- Web push subscriptions for the daily reminder. Written and read only by the
-- server (service role) through /api/push/*; nothing is exposed to the API.
create table public.push_subscriptions (
  id bigint generated always as identity primary key,
  endpoint text not null unique check (length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  user_id uuid references auth.users (id) on delete cascade,
  reminder text not null check (reminder ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  tz text not null check (length(tz) <= 64),
  last_sent_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
