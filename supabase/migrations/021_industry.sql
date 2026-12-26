-- 021: What kind of business each company is
--
-- Porta potty companies stop seeing the old trucking screens (loads, load tickets, earnings per load).
-- Adds one column. No data is deleted. Companies that already sent in load tickets keep the trucking screens.
-- Does not depend on 014.

begin;

alter table public.companies
  add column industry text not null default 'sanitation' check (industry in ('sanitation', 'trucking'));

update public.companies c set industry = 'trucking'
where exists (select 1 from public.load_tickets t where t.company_id = c.id);

commit;

notify pgrst, 'reload schema';
