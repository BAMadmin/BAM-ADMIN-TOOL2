-- Extend Expiry feature: audit log of every package extension.
create table if not exists enrollment_extensions (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid references enrollments(id) on delete cascade,
  player_id uuid references players(id) on delete cascade,
  extension_type text not null,            -- 'performance' | 'flexible' | 'unlimited'
  old_expiry_date date not null,
  new_expiry_date date not null,
  free_sessions integer not null default 0,
  payment_required boolean not null default false,
  amount numeric not null default 0,
  discount numeric not null default 0,
  retro_applied integer not null default 0, -- past attendance records credited retroactively
  note text not null,
  created_by uuid references auth.users(id),
  created_at timestamptz default now()
);
alter table enrollment_extensions enable row level security;
create policy "enrollment_extensions_all_authenticated" on enrollment_extensions for all
  using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');
