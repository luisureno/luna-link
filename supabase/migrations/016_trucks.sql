-- 016: Trucks, who has which truck today, truck problems, and the supplies list
--
-- Adds three tables and a few empty columns. No existing row is changed.
-- Does not depend on 014. Can be run once; it stops without changes if run again.

begin;

-- =====================
-- TRUCKS
-- =====================
create table public.trucks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  kind text not null check (kind in ('pump', 'delivery', 'trailer', 'other')),
  plate text check (char_length(plate) <= 20),
  tank_gallons integer check (tank_gallons between 1 and 99999),
  in_shop boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  -- Lets other tables make sure a truck belongs to the same company
  unique (company_id, id)
);

alter table public.trucks enable row level security;
create policy "company sees trucks" on public.trucks
  for select to authenticated using (company_id = public.get_my_company_id());
create policy "managers add trucks" on public.trucks
  for insert to authenticated
  with check (company_id = public.get_my_company_id() and public.get_my_role() in ('owner', 'dispatcher'));
create policy "managers change trucks" on public.trucks
  for update to authenticated
  using (company_id = public.get_my_company_id() and public.get_my_role() in ('owner', 'dispatcher'))
  with check (company_id = public.get_my_company_id() and public.get_my_role() in ('owner', 'dispatcher'));

-- =====================
-- WHO HAS WHICH TRUCK TODAY (one row per person per day)
-- =====================
create table public.truck_days (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  user_id uuid not null references public.users(id),
  day date not null,
  truck_id uuid not null,
  trailer_id uuid,
  created_at timestamptz not null default now(),
  unique (user_id, day),
  foreign key (company_id, truck_id) references public.trucks (company_id, id),
  foreign key (company_id, trailer_id) references public.trucks (company_id, id)
);
create index truck_days_company_day on public.truck_days (company_id, day);

alter table public.truck_days enable row level security;
create policy "see own or managed truck days" on public.truck_days
  for select to authenticated
  using (company_id = public.get_my_company_id() and (user_id = auth.uid() or public.get_my_role() in ('owner', 'dispatcher')));
create policy "pick own truck" on public.truck_days
  for insert to authenticated
  with check (company_id = public.get_my_company_id() and user_id = auth.uid());
create policy "change own truck" on public.truck_days
  for update to authenticated
  using (company_id = public.get_my_company_id() and user_id = auth.uid())
  with check (company_id = public.get_my_company_id() and user_id = auth.uid());

-- =====================
-- PROBLEMS (something broken, or a supply that ran out)
-- =====================
create table public.truck_problems (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id),
  truck_id uuid not null,
  reported_by uuid not null references public.users(id),
  kind text not null check (kind in ('truck', 'supplies')),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  note text check (char_length(note) <= 2000),
  safe_to_drive boolean not null default true,
  created_at timestamptz not null default now(),
  fixed_at timestamptz,
  fixed_by uuid references public.users(id),
  foreign key (company_id, truck_id) references public.trucks (company_id, id)
);
create index truck_problems_open on public.truck_problems (company_id, truck_id) where fixed_at is null;

alter table public.truck_problems enable row level security;
create policy "company sees truck problems" on public.truck_problems
  for select to authenticated using (company_id = public.get_my_company_id());
create policy "anyone reports a problem" on public.truck_problems
  for insert to authenticated
  with check (company_id = public.get_my_company_id() and reported_by = auth.uid());
create policy "managers fix problems" on public.truck_problems
  for update to authenticated
  using (company_id = public.get_my_company_id() and public.get_my_role() in ('owner', 'dispatcher'))
  with check (company_id = public.get_my_company_id() and public.get_my_role() in ('owner', 'dispatcher'));
-- A driver who restocks the truck clears the missing supply
create policy "drivers restock supplies" on public.truck_problems
  for update to authenticated
  using (company_id = public.get_my_company_id() and kind = 'supplies')
  with check (company_id = public.get_my_company_id() and kind = 'supplies');

grant select, insert, update on public.trucks, public.truck_days, public.truck_problems to authenticated;
grant all on public.trucks, public.truck_days, public.truck_problems to service_role;
revoke all on public.trucks, public.truck_days, public.truck_problems from anon;

-- =====================
-- NEW COLUMNS ON EXISTING TABLES
-- =====================
-- What each truck should carry. Empty means the app's standard list.
alter table public.companies add column if not exists supply_list text[];

-- Which truck was used
alter table public.dispatch_assignments
  add column if not exists truck_id uuid references public.trucks(id);
create index if not exists dispatch_assignments_truck on public.dispatch_assignments (truck_id);
alter table public.pre_trip_inspections
  add column if not exists truck_id uuid,
  add constraint pre_trip_inspections_truck_fkey
    foreign key (company_id, truck_id) references public.trucks (company_id, id);
alter table public.fuel_logs
  add column if not exists truck_id uuid,
  add constraint fuel_logs_truck_fkey
    foreign key (company_id, truck_id) references public.trucks (company_id, id),
  -- The fuel form already saves these, but the live table never had them, so fuel did not save
  add column if not exists def_gallons numeric,
  add column if not exists def_price_per_gallon numeric,
  add column if not exists def_total_cost numeric,
  add column if not exists def_receipt_url text;

commit;

notify pgrst, 'reload schema';
