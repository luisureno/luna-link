-- 026: How often units need service
--
-- Adds two settings. No existing value is changed: every company starts at 7 days, the limit the app already used.
-- The company rules (RLS) already on these tables cover the new columns.
-- Needs 018. Does not depend on 014. Can be run once; it stops without changes if run again.

begin;

-- The usual number of days between services, for the whole company
alter table public.companies
  add column service_days smallint not null default 7 check (service_days between 1 and 90);

-- Only for a unit that needs its own number. Empty means repeat service decides, or else the company's usual.
alter table public.units
  add column service_days smallint check (service_days between 1 and 90);

-- The "managers edit units" rule still limits this to the owner and dispatcher of the same company
grant update (service_days) on public.units to authenticated;

commit;

notify pgrst, 'reload schema';
