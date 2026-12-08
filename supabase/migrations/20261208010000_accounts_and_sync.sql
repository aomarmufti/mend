-- Accounts: per-user app data, subscription state and self-service deletion.
-- Applied to the "reknit" Supabase project (eu-west-1).

-- Everything the app used to keep only in localStorage, one row per storage
-- key (profile, session log, exercise log, preferences, consent...). The app
-- merges these on sign-in and writes back on every change.
create table public.user_documents (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key),
  constraint user_documents_key_format check (key ~ '^mend:[a-z0-9:-]{1,60}$'),
  constraint user_documents_value_size check (pg_column_size(value) < 1000000)
);

alter table public.user_documents enable row level security;

create policy "Read own documents" on public.user_documents
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Insert own documents" on public.user_documents
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Update own documents" on public.user_documents
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Delete own documents" on public.user_documents
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.user_documents from anon;
grant select, insert, update, delete on public.user_documents to authenticated;

-- Subscription state, written only by the billing webhook (service role).
-- The app reads its own row to decide entitlement.
create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  provider text not null default 'stripe',
  customer_id text unique,
  subscription_id text unique,
  status text not null,
  price_id text,
  current_period_end timestamptz,
  trial_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

create policy "Read own subscription" on public.subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;

-- Right to erasure: a signed-in user deletes their own account. Their
-- documents and subscription row go with it (on delete cascade). Billing is
-- cancelled by the API route before this is called.
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
