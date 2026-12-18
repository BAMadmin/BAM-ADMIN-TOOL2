-- ================================================================
-- BAM ADMIN TOOL, Supply orders, printer, rejects, returns, refunds (v5.0.0)
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
-- Safe to run more than once.
-- Run migration_activity_log.sql first (this file adds Activity Log entries too).
--
-- Where an item is, at any time:
--   On order -> Arrived, waiting to print -> At the printer -> On hand (merchandise.stock)
--   plus "On hold" for rejected items.
-- Every move is saved as an event, so the numbers can always be explained.
-- All changes go through the supply_* functions below, so stock and history
-- are always updated together (all or nothing).
-- ================================================================

alter table merchandise add column if not exists critical_level integer;
alter table enrollments add column if not exists refunded_at timestamptz;

-- ---------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------
create table if not exists supply_orders (
  id uuid primary key default gen_random_uuid(),
  order_no integer generated always as identity,
  supplier text,
  tracking_no text,
  ordered_date date not null default current_date,
  expected_date date,
  note text,
  closed_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now()
);

create table if not exists supply_order_lines (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references supply_orders(id) on delete cascade,
  sku_id uuid not null references merchandise(id),
  qty_ordered integer not null check (qty_ordered >= 0),
  needs_printing boolean not null default true
);
create index if not exists supply_order_lines_order_idx on supply_order_lines (order_id);

create table if not exists supply_jobs (
  id uuid primary key default gen_random_uuid(),
  job_no integer generated always as identity,
  printer text,
  sent_date date not null default current_date,
  expected_date date,
  note text,
  created_by uuid,
  created_at timestamptz not null default now()
);

create table if not exists supply_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid,
  event_date date not null default current_date,
  type text not null check (type in (
    'receive_good_print', 'receive_good_ready', 'receive_rejected',
    'send_print', 'return_print_good', 'return_print_reject', 'print_writeoff',
    'customer_return_hold', 'hold_to_printer', 'hold_to_stock', 'hold_writeoff', 'hold_replacement')),
  sku_id uuid not null references merchandise(id),
  qty integer not null check (qty > 0),
  order_line_id uuid references supply_order_lines(id),
  job_id uuid references supply_jobs(id),
  note text
);
create index if not exists supply_events_sku_idx on supply_events (sku_id);
create index if not exists supply_events_line_idx on supply_events (order_line_id);
create index if not exists supply_events_job_idx on supply_events (job_id);

create table if not exists supply_issues (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid,
  kind text not null check (kind in ('supplier_shortage', 'supplier_reject', 'printer_shortage', 'printer_reject', 'customer_return')),
  sku_id uuid not null references merchandise(id),
  qty integer not null check (qty >= 0),          -- still open (0 when resolved)
  qty_original integer not null,
  order_id uuid references supply_orders(id),
  order_line_id uuid references supply_order_lines(id),
  job_id uuid references supply_jobs(id),
  sale_id uuid,
  player_id uuid,
  status text not null default 'to_report' check (status in ('to_report', 'reported', 'resolved')),
  reported_at timestamptz,
  resolved_at timestamptz,
  resolution text,
  note text
);
create index if not exists supply_issues_status_idx on supply_issues (status);

create table if not exists refunds (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid,
  refund_date date not null default current_date,
  kind text not null check (kind in ('sale', 'enrollment')),
  amount numeric not null check (amount > 0),
  reason text,
  player_id uuid,
  sale_id uuid references sales(id),
  enrollment_id uuid references enrollments(id),
  ended_enrollment boolean not null default false
);
create index if not exists refunds_date_idx on refunds (refund_date);

create table if not exists sale_returns (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  created_by uuid,
  return_date date not null default current_date,
  sale_id uuid not null references sales(id),
  player_id uuid,
  sku_id uuid not null references merchandise(id),
  qty integer not null check (qty > 0),
  reason text,
  resolution text not null check (resolution in ('refund', 'replace')),
  refund_id uuid references refunds(id),
  replace_sku_id uuid references merchandise(id),
  goes_to text not null check (goes_to in ('on_hand', 'hold'))
);
create index if not exists sale_returns_sale_idx on sale_returns (sale_id);

