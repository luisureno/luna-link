-- 018: Units (porta potties, hand wash stations...), where each one is, and its history
--
-- Adds two new tables and three functions. No existing table or row is changed.
-- Does not depend on 014. Can be run once; it stops without changes if run again.

begin;

-- =====================
-- UNITS
-- =====================
create table public.units (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  number text not null check (char_length(btrim(number)) between 1 and 30),
  kind text not null check (kind in ('standard', 'ada', 'handwash', 'deluxe', 'trailer', 'other')),
  condition text not null default 'ok' check (condition in ('ok', 'cleaning', 'repair', 'lost')),
  -- Where it is. Empty out_since means it is in the yard.
  out_since timestamptz,
  client_id uuid references public.clients(id) on delete set null,
  customer_name text,
  address text,
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  last_serviced_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (company_id, id)
);
-- A number can be used again after its old unit is taken off the list
create unique index units_number on public.units (company_id, lower(btrim(number))) where is_active;

-- =====================
-- HISTORY (written only by the functions below)
-- =====================
create table public.unit_events (
  id bigint generated always as identity primary key,
  company_id uuid not null references public.companies(id) on delete cascade,
  unit_id uuid not null,
  -- Everything saved with one tap shares a batch, so it can be undone together
  batch uuid not null,
  action text not null check (action in ('added', 'delivered', 'serviced', 'picked_up', 'spot', 'ok', 'cleaning', 'repair', 'lost')),
  dispatch_id uuid references public.dispatches(id) on delete set null,
  user_id uuid references public.users(id) on delete set null,
  customer_name text,
  address text,
  -- How the unit was just before, for Undo
  before jsonb,
  created_at timestamptz not null default now(),
  foreign key (company_id, unit_id) references public.units (company_id, id) on delete cascade
);
create index unit_events_unit on public.unit_events (unit_id, id desc);
create index unit_events_batch on public.unit_events (batch);
create index unit_events_dispatch on public.unit_events (dispatch_id);

-- =====================
-- WHO CAN SEE AND CHANGE WHAT
-- =====================
alter table public.units enable row level security;
alter table public.unit_events enable row level security;

create policy "company sees units" on public.units
  for select to authenticated using (company_id = public.get_my_company_id());
create policy "managers edit units" on public.units
  for update to authenticated
  using (company_id = public.get_my_company_id() and public.get_my_role() in ('owner', 'dispatcher'))
  with check (company_id = public.get_my_company_id() and public.get_my_role() in ('owner', 'dispatcher'));
create policy "company sees unit history" on public.unit_events
  for select to authenticated using (company_id = public.get_my_company_id());

revoke all on public.units, public.unit_events from anon, authenticated;
grant select on public.units, public.unit_events to authenticated;
-- Place and condition only change through record_units, so history is never skipped
grant update (number, kind, is_active) on public.units to authenticated;
grant all on public.units, public.unit_events to service_role;

-- =====================
-- ADD UNITS (owner and dispatcher)
-- =====================
create function public.add_units(
  p_numbers text[], p_kind text,
  p_customer text default null, p_client uuid default null, p_address text default null
) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  my_company uuid;
  my_role text;
  new_batch uuid := gen_random_uuid();
  added integer;
  at_customer boolean := nullif(btrim(p_customer), '') is not null;
begin
  select u.company_id, u.role into my_company, my_role from public.users u where u.id = auth.uid();
  if my_company is null or my_role is null or my_role not in ('owner', 'dispatcher') then
    raise exception 'Only the office can add units';
  end if;
  if coalesce(cardinality(p_numbers), 0) not between 1 and 500 then
    raise exception 'Add between 1 and 500 units at a time';
  end if;
  if p_client is not null and not exists (select 1 from public.clients c where c.id = p_client and c.company_id = my_company) then
    raise exception 'Customer not found';
  end if;

  insert into public.units (company_id, number, kind, out_since, client_id, customer_name, address)
  select my_company, btrim(n), p_kind,
    case when at_customer then now() end,
    case when at_customer then p_client end,
    case when at_customer then btrim(p_customer) end,
    case when at_customer then nullif(btrim(p_address), '') end
  from unnest(p_numbers) as n;
  get diagnostics added = row_count;

  insert into public.unit_events (company_id, unit_id, batch, action, user_id, customer_name, address)
  select my_company, u.id, new_batch, 'added', auth.uid(), u.customer_name, u.address
  from public.units u
  where u.company_id = my_company and u.is_active
    and lower(btrim(u.number)) in (select lower(btrim(n)) from unnest(p_numbers) as n);

  return added;
end;
$$;

-- =====================
-- RECORD WHAT HAPPENED TO UNITS (anyone in the company)
-- =====================
-- With p_dispatch, the customer and address come from the job. Sending the same batch twice saves it once.
create function public.record_units(
  p_batch uuid, p_units uuid[], p_action text, p_dispatch uuid default null,
  p_customer text default null, p_client uuid default null, p_address text default null,
  p_lat double precision default null, p_lng double precision default null
) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  my_company uuid;
  found_units integer;
  place_client uuid := p_client;
  place_customer text := nullif(btrim(p_customer), '');
  place_address text := nullif(btrim(p_address), '');
