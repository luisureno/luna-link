-- 014: Security lockdown
--
-- Adds limits on top of the existing policies. It does not drop or edit any
-- policy, table, column or row, because the live policies may differ from
-- migrations 001-013. RESTRICTIVE policies must pass IN ADDITION to the
-- existing ones, so they work whatever the existing ones are called.
--
-- Server routes using the service role key, and the SQL editor, are not limited.
-- To reverse: supabase/undo/014_security_lockdown_undo.sql

begin;

-- =====================
-- HELPERS
-- =====================
-- security definer: reads users without triggering the users policies again.
create or replace function public.app_company_id()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select company_id from public.users where id = auth.uid()
$$;

create or replace function public.app_is_manager()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.users
    where id = auth.uid()
      and role in ('owner', 'dispatcher')
      and is_active is not false
  )
$$;

create or replace function public.app_is_owner()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.users
    where id = auth.uid()
      and role = 'owner'
      and is_active is not false
  )
$$;

revoke all on function public.app_company_id() from public, anon;
revoke all on function public.app_is_manager() from public, anon;
revoke all on function public.app_is_owner() from public, anon;
grant execute on function public.app_company_id() to authenticated, service_role;
grant execute on function public.app_is_manager() to authenticated, service_role;
grant execute on function public.app_is_owner() to authenticated, service_role;

-- =====================
-- USERS
-- =====================
-- Staff accounts are only created and removed by the server.
create policy "lockdown users insert" on public.users
  as restrictive for insert to authenticated with check (false);
create policy "lockdown users delete" on public.users
  as restrictive for delete to authenticated using (false);
create policy "lockdown users update" on public.users
  as restrictive for update to authenticated
  using (id = auth.uid() or public.app_is_manager())
  with check (id = auth.uid() or public.app_is_manager());

-- RLS cannot limit single columns, so a trigger protects the sensitive ones.
-- to_jsonb is used because pay_type and pay_rate are not in migrations 001-013.
create or replace function public.lockdown_users_columns()
returns trigger
language plpgsql set search_path = ''
as $$
declare
  o jsonb := to_jsonb(old);
  n jsonb := to_jsonb(new);
begin
  -- No signed-in user: service role or SQL editor.
  if auth.uid() is null then
    return new;
  end if;

  if n->'id' is distinct from o->'id'
     or n->'company_id' is distinct from o->'company_id' then
    raise exception 'You cannot move a user to another company';
  end if;

  if public.app_is_owner() then
    return new;
  end if;

  if n->'role' is distinct from o->'role'
     or n->'is_active' is distinct from o->'is_active' then
    raise exception 'Only the owner can change roles or access';
  end if;

  if (n->'pay_type' is distinct from o->'pay_type'
      or n->'pay_rate' is distinct from o->'pay_rate')
     and (old.id = auth.uid() or not public.app_is_manager()) then
    raise exception 'You cannot change this pay rate';
  end if;

  return new;
end;
$$;

create trigger lockdown_users_columns
  before update on public.users
  for each row execute function public.lockdown_users_columns();

-- =====================
-- COMPANIES
-- =====================
create policy "lockdown companies insert" on public.companies
  as restrictive for insert to authenticated with check (false);
create policy "lockdown companies delete" on public.companies
  as restrictive for delete to authenticated using (false);
create policy "lockdown companies update" on public.companies
  as restrictive for update to authenticated
  using (public.app_is_manager())
  with check (public.app_is_manager());

-- Plan and billing are only changed by the server.
create or replace function public.lockdown_companies_columns()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if auth.uid() is null then
    return new;
  end if;

  if new.id is distinct from old.id
     or new.plan_id is distinct from old.plan_id
     or new.account_type is distinct from old.account_type
     or new.billing_status is distinct from old.billing_status
     or new.trial_ends_at is distinct from old.trial_ends_at
     or new.invite_token is distinct from old.invite_token then
    raise exception 'Plan and billing cannot be changed here';
  end if;

  return new;
end;
$$;

create trigger lockdown_companies_columns
  before update on public.companies
  for each row execute function public.lockdown_companies_columns();

-- =====================
-- SUBSCRIPTIONS (read-only in the browser)
-- =====================
create policy "lockdown subscriptions insert" on public.subscriptions
  as restrictive for insert to authenticated with check (false);
create policy "lockdown subscriptions update" on public.subscriptions
  as restrictive for update to authenticated using (false) with check (false);
create policy "lockdown subscriptions delete" on public.subscriptions
  as restrictive for delete to authenticated using (false);

-- =====================
-- OFFICE TABLES: drivers can read, only owner/dispatcher can change
-- =====================
do $$
declare
  t text;
begin
  foreach t in array array['clients', 'job_sites', 'ticket_templates', 'dispatches'] loop
    execute format(
      'create policy %I on public.%I as restrictive for insert to authenticated with check (public.app_is_manager())',
      'lockdown ' || t || ' insert', t);
    execute format(
      'create policy %I on public.%I as restrictive for update to authenticated using (public.app_is_manager()) with check (public.app_is_manager())',
      'lockdown ' || t || ' update', t);
    execute format(
      'create policy %I on public.%I as restrictive for delete to authenticated using (public.app_is_manager())',
      'lockdown ' || t || ' delete', t);
  end loop;
end;
$$;

-- =====================
-- STORAGE: upload only into your own company's or your own folder
-- =====================
-- Paths used by the app:
--   company-logos  {company_id}/logo.ext
--   ticket-photos  {tickets|timesheets|signatures}/{company_id}/file
--   fuel-receipts  {user_id}/file  and  avatars/{user_id}
create or replace function public.app_can_write_file(bucket text, path text)
returns boolean
language sql stable set search_path = ''
as $$
  select case bucket
    when 'company-logos' then
      split_part(path, '/', 1) = public.app_company_id()::text and public.app_is_manager()
    when 'ticket-photos' then
      split_part(path, '/', 2) = public.app_company_id()::text
    when 'fuel-receipts' then
      split_part(path, '/', 1) = auth.uid()::text or path = 'avatars/' || auth.uid()::text
    else true
  end
$$;

revoke all on function public.app_can_write_file(text, text) from public, anon;
grant execute on function public.app_can_write_file(text, text) to authenticated, service_role;

create policy "lockdown storage insert" on storage.objects
  as restrictive for insert to authenticated
  with check (public.app_can_write_file(bucket_id, name));
create policy "lockdown storage update" on storage.objects
  as restrictive for update to authenticated
  using (public.app_can_write_file(bucket_id, name))
  with check (public.app_can_write_file(bucket_id, name));

commit;
