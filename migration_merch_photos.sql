-- ================================================================
-- BAM ADMIN TOOL, v4.1.0 Migration: Merchandise photos
-- Run this ONCE in your live Supabase project:
-- Dashboard -> SQL Editor -> New query -> paste all of this -> Run
-- Safe to run more than once.
-- ================================================================

-- 1. Add the photo link to merchandise (the image itself lives in Storage)
alter table merchandise add column if not exists photo_url text;

-- 2. Public storage bucket for merchandise photos
insert into storage.buckets (id, name, public)
values ('merch-photos', 'merch-photos', true)
on conflict (id) do nothing;

-- 3. Anyone can view; only logged-in staff can add, replace or remove
drop policy if exists "merch_photos_read" on storage.objects;
create policy "merch_photos_read" on storage.objects for select
  using (bucket_id = 'merch-photos');

drop policy if exists "merch_photos_insert" on storage.objects;
create policy "merch_photos_insert" on storage.objects for insert
  with check (bucket_id = 'merch-photos' and auth.role() = 'authenticated');

drop policy if exists "merch_photos_update" on storage.objects;
create policy "merch_photos_update" on storage.objects for update
  using (bucket_id = 'merch-photos' and auth.role() = 'authenticated');

drop policy if exists "merch_photos_delete" on storage.objects;
create policy "merch_photos_delete" on storage.objects for delete
  using (bucket_id = 'merch-photos' and auth.role() = 'authenticated');