-- ---------------------------------------------------------------
-- Security: everyone signed in can read; nobody can change these tables
-- directly (changes only happen through the functions below)
-- ---------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['supply_orders','supply_order_lines','supply_jobs','supply_events','supply_issues','refunds','sale_returns'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists %I on %I', t || '_read_authenticated', t);
    execute format('create policy %I on %I for select using (auth.role() = ''authenticated'')', t || '_read_authenticated', t);
    execute format('revoke insert, update, delete on %I from anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------
-- Views (live numbers per item and size)
-- ---------------------------------------------------------------
create or replace view supply_pools as
with ev as (
  select sku_id,
    sum(case when type = 'receive_good_print' then qty else 0 end) as recv_print,
    sum(case when type = 'send_print' then qty else 0 end) as sent,
    sum(case when type = 'hold_to_printer' then qty else 0 end) as hold_to_pr,
    sum(case when type in ('return_print_good', 'return_print_reject') then qty else 0 end) as ret,
    sum(case when type = 'print_writeoff' then qty else 0 end) as pr_wo,
    sum(case when type in ('receive_rejected', 'return_print_reject', 'customer_return_hold') then qty else 0 end) as hold_in,
    sum(case when type in ('hold_to_printer', 'hold_to_stock', 'hold_writeoff', 'hold_replacement') then qty else 0 end) as hold_out
  from supply_events group by sku_id
),
arrived as (
  select order_line_id, sum(qty) as n
  from supply_events where type in ('receive_good_print', 'receive_good_ready', 'receive_rejected') and order_line_id is not null
  group by order_line_id
),
oo as (
  select l.sku_id, sum(greatest(l.qty_ordered - coalesce(a.n, 0), 0)) as on_order
  from supply_order_lines l
  join supply_orders o on o.id = l.order_id and o.closed_at is null
  left join arrived a on a.order_line_id = l.id
  group by l.sku_id
)
select m.id as sku_id,
  (coalesce(ev.recv_print, 0) - coalesce(ev.sent, 0))::int as waiting,
  (coalesce(ev.sent, 0) + coalesce(ev.hold_to_pr, 0) - coalesce(ev.ret, 0) - coalesce(ev.pr_wo, 0))::int as at_printer,
  (coalesce(ev.hold_in, 0) - coalesce(ev.hold_out, 0))::int as on_hold,
  coalesce(oo.on_order, 0)::int as on_order
from merchandise m
left join ev on ev.sku_id = m.id
left join oo on oo.sku_id = m.id;

create or replace view supply_line_progress as
select l.id as line_id, l.order_id, l.sku_id, l.qty_ordered, l.needs_printing,
  coalesce(sum(e.qty), 0)::int as arrived,
  coalesce(sum(e.qty) filter (where e.type = 'receive_rejected'), 0)::int as rejected
from supply_order_lines l
left join supply_events e on e.order_line_id = l.id and e.type in ('receive_good_print', 'receive_good_ready', 'receive_rejected')
group by l.id;

create or replace view supply_job_progress as
select j.id as job_id,
  coalesce(sum(e.qty) filter (where e.type in ('send_print', 'hold_to_printer')), 0)::int as sent,
  coalesce(sum(e.qty) filter (where e.type in ('return_print_good', 'return_print_reject')), 0)::int as returned,
  coalesce(sum(e.qty) filter (where e.type = 'print_writeoff'), 0)::int as written_off
from supply_jobs j
left join supply_events e on e.job_id = j.id
group by j.id;

revoke all on supply_pools, supply_line_progress, supply_job_progress from anon;
grant select on supply_pools, supply_line_progress, supply_job_progress to authenticated;

-- ---------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------
create or replace function supply_uid() returns uuid language plpgsql as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'Not signed in'; end if;
  return u;
end $$;

create or replace function supply_sku_name(p_sku uuid) returns text language sql stable as $$
  select item || ' ' || size from merchandise where id = p_sku
$$;

-- Spread a quantity across the print jobs that still have that item out, oldest job first
create or replace function supply_alloc_jobs(p_sku uuid, p_qty integer)
returns table (job_id uuid, qty integer) language plpgsql as $$
declare r record; left_qty integer := p_qty; take integer;
begin
  for r in
    select x.job_id, x.outstanding from (
      select e.job_id,
        sum(case when e.type in ('send_print', 'hold_to_printer') then e.qty
                 when e.type in ('return_print_good', 'return_print_reject', 'print_writeoff') then -e.qty else 0 end) as outstanding
      from supply_events e where e.sku_id = p_sku and e.job_id is not null group by e.job_id
    ) x join supply_jobs j on j.id = x.job_id
    where x.outstanding > 0
    order by j.sent_date, j.job_no
  loop
    exit when left_qty <= 0;
    take := least(left_qty, r.outstanding);
    job_id := r.job_id; qty := take; return next;
    left_qty := left_qty - take;
  end loop;
  if left_qty > 0 then raise exception 'More items counted than were sent to the printer for %', supply_sku_name(p_sku); end if;
end $$;

-- Add to sellable stock and write the stock history
create or replace function supply_add_stock(p_sku uuid, p_qty integer, p_reason text, p_note text, p_user uuid)
returns void language plpgsql as $$
declare m record;
begin
  select * into m from merchandise where id = p_sku for update;
  if not found then raise exception 'Item not found'; end if;
  update merchandise set stock = stock + p_qty where id = p_sku;
  insert into stock_log (sku_id, item, size, qty, reason, note, created_by)
  values (p_sku, m.item, m.size, p_qty, p_reason, p_note, p_user);
end $$;

-- ---------------------------------------------------------------
-- 1. New order
--    p_lines: [{"sku_id": "...", "qty": 5, "needs_printing": true}, ...]
-- ---------------------------------------------------------------
create or replace function supply_create_order(p_supplier text, p_tracking text, p_ordered date, p_expected date, p_note text, p_lines jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := supply_uid(); oid uuid; x record; n integer := 0;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' then raise exception 'Add at least one item'; end if;
  insert into supply_orders (supplier, tracking_no, ordered_date, expected_date, note, created_by)
  values (nullif(trim(p_supplier), ''), nullif(trim(p_tracking), ''), coalesce(p_ordered, current_date), p_expected, nullif(trim(p_note), ''), u)
  returning id into oid;
  for x in select * from jsonb_to_recordset(p_lines) as t(sku_id uuid, qty integer, needs_printing boolean) loop
    if x.qty is null or x.qty <= 0 then continue; end if;
    if not exists (select 1 from merchandise where id = x.sku_id) then raise exception 'Item not found'; end if;
    insert into supply_order_lines (order_id, sku_id, qty_ordered, needs_printing) values (oid, x.sku_id, x.qty, coalesce(x.needs_printing, true));
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Add at least one item with a quantity'; end if;
  return oid;
end $$;

-- ---------------------------------------------------------------
-- 2. Receive a delivery
--    p_items: [{"line_id": "...", "good": 5, "rejected": 0}, ...]
-- ---------------------------------------------------------------
create or replace function supply_receive_delivery(p_order uuid, p_date date, p_items jsonb, p_report_missing boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  u uuid := supply_uid(); o record; x record; l record;
  before_n integer; after_n integer; remaining integer; total_in integer := 0;
  gd integer; rj integer; ex_id uuid;
  note_txt text;
begin
  select * into o from supply_orders where id = p_order for update;
  if not found then raise exception 'Order not found'; end if;
  if o.closed_at is not null then raise exception 'This order is closed'; end if;
  note_txt := 'Order ' || o.order_no || coalesce(', tracking ' || o.tracking_no, '');
  for x in select * from jsonb_to_recordset(p_items) as t(line_id uuid, good integer, rejected integer) loop
    gd := coalesce(x.good, 0); rj := coalesce(x.rejected, 0);
    if gd < 0 or rj < 0 then raise exception 'Quantities cannot be negative'; end if;
    select * into l from supply_order_lines where id = x.line_id and order_id = p_order for update;
    if not found then raise exception 'Line does not belong to this order'; end if;
    select coalesce(sum(qty), 0) into before_n from supply_events
      where order_line_id = l.id and type in ('receive_good_print', 'receive_good_ready', 'receive_rejected');
    remaining := l.qty_ordered - before_n;
    if gd + rj > remaining then
      raise exception 'More arrived than ordered for % (only % still expected)', supply_sku_name(l.sku_id), greatest(remaining, 0);
    end if;
    if gd > 0 then
      insert into supply_events (created_by, event_date, type, sku_id, qty, order_line_id, note)
      values (u, coalesce(p_date, current_date), case when l.needs_printing then 'receive_good_print' else 'receive_good_ready' end, l.sku_id, gd, l.id, note_txt);
      if not l.needs_printing then
        perform supply_add_stock(l.sku_id, gd, 'delivery', note_txt, u);
      end if;
      total_in := total_in + gd;
    end if;
    if rj > 0 then
      insert into supply_events (created_by, event_date, type, sku_id, qty, order_line_id, note)
      values (u, coalesce(p_date, current_date), 'receive_rejected', l.sku_id, rj, l.id, note_txt);
      insert into supply_issues (created_by, kind, sku_id, qty, qty_original, order_id, order_line_id, note)
      values (u, 'supplier_reject', l.sku_id, rj, rj, p_order, l.id, note_txt);
      total_in := total_in + rj;
    end if;
    after_n := before_n + gd + rj;
    remaining := l.qty_ordered - after_n;
    ex_id := null;
    select id into ex_id from supply_issues where order_line_id = l.id and kind = 'supplier_shortage' and status <> 'resolved' order by created_at limit 1;
    if coalesce(p_report_missing, false) and remaining > 0 then
      if ex_id is not null then
        update supply_issues set qty = remaining, qty_original = greatest(qty_original, remaining) where id = ex_id;
      else
        insert into supply_issues (created_by, kind, sku_id, qty, qty_original, order_id, order_line_id, note)
        values (u, 'supplier_shortage', l.sku_id, remaining, remaining, p_order, l.id, note_txt);
      end if;
    elsif ex_id is not null then
      if remaining <= 0 then
        update supply_issues set qty = 0, status = 'resolved', resolved_at = now(), resolution = 'The missing items arrived' where id = ex_id;
      else
        update supply_issues set qty = remaining where id = ex_id;
      end if;
    end if;
  end loop;
  if total_in = 0 and not coalesce(p_report_missing, false) then
    raise exception 'Enter what arrived, or tick the box to report missing items';
  end if;
end $$;

-- ---------------------------------------------------------------
-- 3. Close an order that will not be completed
-- ---------------------------------------------------------------
create or replace function supply_close_order(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare u uuid := supply_uid();
begin
  update supply_orders set closed_at = now() where id = p_order and closed_at is null;
  update supply_issues set qty = 0, status = 'resolved', resolved_at = now(), resolution = 'Order closed, nothing more coming'
    where order_id = p_order and kind = 'supplier_shortage' and status <> 'resolved';
end $$;

-- ---------------------------------------------------------------
-- 4. Send to printer
--    p_items: [{"sku_id": "...", "qty": 8}, ...]
-- ---------------------------------------------------------------
create or replace function supply_send_to_printer(p_printer text, p_sent date, p_expected date, p_note text, p_items jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := supply_uid(); jid uuid; x record; w integer; n integer := 0;
begin
  insert into supply_jobs (printer, sent_date, expected_date, note, created_by)
  values (nullif(trim(p_printer), ''), coalesce(p_sent, current_date), p_expected, nullif(trim(p_note), ''), u) returning id into jid;
  for x in select * from jsonb_to_recordset(p_items) as t(sku_id uuid, qty integer) loop
    if x.qty is null or x.qty <= 0 then continue; end if;
    perform 1 from merchandise where id = x.sku_id for update;
    select waiting into w from supply_pools where sku_id = x.sku_id;
    if coalesce(w, 0) < x.qty then
      raise exception 'Only % of % waiting to be printed', coalesce(w, 0), supply_sku_name(x.sku_id);
    end if;
    insert into supply_events (created_by, event_date, type, sku_id, qty, job_id)
    values (u, coalesce(p_sent, current_date), 'send_print', x.sku_id, x.qty, jid);
    n := n + 1;
  end loop;
  if n = 0 then raise exception 'Choose at least one item to send'; end if;
  return jid;
end $$;

-- ---------------------------------------------------------------
-- 5. Receive from printer (any mix of items)
--    p_items: [{"sku_id": "...", "good": 8, "misprint": 1, "missing": 0}, ...]
--    "missing" = how many you want to report to the printer as not returned
-- ---------------------------------------------------------------
create or replace function supply_receive_from_printer(p_date date, p_items jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  u uuid := supply_uid(); x record; a record; pool integer; still integer; total_in integer := 0;
  gd integer; mp integer; ms integer; ex_id uuid; ex_qty integer; ex_orig integer;
begin
  for x in select * from jsonb_to_recordset(p_items) as t(sku_id uuid, good integer, misprint integer, missing integer) loop
    gd := coalesce(x.good, 0); mp := coalesce(x.misprint, 0); ms := coalesce(x.missing, 0);
    if gd < 0 or mp < 0 or ms < 0 then raise exception 'Quantities cannot be negative'; end if;
    if gd + mp + ms = 0 then continue; end if;
    perform 1 from merchandise where id = x.sku_id for update;
    select at_printer into pool from supply_pools where sku_id = x.sku_id;
    pool := coalesce(pool, 0);
    if gd + mp > pool then
      raise exception 'You counted % of %, but only % are at the printer', gd + mp, supply_sku_name(x.sku_id), pool;
    end if;
    if gd > 0 then
      for a in select * from supply_alloc_jobs(x.sku_id, gd) loop
        insert into supply_events (created_by, event_date, type, sku_id, qty, job_id)
        values (u, coalesce(p_date, current_date), 'return_print_good', x.sku_id, a.qty, a.job_id);
      end loop;
      perform supply_add_stock(x.sku_id, gd, 'printer_return', 'Back from the printer', u);
    end if;
    if mp > 0 then
      for a in select * from supply_alloc_jobs(x.sku_id, mp) loop
        insert into supply_events (created_by, event_date, type, sku_id, qty, job_id)
        values (u, coalesce(p_date, current_date), 'return_print_reject', x.sku_id, a.qty, a.job_id);
      end loop;
      insert into supply_issues (created_by, kind, sku_id, qty, qty_original, note)
      values (u, 'printer_reject', x.sku_id, mp, mp, 'Misprinted, found when counting');
    end if;
    total_in := total_in + gd + mp;
    -- shortage reports for this item
    select coalesce(at_printer, 0) into still from supply_pools where sku_id = x.sku_id;
    ex_id := null;
    select id, qty into ex_id, ex_qty from supply_issues where sku_id = x.sku_id and kind = 'printer_shortage' and status <> 'resolved' order by created_at limit 1;
    if ms > 0 then
      if ms > still then raise exception 'You reported % missing for %, but only % are still at the printer', ms, supply_sku_name(x.sku_id), still; end if;
      if ex_id is not null then
        update supply_issues set qty = ms, qty_original = greatest(qty_original, ms) where id = ex_id;
      else
        insert into supply_issues (created_by, kind, sku_id, qty, qty_original, note)
        values (u, 'printer_shortage', x.sku_id, ms, ms, 'Fewer came back than were sent');
      end if;
    elsif ex_id is not null then
      if still <= 0 then
        update supply_issues set qty = 0, status = 'resolved', resolved_at = now(), resolution = 'The missing items came back' where id = ex_id;
      elsif ex_qty > still then
        update supply_issues set qty = still where id = ex_id;
      end if;
    end if;
  end loop;
  -- nothing entered at all
  if total_in = 0 and not exists (select 1 from jsonb_to_recordset(p_items) as t(missing integer) where coalesce(missing, 0) > 0) then
    raise exception 'Enter what came back from the printer';
  end if;
end $$;

-- ---------------------------------------------------------------
-- 6. Work on an issue
--    p_action: reported | send_printer | fixed | writeoff | replacement | cancel_missing | lost
-- ---------------------------------------------------------------
create or replace function supply_resolve_issue(p_issue uuid, p_action text, p_qty integer, p_printer text, p_expected date, p_note text)
returns void language plpgsql security definer set search_path = public as $$
declare
  u uuid := supply_uid(); i record; q integer; h integer; jid uuid; a record; l record; label text; arrived integer; pool integer;
begin
  select * into i from supply_issues where id = p_issue for update;
  if not found then raise exception 'Issue not found'; end if;
  if i.status = 'resolved' then raise exception 'This issue is already resolved'; end if;

  if p_action = 'reported' then
    update supply_issues set status = 'reported', reported_at = now(), note = coalesce(nullif(trim(p_note), ''), note) where id = p_issue and status = 'to_report';
    return;
  end if;

  q := coalesce(p_qty, i.qty);
  if q < 1 or q > i.qty then raise exception 'Quantity must be between 1 and %', i.qty; end if;
  perform 1 from merchandise where id = i.sku_id for update;

  if i.kind in ('supplier_reject', 'printer_reject', 'customer_return') then
    select on_hold into h from supply_pools where sku_id = i.sku_id;
    if coalesce(h, 0) < q then raise exception 'Only % of % on hold', coalesce(h, 0), supply_sku_name(i.sku_id); end if;
    if p_action = 'send_printer' then
      insert into supply_jobs (printer, sent_date, expected_date, note, created_by)
      values (nullif(trim(p_printer), ''), current_date, p_expected, 'Redo of rejected items', u) returning id into jid;
      insert into supply_events (created_by, type, sku_id, qty, job_id, note) values (u, 'hold_to_printer', i.sku_id, q, jid, 'Sent back to the printer');
      label := 'Sent back to the printer';
    elsif p_action = 'fixed' then
      insert into supply_events (created_by, type, sku_id, qty, note) values (u, 'hold_to_stock', i.sku_id, q, 'Fixed in the office');
      perform supply_add_stock(i.sku_id, q, 'fixed', 'Fixed in the office', u);
      label := 'Fixed in the office, added to On hand';
    elsif p_action = 'writeoff' then
      insert into supply_events (created_by, type, sku_id, qty, note) values (u, 'hold_writeoff', i.sku_id, q, coalesce(nullif(trim(p_note), ''), 'Written off'));
      label := 'Written off';
    elsif p_action = 'replacement' then
      if i.order_line_id is null then raise exception 'Only items rejected by the supplier can be replaced'; end if;
      insert into supply_events (created_by, type, sku_id, qty, order_line_id, note) values (u, 'hold_replacement', i.sku_id, q, i.order_line_id, 'Replacement coming from the supplier');
      update supply_order_lines set qty_ordered = qty_ordered + q where id = i.order_line_id;
      update supply_orders set closed_at = null where id = i.order_id;
      label := 'Replacement coming from the supplier';
    else
      raise exception 'Unknown action';
    end if;
  elsif i.kind = 'supplier_shortage' then
    if p_action <> 'cancel_missing' then raise exception 'Unknown action'; end if;
    select * into l from supply_order_lines where id = i.order_line_id for update;
    select coalesce(sum(qty), 0) into arrived from supply_events where order_line_id = l.id and type in ('receive_good_print', 'receive_good_ready', 'receive_rejected');
    if l.qty_ordered - q < arrived then raise exception 'Cannot cancel that many'; end if;
    update supply_order_lines set qty_ordered = qty_ordered - q where id = l.id;
    label := 'Cancelled, will not be delivered';
  elsif i.kind = 'printer_shortage' then
    if p_action <> 'lost' then raise exception 'Unknown action'; end if;
    select at_printer into pool from supply_pools where sku_id = i.sku_id;
    if coalesce(pool, 0) < q then raise exception 'Only % of % at the printer', coalesce(pool, 0), supply_sku_name(i.sku_id); end if;
    for a in select * from supply_alloc_jobs(i.sku_id, q) loop
      insert into supply_events (created_by, type, sku_id, qty, job_id, note) values (u, 'print_writeoff', i.sku_id, a.qty, a.job_id, 'Lost at the printer');
    end loop;
    label := 'Lost at the printer, written off';
  end if;

  update supply_issues set qty = qty - q,
    status = case when qty - q = 0 then 'resolved' else status end,
    resolved_at = case when qty - q = 0 then now() else resolved_at end,
    resolution = label
  where id = p_issue;
end $$;

-- ---------------------------------------------------------------
-- 7. Customer returns an item from a sale
-- ---------------------------------------------------------------
create or replace function supply_customer_return(
  p_sale uuid, p_sku uuid, p_qty integer, p_reason text, p_resolution text,
  p_refund numeric, p_replace_sku uuid, p_goes text, p_date date)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  u uuid := supply_uid(); s record; sold integer; done integer; rid uuid; ret_id uuid; st integer; d date := coalesce(p_date, current_date);
begin
  select * into s from sales where id = p_sale;
  if not found then raise exception 'Sale not found'; end if;
  if p_qty is null or p_qty < 1 then raise exception 'Enter a quantity'; end if;
  if p_resolution not in ('refund', 'replace') then raise exception 'Choose refund or replacement'; end if;
  if p_goes not in ('on_hand', 'hold') then raise exception 'Choose where the returned item goes'; end if;

  select coalesce(sum((ln ->> 'qty')::int), 0) into sold
  from jsonb_array_elements(s.lines) ln
  where (ln ->> 'skuId') = p_sku::text or (ln ->> 'jerseySkuId') = p_sku::text or (ln ->> 'shortSkuId') = p_sku::text;
  select coalesce(sum(qty), 0) into done from sale_returns where sale_id = p_sale and sku_id = p_sku;
  if p_qty > sold - done then raise exception 'Only % of this item can still be returned from this sale', greatest(sold - done, 0); end if;

  perform 1 from merchandise where id = p_sku for update;

  if p_resolution = 'refund' then
    if p_refund is null or p_refund <= 0 then raise exception 'Enter the refund amount'; end if;
    insert into refunds (created_by, refund_date, kind, amount, reason, player_id, sale_id)
    values (u, d, 'sale', p_refund, nullif(trim(p_reason), ''), s.player_id, p_sale) returning id into rid;
  else
    if p_replace_sku is null then raise exception 'Choose the replacement item'; end if;
    perform 1 from merchandise where id = p_replace_sku for update;
    select stock into st from merchandise where id = p_replace_sku;
    if coalesce(st, 0) < p_qty then raise exception 'Only % of % in stock for the replacement', coalesce(st, 0), supply_sku_name(p_replace_sku); end if;
    perform supply_add_stock(p_replace_sku, -p_qty, 'exchange', 'Replacement for a returned item', u);
  end if;

  if p_goes = 'on_hand' then
    perform supply_add_stock(p_sku, p_qty, 'customer_return', 'Returned by customer', u);
  else
    insert into supply_events (created_by, event_date, type, sku_id, qty, note) values (u, d, 'customer_return_hold', p_sku, p_qty, 'Returned by customer');
    insert into supply_issues (created_by, kind, sku_id, qty, qty_original, sale_id, player_id, note)
    values (u, 'customer_return', p_sku, p_qty, p_qty, p_sale, s.player_id, nullif(trim(p_reason), ''));
  end if;

  insert into sale_returns (created_by, return_date, sale_id, player_id, sku_id, qty, reason, resolution, refund_id, replace_sku_id, goes_to)
  values (u, d, p_sale, s.player_id, p_sku, p_qty, nullif(trim(p_reason), ''), p_resolution, rid, case when p_resolution = 'replace' then p_replace_sku end, p_goes)
  returning id into ret_id;
  return ret_id;
end $$;

-- ---------------------------------------------------------------
-- 8. Refund a package (enrollment, camp or special program)
-- ---------------------------------------------------------------
create or replace function supply_refund_enrollment(p_enrollment uuid, p_amount numeric, p_reason text, p_end boolean, p_date date)
returns uuid language plpgsql security definer set search_path = public as $$
declare u uuid := supply_uid(); e record; rid uuid;
begin
  select * into e from enrollments where id = p_enrollment for update;
  if not found then raise exception 'Enrollment not found'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Enter the refund amount'; end if;
  insert into refunds (created_by, refund_date, kind, amount, reason, player_id, enrollment_id, ended_enrollment)
  values (u, coalesce(p_date, current_date), 'enrollment', p_amount, nullif(trim(p_reason), ''), e.player_id, p_enrollment, coalesce(p_end, false))
  returning id into rid;
  if coalesce(p_end, false) and e.refunded_at is null then
    update enrollments set refunded_at = now() where id = p_enrollment;
  end if;
  return rid;
end $$;

-- ---------------------------------------------------------------
-- Who may run the functions: signed-in users only
-- ---------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'supply_create_order(text,text,date,date,text,jsonb)',
    'supply_receive_delivery(uuid,date,jsonb,boolean)',
    'supply_close_order(uuid)',
    'supply_send_to_printer(text,date,date,text,jsonb)',
    'supply_receive_from_printer(date,jsonb)',
    'supply_resolve_issue(uuid,text,integer,text,date,text)',
    'supply_customer_return(uuid,uuid,integer,text,text,numeric,uuid,text,date)',
    'supply_refund_enrollment(uuid,numeric,text,boolean,date)'] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ---------------------------------------------------------------
-- Activity Log for the new tables
-- ---------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['supply_orders','supply_jobs','supply_events','supply_issues','refunds','sale_returns'] loop
    execute format('drop trigger if exists %I on %I', 'log_activity_' || t, t);
    execute format('create trigger %I after insert or update or delete on %I for each row execute function public.log_activity()', 'log_activity_' || t, t);
  end loop;
end $$;
