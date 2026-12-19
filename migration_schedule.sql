-- ================================================================
-- BAM ADMIN TOOL v6.0.0: Schedule (training, camps, match days, friendlies, other events)
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run. Safe to run again.
-- Needs migration_activity_log.sql to have been run first.
-- ================================================================

create table if not exists public.schedule_events (
  id uuid primary key default gen_random_uuid(),
  series_id uuid,                       -- events created together by "repeat" share this
  title text not null,
  kind text not null default 'training' check (kind in ('training', 'camp', 'match_day', 'friendly', 'other')),
  place text,
  start_date date not null,
  end_date date not null,               -- same as start_date for a one day event
  start_time time,                      -- empty means all day
  end_time time,
  notes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz default now(),
  updated_by uuid references public.profiles(id),
  updated_at timestamptz,
  check (end_date >= start_date)
);
create index if not exists schedule_events_dates_idx on public.schedule_events (start_date, end_date);
create index if not exists schedule_events_series_idx on public.schedule_events (series_id);

alter table public.schedule_events enable row level security;
drop policy if exists "schedule_select" on public.schedule_events;
drop policy if exists "schedule_insert" on public.schedule_events;
drop policy if exists "schedule_update" on public.schedule_events;
drop policy if exists "schedule_delete" on public.schedule_events;
create policy "schedule_select" on public.schedule_events for select using (auth.role() = 'authenticated');
create policy "schedule_insert" on public.schedule_events for insert with check (auth.role() = 'authenticated');
create policy "schedule_update" on public.schedule_events for update using (auth.role() = 'authenticated');
create policy "schedule_delete" on public.schedule_events for delete using (auth.role() = 'authenticated');
revoke all on public.schedule_events from anon;

drop trigger if exists log_activity_schedule_events on public.schedule_events;
create trigger log_activity_schedule_events after insert or update or delete on public.schedule_events
  for each row execute function public.log_activity();
