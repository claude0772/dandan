-- One row per paid-for ticket. The user's answers stay on their device; only payment state lives here.
-- Access is through edge functions with the service role only, so RLS is on with no policies.
create table public.tickets (
  id uuid primary key,
  secret_hash text not null,
  paid_at timestamptz,
  paid_via text check (paid_via in ('stripe', 'apple')),
  payment_ref text unique,
  email text,
  amount_cents integer,
  translate_count integer not null default 0,
  refund_requested_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.tickets enable row level security;

create table public.stripe_events (
  id text primary key,
  type text not null,
  received_at timestamptz not null default now()
);
alter table public.stripe_events enable row level security;

revoke all on public.tickets from anon, authenticated;
revoke all on public.stripe_events from anon, authenticated;
