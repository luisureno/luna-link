-- 025: Best route for the day
--
-- Adds empty columns only. No existing job is changed, and the company rules (RLS)
-- already on these tables cover the new columns.
-- Needs 024. Does not depend on 014. Can be run once; it stops without changes if run again.

begin;

alter table public.dispatches
  add column lat double precision check (lat between -90 and 90),
  add column lng double precision check (lng between -180 and 180),
  -- The address this spot was found for. When the address changes, the spot is looked up again.
  add column spot_address text,
  -- True when a person put the pin there, so directions go to the pin and not the address
  add column spot_by_hand boolean not null default false,
  add constraint dispatches_spot check ((lat is null) = (lng is null));

-- Where this stop comes in the driver's day. Empty until a route is planned.
alter table public.dispatch_assignments
  add column route_order integer check (route_order between 1 and 999);

commit;

notify pgrst, 'reload schema';
