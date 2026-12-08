-- ================================================================
-- BAM ADMIN TOOL, v4.3.0 Migration: Multiple sessions per day
-- Run this ONCE in your live Supabase project:
-- Dashboard -> SQL Editor -> New query -> paste all of this -> Run
-- Safe to run more than once. Existing attendance is kept and
-- counts as the 1st session.
-- ================================================================

-- 1. How many sessions a location runs per day (1 = as before)
alter table locations add column if not exists sessions_per_day int not null default 1;

-- 2. Which session a player attended (1 = 1st session, 2 = 2nd, ...)
alter table attendance add column if not exists session_no int not null default 1;

-- 3. A player's 2nd session on the same day shares the 1st session's credit
alter table attendance add column if not exists shared_credit boolean not null default false;

-- 4. Allow the same player to be marked in more than one session on a day
drop index if exists attendance_unique_slot;
create unique index if not exists attendance_unique_slot on attendance
  (player_id, date, session_type, coalesce(location_id::text, ''), coalesce(camp_package_id::text, ''),
   coalesce(special_program_package_id::text, ''), session_no);
