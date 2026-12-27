-- 023: QR stickers for units, the page people see when they scan one, and problem reports
--
-- Gives every unit its own secret code, adds one on/off setting to companies, and adds one new table.
-- No existing value is changed. Needs 018. Can be run once; it stops without changes if run again.

begin;

-- The code in the sticker's link. Random, so nobody can guess another unit's page. It never changes, even if the number does.
alter table public.units
  add column qr_token text not null default left(replace(gen_random_uuid()::text, '-', ''), 20)
  check (qr_token ~ '^[0-9a-f]{20}$');
create unique index units_qr_token on public.units (qr_token);

-- Can people who are not signed in see the last service and report a problem?
alter table public.companies add column public_scan boolean not null default true;

create table public.unit_reports (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  unit_id uuid not null,
  kind text not null check (kind in ('cleaning', 'paper', 'damaged', 'other')),
  note text check (char_length(note) <= 500),
  contact text check (char_length(contact) <= 120),
  created_at timestamptz not null default now(),
  done_at timestamptz,
  done_by uuid references public.users(id) on delete set null,
  foreign key (company_id, unit_id) references public.units (company_id, id) on delete cascade
);
create index unit_reports_unit on public.unit_reports (unit_id, created_at desc);
create index unit_reports_open on public.unit_reports (company_id, created_at desc) where done_at is null;

alter table public.unit_reports enable row level security;
create policy "company sees reports" on public.unit_reports
  for select to authenticated using (company_id = public.get_my_company_id());
create policy "company marks reports done" on public.unit_reports
  for update to authenticated
  using (company_id = public.get_my_company_id())
  with check (company_id = public.get_my_company_id() and (done_by is null or done_by = auth.uid()));

revoke all on public.unit_reports from anon, authenticated;
grant select on public.unit_reports to authenticated;
grant update (done_at, done_by) on public.unit_reports to authenticated;
grant all on public.unit_reports to service_role;

-- Saves a report from someone who is not signed in. Only the server can call it.
-- At most 5 an hour for one unit and 100 a day for one company, so it cannot be flooded.
create function public.report_unit(p_token text, p_kind text, p_note text, p_contact text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  found_unit uuid;
  found_company uuid;
begin
  select u.id, u.company_id into found_unit, found_company
    from public.units u join public.companies c on c.id = u.company_id
    where u.qr_token = p_token and u.is_active and c.public_scan
    for update of u;
  if not found then
    return 'not_found';
  end if;
  if (select count(*) from public.unit_reports r where r.unit_id = found_unit and r.created_at > now() - interval '1 hour') >= 5
     or (select count(*) from public.unit_reports r where r.company_id = found_company and r.created_at > now() - interval '1 day') >= 100 then
    return 'too_many';
  end if;
  insert into public.unit_reports (company_id, unit_id, kind, note, contact)
  values (found_company, found_unit, p_kind, nullif(btrim(p_note), ''), nullif(btrim(p_contact), ''));
  return 'ok';
end;
$$;
revoke all on function public.report_unit(text, text, text, text) from public, anon, authenticated;
grant execute on function public.report_unit(text, text, text, text) to service_role;

commit;

notify pgrst, 'reload schema';
