-- ================================================================
-- BAM ADMIN TOOL, Merchandise item order (v4.7.0)
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run.
-- Safe to run more than once.
-- Lets you choose the order of items (Jersey, Shorts, Jacket, Socks, Bag...).
-- ================================================================
alter table merchandise add column if not exists item_order integer;

-- Give every existing item a starting position (alphabetical). Only fills items that have none yet.
update merchandise m
set item_order = r.rk
from (select item, dense_rank() over (order by item) as rk from (select distinct item from merchandise) x) r
where m.item = r.item and m.item_order is null;

-- Moving an item up or down should not fill the Activity Log, so ignore this column there
drop trigger if exists log_activity_merchandise on merchandise;
create trigger log_activity_merchandise after insert or update or delete on merchandise
  for each row execute function public.log_activity('stock,item_order');
