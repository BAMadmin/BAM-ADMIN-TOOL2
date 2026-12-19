-- ================================================================
-- BAM ADMIN TOOL v5.1.0: parent or guardian, and a second contact per player
-- Run once in Supabase: SQL Editor -> New query -> paste all -> Run. Safe to run again.
-- ================================================================

alter table public.parents add column if not exists relationship text not null default 'Parent';
alter table public.players add column if not exists parent2_id uuid references public.parents(id);