begin
  select u.company_id into my_company from public.users u where u.id = auth.uid();
  if my_company is null then
    raise exception 'Not signed in';
  end if;
  if p_batch is null or p_action is null
     or p_action not in ('delivered', 'serviced', 'picked_up', 'spot', 'ok', 'cleaning', 'repair', 'lost') then
    raise exception 'Unknown action';
  end if;

  if p_dispatch is not null then
    select d.client_id, coalesce(c.name, d.client_name), coalesce(d.job_site_address, c.address)
      into place_client, place_customer, place_address
      from public.dispatches d
      left join public.clients c on c.id = d.client_id
      where d.id = p_dispatch and d.company_id = my_company;
    if not found then
      raise exception 'Job not found';
    end if;
  elsif p_client is not null and not exists (select 1 from public.clients c where c.id = p_client and c.company_id = my_company) then
    raise exception 'Customer not found';
  end if;
  if p_action = 'delivered' and place_customer is null then
    raise exception 'A customer is needed';
  end if;

  -- Hold these units so two people cannot change them at the same moment
  perform 1 from public.units u
    where u.id = any (p_units) and u.company_id = my_company and u.is_active
    order by u.id for update;
  get diagnostics found_units = row_count;

  if exists (select 1 from public.unit_events e where e.batch = p_batch and e.company_id = my_company) then
    return found_units;
  end if;
  if found_units = 0 or found_units <> (select count(distinct x) from unnest(p_units) as x) then
    raise exception 'Unit not found';
  end if;

  insert into public.unit_events (company_id, unit_id, batch, action, dispatch_id, user_id, customer_name, address, before)
  select my_company, u.id, p_batch, p_action, p_dispatch, auth.uid(),
    case when p_action = 'delivered' then place_customer else u.customer_name end,
    case when p_action = 'delivered' then place_address else u.address end,
    jsonb_build_object(
      'condition', u.condition, 'out_since', u.out_since, 'client_id', u.client_id, 'customer_name', u.customer_name,
      'address', u.address, 'lat', u.lat, 'lng', u.lng, 'last_serviced_at', u.last_serviced_at)
  from public.units u
  where u.id = any (p_units);

  if p_action = 'delivered' then
    update public.units u set
      out_since = now(), client_id = place_client, customer_name = place_customer, address = place_address,
      lat = p_lat, lng = p_lng,
      condition = case when u.condition in ('lost', 'cleaning') then 'ok' else u.condition end
    where u.id = any (p_units);
  elsif p_action = 'picked_up' then
    update public.units u set
      out_since = null, client_id = null, customer_name = null, address = null, lat = null, lng = null,
      condition = case when u.condition = 'lost' then 'ok' else u.condition end
    where u.id = any (p_units);
  elsif p_action = 'serviced' then
    update public.units u set
      last_serviced_at = now(),
      lat = coalesce(u.lat, p_lat), lng = coalesce(u.lng, p_lng),
      condition = case when u.condition in ('lost', 'cleaning') then 'ok' else u.condition end
    where u.id = any (p_units);
  elsif p_action = 'spot' then
    update public.units u set lat = p_lat, lng = p_lng where u.id = any (p_units);
  else
    update public.units u set condition = p_action where u.id = any (p_units);
  end if;

  return found_units;
end;
$$;

-- =====================
-- UNDO (your own, or anyone's if you are the office)
-- =====================
create function public.undo_units(p_batch uuid) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  my_company uuid;
  my_role text;
  undone integer;
begin
  select u.company_id, u.role into my_company, my_role from public.users u where u.id = auth.uid();
  if my_company is null then
    raise exception 'Not signed in';
  end if;

  perform 1 from public.units u
    where u.id in (select e.unit_id from public.unit_events e where e.batch = p_batch and e.company_id = my_company)
    order by u.id for update;

  if exists (
    select 1 from public.unit_events e
    where e.batch = p_batch and e.company_id = my_company
      and (e.before is null or (e.user_id is distinct from auth.uid() and coalesce(my_role, '') not in ('owner', 'dispatcher')))
  ) then
    raise exception 'This cannot be undone';
  end if;
  if exists (
    select 1 from public.unit_events e
    join public.unit_events later on later.unit_id = e.unit_id and later.id > e.id
    where e.batch = p_batch and e.company_id = my_company
  ) then
    raise exception 'unit_changed_since';
  end if;

  update public.units u set
    condition = e.before->>'condition',
    out_since = (e.before->>'out_since')::timestamptz,
    -- The customer may have been deleted since
    client_id = (select c.id from public.clients c where c.id = (e.before->>'client_id')::uuid),
    customer_name = e.before->>'customer_name',
    address = e.before->>'address',
    lat = (e.before->>'lat')::double precision,
    lng = (e.before->>'lng')::double precision,
    last_serviced_at = (e.before->>'last_serviced_at')::timestamptz
  from public.unit_events e
  where e.batch = p_batch and e.company_id = my_company and u.id = e.unit_id;

  delete from public.unit_events e where e.batch = p_batch and e.company_id = my_company;
  get diagnostics undone = row_count;
  return undone;
end;
$$;

revoke all on function public.add_units(text[], text, text, uuid, text) from public, anon;
revoke all on function public.record_units(uuid, uuid[], text, uuid, text, uuid, text, double precision, double precision) from public, anon;
revoke all on function public.undo_units(uuid) from public, anon;
grant execute on function public.add_units(text[], text, text, uuid, text) to authenticated;
grant execute on function public.record_units(uuid, uuid[], text, uuid, text, uuid, text, double precision, double precision) to authenticated;
grant execute on function public.undo_units(uuid) to authenticated;

commit;

notify pgrst, 'reload schema';
