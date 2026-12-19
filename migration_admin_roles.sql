-- ================================================================
-- BAM ADMIN TOOL v5.1.0: administrator access level
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run. Safe to run again.
-- Needs migration_activity_log.sql to have been run first.
-- ================================================================

alter table public.profiles add column if not exists role text not null default 'staff';
alter table public.profiles add column if not exists notif_seen_at timestamptz;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_role_check') then
    alter table public.profiles add constraint profiles_role_check check (role in ('admin', 'staff'));
  end if;
end $$;

-- The one administrator for now. Everyone else stays staff.
update public.profiles set role = 'admin'
where lower(email) = 'sugodmanila.athletics@gmail.com'
   or id in (select id from auth.users where lower(email) = 'sugodmanila.athletics@gmail.com');

-- Nobody can give themselves a role. Users may only change their own username and bell marker.
revoke insert, update on public.profiles from anon, authenticated;
grant update (username, notif_seen_at) on public.profiles to authenticated;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Only administrators can read the Activity Log (this is what powers the bell too)
drop policy if exists "activity_log_read_authenticated" on public.activity_log;
drop policy if exists "activity_log_read_admin" on public.activity_log;
create policy "activity_log_read_admin" on public.activity_log for select using (public.is_admin());
