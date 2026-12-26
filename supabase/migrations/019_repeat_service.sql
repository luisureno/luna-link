-- 019: Repeat service (the same visit every week, every 2 weeks or every 4 weeks)
--
-- Adds one new table, two empty columns on dispatches, and functions. Existing jobs are not changed.
-- Needs 015 and 018. Does not depend on 014. Can be run once; it stops without changes if run again.

begin;

-- =====================
-- REPEAT SERVICE
-- =====================
create table public.repeat_jobs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  created_by uuid references public.users(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  -- Kept even when the customer is on the list, in case they are deleted later
  client_name text not null,
  address text not null,
  -- 0 is Sunday, 6 is Saturday
  days integer[] not null check (cardinality(days) between 1 and 7 and days <@ array[0, 1, 2, 3, 4, 5, 6]),
  every_weeks integer not null check (every_weeks in (1, 2, 4)),
  -- The first visit. Its week is where counting every 2 or 4 weeks starts.
  start_date date not null,
  scheduled_time time,
  unit_count integer not null check (unit_count between 1 and 9999),
  driver_ids uuid[] not null default '{}',
  po_number text,
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index repeat_jobs_company on public.repeat_jobs (company_id);

-- Which repeat a job came from, and the day it is for. One job per day, however often this runs.
alter table public.dispatches
  add column repeat_id uuid references public.repeat_jobs(id) on delete set null,
  add column repeat_date date;
create unique index dispatches_repeat on public.dispatches (repeat_id, repeat_date);

alter table public.repeat_jobs enable row level security;
create policy "managers see repeat jobs" on public.repeat_jobs
  for select to authenticated
  using (company_id = public.get_my_company_id() and public.get_my_role() in ('owner', 'dispatcher'));

-- Changes only go through the functions below, so the visits always match
revoke all on public.repeat_jobs from anon, authenticated;
grant select on public.repeat_jobs to authenticated;
grant all on public.repeat_jobs to service_role;

-- =====================
-- INSIDE HELPERS (nobody can call these directly)
-- =====================
-- Adds the visits for the next 14 days that are not there yet
create function public.fill_repeat_jobs(p_company uuid, p_today date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  with new_jobs as (
    insert into public.dispatches (
      company_id, dispatcher_id, title, client_id, client_name, job_site_address,
      scheduled_date, scheduled_time, job_type, unit_count, po_number, notes, status, repeat_id, repeat_date)
    select r.company_id, r.created_by,
      concat_ws(' · ', coalesce(c.name, r.client_name), 'Service', to_char(d.day, 'MM/DD/YYYY')),
      r.client_id, case when r.client_id is null then r.client_name end, r.address,
      d.day, r.scheduled_time, 'service', r.unit_count, r.po_number, r.notes, 'pending', r.id, d.day
    from public.repeat_jobs r
    left join public.clients c on c.id = r.client_id
    cross join (select p_today + n as day from generate_series(0, 13) as n) d
    where r.company_id = p_company and r.is_active
      and d.day >= r.start_date
      and extract(dow from d.day)::integer = any (r.days)
      and ((d.day - (r.start_date - extract(dow from r.start_date)::integer)) / 7) % r.every_weeks = 0
    on conflict (repeat_id, repeat_date) do nothing
    returning id, repeat_id
  )
  insert into public.dispatch_assignments (dispatch_id, driver_id, status)
  select j.id, u.id, 'assigned'
  from new_jobs j
  join public.repeat_jobs r on r.id = j.repeat_id
  join public.users u on u.id = any (r.driver_ids) and u.company_id = p_company and u.is_active;
end;
$$;

-- Takes visits nobody has started off the list, so they can be made again. Nothing is deleted.
create function public.clear_repeat_jobs(p_repeat uuid, p_today date) returns void
language sql security definer set search_path = ''
as $$
  update public.dispatches d set status = 'cancelled', repeat_id = null
  where d.repeat_id = p_repeat and d.status = 'pending' and d.scheduled_date >= p_today
    and not exists (
      select 1 from public.dispatch_assignments a
      where a.dispatch_id = d.id and a.status in ('en_route', 'completed'))
    and not exists (select 1 from public.unit_events e where e.dispatch_id = d.id);
$$;

-- Who is asking. Checks the day they sent, and makes others in the company wait their turn.
create function public.repeat_company(p_today date, p_managers_only boolean) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  my_company uuid;
  my_role text;
begin
  select u.company_id, u.role into my_company, my_role from public.users u where u.id = auth.uid();
  if my_company is null then
    raise exception 'Not signed in';
  end if;
  if p_managers_only and coalesce(my_role, '') not in ('owner', 'dispatcher') then
    raise exception 'Only the office can change repeat service';
  end if;
  -- The day where they are can be one off from the day on the server
  if p_today is null or abs(p_today - current_date) > 1 then
    raise exception 'Check the date on this device';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('repeat_jobs:' || my_company::text, 0));
  return my_company;
end;
$$;

-- =====================
-- WHAT THE APP CALLS
-- =====================
-- Anyone in the company, once a day
create function public.make_repeat_jobs(p_today date) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.fill_repeat_jobs(public.repeat_company(p_today, false), p_today);
end;
$$;

-- Adds a repeat, or changes the one with this id. Sending the same one twice saves it once.
create function public.save_repeat_job(
  p_id uuid, p_customer text, p_client uuid, p_address text, p_days integer[], p_every integer, p_start date,
  p_time time, p_units integer, p_drivers uuid[], p_po text, p_notes text, p_today date
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  my_company uuid := public.repeat_company(p_today, true);
begin
  if nullif(btrim(p_customer), '') is null or nullif(btrim(p_address), '') is null then
    raise exception 'A customer and address are needed';
  end if;
  if p_client is not null and not exists (select 1 from public.clients c where c.id = p_client and c.company_id = my_company) then
    raise exception 'Customer not found';
  end if;
  if coalesce(cardinality(p_drivers), 0) = 0
     or exists (select 1 from unnest(p_drivers) as x where not exists (select 1 from public.users u where u.id = x and u.company_id = my_company)) then
    raise exception 'Driver not found';
  end if;

  insert into public.repeat_jobs as r (
    id, company_id, created_by, client_id, client_name, address, days, every_weeks, start_date,
    scheduled_time, unit_count, driver_ids, po_number, notes)
  values (
    p_id, my_company, auth.uid(), p_client, btrim(p_customer), btrim(p_address), p_days, p_every, p_start,
    p_time, p_units, p_drivers, nullif(btrim(p_po), ''), nullif(btrim(p_notes), ''))
  on conflict (id) do update set
    client_id = excluded.client_id, client_name = excluded.client_name, address = excluded.address,
    days = excluded.days, every_weeks = excluded.every_weeks, start_date = excluded.start_date,
    scheduled_time = excluded.scheduled_time, unit_count = excluded.unit_count, driver_ids = excluded.driver_ids,
    po_number = excluded.po_number, notes = excluded.notes
  where r.company_id = my_company;
  if not found then
    raise exception 'Repeat service not found';
  end if;

  perform public.clear_repeat_jobs(p_id, p_today);
  perform public.fill_repeat_jobs(my_company, p_today);
end;
$$;

-- Stops a repeat, or starts it again
create function public.set_repeat_active(p_id uuid, p_active boolean, p_today date) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  my_company uuid := public.repeat_company(p_today, true);
begin
  update public.repeat_jobs r set is_active = p_active where r.id = p_id and r.company_id = my_company;
  if not found then
    raise exception 'Repeat service not found';
  end if;
  if p_active then
    perform public.fill_repeat_jobs(my_company, p_today);
  else
    perform public.clear_repeat_jobs(p_id, p_today);
  end if;
end;
$$;

revoke all on function public.fill_repeat_jobs(uuid, date) from public, anon, authenticated;
revoke all on function public.clear_repeat_jobs(uuid, date) from public, anon, authenticated;
revoke all on function public.repeat_company(date, boolean) from public, anon, authenticated;
revoke all on function public.make_repeat_jobs(date) from public, anon;
revoke all on function public.save_repeat_job(uuid, text, uuid, text, integer[], integer, date, time, integer, uuid[], text, text, date) from public, anon;
revoke all on function public.set_repeat_active(uuid, boolean, date) from public, anon;
grant execute on function public.make_repeat_jobs(date) to authenticated;
grant execute on function public.save_repeat_job(uuid, text, uuid, text, integer[], integer, date, time, integer, uuid[], text, text, date) to authenticated;
grant execute on function public.set_repeat_active(uuid, boolean, date) to authenticated;

commit;

notify pgrst, 'reload schema';
