-- ================================================================
-- BAM ADMIN TOOL — Migration 4: Player photos
-- Run this in your EXISTING live Supabase project:
-- Dashboard -> SQL Editor -> New query -> paste all of this -> Run
-- ================================================================

-- ---------------------------------------------------------------
-- 1. Add the photo link to players (the actual image lives in
--    Supabase Storage, not the database — this is just a pointer to it)
-- ---------------------------------------------------------------
alter table players add column if not exists photo_url text;

-- ---------------------------------------------------------------
-- 2. Create a public storage bucket for player photos
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('player-photos', 'player-photos', true)
on conflict (id) do nothing;

-- ---------------------------------------------------------------
-- 3. Storage policies: anyone can view (public bucket), only
--    logged-in staff can upload/replace/remove
-- ---------------------------------------------------------------
drop policy if exists "player_photos_read" on storage.objects;
create policy "player_photos_read" on storage.objects for select
  using (bucket_id = 'player-photos');

drop policy if exists "player_photos_insert" on storage.objects;
create policy "player_photos_insert" on storage.objects for insert
  with check (bucket_id = 'player-photos' and auth.role() = 'authenticated');

drop policy if exists "player_photos_update" on storage.objects;
create policy "player_photos_update" on storage.objects for update
  using (bucket_id = 'player-photos' and auth.role() = 'authenticated');

drop policy if exists "player_photos_delete" on storage.objects;
create policy "player_photos_delete" on storage.objects for delete
  using (bucket_id = 'player-photos' and auth.role() = 'authenticated');

-- ================================================================
-- Done. After this runs successfully:
--   - Every photo is automatically cropped to a square and resized
--     to 400x400 in the browser before upload, so a full 2000-player
--     roster of photos should only use roughly 100-200MB of the
--     free 1GB storage allowance
--   - If this SQL-based bucket creation doesn't take for any reason,
--     create it manually instead: Dashboard -> Storage -> New bucket
--     -> name it exactly "player-photos" -> toggle "Public" on
-- ================================================================
