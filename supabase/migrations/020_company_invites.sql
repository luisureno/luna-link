-- 020: One-time links that let a new company make its own account
--
-- Adds one new table. Nothing else is changed. Does not depend on 014.

begin;

create table public.company_invites (
  id uuid primary key default gen_random_uuid(),
  -- A fingerprint of the link. The link itself is never saved, so nobody can read it from here.
  token_hash text not null unique,
  label text not null,
  plan_id text not null references public.plans(id),
  expires_at timestamptz not null,
  cancelled_at timestamptz,
  used_at timestamptz,
  company_id uuid references public.companies(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Only the server can read or change these. No policies on purpose.
alter table public.company_invites enable row level security;
revoke all on public.company_invites from anon, authenticated;
grant all on public.company_invites to service_role;

commit;

notify pgrst, 'reload schema';
