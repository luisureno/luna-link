-- 017: Each company picks what is on its own truck check
--
-- Adds one empty column. No existing row is changed. Safe to run more than once.
-- Supplies already have their own list (companies.supply_list, from 016).

-- Empty means the company has not picked its list yet.
alter table public.companies add column if not exists truck_check_list text[];

notify pgrst, 'reload schema';
