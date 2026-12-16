-- ================================================================
-- BAM ADMIN TOOL, Archive players (v4.6.0)
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
-- Safe to run more than once.
-- Adds two columns so a player can be archived (hidden) instead of deleted.
-- ================================================================
alter table players add column if not exists archived_at timestamptz;
alter table players add column if not exists archived_by uuid;
