-- 022: Photos of finished work
--
-- Adds one new table and one private place for the pictures. No existing table or row is changed.
-- Needs 018. Does not depend on 014. Can be run once; it stops without changes if run again.

begin;

create table public.service_photos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  -- The job it was taken on. Units serviced on that job find it through their history.
  dispatch_id uuid references public.dispatches(id) on delete set null,
  -- For work marked on a unit's page, without a job: the same batch as its history
  batch uuid,
  user_id uuid references public.users(id) on delete set null,
  -- Where the picture is: {company_id}/{random}.jpg
  path text not null unique,
  created_at timestamptz not null default now(),
  check (split_part(path, '/', 1) = company_id::text)
);
create index service_photos_dispatch on public.service_photos (dispatch_id);
create index service_photos_batch on public.service_photos (batch);

alter table public.service_photos enable row level security;

create policy "company sees photos" on public.service_photos
  for select to authenticated using (company_id = public.get_my_company_id());
create policy "people add their own photos" on public.service_photos
  for insert to authenticated
  with check (
    company_id = public.get_my_company_id()
    and user_id = auth.uid()
    and (dispatch_id is not null or batch is not null)
    and (dispatch_id is null or exists (
      select 1 from public.dispatches d where d.id = service_photos.dispatch_id and d.company_id = public.get_my_company_id()))
    and (batch is null or exists (
      select 1 from public.unit_events e where e.batch = service_photos.batch and e.company_id = public.get_my_company_id()))
  );
create policy "people remove their own photos, the office any" on public.service_photos
  for delete to authenticated
  using (company_id = public.get_my_company_id() and (user_id = auth.uid() or public.get_my_role() in ('owner', 'dispatcher')));

revoke all on public.service_photos from anon, authenticated;
grant select, insert, delete on public.service_photos to authenticated;
grant all on public.service_photos to service_role;

-- =====================
-- THE PICTURES (private: only opened through short-lived links)
-- =====================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('unit-photos', 'unit-photos', false, 5242880, array['image/jpeg']);

create policy "company sees unit-photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'unit-photos' and split_part(name, '/', 1) = public.get_my_company_id()::text);
create policy "company adds unit-photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'unit-photos' and split_part(name, '/', 1) = public.get_my_company_id()::text);
create policy "own unit-photos or office removes" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'unit-photos' and split_part(name, '/', 1) = public.get_my_company_id()::text
    and (owner_id = auth.uid()::text or public.get_my_role() in ('owner', 'dispatcher'))
  );

commit;

notify pgrst, 'reload schema';
