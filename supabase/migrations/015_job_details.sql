-- 015: What to do on a job, and how many units
--
-- Only adds two empty columns to dispatches. Existing jobs are not changed.
-- The company rules (RLS) already on dispatches cover the new columns.
-- Does not depend on 014, so the two can be run in either order.

begin;

alter table public.dispatches
  add column if not exists job_type text
    check (job_type in ('delivery', 'service', 'pickup', 'swap', 'repair', 'special')),
  add column if not exists unit_count integer
    check (unit_count between 1 and 9999);

commit;

-- Tell the API about the new columns straight away
notify pgrst, 'reload schema';
