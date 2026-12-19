-- ================================================================
-- BAM ADMIN TOOL, Activity Log (v4.5.0)
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
-- Safe to run more than once.
-- It records every add, edit and delete automatically (who, when, what).
-- Nobody can change or delete log entries from the app.
-- ================================================================

create table if not exists activity_log (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid,                -- who did it (empty if done directly in Supabase)
  table_name text not null,
  action text not null,        -- 'insert' | 'update' | 'delete'
  record_id text,
  player_name text,            -- saved at the time, so it stays readable if the player is deleted later
  changed text[],              -- for edits: which fields changed
  old_data jsonb,
  new_data jsonb
);
create index if not exists activity_log_created_idx on activity_log (created_at desc);
create index if not exists activity_log_user_idx on activity_log (user_id);

alter table activity_log enable row level security;
-- (If the administrator update has already been run, its stricter admin-only rule is kept.)
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'activity_log' and policyname = 'activity_log_read_admin') then
    drop policy if exists "activity_log_read_authenticated" on public.activity_log;
    create policy "activity_log_read_authenticated" on public.activity_log for select using (auth.role() = 'authenticated');
  end if;
end $$;
revoke insert, update, delete on activity_log from anon, authenticated;

-- ---------------------------------------------------------------
-- The function that writes the log
-- ---------------------------------------------------------------
create or replace function public.log_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o jsonb; n jsonb; k text;
  changed_cols text[] := '{}';
  ign text[] := array['updated_at','updated_by'];
  pname text; pid text; rid text;
begin
  if TG_NARGS > 0 then ign := ign || string_to_array(TG_ARGV[0], ','); end if;

  if TG_OP = 'INSERT' then
    n := to_jsonb(NEW);
  elsif TG_OP = 'DELETE' then
    o := to_jsonb(OLD);
  else
    o := to_jsonb(OLD); n := to_jsonb(NEW);
    for k in select jsonb_object_keys(n) loop
      if not (k = any(ign)) and (o -> k) is distinct from (n -> k) then
        changed_cols := changed_cols || k;
      end if;
    end loop;
    if array_length(changed_cols, 1) is null then return NEW; end if; -- nothing meaningful changed
  end if;

  rid := coalesce(n ->> 'id', o ->> 'id');
  pid := coalesce(n ->> 'player_id', o ->> 'player_id');
  if TG_TABLE_NAME = 'players' then
    pname := coalesce(n ->> 'name', o ->> 'name');
  elsif pid is not null then
    select name into pname from players where id::text = pid;
    if pname is null then
      select coalesce(a.new_data ->> 'name', a.old_data ->> 'name') into pname
      from activity_log a where a.table_name = 'players' and a.record_id = pid order by a.id desc limit 1;
    end if;
  end if;

  insert into activity_log (user_id, table_name, action, record_id, player_name, changed, old_data, new_data)
  values (auth.uid(), TG_TABLE_NAME, lower(TG_OP), rid, pname,
          case when TG_OP = 'UPDATE' then changed_cols else null end, o, n);

  if TG_OP = 'DELETE' then return OLD; end if;
  return NEW;
end $$;

-- ---------------------------------------------------------------
-- Save what already exists, so the log is not empty on day one
-- (attendance, packages, locations and merchandise are not copied)
-- ---------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['parents','players','sales','enrollments','payment_log','match_payments','stock_log','enrollment_extensions'] loop
    execute format($f$
      insert into activity_log (created_at, user_id, table_name, action, record_id, player_name, new_data)
      select (to_jsonb(x) ->> 'created_at')::timestamptz,
             nullif(to_jsonb(x) ->> 'created_by', '')::uuid,
             %L, 'insert', to_jsonb(x) ->> 'id',
             case when %L = 'players' then to_jsonb(x) ->> 'name'
                  else (select p.name from players p where p.id::text = to_jsonb(x) ->> 'player_id') end,
             to_jsonb(x)
      from %I x
      where (to_jsonb(x) ->> 'created_at') is not null
        and not exists (select 1 from activity_log a where a.table_name = %L and a.action = 'insert' and a.record_id = to_jsonb(x) ->> 'id')
    $f$, t, t, t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------
-- Switch the log on for each table
-- (stock counts and credit counters change on their own with every sale or attendance,
--  so a change to only those is not logged separately; the sale or attendance itself is)
-- ---------------------------------------------------------------
drop trigger if exists log_activity_parents on parents;
create trigger log_activity_parents after insert or update or delete on parents for each row execute function public.log_activity();

drop trigger if exists log_activity_players on players;
create trigger log_activity_players after insert or update or delete on players for each row execute function public.log_activity();

drop trigger if exists log_activity_packages on packages;
create trigger log_activity_packages after insert or update or delete on packages for each row execute function public.log_activity();

drop trigger if exists log_activity_locations on locations;
create trigger log_activity_locations after insert or update or delete on locations for each row execute function public.log_activity();

drop trigger if exists log_activity_merchandise on merchandise;
create trigger log_activity_merchandise after insert or update or delete on merchandise for each row execute function public.log_activity('stock');

drop trigger if exists log_activity_stock_log on stock_log;
create trigger log_activity_stock_log after insert or update or delete on stock_log for each row execute function public.log_activity();

drop trigger if exists log_activity_sales on sales;
create trigger log_activity_sales after insert or update or delete on sales for each row execute function public.log_activity();

drop trigger if exists log_activity_enrollments on enrollments;
create trigger log_activity_enrollments after insert or update or delete on enrollments for each row execute function public.log_activity('credits_remaining,terms_paid');

drop trigger if exists log_activity_attendance on attendance;
create trigger log_activity_attendance after insert or update or delete on attendance for each row execute function public.log_activity();

drop trigger if exists log_activity_payment_log on payment_log;
create trigger log_activity_payment_log after insert or update or delete on payment_log for each row execute function public.log_activity();

drop trigger if exists log_activity_match_payments on match_payments;
create trigger log_activity_match_payments after insert or update or delete on match_payments for each row execute function public.log_activity();

drop trigger if exists log_activity_enrollment_extensions on enrollment_extensions;
create trigger log_activity_enrollment_extensions after insert or update or delete on enrollment_extensions for each row execute function public.log_activity();
