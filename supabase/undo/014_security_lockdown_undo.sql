-- Reverses 014_security_lockdown.sql. This REOPENS the security holes it closed.
-- Only run it if 014 breaks something. No data is changed.

begin;

drop policy if exists "lockdown storage insert" on storage.objects;
drop policy if exists "lockdown storage update" on storage.objects;

do $$
declare
  t text;
  a text;
begin
  foreach t in array array['users', 'companies', 'subscriptions', 'clients', 'job_sites', 'ticket_templates', 'dispatches'] loop
    foreach a in array array['insert', 'update', 'delete'] loop
      execute format('drop policy if exists %I on public.%I', 'lockdown ' || t || ' ' || a, t);
    end loop;
  end loop;
end;
$$;

drop trigger if exists lockdown_users_columns on public.users;
drop trigger if exists lockdown_companies_columns on public.companies;
drop function if exists public.lockdown_users_columns();
drop function if exists public.lockdown_companies_columns();
drop function if exists public.app_can_write_file(text, text);
drop function if exists public.app_is_owner();
drop function if exists public.app_is_manager();
drop function if exists public.app_company_id();

commit;
