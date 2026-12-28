-- 024: Where the yard is, and how many trucks and units a company has
--
-- Adds five empty settings to companies. No existing value is changed.
-- Does not depend on 014. Can be run once; it stops without changes if run again.

begin;

alter table public.companies
  add column yard_address text check (char_length(yard_address) <= 200),
  add column yard_lat double precision check (yard_lat between -90 and 90),
  add column yard_lng double precision check (yard_lng between -180 and 180),
  -- What the owner told us, not what is on the lists. Empty until they answer.
  add column truck_count integer check (truck_count between 0 and 9999),
  add column unit_count integer check (unit_count between 0 and 99999),
  add constraint companies_yard_spot check ((yard_lat is null) = (yard_lng is null));

commit;

notify pgrst, 'reload schema';
